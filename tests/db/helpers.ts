// Hjelpere for tester av tilgangsreglene.
// Databasen kjører i minnet med PGlite (ekte Postgres kompilert til WebAssembly).
// Alle migrasjonene i supabase/migrations kjøres i rekkefølge, akkurat som i Supabase.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(readFileSync(join(import.meta.dirname, 'supabase-stub.sql'), 'utf8'))
  const dir = join(root, 'supabase', 'migrations')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await db.exec(readFileSync(join(dir, file), 'utf8'))
    } catch (err) {
      throw new Error(`Migrasjonen ${file} feilet: ${(err as Error).message}`)
    }
  }
  return db
}

export type Who = { role: 'anon' } | { role: 'authenticated'; id: string }
export const anon: Who = { role: 'anon' }
export const user = (id: string): Who => ({ role: 'authenticated', id })

/**
 * Kjører én spørring som en bestemt rolle, slik API-et gjør med en innlogget spiller.
 * Lykkes spørringen, lagres endringen. Feiler den, rulles alt tilbake og feilen kastes.
 */
export async function as<T = Record<string, unknown>>(
  db: PGlite,
  who: Who,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; affectedRows: number }> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${who.role}`)
    const claims = who.role === 'anon' ? { role: 'anon' } : { role: 'authenticated', sub: who.id }
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    const res = await tx.query<T>(sql, params)
    return { rows: res.rows, affectedRows: res.affectedRows ?? 0 }
  })
}

/** Kjører som databaseeier (som en migrasjon eller planlagt jobb). Brukes til å legge inn testdata. */
export async function asOwner<T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows
}
