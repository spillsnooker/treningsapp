// Økt 2: klubber og øvelsesbank fra migrasjonen, personlige rekorder, milepæler,
// treningssummer og beste resultat per øvelse. Hver spiller skal bare se sine egne tall.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

const ANNE = '00000000-0000-0000-0000-0000000000a1'
const BJORN = '00000000-0000-0000-0000-0000000000b1'
const KARI = '00000000-0000-0000-0000-0000000000c1' // klubbkontakt

let db: PGlite
let klubb: string
let linjeOppId: string   // Line-up med 15 røde (poeng)
let svartId: string      // Svart fra merket (på rad)

const expectDenied = (p: Promise<unknown>) => expect(p).rejects.toThrow(/permission denied/i)

async function brk(who: string, points: number, date: string, kind = 'trening') {
  return (await as<{ id: string }>(db, user(who),
    `insert into public.breaks (user_id, points, break_date, kind, club_id) values ($1, $2, $3, $4, $5) returning id`,
    [who, points, date, kind, klubb])).rows[0].id
}

async function okt(who: string, date: string, minutes: number) {
  return (await as<{ id: string }>(db, user(who),
    `insert into public.training_sessions (user_id, session_date, duration_minutes, club_id) values ($1, $2, $3, $4) returning id`,
    [who, date, minutes, klubb])).rows[0].id
}

beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[ANNE, 'anne'], [BJORN, 'bjorn'], [KARI, 'kari']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  klubb = (await asOwner<{ id: string }>(db, `select id from public.clubs where name = 'Helgeland Snooker'`))[0].id
  for (const id of [ANNE, BJORN, KARI]) {
    await asOwner(db, `update public.profiles set club_id = $2 where id = $1`, [id, klubb])
  }
  await asOwner(db, `insert into public.club_contacts (club_id, user_id) values ($1, $2)`, [klubb, KARI])
  linjeOppId = (await asOwner<{ id: string }>(db, `select id from public.exercises where bank_number = 10`))[0].id
  svartId = (await asOwner<{ id: string }>(db, `select id from public.exercises where bank_number = 2`))[0].id

  // Anne: treningsbreaks 18, 34, 52 og 31, og et turneringsbreak på 72 som venter
  await brk(ANNE, 18, '2026-11-02')
  await brk(ANNE, 34, '2026-11-10')
  await brk(ANNE, 52, '2026-12-01')
  await brk(ANNE, 31, '2026-12-03')
  await brk(ANNE, 72, '2026-12-05', 'turnering')
  // Bjørn: ett stort break som Anne aldri skal se i sine tall
  await brk(BJORN, 120, '2026-12-01')

  // Anne: to økter i samme uke (mandag 7. og onsdag 9. desember) og én i november
  const okt1 = await okt(ANNE, '2026-12-07', 90)
  const okt2 = await okt(ANNE, '2026-12-09', 60)
  await okt(ANNE, '2026-11-20', 120)
  await as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 38)`, [ANNE, okt1, linjeOppId])
  await as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 52)`, [ANNE, okt1, linjeOppId])
  await as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 41)`, [ANNE, okt2, linjeOppId])
  await as(db, user(ANNE), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 6)`, [ANNE, okt2, svartId])
  // Bjørn: én økt med rekord i line-up
  const bOkt = await okt(BJORN, '2026-12-08', 240)
  await as(db, user(BJORN), `insert into public.exercise_results (user_id, session_id, exercise_id, score) values ($1, $2, $3, 147)`, [BJORN, bOkt, linjeOppId])
})

describe('Data fra migrasjonen', () => {
  it('de sju klubbene finnes og kan leses av besøkende', async () => {
    const { rows } = await as<{ name: string }>(db, anon, `select name from public.clubs order by name`)
    expect(rows.map((r) => r.name)).toEqual([
      'Helgeland Snooker', 'Ishavsbyen Biljard og Snookerklubb', 'Os Biljard og Snookerklubb',
      'Oslo Snooker', 'Sarpsborg Snookerklubb', 'Stord Snooker', 'Trondheim Snooker',
    ])
  })

  it('banken har de 12 øvelsene, og innloggede spillere ser dem', async () => {
    const { rows } = await as<{ bank_number: number; name: string; max_score: number | null }>(db, user(ANNE),
      `select bank_number, name, max_score from public.exercises where sharing = 'bank' order by bank_number`)
    expect(rows.length).toBe(12)
    expect(rows[0]).toEqual({ bank_number: 1, name: 'Køføring langs baulklinja', max_score: 10 })
    expect(rows[9]).toEqual({ bank_number: 10, name: 'Line-up med 15 røde', max_score: 147 })
  })
})

