// Tester som beviser at en spiller ikke kan lese eller endre andres private data,
// at besøkende bare ser de offentlige visningene, og at ingen kan verifisere egne turneringsbreaks.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

// Testpersoner (faste ID-er gjør feilmeldingene lettere å lese)
const ANNE = '00000000-0000-0000-0000-00000000000a'   // spiller i Klubb 1, ja til navn
const BJORN = '00000000-0000-0000-0000-00000000000b'  // spiller i Klubb 1, nei til navn
const KARI = '00000000-0000-0000-0000-00000000000c'   // klubbkontakt i Klubb 1
const DAG = '00000000-0000-0000-0000-00000000000d'    // administrator, Klubb 2
const NY = '00000000-0000-0000-0000-00000000000e'     // ny bruker som ikke har valgt synlighet
const KLUBB1 = '10000000-0000-0000-0000-000000000001'
const KLUBB2 = '10000000-0000-0000-0000-000000000002'

let db: PGlite
let bjornBreak: string          // Bjørns treningsbreak
let bjornTurnering: string      // Bjørns turneringsbreak som venter
let bjornOkt: string            // Bjørns treningsøkt
let bjornOvelse: string         // Bjørns private øvelse
let bankOvelse: string
let klubbOvelse: string         // Bjørns øvelse delt med Klubb 1

const expectDenied = (p: Promise<unknown>) =>
  expect(p).rejects.toThrow(/permission denied|row-level security|kan ikke|Bare klubbkontakten|Du kan ikke/i)

