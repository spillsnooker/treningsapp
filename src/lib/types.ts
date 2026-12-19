// Typer for radene appen leser. Speiler tabellene og visningene i supabase/migrations.

export type Profile = {
  id: string
  display_name: string | null
  club_id: string | null
  years_played: number | null
  show_on_leaderboards: boolean | null
  visibility_chosen_at: string | null
  age_confirmed_at: string | null
}

export type Club = { id: string; name: string }

export type BreakKind = 'trening' | 'turnering'
export type VerificationStatus = 'ikke_aktuelt' | 'venter' | 'godkjent' | 'avvist'

export type BreakRow = {
  id: string
  points: number
  break_date: string
  kind: BreakKind
  club_id: string | null
  table_label: string | null
  verification_status: VerificationStatus
  source: 'egenrapportert' | 'cuescore'
  cuescore_match_url: string | null
}

export type MeasureType = 'treff_av_forsok' | 'poeng' | 'tid' | 'pa_rad'

export type Exercise = {
  id: string
  bank_number: number | null
  name: string
  purpose: string | null
  description: string | null
  measure_type: MeasureType
  attempts: number | null
  max_score: number | null
  target_beginner: number | null
  target_intermediate: number | null
  target_club: number | null
}

export type TrainingSession = {
  id: string
  session_date: string
  duration_minutes: number
  club_id: string | null
  exercise_results: { count: number }[]
}

export type PersonalRecords = {
  best_overall: number | null
  best_training: number | null
  best_tournament: number | null
  breaks_over_50: number
  breaks_counted: number
}

export type RecordBreak = { points: number; break_date: string; kind: BreakKind }

export type Milestone = { threshold: number; points: number; break_date: string; kind: BreakKind }

export type TrainingTotal = { period: 'uke' | 'maaned'; period_start: string; hours: number; sessions: number }

export type ExerciseBest = { exercise_id: string; best_score: number; last_score: number; attempts_logged: number }
