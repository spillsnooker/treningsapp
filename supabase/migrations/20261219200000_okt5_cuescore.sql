-- Økt 5: henting av turneringer og breaks fra CueScore, og kobling av konto til CueScore-ID.
--
-- Slik virker hentingen (løsning A i kravspesifikasjonen):
--   * En planlagt jobb kaller Edge Function «cuescore-henting» hvert minutt.
--   * Funksjonen spør cuescore_next_task() hva som skal hentes, gjør høyst ett kall mot CueScore,
--     og gir svaret til cuescore_import_calendar() eller cuescore_import_tournament().
--   * Databasen holder styr på når siste kall ble gjort, og gir aldri ut en ny oppgave før det har
--     gått minst 60 sekunder (krav fra CueScore). Det gjelder uansett hvor ofte funksjonen kalles.
--   * Bare snookerturneringer fra 1.1.2026 som er ferdige, gir breaks. Hver turnering hentes
--     én gang etter at den er ferdig. Breaks fra CueScore er verifisert og har kilden «cuescore».
--
-- Kobling til CueScore-ID (bestemt av Roger 19.12.2026: automatisk når navnet stemmer):
--   * Spilleren oppgir ID-en sin. Koblingen godtas når navnet i appen er likt navnet i CueScore
--     (store og små bokstaver og ekstra mellomrom teller ikke), og ingen annen konto har ID-en.
--   * Bytter spilleren senere navn så det ikke lenger stemmer, fjernes koblingen automatisk.
--   * Administrator kan fjerne en kobling.

-- ---------------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------------
alter table public.breaks
  add column cuescore_club_name text check (length(cuescore_club_name) <= 120);
comment on column public.breaks.cuescore_club_name is
  'Klubben spilleren representerte i CueScore. Brukes når klubben ikke finnes i klubblista vår.';

alter table public.tournaments
  add column discipline         text,
  add column status             text,
  add column details_fetched_at timestamptz,   -- første gang detaljene ble hentet
  add column checked_at         timestamptz,   -- siste gang turneringen ble hentet
  add column skipped            boolean not null default false,  -- ikke snooker, eller før 2026
  add column fetch_error        text;

-- Spillere vi har sett i hentede turneringer. Inneholder navn på folk uten konto,
-- så tabellen er aldri lesbar via API-et. Bare funksjonene under bruker den.
create table private.cuescore_players (
  player_id        bigint primary key,
  name             text not null,
  club_cuescore_id bigint,
  club_name        text,
  updated_at       timestamptz not null default now()
);
alter table private.cuescore_players enable row level security;
revoke all on private.cuescore_players from public, anon, authenticated;

-- Tilstand for hentingen: når siste kall ble gjort, og når kalenderen for hver sesong ble hentet.
create table private.cuescore_state (
  id              int primary key default 1 check (id = 1),
  enabled         boolean not null default true,  -- bryter: false stopper all henting
  last_call_at    timestamptz,
  pending_request bigint,   -- id på kallet i pg_net som venter på svar
  pending_kind    text,     -- 'calendar' eller 'tournament'
  pending_ref     bigint    -- sesong eller turnerings-ID i CueScore
);
insert into private.cuescore_state (id) values (1);
alter table private.cuescore_state enable row level security;
revoke all on private.cuescore_state from public, anon, authenticated;

-- Sesong i CueScore = året sesongen starter (1. august). 2025 gir januar–juli 2026.
create table private.cuescore_seasons (
  season     int primary key,
  fetched_at timestamptz,
  last_error text
);
insert into private.cuescore_seasons (season) values (2025), (2026);
alter table private.cuescore_seasons enable row level security;
revoke all on private.cuescore_seasons from public, anon, authenticated;

create function private.norm_name(t text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g'))
$$;

-- ---------------------------------------------------------------------------
-- Hva skal hentes nå? Reserverer kallet (setter last_call_at) når svaret er et kall.
-- ---------------------------------------------------------------------------
create function public.cuescore_next_task() returns jsonb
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
         or (starts_at <= now() and (checked_at is null or checked_at < now() - interval '6 hours')))
  order by details_fetched_at nulls first, starts_at
  limit 1;
  if found then
    update private.cuescore_state set last_call_at = now() where id = 1;
    return jsonb_build_object('kind', 'tournament', 'id', v_id);
  end if;

  return jsonb_build_object('kind', 'idle');
