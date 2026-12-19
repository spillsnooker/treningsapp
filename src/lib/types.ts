// Typer for radene appen leser. Speiler tabellene og visningene i supabase/migrations.

export type Profile = {
  id: string
  display_name: string | null
  club_id: string | null
  years_played: number | null
  show_on_leaderboards: boolean | null
  visibility_chosen_at: string | null
  age_confirmed_at: string | null
  newsletter?: boolean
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
  break_date_precision: DatePrecision
}

export type DatePrecision = 'dag' | 'aar'

export type MeasureType = 'treff_av_forsok' | 'poeng' | 'tid' | 'pa_rad'

export type BallColour = 'white' | 'red' | 'yellow' | 'green' | 'brown' | 'blue' | 'pink' | 'black'
export type Ball = { c: BallColour; x: number; y: number }
export type Setup = { balls: Ball[]; forelopig?: boolean }

export type Sharing = 'privat' | 'klubb' | 'bank'
export type SubmissionStatus = 'innsendt' | 'tatt_inn' | 'ikke_tatt_inn'

export type Exercise = {
  id: string
  owner_id: string | null
  sharing: Sharing
  club_id: string | null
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
  own_target: number | null
  setup: Setup | null
  setup_image_path: string | null
  submitted_at: string | null
  submission_status: SubmissionStatus | null
  submission_credit: boolean
  credit_name: string | null
  club_removed_at: string | null
}

export const EXERCISE_COLUMNS =
  'id, owner_id, sharing, club_id, bank_number, name, purpose, description, measure_type, attempts, max_score, ' +
  'target_beginner, target_intermediate, target_club, own_target, setup, setup_image_path, submitted_at, ' +
  'submission_status, submission_credit, credit_name, club_removed_at'

export type Submission = {
  id: string
  name: string
  purpose: string | null
  description: string | null
  measure_type: MeasureType
  attempts: number | null
  max_score: number | null
  own_target: number | null
  setup: Setup | null
  setup_image_path: string | null
  submitted_at: string
  submission_status: SubmissionStatus
  submission_credit: boolean
  submitter_name: string | null
  bank_exercise_id: string | null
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

export type RecordBreak = { points: number; break_date: string; kind: BreakKind; break_date_precision: DatePrecision }

export type Milestone = { threshold: number; points: number; break_date: string; kind: BreakKind; break_date_precision: DatePrecision }

export type TrainingTotal = { period: 'uke' | 'maaned'; period_start: string; hours: number; sessions: number }

export type ExerciseBest = { exercise_id: string; best_score: number; last_score: number; attempts_logged: number }
