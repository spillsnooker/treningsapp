import { createClient } from '@supabase/supabase-js'

// Prosjektadressen og anon-nøkkelen er offentlige og kan stå i frontend.
// Tilgangen styres av radnivåsikkerheten i databasen, ikke av nøkkelen.
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://jxfrimjxdynlgscqbhui.supabase.co'
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!anonKey) {
  throw new Error('VITE_SUPABASE_ANON_KEY mangler. Se .env.example.')
}

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
})
