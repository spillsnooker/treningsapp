-- Økt 1: datamodellen for treningsappen.
-- Tabell- og kolonnenavn er på engelsk (vanlig praksis, enklere å overta for en annen utvikler).
-- Forklaringene står på norsk i kommentarene. Verdier som vises i appen oversettes i frontend.
-- Tilgangsregler (RLS) og grants ligger i neste migrasjon.

-- ---------------------------------------------------------------------------
-- Klubber
-- ---------------------------------------------------------------------------
create table public.clubs (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique check (length(name) between 2 and 120),
  city          text,
  cuescore_id   bigint unique,
  created_at    timestamptz not null default now()
);
comment on table public.clubs is 'Snookerklubbene. Navnene er offentlige.';

-- ---------------------------------------------------------------------------
-- Profiler: én rad per bruker i auth.users
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  display_name          text check (length(display_name) between 1 and 80),
  club_id               uuid references public.clubs (id) on delete set null,
  years_played          smallint check (years_played between 0 and 90),
  avatar_path           text,
  cuescore_player_id    bigint unique,
  -- Synlighet: null = ikke valgt ennå. Skjermen ved opprettelse kan ikke hoppes over,
  -- og ingenting er forhåndsvalgt (GDPR art. 25). Null behandles som «nei».
  show_on_leaderboards  boolean,
  visibility_chosen_at  timestamptz,
  goals_public          boolean not null default false,
  newsletter            boolean not null default true,
  age_confirmed_at      timestamptz,  -- spilleren har bekreftet at hen er 13 år eller eldre
  last_active_at        timestamptz not null default now(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.profiles is 'Spillerprofil. Bare eieren ser egen rad. Navn vises offentlig bare når show_on_leaderboards = true.';
comment on column public.profiles.show_on_leaderboards is 'Aktivt valg ved opprettelse. null = ikke valgt, behandles som nei.';

-- ---------------------------------------------------------------------------
-- Roller som ikke hører til en klubb: administrator og fagansvarlig øvelser.
-- Kan bare endres med service role (SQL-editor i Supabase), aldri fra appen.
-- ---------------------------------------------------------------------------
create table public.app_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('admin', 'fagansvarlig')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
comment on table public.app_roles is 'Administrator og fagansvarlig øvelser. Settes av eieren, ikke fra appen.';

-- Klubbkontakter: én eller to per klubb, utnevnt av administrator.
create table public.club_contacts (
  club_id    uuid not null references public.clubs (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
comment on table public.club_contacts is 'Klubbkontakter. Godkjenner turneringsbreaks som ikke kommer fra CueScore.';

-- ---------------------------------------------------------------------------
-- Turneringer (NBF-kalenderen fra CueScore). Offentlige.
-- ---------------------------------------------------------------------------
create table public.tournaments (
  id                     uuid primary key default gen_random_uuid(),
  cuescore_id            bigint unique,
  name                   text not null,
  category               text not null default 'annet'
                           check (category in ('NC', 'RT', 'NM', 'Masters', 'klubb', 'annet')),
  region                 text,
  venue                  text,
  club_id                uuid references public.clubs (id) on delete set null,
  starts_at              timestamptz,
  ends_at                timestamptz,
  registration_deadline  timestamptz,
  cuescore_url           text,
  breaks_fetched_at      timestamptz,  -- satt når den planlagte jobben har hentet breakene
  created_at             timestamptz not null default now()
);
comment on table public.tournaments is 'Turneringer. Fylles av planlagt jobb fra CueScore. Offentlig lesbar.';

-- ---------------------------------------------------------------------------
-- Breaks
-- ---------------------------------------------------------------------------
create table public.breaks (
  id                     uuid primary key default gen_random_uuid(),
  -- user_id er null for breaks hentet fra CueScore for spillere uten konto (oppstart 2026).
  user_id                uuid references auth.users (id) on delete cascade,
  cuescore_player_id     bigint,
  points                 smallint not null check (points between 1 and 155), -- 155 = maks med fri ball
  break_date             date not null check (break_date <= current_date + 1),
  kind                   text not null check (kind in ('trening', 'turnering')),
  club_id                uuid references public.clubs (id) on delete set null,
  table_label            text check (length(table_label) <= 40),
  tournament_id          uuid references public.tournaments (id) on delete set null,
  -- Hvor breaket kommer fra, og om det er verifisert.
  source                 text not null default 'egenrapportert'
                           check (source in ('egenrapportert', 'cuescore')),
  verification_status    text not null default 'ikke_aktuelt'
                           check (verification_status in ('ikke_aktuelt', 'venter', 'godkjent', 'avvist')),
  cuescore_match_url     text check (length(cuescore_match_url) <= 300),
  cuescore_match_id      bigint,
  cuescore_break_index   smallint,  -- plass i lista highBreaksA/B for kampen, så to like breaks ikke slås sammen
  verified_by            uuid references auth.users (id) on delete set null,
  verified_at            timestamptz,
  created_at             timestamptz not null default now(),
  constraint breaks_owner_or_cuescore check (user_id is not null or cuescore_player_id is not null),
  -- Treningsbreaks verifiseres aldri. Turneringsbreaks har alltid en status.
  constraint breaks_status_by_kind check (
    (kind = 'trening'   and verification_status = 'ikke_aktuelt' and source = 'egenrapportert')
 or (kind = 'turnering' and verification_status <> 'ikke_aktuelt')
  )
);
-- Samme CueScore-break hentes ikke to ganger.
create unique index breaks_cuescore_unique on public.breaks (cuescore_match_id, cuescore_player_id, cuescore_break_index)
  where source = 'cuescore';
create index breaks_user_idx on public.breaks (user_id, break_date desc);
create index breaks_board_idx on public.breaks (kind, verification_status, points desc);
create index breaks_club_idx on public.breaks (club_id);
comment on table public.breaks is 'Breaks. Treningsbreaks er egenrapporterte. Turneringsbreaks vises offentlig bare når verification_status = godkjent.';

-- ---------------------------------------------------------------------------
-- Treningsøkter. Bare spilleren selv ser detaljene.
-- ---------------------------------------------------------------------------
create table public.training_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  session_date      date not null check (session_date <= current_date + 1),
  duration_minutes  smallint not null check (duration_minutes between 1 and 720),
  club_id           uuid references public.clubs (id) on delete set null,
  notes             text check (length(notes) <= 2000),
  created_at        timestamptz not null default now()
);
create index training_sessions_user_idx on public.training_sessions (user_id, session_date desc);
comment on table public.training_sessions is 'Treningsøkter. Private. Bare summer uten navn vises offentlig.';

-- ---------------------------------------------------------------------------
-- Øvelser: standardbanken (owner_id null) og spillernes egne.
-- ---------------------------------------------------------------------------
create table public.exercises (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid references auth.users (id) on delete cascade,
  sharing               text not null default 'privat' check (sharing in ('privat', 'klubb', 'bank')),
  club_id               uuid references public.clubs (id) on delete set null,
  bank_number           smallint unique,  -- 1–12 i startbanken
  name                  text not null check (length(name) between 2 and 100),
  purpose               text check (length(purpose) <= 300),
  description           text check (length(description) <= 4000),
  measure_type          text not null check (measure_type in ('treff_av_forsok', 'poeng', 'tid', 'pa_rad')),
  attempts              smallint check (attempts between 1 and 500),
  max_score             smallint check (max_score >= 0),
  target_beginner       numeric,
  target_intermediate   numeric,
  target_club           numeric,
  own_target            numeric,
  setup                 jsonb,  -- kuleplassering, tegnet på bordet sett ovenfra
  setup_image_path      text,   -- bilde i Storage, krympet før lagring
  -- «Send inn» som forslag til banken
  submitted_at          timestamptz,
  submission_credit     boolean not null default false,  -- navnet som kilde, hvis spilleren vil
  submission_status     text check (submission_status in ('innsendt', 'tatt_inn', 'ikke_tatt_inn')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint exercises_bank_has_no_owner check ((sharing = 'bank') = (owner_id is null)),
  constraint exercises_club_needs_club check (sharing <> 'klubb' or club_id is not null)
);
create index exercises_owner_idx on public.exercises (owner_id);
comment on table public.exercises is 'Øvelser. Banken er lesbar for alle innloggede. Egne øvelser er private eller delt med egen klubb.';

-- Resultat per øvelse i en økt.
create table public.exercise_results (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  session_id        uuid not null references public.training_sessions (id) on delete cascade,
  exercise_id       uuid not null references public.exercises (id) on delete cascade,
  score             numeric not null check (score >= 0),
  attempts          smallint check (attempts between 1 and 500),
  duration_seconds  integer check (duration_seconds >= 0),
  created_at        timestamptz not null default now()
);
create index exercise_results_user_idx on public.exercise_results (user_id, exercise_id);
create index exercise_results_session_idx on public.exercise_results (session_id);
comment on table public.exercise_results is 'Resultat per øvelse. Privat.';

-- ---------------------------------------------------------------------------
-- Egne mål
-- ---------------------------------------------------------------------------
create table public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  goal_type      text not null check (goal_type in ('resultat', 'deltakelse')),
  metric         text check (metric in ('hoyeste_break', 'antall_break_over_30', 'timer_per_uke', 'antall_turneringer')),
  target_value   numeric check (target_value >= 0),
  tournament_id  uuid references public.tournaments (id) on delete set null,
  description    text check (length(description) <= 300),
  period_start   date not null,
  period_end     date not null,
  achieved_at    timestamptz,
  created_at     timestamptz not null default now(),
  constraint goals_period check (period_end >= period_start),
  constraint goals_result_has_metric check (goal_type <> 'resultat' or (metric is not null and target_value is not null))
);
create index goals_user_idx on public.goals (user_id);
comment on table public.goals is 'Egne mål. Private. Vises bare hvis spilleren har slått på goals_public.';

-- ---------------------------------------------------------------------------
-- Påminnelser om turneringer
-- ---------------------------------------------------------------------------
create table public.reminders (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  tournament_id  uuid references public.tournaments (id) on delete cascade,
  region         text,  -- påminnelse om alle turneringer i en region
  category       text check (category in ('NC', 'RT', 'NM', 'Masters')),
  remind_before  text not null check (remind_before in ('pameldingsfrist', 'turneringsstart')),
  days_before    smallint not null default 3 check (days_before between 0 and 60),
  channel        text not null default 'epost' check (channel in ('epost', 'varsel')),
  created_at     timestamptz not null default now(),
  constraint reminders_target check (tournament_id is not null or region is not null or category is not null)
);
create index reminders_user_idx on public.reminders (user_id);

-- Hvilke påminnelser som er sendt, så de ikke sendes to ganger. Skrives bare av planlagt jobb.
create table public.reminder_deliveries (
  reminder_id    uuid not null references public.reminders (id) on delete cascade,
  tournament_id  uuid not null references public.tournaments (id) on delete cascade,
  sent_at        timestamptz not null default now(),
  primary key (reminder_id, tournament_id)
);
comment on table public.reminders is 'Påminnelser. Private.';

-- ---------------------------------------------------------------------------
-- updated_at holdes oppdatert automatisk
-- ---------------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at  before update on public.profiles  for each row execute function public.set_updated_at();
create trigger exercises_updated_at before update on public.exercises for each row execute function public.set_updated_at();

-- Ny bruker i auth.users gir en tom profil. Synligheten står som null (ikke valgt).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
