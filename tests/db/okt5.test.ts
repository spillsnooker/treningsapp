// Økt 5: henting fra CueScore og kobling av konto til CueScore-ID.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { anon, as, asOwner, createTestDb, user } from './helpers'

const KARI = '00000000-0000-0000-0000-0000000005a1'  // har konto, heter Kari Nord i CueScore
const PER = '00000000-0000-0000-0000-0000000005b1'   // prøver å ta Karis ID

let db: PGlite

/** Kjører som service role, slik Edge Function gjør. */
async function asService<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    return (await tx.query<T>(sql, params)).rows
  })
}

const spiller = (id: number, name: string, klubb = 'Oslo Snooker', org = 5001) => ({
  playerId: id, name, represents: { organizationId: org, name: klubb },
})

const turnering = (over: Record<string, unknown> = {}) => ({
  tournamentId: 900001,
  name: 'NC2 Snooker Åpen',
  discipline: 'Snooker',
  status: 'Finished',
  starttime: '2026-10-10T08:00:00Z',
  stoptime: '2026-10-11T18:00:00Z',
  deadline: '2026-10-08T20:00:00Z',
  url: 'https://cuescore.com/tournament/NC2/900001',
  matches: [
    { matchId: 1, url: 'https://cuescore.com/match/?matchId=1', starttime: '2026-10-10T09:00:00Z',
      playerA: spiller(111, 'Kari Nord'), playerB: spiller(222, 'Ukjent Spiller', 'Bergen Snookerklubb', 5002),
      highBreaksA: '52,38,52', highBreaksB: '' },
    { matchId: 2, url: 'https://cuescore.com/match/?matchId=2', starttime: '2026-10-11T09:00:00Z',
      playerA: spiller(222, 'Ukjent Spiller', 'Bergen Snookerklubb', 5002), playerB: spiller(111, 'Kari Nord'),
      highBreaksA: '87', highBreaksB: 'x, 30' },
  ],
  ...over,
})

const importer = (t: unknown) =>
  asService<{ r: Record<string, unknown> }>(`select public.cuescore_import_tournament($1::jsonb) as r`, [JSON.stringify(t)])

beforeAll(async () => {
  db = await createTestDb()
  for (const [id, e] of [[KARI, 'kari'], [PER, 'per']]) {
    await asOwner(db, `insert into auth.users (id, email) values ($1, $2)`, [id, `${e}@test.no`])
  }
  await asOwner(db, `update public.profiles set display_name = 'Kari  nord', show_on_leaderboards = true where id = $1`, [KARI])
  await asOwner(db, `update public.profiles set display_name = 'Per', show_on_leaderboards = true where id = $1`, [PER])
})

describe('henting fra CueScore', () => {
  it('bare service role kan kalle hentefunksjonene', async () => {
    await expect(as(db, anon, `select public.cuescore_next_task()`)).rejects.toThrow()
    await expect(as(db, user(KARI), `select public.cuescore_import_tournament('{}'::jsonb)`)).rejects.toThrow()
    await expect(as(db, user(KARI), `select * from private.cuescore_players`)).rejects.toThrow()
  })

  it('gir aldri to kall på under 60 sekunder', async () => {
    const [a] = await asService<{ t: { kind: string } }>(`select public.cuescore_next_task() as t`)
    const [b] = await asService<{ t: { kind: string } }>(`select public.cuescore_next_task() as t`)
    expect(a.t.kind).toBe('calendar')
    expect(b.t.kind).toBe('wait')
  })

  it('kalenderen legger inn nye turneringer, og turneringen hentes etterpå', async () => {
    await asService(`select public.cuescore_import_calendar(2025, array[]::bigint[])`)
    await asService(`select public.cuescore_import_calendar(2026, array[900001, 900002]::bigint[])`)
    await asOwner(db, `update private.cuescore_state set last_call_at = now() - interval '61 seconds'`)
    const [t] = await asService<{ t: { kind: string; id: number } }>(`select public.cuescore_next_task() as t`)
    expect(t.t).toEqual({ kind: 'tournament', id: 900001 })
  })

  it('legger inn breakene som verifisert, med to like breaks i samme kamp som to', async () => {
    const [{ r }] = await importer(turnering())
    expect(r.breaks).toBe(5) // 52, 38, 52 for Kari, 87 for ukjent, 30 for Kari («x» hoppes over)
    const rows = await asOwner<{ points: number; source: string; verification_status: string; user_id: string | null }>(db,
      `select points, source, verification_status, user_id from public.breaks where cuescore_player_id = 111 order by points`)
    expect(rows.map((r) => r.points)).toEqual([30, 38, 52, 52])
    expect(rows.every((r) => r.source === 'cuescore' && r.verification_status === 'godkjent' && r.user_id === null)).toBe(true)
  })

  it('henter ikke samme turnering to ganger', async () => {
    const [{ r }] = await importer(turnering())
    expect(r.breaks).toBe(0)
    const [{ n }] = await asOwner<{ n: number }>(db, `select count(*)::int as n from public.breaks where source = 'cuescore'`)
    expect(n).toBe(5)
  })

  it('hopper over pool og turneringer før 2026, og lagrer ingen breaks fra dem', async () => {
    const [{ r: pool }] = await importer(turnering({ tournamentId: 900002, discipline: '8-Ball' }))
    const [{ r: gammel }] = await importer(turnering({ tournamentId: 900003, starttime: '2025-11-01T08:00:00Z' }))
    expect(pool.relevant).toBe(false)
    expect(gammel.relevant).toBe(false)
    const [{ n }] = await asOwner<{ n: number }>(db, `select count(*)::int as n from public.tournaments where skipped`)
    expect(n).toBe(2)
  })

  it('anonyme CueScore-spillere står uten navn, med klubben fra CueScore', async () => {
    const { rows } = await as<{ named: boolean; player_name: string | null; club_name: string; points: number }>(db, anon,
      `select named, player_name, club_name, points from public.leaderboard_tournament_best where period = '2026/27' order by points desc`)
    expect(rows).toEqual([
      { named: false, player_name: null, club_name: 'Bergen Snookerklubb', points: 87 },
      { named: false, player_name: null, club_name: 'Oslo Snooker', points: 52 },
    ])
  })

  it('klubben i lista vår får CueScore-ID når navnet er det samme', async () => {
    const [k] = await asOwner<{ cuescore_id: string }>(db, `select cuescore_id from public.clubs where name = 'Oslo Snooker'`)
    expect(Number(k.cuescore_id)).toBe(5001)
  })
})

