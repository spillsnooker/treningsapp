-- Økt 5: innholdet i månedsbrevet og avmelding med ett klikk.
--
-- Bestemt av Roger 19.12.2026: brevet bygges nå og sendes først ved lansering, når e-posttjenesten
-- er valgt. Her ligger innholdet (regnet ut i databasen) og avmeldingen. Selve utsendingen
-- (planlagt jobb og e-post-API) kommer ved lansering og bruker newsletter_recipients().
--
-- Navn i brevet følger samme regel som topplistene: bare spillere som har sagt ja til navn.
-- Breaks med bare årstall (break_date_precision = 'aar') regnes ikke som månedens hendelser.

alter table public.profiles
  add column newsletter_token uuid not null default gen_random_uuid() unique;
comment on column public.profiles.newsletter_token is
  'Hemmelig nøkkel i avmeldingslenken i månedsbrevet. Gir bare lov til å melde seg av.';

-- Avmelding med ett klikk, uten innlogging. Nøkkelen er umulig å gjette (tilfeldig uuid).
create function public.unsubscribe_newsletter(p_token uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set newsletter = false where newsletter_token = p_token;
  return found;
end $$;
revoke all on function public.unsubscribe_newsletter(uuid) from public;
grant execute on function public.unsubscribe_newsletter(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Felles del: det samme for alle mottakere. p_month er en dag i måneden brevet gjelder.
-- ---------------------------------------------------------------------------
create function private.newsletter_general(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start date := date_trunc('month', p_month)::date;
  v_slutt date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_norge jsonb;
  v_turn  jsonb;
  v_tren  jsonb;
  v_timer jsonb;
begin
  select jsonb_build_object('timer', a.hours, 'okter', a.sessions, 'aktive', a.active_players,
                            'rekorder', a.new_personal_records)
  into v_norge
  from public.activity_summary a where a.scope = 'norge' and a.month = v_start;

  -- Høyeste verifiserte turneringsbreak per spiller i måneden, topp 3.
  select coalesce(jsonb_agg(x order by x.poeng desc, x.dato), '[]') into v_turn from (
    select * from (
      select distinct on (coalesce(b.user_id::text, 'cs:' || b.cuescore_player_id::text))
             b.points as poeng, b.break_date as dato,
             case when p.show_on_leaderboards is true then p.display_name end as navn,
             coalesce(c.name, b.cuescore_club_name) as klubb,
             t.name as turnering
      from public.breaks b
      left join public.profiles p    on p.id = b.user_id
      left join public.clubs c       on c.id = coalesce(p.club_id, b.club_id)
      left join public.tournaments t on t.id = b.tournament_id
      where b.kind = 'turnering' and b.verification_status = 'godkjent'
        and b.break_date_precision = 'dag' and b.break_date >= v_start and b.break_date < v_slutt
      order by coalesce(b.user_id::text, 'cs:' || b.cuescore_player_id::text), b.points desc, b.break_date
    ) per_spiller order by poeng desc, dato limit 3
  ) x;

  -- Høyeste treningsbreak, bare spillere med ja til navn, topp 3.
  select coalesce(jsonb_agg(jsonb_build_object('poeng', points, 'navn', player_name, 'klubb', club_name)
                            order by points desc, break_date), '[]')
  into v_tren
  from (select * from public.leaderboard_training_best where month = v_start
        order by points desc, break_date limit 3) x;

  -- Kudos for flest timer, bare spillere med ja til navn, topp 3.
  select coalesce(jsonb_agg(jsonb_build_object('timer', hours, 'navn', player_name, 'klubb', club_name)
                            order by hours desc), '[]')
  into v_timer
  from (select * from public.leaderboard_training_hours where month = v_start
        order by hours desc limit 3) x;

  return jsonb_build_object('maaned', v_start, 'norge', v_norge, 'turnering', v_turn,
                            'trening', v_tren, 'timer', v_timer);
end $$;

-- ---------------------------------------------------------------------------
-- Personlig del: «din måned i tall».
-- ---------------------------------------------------------------------------
create function private.newsletter_personal(p_user uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start   date := date_trunc('month', p_month)::date;
  v_slutt   date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_timer   numeric;
  v_okter   int;
  v_beste   int;
  v_forrige int;
  v_milep   int[];
begin
  select round(coalesce(sum(duration_minutes), 0) / 60.0, 1), count(*)
  into v_timer, v_okter
  from public.training_sessions
  where user_id = p_user and session_date >= v_start and session_date < v_slutt;

  -- Breaks som teller: trening og verifiserte turneringsbreaks.
  select max(points) into v_beste from public.breaks
  where user_id = p_user and (kind = 'trening' or verification_status = 'godkjent')
    and break_date_precision = 'dag' and break_date >= v_start and break_date < v_slutt;

  select max(points) into v_forrige from public.breaks
  where user_id = p_user and (kind = 'trening' or verification_status = 'godkjent')
    and (break_date < v_start or (break_date_precision = 'aar' and break_date < v_slutt));

  -- Milepæler nådd for første gang i måneden.
  select coalesce(array_agg(t order by t), '{}') into v_milep
  from unnest(array[20, 30, 50, 70, 100]) t
  where v_beste >= t and coalesce(v_forrige, 0) < t;

  return jsonb_build_object(
    'timer', v_timer, 'okter', v_okter, 'beste', v_beste,
    'ny_rekord', v_beste is not null and v_beste > coalesce(v_forrige, 0) and v_forrige is not null,
    'forrige_rekord', v_forrige,
    'milepaeler', to_jsonb(v_milep));
end $$;

-- Mottakerne og det personlige innholdet. Bare for utsendingen (service role).
create function public.newsletter_recipients(p_month date)
returns table (user_id uuid, email text, display_name text, token uuid, personal jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.display_name, p.newsletter_token, private.newsletter_personal(p.id, p_month)
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.newsletter and u.email is not null and p.display_name is not null
$$;

-- Forhåndsvisning for administrator: felles del og administratorens egen personlige del.
create function public.newsletter_preview(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Bare administrator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'felles', private.newsletter_general(p_month),
    'personlig', private.newsletter_personal(auth.uid(), p_month),
    'mottakere', (select count(*) from public.profiles where newsletter and display_name is not null));
end $$;

-- Felles del for utsendingen.
create function public.newsletter_general(p_month date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.newsletter_general(p_month)
$$;

revoke all on function private.newsletter_general(date), private.newsletter_personal(uuid, date)
  from public, anon, authenticated;
revoke all on function public.newsletter_recipients(date), public.newsletter_general(date) from public, anon, authenticated;
grant execute on function public.newsletter_recipients(date), public.newsletter_general(date) to service_role;
revoke all on function public.newsletter_preview(date) from public, anon;
grant execute on function public.newsletter_preview(date) to authenticated;