describe('Personlige rekorder', () => {
  it('teller treningsbreaks, men ikke turneringsbreaks som venter', async () => {
    const { rows } = await as(db, user(ANNE), `select best_overall, best_training, best_tournament, breaks_over_50, breaks_counted from public.my_personal_records`)
    expect(rows).toEqual([{ best_overall: 52, best_training: 52, best_tournament: null, breaks_over_50: 1, breaks_counted: 4 }])
  })

  it('rekordkortet viser det høyeste breaket med dato', async () => {
    const { rows } = await as<{ points: number; kind: string }>(db, user(ANNE), `select points, kind from public.my_record_break`)
    expect(rows).toEqual([{ points: 52, kind: 'trening' }])
  })

  it('et godkjent turneringsbreak blir ny rekord', async () => {
    const venter = (await asOwner<{ id: string }>(db, `select id from public.breaks where user_id = $1 and kind = 'turnering'`, [ANNE]))[0].id
    await as(db, user(KARI), `select public.review_break($1, true)`, [venter])
    const { rows } = await as(db, user(ANNE), `select best_overall, best_training, best_tournament, breaks_over_50 from public.my_personal_records`)
    expect(rows).toEqual([{ best_overall: 72, best_training: 52, best_tournament: 72, breaks_over_50: 2 }])
    const rek = await as<{ points: number; kind: string }>(db, user(ANNE), `select points, kind from public.my_record_break`)
    expect(rek.rows).toEqual([{ points: 72, kind: 'turnering' }])
  })

  it('en spiller ser bare sine egne rekorder', async () => {
    const { rows } = await as<{ user_id: string }>(db, user(ANNE), `select user_id from public.my_personal_records`)
    expect(rows.map((r) => r.user_id)).toEqual([ANNE])
    // Bjørns 120 finnes ikke i Annes tall
    const all = await as<{ points: number }>(db, user(ANNE), `select points from public.my_record_break`)
    expect(all.rows[0].points).not.toBe(120)
  })

  it('en spiller uten breaks får ingen rad', async () => {
    expect((await as(db, user(KARI), `select * from public.my_personal_records`)).rows).toEqual([])
  })
})

describe('Milepæler', () => {
  it('viser første break over hver grense, bare de som er nådd', async () => {
    const { rows } = await as<{ threshold: number; points: number; break_date: string | Date }>(db, user(ANNE),
      `select threshold, points, break_date::text as break_date from public.my_milestones order by threshold`)
    expect(rows).toEqual([
      { threshold: 20, points: 34, break_date: '2026-11-10' },
      { threshold: 30, points: 34, break_date: '2026-11-10' },
      { threshold: 50, points: 52, break_date: '2026-12-01' },
      { threshold: 70, points: 72, break_date: '2026-12-05' },
    ])
  })

  it('Bjørns century vises ikke hos Anne', async () => {
    const { rows } = await as<{ threshold: number }>(db, user(ANNE), `select threshold from public.my_milestones where threshold = 100`)
    expect(rows).toEqual([])
    const b = await as<{ threshold: number }>(db, user(BJORN), `select threshold from public.my_milestones order by threshold`)
    expect(b.rows.map((r) => r.threshold)).toEqual([20, 30, 50, 70, 100])
  })
})

describe('Treningssummer', () => {
  it('summerer per uke og per måned, bare egne økter', async () => {
    const { rows } = await as<{ period: string; period_start: string; hours: string; sessions: string }>(db, user(ANNE),
      `select period, period_start::text as period_start, hours::text as hours, sessions::text as sessions
       from public.my_training_totals order by period, period_start`)
    expect(rows).toEqual([
      { period: 'maaned', period_start: '2026-11-01', hours: '2.0', sessions: '1' },
      { period: 'maaned', period_start: '2026-12-01', hours: '2.5', sessions: '2' },
      { period: 'uke', period_start: '2026-11-16', hours: '2.0', sessions: '1' },
      { period: 'uke', period_start: '2026-12-07', hours: '2.5', sessions: '2' },
    ])
  })
})

describe('Beste resultat per øvelse', () => {
  it('gir beste og siste resultat, bare egne', async () => {
    const { rows } = await as<{ exercise_id: string; best_score: string; last_score: string; attempts_logged: string }>(db, user(ANNE),
      `select exercise_id, best_score::text as best_score, last_score::text as last_score, attempts_logged::text as attempts_logged
       from public.my_exercise_bests order by exercise_id`)
    const linje = rows.find((r) => r.exercise_id === linjeOppId)
    const svart = rows.find((r) => r.exercise_id === svartId)
    // Bjørns 147 skal ikke telle hos Anne
    expect(linje).toMatchObject({ best_score: '52', last_score: '41', attempts_logged: '3' })
    expect(svart).toMatchObject({ best_score: '6', last_score: '6', attempts_logged: '1' })
  })
})

describe('Tilgang til de nye visningene', () => {
  it('besøkende uten konto får ikke lese dem', async () => {
    for (const v of ['my_personal_records', 'my_record_break', 'my_milestones', 'my_training_totals', 'my_exercise_bests']) {
      await expectDenied(as(db, anon, `select * from public.${v}`))
    }
  })

  it('ingen kan skrive til dem', async () => {
    const rows = await asOwner<{ ok: boolean }>(db,
      `select bool_or(has_table_privilege('authenticated', 'public.' || v, p)) as ok
       from unnest(array['my_personal_records','my_record_break','my_milestones','my_training_totals','my_exercise_bests']) v,
            unnest(array['INSERT','UPDATE','DELETE']) p`)
    expect(rows[0].ok).toBe(false)
  })

  it('visningene kjører med spillerens egne rettigheter (security_invoker)', async () => {
    const rows = await asOwner<{ relname: string }>(db,
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'v' and c.relname like 'my\\_%'
         and not coalesce('security_invoker=true' = any(c.reloptions), false)`)
    expect(rows).toEqual([])
  })
})
