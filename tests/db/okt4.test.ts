// Økt 4: topplister med ett beste break per spiller, «Meg»-markering og usikker dato på gamle breaks.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

const ANNE = '00000000-0000-0000-0000-0000000004a1'  // klubb 1, ja til navn
const BJORN = '00000000-0000-0000-0000-0000000004b1' // klubb 1, nei til navn
const OLA = '00000000-0000-0000-0000-0000000004e1'   // klubb 2, ja til navn

let db: PGlite
let klubb1: string
let klubb2: string

const brk = (who: string, points: number, date: string, kind = 'trening', precision = 'dag') =>
  as<{ id: string }>(db, user(who),
    `insert into public.breaks (user_id, points, break_date, kind, break_date_precision) values ($1, $2, $3, $4, $5) returning id`,
    [who, points, date, kind, precision])

const godkjenn = (id: string) =>
  asOwner(db, `update public.breaks set verification_status = 'godkjent' where id = $1`, [id])

beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[ANNE, 'anne'], [BJORN, 'bjorn'], [OLA, 'ola']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  klubb1 = (await asOwner<{ id: string }>(db, `select id from public.clubs where name = 'Oslo Snooker'`))[0].id
  klubb2 = (await asOwner<{ id: string }>(db, `select id from public.clubs where name = 'Stord Snooker'`))[0].id
  await asOwner(db, `update public.profiles set display_name = 'Anne', club_id = $2, show_on_leaderboards = true where id = $1`, [ANNE, klubb1])
  await asOwner(db, `update public.profiles set display_name = 'Bjørn', club_id = $2, show_on_leaderboards = false where id = $1`, [BJORN, klubb1])
  await asOwner(db, `update public.profiles set display_name = 'Ola', club_id = $2, show_on_leaderboards = true where id = $1`, [OLA, klubb2])

  // Trening i desember 2026: Anne 40 og 55, Bjørn 80 (nei til navn), Ola 30
  await brk(ANNE, 40, '2026-12-02')
  await brk(ANNE, 55, '2026-12-10')
  await brk(BJORN, 80, '2026-12-03')
  await brk(OLA, 30, '2026-12-04')
  // Turnering: Anne 62 (sesong 2026/27) og 90 (sesong 2025/26), Bjørn 70 (2026/27). Annes 99 venter.
  for (const [who, p, d] of [[ANNE, 62, '2026-09-01'], [ANNE, 90, '2026-03-01'], [BJORN, 70, '2026-10-01']] as const) {
    await godkjenn((await brk(who, p, d, 'turnering')).rows[0].id)
  }
  await brk(ANNE, 99, '2026-11-01', 'turnering')
})

describe('Topplista for trening', () => {
  it('viser ett beste break per spiller, og bare spillere med ja til navn', async () => {
    const { rows } = await as<{ player_name: string; points: number; club_name: string }>(db, anon,
      `select player_name, points, club_name from public.leaderboard_training_best where month = '2026-12-01' order by points desc`)
    expect(rows).toEqual([
      { player_name: 'Anne', points: 55, club_name: 'Oslo Snooker' },
      { player_name: 'Ola', points: 30, club_name: 'Stord Snooker' },
    ])
  })

  it('is_me er sann bare for den innloggede spillerens egen rad', async () => {
    const { rows } = await as<{ player_name: string; is_me: boolean }>(db, user(ANNE),
      `select player_name, is_me from public.leaderboard_training_best where month = '2026-12-01' order by player_name`)
    expect(rows).toEqual([{ player_name: 'Anne', is_me: true }, { player_name: 'Ola', is_me: false }])
    const besokende = await as<{ is_me: boolean }>(db, anon, `select distinct is_me from public.leaderboard_training_best`)
    expect(besokende.rows).toEqual([{ is_me: false }])
  })
})

describe('Topplista for turnering', () => {
  it('viser beste verifiserte break per spiller per sesong, og uten navn uten ja', async () => {
    const { rows } = await as<{ player_name: string | null; named: boolean; points: number; club_name: string }>(db, anon,
      `select player_name, named, points, club_name from public.leaderboard_tournament_best where period = '2026/27' order by points desc`)
    // Annes 99 venter og er ikke med. Bjørn er med uten navn.
    expect(rows).toEqual([
      { player_name: null, named: false, points: 70, club_name: 'Oslo Snooker' },
      { player_name: 'Anne', named: true, points: 62, club_name: 'Oslo Snooker' },
    ])
  })

  it('«gjennom tidene» viser hver spillers beste break, uansett sesong', async () => {
    const { rows } = await as<{ player_name: string | null; points: number }>(db, anon,
      `select player_name, points from public.leaderboard_tournament_best where period = 'alltid' order by points desc`)
    expect(rows).toEqual([{ player_name: 'Anne', points: 90 }, { player_name: null, points: 70 }])
  })

  it('Bjørn ser sin egen anonyme rad som sin, andre gjør det ikke', async () => {
    const egen = await as<{ points: number }>(db, user(BJORN),
      `select points from public.leaderboard_tournament_best where period = 'alltid' and is_me`)
    expect(egen.rows).toEqual([{ points: 70 }])
    const andre = await as<{ points: number }>(db, user(ANNE),
      `select points from public.leaderboard_tournament_best where period = 'alltid' and is_me`)
    expect(andre.rows).toEqual([{ points: 90 }])
  })
})

