-- Økt 6: egne mål og påminnelser om turneringer.
--
-- Mål (kravspesifikasjonen punkt 8):
--   * Resultatmål: høyeste break, antall break på 30 eller mer, timer trening per uke.
--   * Deltakelsesmål: en bestemt turnering, eller et antall turneringer (eventuelt av én type, f.eks. RT).
--   * Framdriften regnes ut i databasen (my_goal_progress). Deltakelse krysses av automatisk når spilleren
--     har spilt en kamp i turneringen i CueScore. Det krever kobling til CueScore-ID (økt 5).
--   * Målene er private. goals_public finnes, men det finnes ennå ingen side der andre ser dem.
--
-- Påminnelser (punkt 9):
--   * Kalender med NBFs snookerturneringer fra CueScore (NC, RT, NM, Masters), med påmeldingsfrist.
--   * Spilleren velger en turnering, en type (f.eks. alle NC) eller en region (RT Vest osv.), og når:
--     før påmeldingsfristen eller før turneringsstart.
--   * En turnering som er et deltakelsesmål, får påminnelse automatisk (3 dager før fristen).
--   * due_reminders() sier hva som skal sendes nå. Utsending på e-post kommer ved lansering, sammen med
--     månedsbrevet (Rogers beslutning 19.12.2026). Til da vises påminnelsene på Hjem i appen.

-- ---------------------------------------------------------------------------
-- Deltakere i hentede turneringer. Inneholder spillere uten konto, så den er aldri lesbar via API-et.
-- ---------------------------------------------------------------------------
create table private.tournament_participants (
  tournament_id      uuid not null references public.tournaments (id) on delete cascade,
  cuescore_player_id bigint not null,
  primary key (tournament_id, cuescore_player_id)
);
alter table private.tournament_participants enable row level security;
revoke all on private.tournament_participants from public, anon, authenticated;

