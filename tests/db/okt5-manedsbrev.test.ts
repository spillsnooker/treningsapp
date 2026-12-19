// Økt 5: innholdet i månedsbrevet (database) og selve brevet (HTML og tekst).
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'
import { lagManedsbrev, type Felles, type Personlig } from '../../supabase/functions/_shared/manedsbrev'

const LISE = '00000000-0000-0000-0000-0000000007a1' // ja til navn
const TOR = '00000000-0000-0000-0000-0000000007b1'  // nei til navn

let db: PGlite

const asService = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    return (await tx.query<T>(sql, params)).rows
  })

beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[LISE, 'lise'], [TOR, 'tor']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  await asOwner(db, `update public.profiles set display_name = 'Lise', show_on_leaderboards = true where id = $1`, [LISE])
  await asOwner(db, `update public.profiles set display_name = 'Tor', show_on_leaderboards = false where id = $1`, [TOR])
  const ins = (u: string, p: number, d: string) =>
    as(db, user(u), `insert into public.breaks (user_id, points, break_date, kind) values ($1, $2, $3, 'trening')`, [u, p, d])
  await ins(LISE, 28, '2026-10-05')
  await ins(LISE, 34, '2026-11-03')
  await ins(LISE, 52, '2026-11-20')
  await ins(TOR, 90, '2026-11-10')
  await as(db, user(LISE), `insert into public.training_sessions (user_id, session_date, duration_minutes) values ($1, '2026-11-03', 90), ($1, '2026-11-20', 60)`, [LISE])
})

describe('innholdet i månedsbrevet', () => {
  it('felles del viser bare navn for spillere som har sagt ja', async () => {
    const [{ f }] = await asService<{ f: Felles }>(`select public.newsletter_general('2026-11-15') as f`)
    expect(f.maaned).toBe('2026-11-01')
    expect(f.trening).toEqual([{ poeng: 52, navn: 'Lise', klubb: null }])
    expect(f.timer).toEqual([{ timer: 2.5, navn: 'Lise', klubb: null }])
    expect(JSON.stringify(f)).not.toContain('Tor')
  })

  it('personlig del: timer, beste break, ny rekord og milepæler', async () => {
    const rows = await asService<{ user_id: string; email: string; personal: Personlig }>(
      `select user_id, email, personal from public.newsletter_recipients('2026-11-01') order by email`)
    const lise = rows.find((r) => r.user_id === LISE)!
    expect(lise.personal).toEqual({ timer: 2.5, okter: 2, beste: 52, ny_rekord: true, forrige_rekord: 28, milepaeler: [30, 50] })
  })

  it('første break noensinne er ikke «ny rekord», men gir milepæler', async () => {
    const rows = await asService<{ user_id: string; personal: Personlig }>(`select user_id, personal from public.newsletter_recipients('2026-11-01')`)
    const tor = rows.find((r) => r.user_id === TOR)!
    expect(tor.personal.ny_rekord).toBe(false)
    expect(tor.personal.milepaeler).toEqual([20, 30, 50, 70])
  })

  it('den som har meldt seg av, får ikke brevet', async () => {
    const [{ newsletter_token }] = await asOwner<{ newsletter_token: string }>(db, `select newsletter_token from public.profiles where id = $1`, [TOR])
    const { rows } = await as<{ ok: boolean }>(db, anon, `select public.unsubscribe_newsletter($1) as ok`, [newsletter_token])
    expect(rows[0].ok).toBe(true)
    const mottakere = await asService<{ user_id: string }>(`select user_id from public.newsletter_recipients('2026-11-01')`)
    expect(mottakere.map((r) => r.user_id)).toEqual([LISE])
  })

  it('feil nøkkel melder ingen av', async () => {
    const { rows } = await as<{ ok: boolean }>(db, anon, `select public.unsubscribe_newsletter(gen_random_uuid()) as ok`)
    expect(rows[0].ok).toBe(false)
  })

  it('mottakerlista og e-postadressene er stengt for spillere og anonyme', async () => {
    await expect(as(db, anon, `select * from public.newsletter_recipients('2026-11-01')`)).rejects.toThrow()
    await expect(as(db, user(LISE), `select * from public.newsletter_recipients('2026-11-01')`)).rejects.toThrow()
    await expect(as(db, user(LISE), `select public.newsletter_general('2026-11-01')`)).rejects.toThrow()
    await expect(as(db, user(LISE), `select public.newsletter_preview('2026-11-01')`)).rejects.toThrow(/administrator/)
  })
})

describe('selve brevet', () => {
  const felles: Felles = {
    maaned: '2026-11-01',
    norge: { timer: 120.5, okter: 80, aktive: 25, rekorder: 6 },
    turnering: [{ poeng: 87, navn: null, klubb: 'Bergen Snookerklubb', turnering: 'NC2' }],
    trening: [{ poeng: 52, navn: 'Lise <b>', klubb: null }],
    timer: [{ timer: 2.5, navn: 'Lise <b>', klubb: null }],
  }
  const personlig: Personlig = { timer: 2.5, okter: 2, beste: 52, ny_rekord: true, forrige_rekord: 28, milepaeler: [30, 50] }

  it('har emne, personlige tall og avmeldingslenke', () => {
    const b = lagManedsbrev(felles, personlig, 'Lise', 'https://spillsnooker.no/avmelding.html?t=abc')
    expect(b.emne).toBe('November 2026 i snooker: din måned i tall')
    expect(b.tekst).toContain('Du trente 2,5 timer fordelt på 2 økter.')
    expect(b.tekst).toContain('Det er ny personlig rekord. Forrige rekord var 28.')
    expect(b.tekst).toContain('Du nådde ditt første break på 50 eller mer.')
    expect(b.tekst).toContain('87: Spiller i Bergen Snookerklubb (NC2)')
    expect(b.html).toContain('href="https://spillsnooker.no/avmelding.html?t=abc"')
  })

  it('navn settes inn som tekst, aldri som HTML', () => {
    const b = lagManedsbrev(felles, personlig, 'Lise', 'https://x')
    expect(b.html).not.toContain('Lise <b>')
    expect(b.html).toContain('Lise &lt;b&gt;')
  })

  it('en måned uten aktivitet gir en kort setning', () => {
    const b = lagManedsbrev({ ...felles, norge: null }, { timer: 0, okter: 0, beste: null, ny_rekord: false, forrige_rekord: null, milepaeler: [] }, 'Ola', 'https://x')
    expect(b.tekst).toContain('Du logget ingen trening eller breaks i november.')
    expect(b.tekst).not.toContain('Norge i')
  })
})
