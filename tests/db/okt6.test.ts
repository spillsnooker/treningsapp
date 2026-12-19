// Økt 6: egne mål med framdrift og påminnelser om turneringer.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

const SIRI = '00000000-0000-0000-0000-0000000008a1' // koblet til CueScore 333
const JON = '00000000-0000-0000-0000-0000000008b1'

let db: PGlite

const asService = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    return (await tx.query<T>(sql, params)).rows
  })

const om = (dager: number) => new Date(Date.now() + dager * 86400000).toISOString()

const turnering = (id: number, name: string, start: string, frist: string | null, matches: unknown[] = []) => ({
  tournamentId: id, name, discipline: 'Snooker', status: matches.length ? 'Finished' : 'Not started',
  starttime: start, stoptime: start, deadline: frist, url: `https://cuescore.com/tournament/x/${id}`, matches,
})

const kamp = (id: number, a: number, aNavn: string, b: number, bNavn: string) => ({
  matchId: id, url: `https://cuescore.com/match/?matchId=${id}`, starttime: '2026-09-05T10:00:00Z',
  playerA: { playerId: a, name: aNavn }, playerB: { playerId: b, name: bNavn }, highBreaksA: '', highBreaksB: '',
})

let rt1: string
let nc1: string
let nc2: string


beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[SIRI, 'siri'], [JON, 'jon']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  await asOwner(db, `update public.profiles set display_name = 'Siri Sør' where id = $1`, [SIRI])
  await asOwner(db, `update public.profiles set display_name = 'Jon' where id = $1`, [JON])

  const imp = (t: unknown) => asService(`select public.cuescore_import_tournament($1::jsonb)`, [JSON.stringify(t)])
  // Ferdige: RT1 Vest (Siri spilte), NC1 (Siri spilte bare mot Walk Over)
  await imp(turnering(800001, 'RT1 Vest Snooker', '2026-09-05T08:00:00Z', '2026-09-01T20:00:00Z',
    [kamp(1, 333, 'Siri Sør', 444, 'Kari')]))
  await imp(turnering(800002, 'NC1 Snooker Åpen', '2026-09-12T08:00:00Z', '2026-09-08T20:00:00Z',
    [kamp(2, 1000615, 'Walk Over', 444, 'Kari'), kamp(3, 333, 'Siri Sør', 444, 'Kari')]))
  // Kommende: NC2 om 20 dager (frist om 2 dager), RT2 Vest om 30 dager (frist om 10 dager)
  await imp(turnering(800003, 'NC2 Snooker Åpen', om(20), om(2)))
  await imp(turnering(800004, 'RT2 Vest Snooker', om(30), om(10)))
  const id = async (cs: number) => (await asOwner<{ id: string }>(db, `select id from public.tournaments where cuescore_id = $1`, [cs]))[0].id
  rt1 = await id(800001); nc1 = await id(800002); nc2 = await id(800003)
  await as(db, user(SIRI), `select public.link_cuescore_player(333)`)
})

describe('turneringer fra CueScore', () => {
  it('får type og region fra navnet', async () => {
    const rows = await asOwner<{ category: string; region: string | null }>(db,
      `select category, region from public.tournaments where cuescore_id in (800001, 800002) order by cuescore_id`)
    expect(rows).toEqual([{ category: 'RT', region: 'Vest' }, { category: 'NC', region: null }])
  })

  it('kalenderen viser bare kommende turneringer, også for besøkende', async () => {
    const { rows } = await as<{ name: string }>(db, anon, `select name from public.upcoming_tournaments order by starts_at`)
    expect(rows.map((r) => r.name)).toEqual(['NC2 Snooker Åpen', 'RT2 Vest Snooker'])
  })

  it('deltakerlista er privat', async () => {
    await expect(as(db, user(SIRI), `select * from private.tournament_participants`)).rejects.toThrow()
    await expect(as(db, anon, `select * from private.my_participations()`)).rejects.toThrow()
  })
})

