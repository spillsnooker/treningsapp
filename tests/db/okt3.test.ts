// Økt 3: tegninger i banken, egne øvelser, «Send inn», gjennomgang hos fagansvarlig,
// klubbkontakt som fjerner en øvelse fra klubben, klubbytte og bilder i lagringen.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

const ANNE = '00000000-0000-0000-0000-0000000000a1'  // spiller i klubb 1
const BJORN = '00000000-0000-0000-0000-0000000000b1' // spiller i klubb 1
const KARI = '00000000-0000-0000-0000-0000000000c1'  // klubbkontakt i klubb 1
const ROGER = '00000000-0000-0000-0000-0000000000f1' // fagansvarlig
const OLA = '00000000-0000-0000-0000-0000000000e1'   // klubbkontakt i klubb 2

let db: PGlite
let klubb1: string
let klubb2: string

const expectDenied = (p: Promise<unknown>) => expect(p).rejects.toThrow(/permission denied|row-level security|Bare /i)
const oppstilling = JSON.stringify({ balls: [{ c: 'blue', x: 0.5, y: 0.5 }, { c: 'white', x: 0.17, y: 0.44 }] })

async function nyOvelse(who: string, fields: Record<string, unknown> = {}) {
  const f = { sharing: 'privat', club_id: null, name: 'Blå fra baulk', measure_type: 'treff_av_forsok', attempts: 10, own_target: 7, setup: oppstilling, ...fields }
  const cols = ['owner_id', ...Object.keys(f)]
  const vals = [who, ...Object.values(f)]
  const sql = `insert into public.exercises (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`
  return (await as<{ id: string }>(db, user(who), sql, vals)).rows[0].id
}

const synlige = async (who: string) =>
  (await as<{ id: string }>(db, user(who), `select id from public.exercises`)).rows.map((r) => r.id)

beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[ANNE, 'anne'], [BJORN, 'bjorn'], [KARI, 'kari'], [ROGER, 'roger'], [OLA, 'ola']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  klubb1 = (await asOwner<{ id: string }>(db, `select id from public.clubs where name = 'Oslo Snooker'`))[0].id
  klubb2 = (await asOwner<{ id: string }>(db, `select id from public.clubs where name = 'Stord Snooker'`))[0].id
  for (const id of [ANNE, BJORN, KARI]) await asOwner(db, `update public.profiles set club_id = $2 where id = $1`, [id, klubb1])
  await asOwner(db, `update public.profiles set club_id = $2 where id = $1`, [OLA, klubb2])
  await asOwner(db, `update public.profiles set display_name = 'Anne Andersen' where id = $1`, [ANNE])
  await asOwner(db, `insert into public.club_contacts (club_id, user_id) values ($1, $2), ($3, $4)`, [klubb1, KARI, klubb2, OLA])
  await asOwner(db, `insert into public.app_roles (user_id, role) values ($1, 'fagansvarlig')`, [ROGER])
})

describe('Tegninger i banken', () => {
  it('alle 12 bankøvelsene har en oppstilling', async () => {
    const { rows } = await as<{ bank_number: number; reds: number; total: number; forelopig: boolean | null }>(db, user(ANNE),
      `select bank_number,
              (select count(*)::int from jsonb_array_elements(setup -> 'balls') b where b ->> 'c' = 'red') as reds,
              jsonb_array_length(setup -> 'balls') as total,
              (setup ->> 'forelopig')::boolean as forelopig
       from public.exercises where sharing = 'bank' order by bank_number`)
    expect(rows).toHaveLength(12)
    const per = Object.fromEntries(rows.map((r) => [r.bank_number, r]))
    expect(per[6]).toMatchObject({ reds: 0, total: 7 })
    expect(per[8].reds).toBe(6)
    expect(per[9].reds).toBe(10)
    for (const n of [10, 11, 12]) expect(per[n].reds).toBe(15)
    for (const n of [10, 11, 12]) expect(per[n].forelopig).toBeNull()
    expect(per[11].total).toBe(15 + 6 + 1)
    expect(per[12].total).toBe(15 + 6 + 1)
  })

  it('alle kulene ligger på bordet', async () => {
    const rows = await asOwner<{ n: number }>(db,
      `select count(*)::int as n from public.exercises, jsonb_array_elements(setup -> 'balls') b
       where sharing = 'bank' and not ((b ->> 'x')::numeric between 0 and 1 and (b ->> 'y')::numeric between 0 and 1)`)
    expect(rows[0].n).toBe(0)
  })
})

