// Felles data for innlogget spiller: bruker, profil og klubbliste.
import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'
import type { Club, Profile } from './types'

export type AppData = {
  user: User
  profile: Profile
  clubs: Club[]
  reloadProfile: () => Promise<void>
  /** Fagansvarlig øvelser (eller administrator): ser innsendte forslag. */
  isFagansvarlig: boolean
  /** Klubbene spilleren er klubbkontakt for. */
  contactFor: string[]
}

export const AppContext = createContext<AppData | null>(null)

export function useApp(): AppData {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp brukt utenfor AppContext')
  return ctx
}

export function clubName(clubs: Club[], id: string | null | undefined): string {
  if (!id) return 'Ingen klubb'
  return clubs.find((c) => c.id === id)?.name ?? 'Ukjent klubb'
}

/** Profilen er ferdig når navn, alder og synlighetsvalget er på plass. Klubb er valgfritt. */
export function profileComplete(p: Profile): boolean {
  return !!p.display_name && !!p.age_confirmed_at && p.show_on_leaderboards !== null && !!p.visibility_chosen_at
}