beforeAll(async () => {
  db = await createTestDb()

  await asOwner(db, `insert into public.clubs (id, name) values ($1, 'Klubb 1'), ($2, 'Klubb 2')`, [KLUBB1, KLUBB2])
  for (const [id, email] of [[ANNE, 'anne'], [BJORN, 'bjorn'], [KARI, 'kari'], [DAG, 'dag'], [NY, 'ny']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${email}@test.no`])
  }
  await asOwner(db, `update public.profiles set display_name = 'Anne', club_id = $2, show_on_leaderboards = true where id = $1`, [ANNE, KLUBB1])
  await asOwner(db, `update public.profiles set display_name = 'Bjørn', club_id = $2, show_on_leaderboards = false where id = $1`, [BJORN, KLUBB1])
  await asOwner(db, `update public.profiles set display_name = 'Kari', club_id = $2, show_on_leaderboards = true where id = $1`, [KARI, KLUBB1])
  await asOwner(db, `update public.profiles set display_name = 'Dag', club_id = $2 where id = $1`, [DAG, KLUBB2])
  await asOwner(db, `insert into public.club_contacts (club_id, user_id) values ($1, $2)`, [KLUBB1, KARI])
  await asOwner(db, `insert into public.app_roles (user_id, role) values ($1, 'admin')`, [DAG])

  // Bjørn fører sine egne data, som en vanlig spiller via API-et
  bjornBreak = (await as<{ id: string }>(db, user(BJORN),
    `insert into public.breaks (user_id, points, break_date, kind, club_id) values ($1, 45, '2026-12-01', 'trening', $2) returning id`,
    [BJORN, KLUBB1])).rows[0].id
  bjornTurnering = (await as<{ id: string }>(db, user(BJORN),
    `insert into public.breaks (user_id, points, break_date, kind, club_id) values ($1, 62, '2026-12-05', 'turnering', $2) returning id`,
    [BJORN, KLUBB1])).rows[0].id
  bjornOkt = (await as<{ id: string }>(db, user(BJORN),
    `insert into public.training_sessions (user_id, session_date, duration_minutes, club_id, notes) values ($1, '2026-12-02', 90, $2, 'Hemmelig notat') returning id`,
    [BJORN, KLUBB1])).rows[0].id
  bjornOvelse = (await as<{ id: string }>(db, user(BJORN),
    `insert into public.exercises (owner_id, name, measure_type) values ($1, 'Bjørns private øvelse', 'poeng') returning id`,
    [BJORN])).rows[0].id
  klubbOvelse = (await as<{ id: string }>(db, user(BJORN),
    `insert into public.exercises (owner_id, sharing, club_id, name, measure_type) values ($1, 'klubb', $2, 'Klubbøvelse', 'poeng') returning id`,
    [BJORN, KLUBB1])).rows[0].id
  await as(db, user(BJORN), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 30)`, [BJORN, bjornOkt, bjornOvelse])
  await as(db, user(BJORN), `insert into public.goals (user_id, goal_type, metric, target_value, period_start, period_end) values ($1, 'resultat', 'hoyeste_break', 100, '2026-08-01', '2027-07-31')`, [BJORN])
  await as(db, user(BJORN), `insert into public.reminders (user_id, category, remind_before) values ($1, 'NM', 'pameldingsfrist')`, [BJORN])

  // Banken legges inn av eieren (migrasjon), ikke av spillere
  bankOvelse = (await asOwner<{ id: string }>(db,
    `insert into public.exercises (sharing, bank_number, name, measure_type) values ('bank', 1, 'Køføring langs baulklinja', 'treff_av_forsok') returning id`))[0].id

  // Anne: to treningsbreaks (andre er ny rekord), én økt
  await as(db, user(ANNE), `insert into public.breaks (user_id, points, break_date, kind, club_id) values ($1, 30, '2026-12-01', 'trening', $2)`, [ANNE, KLUBB1])
  await as(db, user(ANNE), `insert into public.breaks (user_id, points, break_date, kind, club_id) values ($1, 52, '2026-12-03', 'trening', $2)`, [ANNE, KLUBB1])
  await as(db, user(ANNE), `insert into public.training_sessions (user_id, session_date, duration_minutes, club_id) values ($1, '2026-12-03', 60, $2)`, [ANNE, KLUBB1])
})

describe('Profiler', () => {
  it('ny bruker får profil der synlighet ikke er forhåndsvalgt', async () => {
    const { rows } = await as(db, user(NY), `select show_on_leaderboards from public.profiles`)
    expect(rows).toEqual([{ show_on_leaderboards: null }])
  })

  it('en spiller ser bare sin egen profil', async () => {
    const { rows } = await as<{ id: string }>(db, user(ANNE), `select id from public.profiles`)
    expect(rows.map((r) => r.id)).toEqual([ANNE])
  })

  it('en spiller kan ikke endre en annens profil', async () => {
    const res = await as(db, user(ANNE), `update public.profiles set display_name = 'Hacket', show_on_leaderboards = true where id = $1`, [BJORN])
    expect(res.affectedRows).toBe(0)
    const [b] = await asOwner<{ display_name: string; show_on_leaderboards: boolean }>(db, `select display_name, show_on_leaderboards from public.profiles where id = $1`, [BJORN])
    expect(b).toEqual({ display_name: 'Bjørn', show_on_leaderboards: false })
  })

  it('en spiller kan endre egen profil, men ikke id', async () => {
    const res = await as(db, user(ANNE), `update public.profiles set years_played = 12 where id = $1`, [ANNE])
    expect(res.affectedRows).toBe(1)
    await expectDenied(as(db, user(ANNE), `update public.profiles set id = $2 where id = $1`, [ANNE, NY]))
  })

  it('en spiller kan ikke opprette eller slette profiler', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.profiles (id) values ($1)`, [ANNE]))
    await expectDenied(as(db, user(ANNE), `delete from public.profiles where id = $1`, [BJORN]))
  })

  it('besøkende uten konto kan ikke lese profiler', async () => {
    await expectDenied(as(db, anon, `select * from public.profiles`))
  })
})

describe('Roller', () => {
  it('en spiller kan ikke gjøre seg selv til administrator eller klubbkontakt', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.app_roles (user_id, role) values ($1, 'admin')`, [ANNE]))
    await expectDenied(as(db, user(ANNE), `insert into public.club_contacts (club_id, user_id) values ($1, $2)`, [KLUBB1, ANNE]))
  })

  it('en spiller ser ikke andres roller', async () => {
    expect((await as(db, user(ANNE), `select * from public.app_roles`)).rows).toEqual([])
    expect((await as(db, user(ANNE), `select * from public.club_contacts`)).rows).toEqual([])
  })

  it('administrator kan utnevne klubbkontakt', async () => {
    const res = await as(db, user(DAG), `insert into public.club_contacts (club_id, user_id) values ($1, $2)`, [KLUBB2, DAG])
    expect(res.affectedRows).toBe(1)
  })
})