create or replace function public.cuescore_import_tournament(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cs_id    bigint := (p ->> 'tournamentId')::bigint;
  v_name     text   := left(coalesce(nullif(btrim(p ->> 'name'), ''), '(uten navn)'), 200);
  v_disc     text   := p ->> 'discipline';
  v_status   text   := p ->> 'status';
  v_start    timestamptz := nullif(p ->> 'starttime', '')::timestamptz;
  v_snooker  boolean := coalesce(v_disc, '') ilike '%snooker%';
  v_relevant boolean;
  v_t        public.tournaments;
  m          jsonb;
  side       text;
  v_player   jsonb;
  v_pid      bigint;
  v_org      bigint;
  v_orgname  text;
  v_list     text;
  v_val      text;
  v_idx      int;
  v_points   int;
  v_date     date;
  v_user     uuid;
  v_club     uuid;
  v_n        int := 0;
  v_rows     int;
begin
  if v_cs_id is null then
    raise exception 'Svaret fra CueScore mangler tournamentId';
  end if;
  v_relevant := v_snooker and v_start >= timestamptz '2026-01-01 00:00 Europe/Oslo';

  insert into public.tournaments (cuescore_id, name) values (v_cs_id, v_name)
  on conflict (cuescore_id) do nothing;

  update public.tournaments set
    name                  = v_name,
    discipline            = left(v_disc, 60),
    status                = left(v_status, 40),
    category              = case
                              when v_name ~* '^\s*NC'      then 'NC'
                              when v_name ~* '^\s*RT'      then 'RT'
                              when v_name ~* '^\s*NM\M'    then 'NM'
                              when v_name ~* 'masters'     then 'Masters'
                              else 'annet' end,
    region                = case when v_name ~* '^\s*RT\d*\s+\S' then initcap(substring(v_name from '(?i)^\s*RT\d*\s+([[:alpha:]]+)')) end,
    starts_at             = v_start,
    ends_at               = nullif(p ->> 'stoptime', '')::timestamptz,
    registration_deadline = nullif(p ->> 'deadline', '')::timestamptz,
    cuescore_url          = left(p ->> 'url', 300),
    details_fetched_at    = coalesce(details_fetched_at, now()),
    checked_at            = now(),
    skipped               = not v_relevant,
    fetch_error           = null
  where cuescore_id = v_cs_id
  returning * into v_t;

  if not v_relevant or v_status is distinct from 'Finished' or v_t.breaks_fetched_at is not null then
    return jsonb_build_object('tournament', v_cs_id, 'relevant', v_relevant, 'status', v_status, 'breaks', 0);
  end if;

  for m in select * from jsonb_array_elements(coalesce(p -> 'matches', '[]'::jsonb)) loop
    foreach side in array array['A', 'B'] loop
      v_player := m -> ('player' || side);
      v_pid := nullif(v_player ->> 'playerId', '')::bigint;
      v_list := btrim(coalesce(m ->> ('highBreaks' || side), ''));
      continue when v_pid is null;

      -- Deltakelse: alle som har spilt en kamp (ikke «Walk Over»). Brukes til deltakelsesmål.
      if lower(coalesce(v_player ->> 'name', '')) <> 'walk over' then
        insert into private.tournament_participants (tournament_id, cuescore_player_id)
        values (v_t.id, v_pid) on conflict do nothing;
      end if;

      v_org := nullif(v_player -> 'represents' ->> 'organizationId', '')::bigint;
      v_orgname := left(v_player -> 'represents' ->> 'name', 120);

      insert into private.cuescore_players (player_id, name, club_cuescore_id, club_name)
      values (v_pid, left(coalesce(v_player ->> 'name', ''), 120), v_org, v_orgname)
      on conflict (player_id) do update
        set name = excluded.name, club_cuescore_id = excluded.club_cuescore_id,
            club_name = excluded.club_name, updated_at = now();
      continue when v_list = '';

      -- Klubblista vår får CueScore-ID automatisk når navnet er det samme
      if v_org is not null then
        update public.clubs set cuescore_id = v_org
        where cuescore_id is null
          and private.norm_name(name) = private.norm_name(v_orgname)
          and not exists (select 1 from public.clubs c2 where c2.cuescore_id = v_org);
      end if;
      select id into v_club from public.clubs where cuescore_id = v_org;
      select id into v_user from public.profiles where cuescore_player_id = v_pid;

      v_date := coalesce(nullif(m ->> 'starttime', '')::timestamptz, v_start) at time zone 'Europe/Oslo';
      v_idx := 0;
      foreach v_val in array string_to_array(v_list, ',') loop
        v_idx := v_idx + 1;
        v_val := btrim(v_val);
        continue when v_val !~ '^\d{1,3}$';
        v_points := v_val::int;
        continue when v_points < 1 or v_points > 155;
        insert into public.breaks (user_id, cuescore_player_id, points, break_date, kind, club_id,
                                   cuescore_club_name, tournament_id, source, verification_status,
                                   cuescore_match_url, cuescore_match_id, cuescore_break_index, verified_at)
        values (v_user, v_pid, v_points, v_date, 'turnering', v_club,
                v_orgname, v_t.id, 'cuescore', 'godkjent',
                left(m ->> 'url', 300), nullif(m ->> 'matchId', '')::bigint, v_idx, now())
        on conflict (cuescore_match_id, cuescore_player_id, cuescore_break_index) where source = 'cuescore'
        do nothing;
        get diagnostics v_rows = row_count;
        v_n := v_n + v_rows;
      end loop;
      v_user := null; v_club := null;
    end loop;
  end loop;

  update public.tournaments set breaks_fetched_at = now() where id = v_t.id;
  return jsonb_build_object('tournament', v_cs_id, 'relevant', true, 'status', v_status, 'breaks', v_n);
end $$;

create or replace function public.cuescore_next_task() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_last   timestamptz;
  v_season int;
  v_now_season int := case when extract(month from now()) >= 8 then extract(year from now())::int
                           else extract(year from now())::int - 1 end;
  v_id     bigint;
begin
  select last_call_at into v_last from private.cuescore_state where id = 1 for update;
  if v_last is not null and v_last > now() - interval '60 seconds' then
    return jsonb_build_object('kind', 'wait');
  end if;

  -- Ny sesong legges til automatisk
  insert into private.cuescore_seasons (season) values (v_now_season) on conflict do nothing;

  -- Kalender: sesonger som aldri er hentet, og inneværende sesong én gang i døgnet
  select season into v_season from private.cuescore_seasons
  where fetched_at is null
     or (season = v_now_season and fetched_at < now() - interval '1 day')
     or (last_error is not null and fetched_at < now() - interval '1 hour')
  order by fetched_at nulls first, season
  limit 1;
  if found then
    update private.cuescore_state set last_call_at = now() where id = 1;
    return jsonb_build_object('kind', 'calendar', 'season', v_season);
  end if;

  -- Turnering: først de som aldri er hentet, så snookerturneringer som har startet og ikke er ferdig
  -- hentet (sjekkes på nytt hver sjette time). Ferdig hentede og overhoppede hentes aldri igjen.
  select cuescore_id into v_id from public.tournaments
  where cuescore_id is not null
    and not skipped
    and breaks_fetched_at is null
    and (details_fetched_at is null
         or (starts_at <= now() and (checked_at is null or checked_at < now() - interval '6 hours'))
         or (starts_at > now() and starts_at < now() + interval '45 days' and (checked_at is null or checked_at < now() - interval '1 day')))
  order by details_fetched_at nulls first, starts_at
  limit 1;
  if found then
    update private.cuescore_state set last_call_at = now() where id = 1;
    return jsonb_build_object('kind', 'tournament', 'id', v_id);
  end if;

  return jsonb_build_object('kind', 'idle');
end $$;

-- Turneringer som alt er hentet, hentes én gang til så deltakerne og regionen kommer med.
-- Breakene legges ikke inn to ganger (unik indeks).
update public.tournaments set breaks_fetched_at = null, checked_at = null where breaks_fetched_at is not null;

-- ---------------------------------------------------------------------------
-- Mål: type turnering for «antall turneringer», og ny metrikk for break på 30 eller mer.
-- ---------------------------------------------------------------------------
alter table public.goals
  add column category text check (category in ('NC', 'RT', 'NM', 'Masters'));
comment on column public.goals.category is 'For antall_turneringer: bare turneringer av denne typen. Null = alle.';
grant insert (category), update (category) on public.goals to authenticated;

alter table public.goals add constraint goals_participation_target check (
  goal_type <> 'deltakelse'
  or tournament_id is not null
  or coalesce(metric = 'antall_turneringer' and target_value >= 1, false)
);

-- Framdrift for spillerens egne mål. Bare egne rader (security_invoker + RLS på goals og breaks).
-- Deltakelse leses gjennom en funksjon, fordi deltakerlista er privat.
create function private.my_participations() returns table (tournament_id uuid)
language sql stable security definer set search_path = '' as $$
  select tp.tournament_id
  from private.tournament_participants tp
  join public.profiles p on p.cuescore_player_id = tp.cuescore_player_id
  where p.id = auth.uid()
$$;
revoke all on function private.my_participations() from public, anon;
grant execute on function private.my_participations() to authenticated;
grant usage on schema private to authenticated;

create view public.my_goal_progress with (security_invoker = true) as
select
  g.id, g.goal_type, g.metric, g.target_value, g.category, g.tournament_id, g.description,
  g.period_start, g.period_end, g.created_at,
  t.name as tournament_name, t.starts_at as tournament_starts_at,
  case
    when g.metric = 'hoyeste_break' then (
      select max(b.points) from public.breaks b
      where b.user_id = g.user_id and (b.kind = 'trening' or b.verification_status = 'godkjent')
        and b.break_date_precision = 'dag' and b.break_date between g.period_start and g.period_end)
    when g.metric = 'antall_break_over_30' then (
      select count(*) from public.breaks b
      where b.user_id = g.user_id and b.points >= 30 and (b.kind = 'trening' or b.verification_status = 'godkjent')
        and b.break_date_precision = 'dag' and b.break_date between g.period_start and g.period_end)
    when g.metric = 'timer_per_uke' then (
      select round(coalesce(sum(s.duration_minutes), 0) / 60.0
                   / greatest(1, (least(current_date, g.period_end) - g.period_start + 1) / 7.0), 1)
      from public.training_sessions s
      where s.user_id = g.user_id and s.session_date between g.period_start and least(current_date, g.period_end))
    when g.metric = 'antall_turneringer' then (
      select count(*) from private.my_participations() mp
      join public.tournaments t2 on t2.id = mp.tournament_id
      where t2.starts_at::date between g.period_start and g.period_end
        and (g.category is null or t2.category = g.category))
    when g.tournament_id is not null then (
      select count(*) from private.my_participations() mp where mp.tournament_id = g.tournament_id)
  end::numeric as current_value,
  coalesce(g.target_value, 1) as goal_value,
  (current_date > g.period_end) as period_over
from public.goals g
left join public.tournaments t on t.id = g.tournament_id
where g.user_id = (select auth.uid());

grant select on public.my_goal_progress to authenticated;

-- ---------------------------------------------------------------------------
-- Påminnelser
-- ---------------------------------------------------------------------------
-- Kommende NBF-turneringer i snooker, til kalenderen og påminnelsene. Offentlig, som tournaments.
create view public.upcoming_tournaments with (security_invoker = true) as
select id, name, category, region, starts_at, ends_at, registration_deadline, cuescore_url
from public.tournaments
where not skipped and details_fetched_at is not null
  and category in ('NC', 'RT', 'NM', 'Masters')
  and coalesce(ends_at, starts_at) >= now() - interval '1 day';
grant select on public.upcoming_tournaments to anon, authenticated;

alter table public.reminders add constraint reminders_region_known check (region is null or length(region) between 2 and 40);

-- Utsendte påminnelser registreres per spiller, turnering og tidspunkt.
alter table public.reminder_deliveries drop constraint reminder_deliveries_pkey;
alter table public.reminder_deliveries alter column reminder_id drop not null;
alter table public.reminder_deliveries
  add column user_id uuid references auth.users (id) on delete cascade,
  add column remind_before text check (remind_before in ('pameldingsfrist', 'turneringsstart'));
delete from public.reminder_deliveries;
alter table public.reminder_deliveries alter column user_id set not null, alter column remind_before set not null;
alter table public.reminder_deliveries add primary key (user_id, tournament_id, remind_before);

-- Påminnelsene som skal sendes nå, for alle spillere. Bare for utsendingen (service role).
-- Én rad per spiller, turnering og tidspunkt (frist/start), også om flere valg treffer samme turnering.
create function public.due_reminders(p_now timestamptz default now())
returns table (user_id uuid, email text, display_name text, tournament_id uuid, tournament_name text,
               remind_before text, at timestamptz, cuescore_url text, reminder_id uuid)
language sql stable security definer set search_path = '' as $$
  with valg as (
    select r.id as reminder_id, r.user_id, t.id as tournament_id, r.remind_before, r.days_before
    from public.reminders r
    join public.upcoming_tournaments t
      on t.id = r.tournament_id
      or (r.tournament_id is null and (r.category is null or t.category = r.category)
                                  and (r.region   is null or t.region = r.region))
    union all
    -- Deltakelsesmål på en bestemt turnering: påminnelse 3 dager før fristen
    select null, g.user_id, g.tournament_id, 'pameldingsfrist', 3
    from public.goals g where g.goal_type = 'deltakelse' and g.tournament_id is not null
  ),
  tid as (
    select v.*, t.name, t.cuescore_url,
           case v.remind_before when 'pameldingsfrist' then t.registration_deadline else t.starts_at end as at
    from valg v join public.tournaments t on t.id = v.tournament_id
  )
  select distinct on (tid.user_id, tid.tournament_id, tid.remind_before)
         tid.user_id, u.email::text, p.display_name, tid.tournament_id, tid.name, tid.remind_before, tid.at,
         tid.cuescore_url, tid.reminder_id
  from tid
  join auth.users u on u.id = tid.user_id
  join public.profiles p on p.id = tid.user_id
  where tid.at is not null
    and tid.at > p_now
    and tid.at <= p_now + make_interval(days => tid.days_before)
    and not exists (select 1 from public.reminder_deliveries d
                    where d.user_id = tid.user_id and d.tournament_id = tid.tournament_id
                      and d.remind_before = tid.remind_before)
  order by tid.user_id, tid.tournament_id, tid.remind_before, tid.days_before desc
$$;


create function public.mark_reminder_sent(p_user uuid, p_tournament uuid, p_before text) returns void
language sql security definer set search_path = '' as $$
  insert into public.reminder_deliveries (user_id, tournament_id, remind_before)
  values (p_user, p_tournament, p_before) on conflict do nothing;
$$;

revoke all on function public.due_reminders(timestamptz), public.mark_reminder_sent(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.due_reminders(timestamptz), public.mark_reminder_sent(uuid, uuid, text) to service_role;

-- Spillerens egne kommende påminnelser, til Hjem i appen (samme regler, uten e-post).
create function public.my_upcoming_reminders(p_days int default 14)
returns table (tournament_id uuid, tournament_name text, remind_before text, at timestamptz, cuescore_url text)
language sql stable security definer set search_path = '' as $$
  with valg as (
    select t.id as tournament_id, r.remind_before
    from public.reminders r
    join public.upcoming_tournaments t
      on t.id = r.tournament_id
      or (r.tournament_id is null and (r.category is null or t.category = r.category)
                                  and (r.region   is null or t.region = r.region))
    where r.user_id = auth.uid()
    union
    select g.tournament_id, 'pameldingsfrist' from public.goals g
    where g.user_id = auth.uid() and g.goal_type = 'deltakelse' and g.tournament_id is not null
  )
  select distinct t.id, t.name, v.remind_before,
         case v.remind_before when 'pameldingsfrist' then t.registration_deadline else t.starts_at end as at,
         t.cuescore_url
  from valg v join public.tournaments t on t.id = v.tournament_id
  where case v.remind_before when 'pameldingsfrist' then t.registration_deadline else t.starts_at end
        between now() and now() + make_interval(days => least(greatest(p_days, 1), 120))
  order by at
$$;
revoke all on function public.my_upcoming_reminders(int) from public, anon;
grant execute on function public.my_upcoming_reminders(int) to authenticated;
