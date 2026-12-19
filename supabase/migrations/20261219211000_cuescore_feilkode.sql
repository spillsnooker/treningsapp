-- «Fant ikke spilleren» ga svar 500 fra API-et (feilkode P0002). P0001 gir 400, som er riktig for en feil i det spilleren skrev.
create or replace function public.link_cuescore_player(p_player_id bigint) returns int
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
    raise exception 'Fant ikke denne spilleren i turneringene som er hentet fra CueScore.' using errcode = 'P0001';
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