describe('Breaks', () => {
  it('en spiller ser bare sine egne breaks', async () => {
    const { rows } = await as<{ user_id: string }>(db, user(ANNE), `select user_id from public.breaks`)
    expect(rows.length).toBe(2)
    expect(rows.every((r) => r.user_id === ANNE)).toBe(true)
  })

  it('en spiller kan ikke føre break i en annens navn', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.breaks (user_id, points, break_date, kind) values ($1, 147, '2026-12-01', 'trening')`, [BJORN]))
  })

  it('en spiller kan ikke endre eller slette en annens break', async () => {
    expect((await as(db, user(ANNE), `update public.breaks set points = 1 where id = $1`, [bjornBreak])).affectedRows).toBe(0)
    expect((await as(db, user(ANNE), `delete from public.breaks where id = $1`, [bjornBreak])).affectedRows).toBe(0)
    const [b] = await asOwner<{ points: number }>(db, `select points from public.breaks where id = $1`, [bjornBreak])
    expect(b.points).toBe(45)
  })

  it('en spiller kan ikke sette eget turneringsbreak som godkjent', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.breaks (user_id, points, break_date, kind, verification_status) values ($1, 147, '2026-12-01', 'turnering', 'godkjent')`, [ANNE]))
    await expectDenied(as(db, user(ANNE), `insert into public.breaks (user_id, points, break_date, kind, source) values ($1, 147, '2026-12-01', 'turnering', 'cuescore')`, [ANNE]))
    await expectDenied(as(db, user(BJORN), `update public.breaks set verification_status = 'godkjent' where id = $1`, [bjornTurnering]))
  })

  it('nye breaks får riktig status automatisk', async () => {
    const { rows } = await as<{ kind: string; verification_status: string; source: string }>(db, user(BJORN),
      `select kind, verification_status, source from public.breaks order by kind`)
    expect(rows).toEqual([
      { kind: 'trening', verification_status: 'ikke_aktuelt', source: 'egenrapportert' },
      { kind: 'turnering', verification_status: 'venter', source: 'egenrapportert' },
    ])
  })

  it('en spiller kan ikke godkjenne breaks når hen ikke er klubbkontakt', async () => {
    await expectDenied(as(db, user(ANNE), `select public.review_break($1, true)`, [bjornTurnering]))
  })

  it('klubbkontakt i en annen klubb kan ikke godkjenne', async () => {
    await expectDenied(as(db, user(DAG), `select public.review_break($1, true)`, [bjornTurnering]))
  })

  it('besøkende kan ikke kalle godkjenningen', async () => {
    await expectDenied(as(db, anon, `select public.review_break($1, true)`, [bjornTurnering]))
  })

  it('klubbkontakt kan ikke godkjenne sine egne breaks', async () => {
    const id = (await as<{ id: string }>(db, user(KARI),
      `insert into public.breaks (user_id, points, break_date, kind, club_id) values ($1, 80, '2026-12-06', 'turnering', $2) returning id`,
      [KARI, KLUBB1])).rows[0].id
    await expectDenied(as(db, user(KARI), `select public.review_break($1, true)`, [id]))
  })

  it('klubbkontakt ser og godkjenner et turneringsbreak i egen klubb, og det kan da ikke endres', async () => {
    const seen = await as<{ id: string }>(db, user(KARI), `select id from public.breaks where verification_status = 'venter' and user_id <> $1`, [KARI])
    expect(seen.rows.map((r) => r.id)).toEqual([bjornTurnering])
    // Klubbkontakten ser ikke treningsbreakene
    expect((await as(db, user(KARI), `select id from public.breaks where id = $1`, [bjornBreak])).rows).toEqual([])

    await as(db, user(KARI), `select public.review_break($1, true)`, [bjornTurnering])
    const [b] = await asOwner<{ verification_status: string; verified_by: string }>(db, `select verification_status, verified_by from public.breaks where id = $1`, [bjornTurnering])
    expect(b).toEqual({ verification_status: 'godkjent', verified_by: KARI })

    await expectDenied(as(db, user(BJORN), `update public.breaks set points = 147 where id = $1`, [bjornTurnering]))
  })

  it('besøkende kan ikke lese breaks direkte', async () => {
    await expectDenied(as(db, anon, `select * from public.breaks`))
  })
})