describe('kobling til CueScore-ID', () => {
  it('spilleren kan ikke lenger skrive CueScore-ID rett i profilen', async () => {
    await expect(as(db, user(PER), `update public.profiles set cuescore_player_id = 111 where id = $1`, [PER])).rejects.toThrow()
  })

  it('avvises når navnet ikke stemmer', async () => {
    await expect(as(db, user(PER), `select public.link_cuescore_player(111)`)).rejects.toThrow(/Kari Nord/)
  })

  it('avvises for en ID som ikke er sett i CueScore', async () => {
    await expect(as(db, user(KARI), `select public.link_cuescore_player(999)`)).rejects.toThrow(/Fant ikke/)
  })

  it('godtas når navnet stemmer, og breakene blir spillerens', async () => {
    const { rows } = await as<{ n: number }>(db, user(KARI), `select public.link_cuescore_player(111) as n`)
    expect(rows[0].n).toBe(4)
    const { rows: mine } = await as<{ player_id: string; cuescore_name: string; breaks: number }>(db, user(KARI),
      `select * from public.my_cuescore_link()`)
    expect(mine[0].cuescore_name).toBe('Kari Nord')
    expect(mine[0].breaks).toBe(4)
    const { rows: liste } = await as<{ player_name: string | null; points: number }>(db, anon,
      `select player_name, points from public.leaderboard_tournament_best where period = '2026/27' order by points desc`)
    expect(liste).toEqual([{ player_name: null, points: 87 }, { player_name: 'Kari  nord', points: 52 }])
  })

  it('en annen konto får ikke ta en ID som er koblet', async () => {
    await asOwner(db, `update public.profiles set display_name = 'Kari Nord' where id = $1`, [PER])
    await expect(as(db, user(PER), `select public.link_cuescore_player(111)`)).rejects.toThrow(/annen konto/)
  })

  it('nye breaks fra CueScore går rett til den koblede spilleren', async () => {
    await importer(turnering({ tournamentId: 900004, matches: [
      { matchId: 3, url: 'https://cuescore.com/match/?matchId=3', starttime: '2026-11-01T09:00:00Z',
        playerA: spiller(111, 'Kari Nord'), playerB: spiller(222, 'Ukjent Spiller'), highBreaksA: '61', highBreaksB: '' }] }))
    const [b] = await asOwner<{ user_id: string }>(db, `select user_id from public.breaks where cuescore_match_id = 3`)
    expect(b.user_id).toBe(KARI)
  })

  it('spilleren kan ikke endre et CueScore-break, men kan slette det', async () => {
    await expect(as(db, user(KARI), `update public.breaks set points = 147 where cuescore_match_id = 3`)).rejects.toThrow()
    const res = await as(db, user(KARI), `delete from public.breaks where cuescore_match_id = 3`)
    expect(res.affectedRows).toBe(1)
  })

  it('bytter spilleren til et annet navn, fjernes koblingen', async () => {
    await as(db, user(KARI), `update public.profiles set display_name = 'Kari N.' where id = $1`, [KARI])
    const [p] = await asOwner<{ cuescore_player_id: string | null }>(db, `select cuescore_player_id from public.profiles where id = $1`, [KARI])
    expect(p.cuescore_player_id).toBeNull()
    const [{ n }] = await asOwner<{ n: number }>(db, `select count(*)::int as n from public.breaks where user_id = $1`, [KARI])
    expect(n).toBe(0)
  })

  it('administrator-funksjonen avviser vanlige spillere', async () => {
    await expect(as(db, user(PER), `select public.admin_unlink_cuescore($1)`, [KARI])).rejects.toThrow(/administrator/)
  })
})
