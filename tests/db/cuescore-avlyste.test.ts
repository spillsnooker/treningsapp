// Turneringer som ikke er ferdige 30 dager etter start (avlyste), spørres ikke etter igjen.
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asOwner, createTestDb } from './helpers'

let db: PGlite

async function nesteOppgave() {
  await asOwner(db, `update private.cuescore_state set last_call_at = now() - interval '61 seconds'`)
  return db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    return (await tx.query<{ t: { kind: string; id?: number } }>(`select public.cuescore_next_task() as t`)).rows[0].t
  })
}

beforeAll(async () => {
  db = await createTestDb()
  await nesteOppgave() // legger inn inneværende sesong
  await asOwner(db, `update private.cuescore_seasons set fetched_at = now(), last_error = null`)
  await asOwner(db, `insert into public.tournaments (cuescore_id, name, status, starts_at, details_fetched_at) values
    (801, 'RT1 Snooker Vest AVLYST', 'Upcoming', now() - interval '40 days', now() - interval '50 days'),
    (802, 'NC3 Åpen', 'Playing', now() - interval '10 days', now() - interval '20 days')`)
})

describe('avlyste turneringer', () => {
  it('hopper over en turnering som ikke er ferdig 30 dager etter start', async () => {
    expect(await nesteOppgave()).toEqual({ kind: 'tournament', id: 802 })
  })

  it('blir ledig når ingen andre gjenstår', async () => {
    await asOwner(db, `update public.tournaments set checked_at = now() where cuescore_id = 802`)
    expect((await nesteOppgave()).kind).toBe('idle')
  })

  it('henter fortsatt en ferdig turnering selv om den startet for lenge siden', async () => {
    await asOwner(db, `update public.tournaments set status = 'Finished' where cuescore_id = 801`)
    expect(await nesteOppgave()).toEqual({ kind: 'tournament', id: 801 })
  })
})