describe('Treningsøkter og resultater', () => {
  it('en spiller ser ikke andres økter eller resultater', async () => {
    expect((await as(db, user(ANNE), `select * from public.training_sessions where user_id = $1`, [BJORN])).rows).toEqual([])
    expect((await as(db, user(ANNE), `select * from public.exercise_results`)).rows).toEqual([])
  })

  it('en spiller kan ikke endre eller slette andres økter', async () => {
    expect((await as(db, user(ANNE), `update public.training_sessions set notes = 'x' where id = $1`, [bjornOkt])).affectedRows).toBe(0)
    expect((await as(db, user(ANNE), `delete from public.training_sessions where id = $1`, [bjornOkt])).affectedRows).toBe(0)
    const [s] = await asOwner<{ notes: string }>(db, `select notes from public.training_sessions where id = $1`, [bjornOkt])
    expect(s.notes).toBe('Hemmelig notat')
  })

  it('en spiller kan ikke føre økt i en annens navn', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.training_sessions (user_id, session_date, duration_minutes) values ($1, '2026-12-01', 600)`, [BJORN]))
  })

  it('en spiller kan ikke legge resultat inn i en annens økt', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 10)`, [ANNE, bjornOkt, bankOvelse]))
  })

  it('en spiller kan ikke bruke en annens private øvelse', async () => {
    const okt = (await as<{ id: string }>(db, user(ANNE), `insert into public.training_sessions (user_id, session_date, duration_minutes) values ($1, '2026-12-04', 30) returning id`, [ANNE])).rows[0].id
    await expectDenied(as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 10)`, [ANNE, okt, bjornOvelse]))
    // Men en bankøvelse går fint
    const ok = await as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 7)`, [ANNE, okt, bankOvelse])
    expect(ok.affectedRows).toBe(1)
  })

  it('besøkende kan ikke lese økter eller resultater', async () => {
    await expectDenied(as(db, anon, `select * from public.training_sessions`))
    await expectDenied(as(db, anon, `select * from public.exercise_results`))
  })
})

describe('Øvelser', () => {
  it('en spiller ser banken, egne og klubbens delte øvelser, men ikke andres private', async () => {
    const { rows } = await as<{ id: string }>(db, user(ANNE), `select id from public.exercises`)
    const ids = rows.map((r) => r.id)
    expect(ids).toContain(bankOvelse)
    expect(ids).toContain(klubbOvelse)
    expect(ids).not.toContain(bjornOvelse)
  })

  it('en spiller i en annen klubb ser ikke klubbøvelsen', async () => {
    const { rows } = await as<{ id: string }>(db, user(DAG), `select id from public.exercises`)
    expect(rows.map((r) => r.id)).not.toContain(klubbOvelse)
  })

  it('en spiller kan ikke dele en øvelse med en klubb hen ikke er med i', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.exercises (owner_id, sharing, club_id, name, measure_type) values ($1, 'klubb', $2, 'Snik', 'poeng')`, [ANNE, KLUBB2]))
  })

  it('en spiller kan ikke legge inn eller endre øvelser i banken', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.exercises (owner_id, sharing, name, measure_type) values (null, 'bank', 'Falsk', 'poeng')`))
    expect((await as(db, user(ANNE), `update public.exercises set name = 'Endret' where id = $1`, [bankOvelse])).affectedRows).toBe(0)
    expect((await as(db, user(ANNE), `delete from public.exercises where id = $1`, [bankOvelse])).affectedRows).toBe(0)
  })

  it('en spiller kan ikke endre en annens øvelse', async () => {
    expect((await as(db, user(ANNE), `update public.exercises set name = 'Endret' where id = $1`, [klubbOvelse])).affectedRows).toBe(0)
  })

  it('«Send inn» gir status innsendt, og spilleren kan ikke sette «tatt inn» selv', async () => {
    await expectDenied(as(db, user(BJORN), `update public.exercises set submission_status = 'tatt_inn' where id = $1`, [bjornOvelse]))
    await as(db, user(BJORN), `update public.exercises set submitted_at = now() where id = $1`, [bjornOvelse])
    const [e] = await asOwner<{ submission_status: string }>(db, `select submission_status from public.exercises where id = $1`, [bjornOvelse])
    expect(e.submission_status).toBe('innsendt')
  })

  it('besøkende kan ikke lese øvelser direkte', async () => {
    await expectDenied(as(db, anon, `select * from public.exercises`))
  })
})

