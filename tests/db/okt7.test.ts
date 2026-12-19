// Økt 7: eksport, sletting og sletting av kontoer som ikke er brukt på 24 måneder.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

const EVA = '00000000-0000-0000-0000-0000000009a1'
const ODD = '00000000-0000-0000-0000-0000000009b1'
const GML = '00000000-0000-0000-0000-0000000009c1' // inaktiv

let db: PGlite

const asService = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    return (await tx.query<T>(sql, params)).rows
  })

beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[EVA, 'eva'], [ODD, 'odd'], [GML, 'gammel']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  await asOwner(db, `update public.profiles set display_name = 'Eva Vik' where id = $1`, [EVA])
  await asOwner(db, `update public.profiles set display_name = 'Odd' where id = $1`, [ODD])
  await as(db, user(EVA), `insert into public.breaks (user_id, points, break_date, kind) values ($1, 44, '2026-11-01', 'trening')`, [EVA])
  await as(db, user(EVA), `insert into public.training_sessions (user_id, session_date, duration_minutes, notes) values ($1, '2026-11-01', 60, 'Langpott')`, [EVA])
  await as(db, user(ODD), `insert into public.breaks (user_id, points, break_date, kind) values ($1, 70, '2026-11-01', 'trening')`, [ODD])
  // Eva har et CueScore-break koblet til seg
  await asService(`select public.cuescore_import_tournament($1::jsonb)`, [JSON.stringify({
    tournamentId: 910001, name: 'NC3 Snooker', discipline: 'Snooker', status: 'Finished', starttime: '2026-11-07T08:00:00Z',
    matches: [{ matchId: 91, url: 'https://cuescore.com/match/?matchId=91', starttime: '2026-11-07T09:00:00Z',
      playerA: { playerId: 555, name: 'Eva Vik' }, playerB: { playerId: 556, name: 'Per' }, highBreaksA: '58', highBreaksB: '' }],
  })])
  await as(db, user(EVA), `select public.link_cuescore_player(555)`)
})

describe('eksport', () => {
  it('gir spillerens egne data, ikke andres', async () => {
    const { rows } = await as<{ d: Record<string, unknown> }>(db, user(EVA), `select public.export_my_data() as d`)
    const d = rows[0].d as { konto: { e_post: string }; breaks: { points: number }[]; treningsokter: { notes: string }[]; cuescore: { navn_i_cuescore: string }; profil: Record<string, unknown> }
    expect(d.konto.e_post).toBe('eva@test.no')
    expect(d.breaks.map((b) => b.points).sort()).toEqual([44, 58])
    expect(d.treningsokter[0].notes).toBe('Langpott')
    expect(d.cuescore.navn_i_cuescore).toBe('Eva Vik')
    expect(d.profil).not.toHaveProperty('newsletter_token')
    expect(JSON.stringify(d)).not.toContain('odd@test.no')
  })

  it('besøkende får ingenting', async () => {
    await expect(as(db, anon, `select public.export_my_data()`)).rejects.toThrow()
  })
})

describe('sletting', () => {
  it('sletter alt om spilleren, men CueScore-breaket blir stående uten navn', async () => {
    await as(db, user(EVA), `select public.delete_my_account()`)
    const [{ n }] = await asOwner<{ n: number }>(db, `select
      (select count(*) from auth.users where id = $1) + (select count(*) from public.profiles where id = $1)
      + (select count(*) from public.breaks where user_id = $1) + (select count(*) from public.training_sessions where user_id = $1) as n`, [EVA])
    expect(Number(n)).toBe(0)
    const [cs] = await asOwner<{ user_id: string | null; points: number }>(db, `select user_id, points from public.breaks where cuescore_player_id = 555`)
    expect(cs).toEqual({ user_id: null, points: 58 })
  })

  it('andres data er urørt', async () => {
    const [{ n }] = await asOwner<{ n: number }>(db, `select count(*)::int as n from public.breaks where user_id = $1`, [ODD])
    expect(n).toBe(1)
  })
})

describe('kontoer uten bruk i 24 måneder', () => {
  it('slettes ikke uten varsel, og ikke før 30 dager etter varselet', async () => {
    await asOwner(db, `update public.profiles set last_active_at = now() - interval '25 months' where id = $1`, [GML])
    const varsle = await asService<{ email: string }>(`select email from public.inactive_accounts_to_warn()`)
    expect(varsle.map((r) => r.email)).toEqual(['gammel@test.no'])
    expect((await asOwner<{ n: number }>(db, `select private.delete_inactive_accounts() as n`))[0].n).toBe(0)
    await asService(`select public.mark_inactivity_warned($1)`, [GML])
    expect((await asOwner<{ n: number }>(db, `select private.delete_inactive_accounts() as n`))[0].n).toBe(0)
    await asOwner(db, `update public.profiles set inactivity_warned_at = now() - interval '31 days' where id = $1`, [GML])
    expect((await asOwner<{ n: number }>(db, `select private.delete_inactive_accounts() as n`))[0].n).toBe(1)
  })

  it('bruk av appen holder kontoen aktiv og nullstiller varselet', async () => {
    await asOwner(db, `update public.profiles set last_active_at = now() - interval '25 months', inactivity_warned_at = now() - interval '40 days' where id = $1`, [ODD])
    await as(db, user(ODD), `select public.touch_last_active()`)
    expect((await asOwner<{ n: number }>(db, `select private.delete_inactive_accounts() as n`))[0].n).toBe(0)
    const [p] = await asOwner<{ w: string | null }>(db, `select inactivity_warned_at as w from public.profiles where id = $1`, [ODD])
    expect(p.w).toBeNull()
  })

  it('varsellista er stengt for spillere', async () => {
    await expect(as(db, user(ODD), `select * from public.inactive_accounts_to_warn()`)).rejects.toThrow()
    await expect(as(db, user(ODD), `select private.delete_inactive_accounts()`)).rejects.toThrow()
  })
})