describe('Egne øvelser', () => {
  it('spilleren lager en privat øvelse med tegning, og bare eieren ser den', async () => {
    const id = await nyOvelse(ANNE)
    expect(await synlige(ANNE)).toContain(id)
    expect(await synlige(BJORN)).not.toContain(id)
    expect(await synlige(KARI)).not.toContain(id)
  })

  it('en oppstilling som ikke er en liste kuler blir avvist', async () => {
    await expect(nyOvelse(ANNE, { setup: JSON.stringify({ tekst: 'hei' }) })).rejects.toThrow(/exercises_setup_shape/)
  })

  it('bildet må ligge i spillerens egen mappe', async () => {
    const annesBilde = `${ANNE}/11111111-1111-1111-1111-111111111111.jpg`
    await expect(nyOvelse(BJORN, { setup_image_path: annesBilde })).rejects.toThrow(/egen mappe/)
    const id = await nyOvelse(ANNE, { setup_image_path: annesBilde })
    expect(id).toBeTruthy()
  })

  it('en øvelse delt med klubben ses av klubben, ikke av andre klubber', async () => {
    const id = await nyOvelse(ANNE, { sharing: 'klubb', club_id: klubb1, name: 'Klubbøvelse' })
    expect(await synlige(BJORN)).toContain(id)
    expect(await synlige(OLA)).not.toContain(id)
  })
})

describe('Send inn og gjennomgang', () => {
  let forslag: string
  let avslag: string

  beforeAll(async () => {
    forslag = await nyOvelse(ANNE, { name: 'Forslaget', submitted_at: new Date().toISOString(), submission_credit: true })
    avslag = await nyOvelse(BJORN, { name: 'Avslaget', submitted_at: new Date().toISOString() })
  })

  it('innsendt får status «innsendt», og spilleren kan ikke endre status selv', async () => {
    const [e] = await asOwner<{ submission_status: string }>(db, `select submission_status from public.exercises where id = $1`, [forslag])
    expect(e.submission_status).toBe('innsendt')
    await expectDenied(as(db, user(ANNE), `update public.exercises set submission_status = 'tatt_inn' where id = $1`, [forslag]))
  })

  it('andre spillere ser ikke forslaget', async () => {
    expect(await synlige(BJORN)).not.toContain(forslag)
  })

  it('bare fagansvarlig får lista over forslag, med navnet til den som sendte inn', async () => {
    await expectDenied(as(db, user(ANNE), `select * from public.list_submissions()`))
    await expectDenied(as(db, user(KARI), `select * from public.list_submissions()`))
    await expectDenied(as(db, anon, `select * from public.list_submissions()`))
    const { rows } = await as<{ id: string; submitter_name: string | null; submission_status: string }>(db, user(ROGER),
      `select id, submitter_name, submission_status from public.list_submissions()`)
    expect(rows.find((r) => r.id === forslag)).toMatchObject({ submitter_name: 'Anne Andersen', submission_status: 'innsendt' })
  })

  it('fagansvarlig ser forslaget, men ikke andre private øvelser', async () => {
    const ser = await synlige(ROGER)
    expect(ser).toContain(forslag)
    const privat = await nyOvelse(ANNE, { name: 'Privat igjen' })
    expect(ser).not.toContain(privat)
  })

  it('bare fagansvarlig kan ta inn eller avslå', async () => {
    await expectDenied(as(db, user(ANNE), `select public.review_submission($1, true)`, [forslag]))
    await expectDenied(as(db, user(KARI), `select public.review_submission($1, false)`, [forslag]))
  })

  it('tatt inn: kopi i banken med mål og kilde, spillerens øvelse er uendret og fortsatt hennes', async () => {
    const { rows } = await as<{ review_submission: string }>(db, user(ROGER),
      `select public.review_submission($1, true, 3, 6, 8)`, [forslag])
    const bankId = rows[0].review_submission
    const [b] = await asOwner<Record<string, unknown>>(db,
      `select sharing, owner_id, bank_number, name, credit_name, source_exercise_id, target_beginner::int, target_intermediate::int, target_club::int,
              (setup ->> 'forelopig')::boolean as forelopig from public.exercises where id = $1`, [bankId])
    expect(b).toMatchObject({ sharing: 'bank', owner_id: null, bank_number: 13, name: 'Forslaget', credit_name: 'Anne Andersen',
      source_exercise_id: forslag, target_beginner: 3, target_intermediate: 6, target_club: 8, forelopig: true })
    const [o] = await asOwner<Record<string, unknown>>(db, `select owner_id, sharing, submission_status from public.exercises where id = $1`, [forslag])
    expect(o).toMatchObject({ owner_id: ANNE, sharing: 'privat', submission_status: 'tatt_inn' })
    // Alle innloggede ser den nye bankøvelsen
    expect(await synlige(BJORN)).toContain(bankId)
  })

  it('et forslag kan bare gås gjennom én gang', async () => {
    await expect(as(db, user(ROGER), `select public.review_submission($1, false)`, [forslag])).rejects.toThrow(/allerede/)
  })

  it('avslått: ingen kopi i banken, uten navn som kilde når spilleren ikke ville', async () => {
    await as(db, user(ROGER), `select public.review_submission($1, false)`, [avslag])
    const [o] = await asOwner<{ submission_status: string }>(db, `select submission_status from public.exercises where id = $1`, [avslag])
    expect(o.submission_status).toBe('ikke_tatt_inn')
    const kopi = await asOwner(db, `select id from public.exercises where source_exercise_id = $1`, [avslag])
    expect(kopi).toEqual([])
  })
})