describe('Mål og påminnelser', () => {
  it('en spiller ser ikke andres mål eller påminnelser', async () => {
    expect((await as(db, user(ANNE), `select * from public.goals`)).rows).toEqual([])
    expect((await as(db, user(ANNE), `select * from public.reminders`)).rows).toEqual([])
  })

  it('en spiller kan ikke lage mål eller påminnelser for andre', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.goals (user_id, goal_type, period_start, period_end) values ($1, 'deltakelse', '2027-01-01', '2027-12-31')`, [BJORN]))
    await expectDenied(as(db, user(ANNE), `insert into public.reminders (user_id, category, remind_before) values ($1, 'NM', 'pameldingsfrist')`, [BJORN]))
  })

  it('en spiller kan ikke endre eller slette andres mål', async () => {
    expect((await as(db, user(ANNE), `update public.goals set target_value = 1 where user_id = $1`, [BJORN])).affectedRows).toBe(0)
    expect((await as(db, user(ANNE), `delete from public.goals where user_id = $1`, [BJORN])).affectedRows).toBe(0)
  })

  it('utsendte påminnelser er stengt for alle i API-et', async () => {
    await expectDenied(as(db, user(ANNE), `select * from public.reminder_deliveries`))
    await expectDenied(as(db, anon, `select * from public.reminder_deliveries`))
  })

  it('besøkende kan ikke lese mål eller påminnelser', async () => {
    await expectDenied(as(db, anon, `select * from public.goals`))
    await expectDenied(as(db, anon, `select * from public.reminders`))
  })
})

describe('Klubber og turneringer', () => {
  it('besøkende kan lese klubber og turneringer', async () => {
    expect((await as(db, anon, `select name from public.clubs order by name`)).rows.length).toBe(2)
    expect((await as(db, anon, `select * from public.tournaments`)).rows).toEqual([])
  })

  it('bare administrator kan legge inn klubber', async () => {
    await expectDenied(as(db, user(ANNE), `insert into public.clubs (name) values ('Falsk klubb')`))
    await expectDenied(as(db, anon, `insert into public.clubs (name) values ('Falsk klubb')`))
    expect((await as(db, user(DAG), `insert into public.clubs (name) values ('Klubb 3')`)).affectedRows).toBe(1)
  })
})

describe('Offentlige visninger', () => {
  it('turneringslista viser bare verifiserte breaks, og ingen navn uten ja', async () => {
    const { rows } = await as<{ points: number; player_name: string | null; named: boolean; club_name: string }>(db, anon,
      `select points, player_name, named, club_name from public.leaderboard_tournament_breaks`)
    // Bjørns break er godkjent, men han har sagt nei til navn. Karis break venter og vises ikke.
    expect(rows).toEqual([{ points: 62, player_name: null, named: false, club_name: 'Klubb 1' }])
  })

  it('treningslista viser bare spillere som har sagt ja', async () => {
    const { rows } = await as<{ player_name: string }>(db, anon, `select distinct player_name from public.leaderboard_training_breaks`)
    expect(rows.map((r) => r.player_name)).toEqual(['Anne'])
  })

  it('timelista viser bare spillere som har sagt ja', async () => {
    const { rows } = await as<{ player_name: string; hours: string }>(db, anon, `select player_name, hours from public.leaderboard_training_hours`)
    expect(rows.map((r) => r.player_name)).toEqual(['Anne'])
  })

  it('samlet aktivitet teller alle, uten navn', async () => {
    const { rows } = await as<{ scope: string; hours: string; sessions: number; active_players: number; new_personal_records: number }>(db, anon,
      `select scope, hours, sessions, active_players, new_personal_records from public.activity_summary where scope = 'norge' and month = '2026-12-01'`)
    // Anne 60 + 30 min, Bjørn 90 min = 3 timer. Annes 52 slo hennes 30 = 1 rekord.
    // Bjørns turneringsbreak på 62 slo treningsbreaket hans på 45 etter godkjenning = 1 rekord.
    expect(rows.length).toBe(1)
    expect(Number(rows[0].hours)).toBe(3)
    expect(Number(rows[0].sessions)).toBe(3)
    expect(Number(rows[0].active_players)).toBe(2)
    expect(Number(rows[0].new_personal_records)).toBe(2)
  })

  it('ingen visning har kolonner som kan identifisere en spiller uten samtykke', async () => {
    const rows = await asOwner<{ table_name: string; column_name: string }>(db,
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' and table_name in ('leaderboard_tournament_breaks','leaderboard_training_breaks','leaderboard_training_hours','activity_summary')`)
    const forbidden = rows.filter((r) => /user_id|email|cuescore_player_id|notes|verified_by/.test(r.column_name))
    expect(forbidden).toEqual([])
  })

  it('ingen kan skrive til visningene via API-et', async () => {
    const rows = await asOwner<{ ok: boolean }>(db,
      `select bool_or(has_table_privilege(r, 'public.' || v, p)) as ok
       from unnest(array['anon','authenticated']) r,
            unnest(array['leaderboard_tournament_breaks','leaderboard_training_breaks','leaderboard_training_hours','activity_summary']) v,
            unnest(array['INSERT','UPDATE','DELETE']) p`)
    expect(rows[0].ok).toBe(false)
  })

  it('klubbtall vises bare når minst 3 spillere har vært aktive i klubben den måneden', async () => {
    const klubbrader = () => as<{ club_name: string; active_players: number; hours: string }>(db, anon,
      `select club_name, active_players, hours from public.activity_summary where scope = 'klubb' and month = '2026-12-01'`)
    // Anne og Bjørn er aktive i Klubb 1. To er for få, så klubben vises ikke.
    expect((await klubbrader()).rows).toEqual([])
    // Kari fører en økt i Klubb 1. Nå er de tre, og klubben vises.
    await as(db, user(KARI), `insert into public.training_sessions (user_id, session_date, duration_minutes, club_id) values ($1, '2026-12-07', 60, $2)`, [KARI, KLUBB1])
    const { rows } = await klubbrader()
    expect(rows.length).toBe(1)
    expect(rows[0].club_name).toBe('Klubb 1')
    expect(Number(rows[0].active_players)).toBe(3)
    expect(Number(rows[0].hours)).toBe(4)
  })
})

describe('Generelt', () => {
  it('alle tabeller i public har RLS slått på', async () => {
    const rows = await asOwner<{ relname: string }>(db,
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)
    expect(rows).toEqual([])
  })

  it('hjelpefunksjonene kan ikke brukes til å lese andres data', async () => {
    // my_club_id gir bare egen klubb, is_admin bare egen rolle
    const { rows } = await as<{ club: string; admin: boolean }>(db, user(ANNE), `select private.my_club_id() as club, private.is_admin() as admin`)
    expect(rows).toEqual([{ club: KLUBB1, admin: false }])
  })
})