describe('mål', () => {
  it('resultatmål regner framdrift av egne breaks og økter', async () => {
    const s = user(SIRI)
    await as(db, s, `insert into public.breaks (user_id, points, break_date, kind) values ($1, 28, '2026-09-02', 'trening'), ($1, 45, '2026-09-20', 'trening'), ($1, 31, '2026-10-01', 'trening')`, [SIRI])
    await as(db, s, `insert into public.training_sessions (user_id, session_date, duration_minutes) values ($1, '2026-09-02', 420)`, [SIRI])
    await as(db, s, `insert into public.goals (user_id, goal_type, metric, target_value, period_start, period_end) values
      ($1, 'resultat', 'hoyeste_break', 50, '2026-08-01', '2027-07-31'),
      ($1, 'resultat', 'antall_break_over_30', 10, '2026-08-01', '2027-07-31'),
      ($1, 'resultat', 'timer_per_uke', 5, '2026-09-01', '2026-09-14')`, [SIRI])
    const { rows } = await as<{ metric: string; current_value: string }>(db, s, `select metric, current_value from public.my_goal_progress order by metric`)
    expect(Object.fromEntries(rows.map((r) => [r.metric, Number(r.current_value)]))).toEqual({
      antall_break_over_30: 2, hoyeste_break: 45, timer_per_uke: 3.5,
    })
  })

  it('deltakelse krysses av fra CueScore, også antall av én type', async () => {
    const s = user(SIRI)
    await as(db, s, `insert into public.goals (user_id, goal_type, tournament_id, period_start, period_end) values ($1, 'deltakelse', $2, '2026-08-01', '2027-07-31')`, [SIRI, rt1])
    await as(db, s, `insert into public.goals (user_id, goal_type, metric, target_value, category, period_start, period_end) values ($1, 'deltakelse', 'antall_turneringer', 2, 'RT', '2026-08-01', '2027-07-31'), ($1, 'deltakelse', 'antall_turneringer', 3, null, '2026-08-01', '2027-07-31')`, [SIRI])
    const { rows } = await as<{ tournament_name: string | null; category: string | null; current_value: string; goal_value: string }>(db, s,
      `select tournament_name, category, current_value, goal_value from public.my_goal_progress where goal_type = 'deltakelse' order by goal_value, category nulls last`)
    expect(rows.map((r) => [r.tournament_name, r.category, Number(r.current_value), Number(r.goal_value)])).toEqual([
      ['RT1 Vest Snooker', null, 1, 1],
      [null, 'RT', 1, 2],
      [null, null, 2, 3],
    ])
  })

  it('en annen spiller ser ingen av Siris mål', async () => {
    const { rows } = await as(db, user(JON), `select * from public.my_goal_progress`)
    expect(rows).toEqual([])
    const { rows: g } = await as(db, user(JON), `select * from public.goals`)
    expect(g).toEqual([])
  })

  it('et deltakelsesmål må ha turnering eller antall', async () => {
    await expect(as(db, user(SIRI), `insert into public.goals (user_id, goal_type, period_start, period_end) values ($1, 'deltakelse', '2026-08-01', '2027-07-31')`, [SIRI])).rejects.toThrow()
  })
})

describe('påminnelser', () => {
  it('velger turnering, type eller region, og deltakelsesmål gir påminnelse av seg selv', async () => {
    await as(db, user(JON), `insert into public.reminders (user_id, category, remind_before, days_before) values ($1, 'NC', 'pameldingsfrist', 3)`, [JON])
    await as(db, user(JON), `insert into public.reminders (user_id, region, remind_before, days_before) values ($1, 'Vest', 'turneringsstart', 31)`, [JON])
    await as(db, user(SIRI), `insert into public.goals (user_id, goal_type, tournament_id, period_start, period_end) values ($1, 'deltakelse', $2, '2026-08-01', '2027-07-31')`, [SIRI, nc2])
    const rows = await asService<{ email: string; tournament_name: string; remind_before: string }>(
      `select email, tournament_name, remind_before from public.due_reminders() order by email, tournament_name`)
    expect(rows).toEqual([
      { email: 'jon@test.no', tournament_name: 'NC2 Snooker Åpen', remind_before: 'pameldingsfrist' },
      { email: 'jon@test.no', tournament_name: 'RT2 Vest Snooker', remind_before: 'turneringsstart' },
      { email: 'siri@test.no', tournament_name: 'NC2 Snooker Åpen', remind_before: 'pameldingsfrist' },
    ])
  })

  it('en påminnelse sendes bare én gang', async () => {
    await asService(`select public.mark_reminder_sent($1, $2, 'pameldingsfrist')`, [JON, nc2])
    const rows = await asService<{ email: string; tournament_name: string }>(`select email, tournament_name from public.due_reminders() where email = 'jon@test.no'`)
    expect(rows.map((r) => r.tournament_name)).toEqual(['RT2 Vest Snooker'])
  })

  it('spilleren ser sine egne kommende påminnelser, ikke andres', async () => {
    const { rows } = await as<{ tournament_name: string }>(db, user(SIRI), `select tournament_name from public.my_upcoming_reminders(30)`)
    expect(rows.map((r) => r.tournament_name)).toEqual(['NC2 Snooker Åpen'])
    const { rows: jon } = await as<{ tournament_name: string }>(db, user(JON), `select tournament_name from public.my_upcoming_reminders(30) order by at`)
    expect(jon.map((r) => r.tournament_name)).toEqual(['NC2 Snooker Åpen', 'RT2 Vest Snooker'])
  })

  it('e-postlista for påminnelser er stengt for spillere og besøkende', async () => {
    await expect(as(db, user(JON), `select * from public.due_reminders()`)).rejects.toThrow()
    await expect(as(db, anon, `select * from public.due_reminders()`)).rejects.toThrow()
    await expect(as(db, user(JON), `select public.mark_reminder_sent($1, $2, 'pameldingsfrist')`, [JON, nc1])).rejects.toThrow()
  })
})