describe('Timelista', () => {
  it('har is_me og viser fortsatt bare spillere med ja til navn', async () => {
    await as(db, user(ANNE), `insert into public.training_sessions (user_id, session_date, duration_minutes) values ($1, '2026-12-05', 90)`, [ANNE])
    await as(db, user(BJORN), `insert into public.training_sessions (user_id, session_date, duration_minutes) values ($1, '2026-12-05', 60)`, [BJORN])
    const { rows } = await as<{ player_name: string; hours: string; is_me: boolean }>(db, user(ANNE),
      `select player_name, hours, is_me from public.leaderboard_training_hours where month = '2026-12-01'`)
    expect(rows.map((r) => ({ ...r, hours: Number(r.hours) }))).toEqual([{ player_name: 'Anne', hours: 1.5, is_me: true }])
  })
})

describe('Nye visninger og personvern', () => {
  const nye = ['leaderboard_tournament_best', 'leaderboard_training_best']

  it('har ingen kolonner som kan identifisere en spiller uten samtykke', async () => {
    const rows = await asOwner<{ column_name: string }>(db,
      `select column_name from information_schema.columns where table_schema = 'public' and table_name = any($1)`, [[...nye, 'leaderboard_training_hours']])
    expect(rows.filter((r) => /user_id|email|cuescore_player_id|player_key|notes|verified_by/.test(r.column_name))).toEqual([])
  })

  it('kan leses av alle, men ikke skrives til', async () => {
    for (const v of nye) expect((await as(db, anon, `select * from public.${v} limit 1`)).rows.length).toBeLessThanOrEqual(1)
    const rows = await asOwner<{ ok: boolean }>(db,
      `select bool_or(has_table_privilege(r, 'public.' || v, p)) as ok
       from unnest(array['anon','authenticated']) r, unnest($1::text[]) v, unnest(array['INSERT','UPDATE','DELETE']) p`, [nye])
    expect(rows[0].ok).toBe(false)
  })
})

describe('Usikker dato på gamle breaks', () => {
  it('et break med bare år må ligge på 1. januar', async () => {
    await expect(brk(OLA, 72, '2013-06-15', 'trening', 'aar')).rejects.toThrow(/breaks_year_precision_is_jan_1/)
    await expect(brk(OLA, 72, '2013-01-01', 'trening', 'tull')).rejects.toThrow(/check/)
  })

  it('teller som personlig rekord og vises med presisjon', async () => {
    await brk(OLA, 72, '2013-01-01', 'trening', 'aar')
    const rekord = await as<{ points: number; break_date_precision: string }>(db, user(OLA),
      `select points, break_date_precision from public.my_record_break`)
    expect(rekord.rows).toEqual([{ points: 72, break_date_precision: 'aar' }])
    const milepael = await as<{ threshold: number; break_date_precision: string }>(db, user(OLA),
      `select threshold, break_date_precision from public.my_milestones where threshold = 70`)
    expect(milepael.rows).toEqual([{ threshold: 70, break_date_precision: 'aar' }])
  })

  it('kommer ikke på månedslistene', async () => {
    const { rows } = await as(db, anon, `select * from public.leaderboard_training_best where month = '2013-01-01'`)
    expect(rows).toEqual([])
  })

  it('et gammelt break ført inn nå teller ikke som ny rekord denne måneden', async () => {
    // Olas 30 i desember var hans første break. Så føres 72 fra 2013. Det er hans eldste break,
    // så det er ikke en ny rekord i desember, og 30 er heller ikke en rekord lenger.
    const { rows } = await as<{ month: string; new_personal_records: number }>(db, anon,
      `select month::text, new_personal_records from public.activity_summary where scope = 'norge' and month in ('2013-01-01', '2026-12-01') order by month`)
    // Desember: bare Bjørns 80 (slo turneringsbreaket hans på 70). Annes 55 slår ikke turneringsbreaket
    // hennes på 90. Januar 2013: Olas første break er ingen rekord.
    expect(rows.map((r) => ({ ...r, new_personal_records: Number(r.new_personal_records) }))).toEqual([
      { month: '2013-01-01', new_personal_records: 0 },
      { month: '2026-12-01', new_personal_records: 1 },
    ])
  })

  it('en spiller kan rette presisjonen på sitt eget break', async () => {
    const id = (await brk(ANNE, 45, '2014-01-01', 'trening', 'dag')).rows[0].id
    const res = await as(db, user(ANNE), `update public.breaks set break_date_precision = 'aar' where id = $1`, [id])
    expect(res.affectedRows).toBe(1)
  })
})
