-- Avlyste turneringer: CueScore lar dem stå som «Upcoming», så hentingen spurte etter dem
-- hver sjette time for alltid. Nå gir jobben opp en turnering som ikke er ferdig 30 dager
-- etter start. Gjelder bare turneringer som alt er hentet én gang (detaljene er kjent).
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
    and not (details_fetched_at is not null and starts_at < now() - interval '30 days'
             and status is distinct from 'Finished')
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