end $$;

-- ---------------------------------------------------------------------------
-- Kalender: legger inn nye turnerings-ID-er for en sesong.
-- ---------------------------------------------------------------------------
create function public.cuescore_import_calendar(p_season int, p_ids bigint[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_new int;
begin
  insert into public.tournaments (cuescore_id, name)
  select distinct i, '(ikke hentet ennå)' from unnest(p_ids) i where i is not null
  on conflict (cuescore_id) do nothing;
  get diagnostics v_new = row_count;
  update private.cuescore_seasons set fetched_at = now(), last_error = null where season = p_season;
  return v_new;
end $$;

-- ---------------------------------------------------------------------------
-- Turnering: oppdaterer turneringen og legger inn breakene når den er ferdig.
-- p er svaret fra https://api.cuescore.com/tournament/?id=<id>
-- ---------------------------------------------------------------------------
create function public.cuescore_import_tournament(p jsonb) returns jsonb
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
      continue when v_pid is null or v_list = '';

      v_org := nullif(v_player -> 'represents' ->> 'organizationId', '')::bigint;
      v_orgname := left(v_player -> 'represents' ->> 'name', 120);

      insert into private.cuescore_players (player_id, name, club_cuescore_id, club_name)
      values (v_pid, left(coalesce(v_player ->> 'name', ''), 120), v_org, v_orgname)
      on conflict (player_id) do update
        set name = excluded.name, club_cuescore_id = excluded.club_cuescore_id,
            club_name = excluded.club_name, updated_at = now();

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

-- Feil ved henting: prøv igjen om seks timer.
create function public.cuescore_record_error(p_cuescore_id bigint, p_message text) returns void
language sql security definer set search_path = '' as $$
  update public.tournaments set checked_at = now(), fetch_error = left(p_message, 300)
  where cuescore_id = p_cuescore_id;
$$;

-- ---------------------------------------------------------------------------
-- Kobling til CueScore-ID
-- ---------------------------------------------------------------------------
revoke update (cuescore_player_id) on public.profiles from authenticated;

create function public.link_cuescore_player(p_player_id bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_cs   private.cuescore_players;
  v_name text;
  v_n    int;
begin
  if v_uid is null then
    raise exception 'Du må være logget inn' using errcode = '42501';
  end if;
  select * into v_cs from private.cuescore_players where player_id = p_player_id;
  if not found then
    raise exception 'Fant ikke denne spilleren i turneringene som er hentet fra CueScore.' using errcode = 'P0002';
  end if;
  select display_name into v_name from public.profiles where id = v_uid;
  if private.norm_name(v_name) <> private.norm_name(v_cs.name) then
    raise exception 'Navnet ditt i appen må være likt navnet i CueScore: %', v_cs.name using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where cuescore_player_id = p_player_id and id <> v_uid) then
    raise exception 'Denne CueScore-profilen er allerede koblet til en annen konto.' using errcode = '23505';
  end if;

  -- Fjern en eventuell gammel kobling først
  update public.breaks set user_id = null
  where user_id = v_uid and source = 'cuescore' and cuescore_player_id <> p_player_id;

  update public.profiles set cuescore_player_id = p_player_id where id = v_uid;
  update public.breaks set user_id = v_uid
  where cuescore_player_id = p_player_id and source = 'cuescore' and user_id is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create function private.unlink_cuescore(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.breaks set user_id = null where user_id = p_user and source = 'cuescore';
  update public.profiles set cuescore_player_id = null where id = p_user;
$$;

create function public.unlink_cuescore_player() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Du må være logget inn' using errcode = '42501';
  end if;
  perform private.unlink_cuescore(auth.uid());
end $$;

create function public.admin_unlink_cuescore(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Bare administrator kan fjerne andres kobling' using errcode = '42501';
  end if;
  perform private.unlink_cuescore(p_user);
end $$;

-- Navnet i CueScore for den koblede spilleren (bare for spilleren selv).
create function public.my_cuescore_link() returns table (player_id bigint, cuescore_name text, breaks int)
language sql stable security definer set search_path = '' as $$
  select p.cuescore_player_id, c.name,
         (select count(*)::int from public.breaks b where b.user_id = p.id and b.source = 'cuescore')
  from public.profiles p
  left join private.cuescore_players c on c.player_id = p.cuescore_player_id
  where p.id = auth.uid() and p.cuescore_player_id is not null
$$;

-- Bytter spilleren navn så det ikke lenger stemmer med CueScore, fjernes koblingen.
create function private.profiles_cuescore_name_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cs_name text;
begin
  if new.cuescore_player_id is not null and new.display_name is distinct from old.display_name then
    select name into v_cs_name from private.cuescore_players where player_id = new.cuescore_player_id;
    if private.norm_name(new.display_name) <> private.norm_name(v_cs_name) then
      update public.breaks set user_id = null where user_id = new.id and source = 'cuescore';
      new.cuescore_player_id := null;
    end if;
  end if;
  return new;
end $$;

create trigger profiles_cuescore_name_check before update of display_name on public.profiles
  for each row execute function private.profiles_cuescore_name_check();

-- ---------------------------------------------------------------------------
-- Rettigheter: hentefunksjonene bare for service role (Edge Function). Koblingen for innloggede.
-- ---------------------------------------------------------------------------
revoke all on function public.cuescore_next_task(), public.cuescore_import_calendar(int, bigint[]),
  public.cuescore_import_tournament(jsonb), public.cuescore_record_error(bigint, text)
  from public, anon, authenticated;
grant execute on function public.cuescore_next_task(), public.cuescore_import_calendar(int, bigint[]),
  public.cuescore_import_tournament(jsonb), public.cuescore_record_error(bigint, text) to service_role;

revoke all on function public.link_cuescore_player(bigint), public.unlink_cuescore_player(),
  public.admin_unlink_cuescore(uuid), public.my_cuescore_link() from public, anon;
grant execute on function public.link_cuescore_player(bigint), public.unlink_cuescore_player(),
  public.admin_unlink_cuescore(uuid), public.my_cuescore_link() to authenticated;

revoke all on function private.norm_name(text), private.unlink_cuescore(uuid),
  private.profiles_cuescore_name_check() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Topplista for turnering: klubbnavnet fra CueScore når klubben ikke er i lista vår.
-- (Samme visning som i økt 4, med coalesce på klubbnavnet.)
-- ---------------------------------------------------------------------------
create or replace view public.leaderboard_tournament_best as
with v as (
  select b.id, b.user_id, b.points, b.break_date, b.break_date_precision, b.club_id, b.tournament_id,
         b.source, b.cuescore_match_url, b.created_at, b.cuescore_club_name,
         coalesce(b.user_id::text, 'cs:' || b.cuescore_player_id::text) as player_key,
         case when extract(month from b.break_date) >= 8
              then extract(year from b.break_date)::int || '/' || lpad(((extract(year from b.break_date)::int + 1) % 100)::text, 2, '0')
              else (extract(year from b.break_date)::int - 1) || '/' || lpad((extract(year from b.break_date)::int % 100)::text, 2, '0')
         end as season
  from public.breaks b
  where b.kind = 'turnering'
    and b.verification_status = 'godkjent'
),
periods as (
  select v.*, v.season as period from v
  union all
  select v.*, 'alltid' from v
),
best as (
  select distinct on (period, player_key) *
  from periods
  order by period, player_key, points desc, break_date, created_at
)
select
  best.period,
  best.points,
  best.break_date,
  best.break_date_precision,
  (p.show_on_leaderboards is true)                                       as named,
  case when p.show_on_leaderboards is true then p.display_name end       as player_name,
  coalesce(p.club_id, best.club_id)                                      as club_id,
  coalesce(c.name, best.cuescore_club_name)                              as club_name,
  t.name                                                                 as tournament_name,
  best.source,
  case when p.show_on_leaderboards is true then best.cuescore_match_url end as cuescore_match_url,
  coalesce(best.user_id = (select auth.uid()), false)                    as is_me
from best
left join public.profiles p    on p.id = best.user_id
left join public.clubs c       on c.id = coalesce(p.club_id, best.club_id)
left join public.tournaments t on t.id = best.tournament_id;

-- ---------------------------------------------------------------------------
-- Den planlagte jobben. Kjører hvert minutt i databasen (pg_cron) og gjør kallene mot CueScore
-- med pg_net. Kallet går i bakgrunnen, så svaret behandles ved neste kjøring.
-- Ingen nøkler eller hemmeligheter trengs: CueScore-API-et er åpent.
-- ---------------------------------------------------------------------------
create function private.cuescore_tick() returns text
language plpgsql security definer set search_path = '' as $$
declare
  s      private.cuescore_state;
  r      record;
  v_task jsonb;
  v_url  text;
  v_ids  bigint[];
  v_err  text;
begin
  select * into s from private.cuescore_state where id = 1 for update;
  if not s.enabled then
    return 'av';
  end if;

  -- 1. Behandle svaret på forrige kall
  if s.pending_request is not null then
    select status_code, content, timed_out, error_msg into r
    from net._http_response where id = s.pending_request;
    if not found and s.last_call_at > now() - interval '5 minutes' then
      return 'venter på svar';
    end if;

    begin
      if not found then
        raise exception 'Fikk ikke svar fra CueScore';
      elsif r.timed_out or r.status_code is distinct from 200 then
        raise exception 'CueScore svarte %', coalesce(r.status_code::text, r.error_msg, 'ikke');
      end if;

      if s.pending_kind = 'calendar' then
        select array_agg(case jsonb_typeof(e) when 'number' then e::text::bigint
                                              when 'object' then (e ->> 'tournamentId')::bigint end)
        into v_ids from jsonb_array_elements(r.content::jsonb) e;
        perform public.cuescore_import_calendar(s.pending_ref::int, coalesce(v_ids, array[]::bigint[]));
      else
        perform public.cuescore_import_tournament(r.content::jsonb);
      end if;
    exception when others then
      v_err := left(sqlerrm, 300);
      if s.pending_kind = 'calendar' then
        update private.cuescore_seasons set fetched_at = now(), last_error = v_err where season = s.pending_ref;
      else
        perform public.cuescore_record_error(s.pending_ref, v_err);
      end if;
    end;

    update private.cuescore_state set pending_request = null, pending_kind = null, pending_ref = null where id = 1;
  end if;

  -- 2. Neste kall, hvis det har gått minst 60 sekunder
  v_task := public.cuescore_next_task();
  if v_task ->> 'kind' = 'calendar' then
    v_url := 'https://api.cuescore.com/organization/?id=1000714&season=' || (v_task ->> 'season');
  elsif v_task ->> 'kind' = 'tournament' then
    v_url := 'https://api.cuescore.com/tournament/?id=' || (v_task ->> 'id');
  else
    return coalesce(v_err, v_task ->> 'kind');
  end if;

  update private.cuescore_state set
    pending_request = net.http_get(
      url := v_url,
      headers := jsonb_build_object('User-Agent', 'spillsnooker.no treningsapp'),
      timeout_milliseconds := 60000),
    pending_kind = v_task ->> 'kind',
    pending_ref  = coalesce((v_task ->> 'id')::bigint, (v_task ->> 'season')::bigint)
  where id = 1;
  return 'hentet ' || v_url;
end $$;
revoke all on function private.cuescore_tick() from public, anon, authenticated;

-- Oversikt for administrator: hvor langt hentingen har kommet.
create function public.cuescore_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Bare administrator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'på',               (select enabled from private.cuescore_state),
    'siste_kall',       (select last_call_at from private.cuescore_state),
    'turneringer',      (select count(*) from public.tournaments where cuescore_id is not null),
    'ikke_hentet',      (select count(*) from public.tournaments where cuescore_id is not null and details_fetched_at is null),
    'snooker_ferdige',  (select count(*) from public.tournaments where breaks_fetched_at is not null),
    'feil',             (select count(*) from public.tournaments where fetch_error is not null),
    'breaks',           (select count(*) from public.breaks where source = 'cuescore'),
    'koblede_spillere', (select count(*) from public.profiles where cuescore_player_id is not null));
end $$;
revoke all on function public.cuescore_status() from public, anon;
grant execute on function public.cuescore_status() to authenticated;

-- Slå på jobben der pg_cron finnes (i Supabase, ikke i testdatabasen).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('cuescore-henting', '* * * * *', 'select private.cuescore_tick()');
  end if;
end $$;
