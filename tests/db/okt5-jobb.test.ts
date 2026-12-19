// Økt 5: den planlagte jobben som henter fra CueScore, med falske svar fra pg_net.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, asOwner, createTestDb, user } from './helpers'

let db: PGlite

const tick = async () => (await asOwner<{ t: string }>(db, `select private.cuescore_tick() as t`))[0].t
const tidGaar = () => asOwner(db, `update private.cuescore_state set last_call_at = now() - interval '61 seconds'`)
const sisteKall = async () =>
  (await asOwner<{ id: number; url: string }>(db, `select id, url from net.http_request_queue order by id desc limit 1`))[0]
const svar = (id: number, status: number, body: unknown) =>
  asOwner(db, `insert into net._http_response (id, status_code, content) values ($1, $2, $3)`,
    [id, status, typeof body === 'string' ? body : JSON.stringify(body)])

beforeAll(async () => {
  db = await createTestDb()
})

describe('planlagt henting', () => {
  it('starter med kalenderen for sesongene, og venter 60 sekunder mellom kallene', async () => {
    expect(await tick()).toMatch(/organization\/\?id=1000714&season=2025$/)
    expect(await tick()).toBe('venter på svar')
    const k = await sisteKall()
    await svar(k.id, 200, [])
    expect(await tick()).toBe('wait') // svaret er behandlet, men det har ikke gått 60 sekunder
  })

  it('en feil fra CueScore lagres, og jobben går videre', async () => {
    await tidGaar()
    expect(await tick()).toMatch(/season=2026$/)
    await svar((await sisteKall()).id, 503, 'Service Unavailable')
    await tidGaar()
    expect(await tick()).toBe('CueScore svarte 503')
    const [s] = await asOwner<{ last_error: string }>(db, `select last_error from private.cuescore_seasons where season = 2026`)
    expect(s.last_error).toMatch(/503/)
  })

  it('kalender og turnering hentes etter tur, og breakene lagres', async () => {
    await asOwner(db, `update private.cuescore_seasons set fetched_at = null, last_error = null where season = 2026`)
    await asOwner(db, `update private.cuescore_state set pending_request = null`)
    await tidGaar()
    expect(await tick()).toMatch(/season=2026$/)
    await svar((await sisteKall()).id, 200, [700001])
    await tidGaar()
    expect(await tick()).toMatch(/tournament\/\?id=700001$/)
    await svar((await sisteKall()).id, 200, {
      tournamentId: 700001, name: 'NC1 Snooker Åpen', discipline: 'Snooker', status: 'Finished',
      starttime: '2026-08-29T08:00:00Z', url: 'https://cuescore.com/tournament/x/700001',
      matches: [{ matchId: 10, url: 'https://cuescore.com/match/?matchId=10', starttime: '2026-08-29T09:00:00Z',
        playerA: { playerId: 1, name: 'A' }, playerB: { playerId: 2, name: 'B' }, highBreaksA: '69,25', highBreaksB: '' }],
    })
    await tidGaar()
    await tick()
    const [t] = await asOwner<{ category: string; breaks_fetched_at: string | null }>(db,
      `select category, breaks_fetched_at from public.tournaments where cuescore_id = 700001`)
    expect(t.category).toBe('NC')
    expect(t.breaks_fetched_at).not.toBeNull()
    const [{ n }] = await asOwner<{ n: number }>(db, `select count(*)::int as n from public.breaks where source = 'cuescore'`)
    expect(n).toBe(2)
  })

  it('bryteren stopper all henting', async () => {
    await asOwner(db, `update private.cuescore_state set enabled = false`)
    await tidGaar()
    expect(await tick()).toBe('av')
    await asOwner(db, `update private.cuescore_state set enabled = true`)
  })

  it('statusoversikten er bare for administrator', async () => {
    await asOwner(db, `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000006a1', 'x@test.no')`)
    await expect(as(db, user('00000000-0000-0000-0000-0000000006a1'), `select public.cuescore_status()`)).rejects.toThrow(/administrator/)
  })
})