describe('Klubbkontakt fjerner en øvelse fra klubben', () => {
  let klubbOvelse: string

  beforeAll(async () => {
    klubbOvelse = await nyOvelse(BJORN, { sharing: 'klubb', club_id: klubb1, name: 'Upassende' })
  })

  it('en vanlig spiller og en kontakt i en annen klubb kan ikke fjerne den', async () => {
    await expectDenied(as(db, user(ANNE), `select public.remove_club_exercise($1)`, [klubbOvelse]))
    await expect(as(db, user(OLA), `select public.remove_club_exercise($1)`, [klubbOvelse])).rejects.toThrow()
    expect(await synlige(ANNE)).toContain(klubbOvelse)
  })

  it('klubbkontakten fjerner den: klubben ser den ikke lenger, eieren beholder den', async () => {
    await as(db, user(KARI), `select public.remove_club_exercise($1)`, [klubbOvelse])
    expect(await synlige(ANNE)).not.toContain(klubbOvelse)
    expect(await synlige(BJORN)).toContain(klubbOvelse)
  })

  it('eieren kan ikke dele den med klubben igjen', async () => {
    await expectDenied(as(db, user(BJORN),
      `update public.exercises set sharing = 'klubb', club_id = $2 where id = $1`, [klubbOvelse, klubb1]))
  })
})

describe('Klubbytte', () => {
  it('øvelser delt med den gamle klubben blir private', async () => {
    const id = await nyOvelse(KARI, { sharing: 'klubb', club_id: klubb1, name: 'Karis klubbøvelse' })
    expect(await synlige(ANNE)).toContain(id)
    await as(db, user(KARI), `update public.profiles set club_id = $2 where id = $1`, [KARI, klubb2])
    expect(await synlige(ANNE)).not.toContain(id)
    expect(await synlige(KARI)).toContain(id)
    const [e] = await asOwner<{ sharing: string; club_id: string | null }>(db, `select sharing, club_id from public.exercises where id = $1`, [id])
    expect(e).toEqual({ sharing: 'privat', club_id: null })
  })
})

describe('Bilder i lagringen', () => {
  const sti = (who: string, n: string) => `${who}/${n.repeat(8)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(12)}.jpg`

  it('spilleren laster opp i egen mappe, men ikke i andres', async () => {
    await as(db, user(BJORN), `insert into storage.objects (bucket_id, name) values ('ovelsesbilder', $1)`, [sti(BJORN, 'a')])
    await expectDenied(as(db, user(BJORN), `insert into storage.objects (bucket_id, name) values ('ovelsesbilder', $1)`, [sti(ANNE, 'b')]))
  })

  it('andre ser ikke bildet før øvelsen er delt med dem', async () => {
    const bilde = sti(BJORN, 'c')
    await as(db, user(BJORN), `insert into storage.objects (bucket_id, name) values ('ovelsesbilder', $1)`, [bilde])
    const id = await nyOvelse(BJORN, { setup_image_path: bilde, name: 'Med bilde' })
    const les = async (who: string) => (await as(db, user(who), `select name from storage.objects where name = $1`, [bilde])).rows
    expect(await les(BJORN)).toHaveLength(1)
    expect(await les(ANNE)).toHaveLength(0)
    await as(db, user(BJORN), `update public.exercises set sharing = 'klubb', club_id = $2 where id = $1`, [id, klubb1])
    expect(await les(ANNE)).toHaveLength(1)
    expect(await les(OLA)).toHaveLength(0)
  })

  it('ingen kan slette andres bilder', async () => {
    const res = await as(db, user(ANNE), `delete from storage.objects where name = $1`, [sti(BJORN, 'a')])
    expect(res.affectedRows).toBe(0)
  })

  it('besøkende uten konto får ikke lese bilder', async () => {
    await expectDenied(as(db, anon, `select * from storage.objects`))
  })
})
