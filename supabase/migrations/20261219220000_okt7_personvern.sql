-- Økt 7: selvbetjent eksport og sletting, og sletting av kontoer som ikke er brukt på 24 måneder.
-- Kravspesifikasjonen, «Krav som må være på plass før lansering».

-- ---------------------------------------------------------------------------
-- Eksport: alt om spilleren selv, som JSON.
-- ---------------------------------------------------------------------------
create function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Du må være logget inn' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'eksportert', now(),
    'konto', (select jsonb_build_object('e_post', u.email, 'opprettet', u.created_at) from auth.users u where u.id = v_uid),
    'profil', (select to_jsonb(p) - 'newsletter_token' from public.profiles p where p.id = v_uid),
    'cuescore', (select jsonb_build_object('spiller_id', p.cuescore_player_id, 'navn_i_cuescore', c.name)
                 from public.profiles p left join private.cuescore_players c on c.player_id = p.cuescore_player_id
                 where p.id = v_uid and p.cuescore_player_id is not null),
    'breaks', coalesce((select jsonb_agg(to_jsonb(b) order by b.break_date) from public.breaks b where b.user_id = v_uid), '[]'),
    'treningsokter', coalesce((select jsonb_agg(to_jsonb(s) order by s.session_date) from public.training_sessions s where s.user_id = v_uid), '[]'),
    'ovelsesresultater', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.exercise_results r where r.user_id = v_uid), '[]'),
    'egne_ovelser', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at) from public.exercises e where e.owner_id = v_uid), '[]'),
    'maal', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.user_id = v_uid), '[]'),
    'paminnelser', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.reminders r where r.user_id = v_uid), '[]'),
    'roller', coalesce((select jsonb_agg(role) from public.app_roles where user_id = v_uid), '[]'),
    'klubbkontakt_for', coalesce((select jsonb_agg(c.name) from public.club_contacts k join public.clubs c on c.id = k.club_id where k.user_id = v_uid), '[]')
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------------------
-- Sletting. Alt som hører til kontoen, slettes (cascade fra auth.users).
-- Unntak, og hvorfor:
--   * Turneringsbreaks hentet fra CueScore er offentlige resultater. De kobles fra kontoen og vises
--     igjen uten navn, som før spilleren hadde konto.
--   * Øvelser fra spilleren som er tatt inn i øvelsesbanken, er kopier uten eier. Navnet fjernes.
-- Bilder i lagringen slettes av appen før denne funksjonen kalles (Supabase tillater ikke sletting av
-- filer fra SQL).
-- ---------------------------------------------------------------------------
create function private.delete_account(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.breaks set user_id = null where user_id = p_user and source = 'cuescore';
  update public.exercises b set credit_name = null
  where b.sharing = 'bank'
    and b.source_exercise_id in (select e.id from public.exercises e where e.owner_id = p_user);
  delete from auth.users where id = p_user;
end $$;
revoke all on function private.delete_account(uuid) from public, anon, authenticated;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Du må være logget inn' using errcode = '42501';
  end if;
  perform private.delete_account(auth.uid());
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Kontoer uten bruk i 24 måneder slettes, etter varsel på e-post minst 30 dager før.
-- Ingen konto slettes uten at varselet er registrert sendt. Varslene sendes fra lansering,
-- sammen med månedsbrevet (inactive_accounts_to_warn og mark_inactivity_warned).
-- ---------------------------------------------------------------------------
alter table public.profiles add column inactivity_warned_at timestamptz;

-- Appen melder fra når spilleren bruker den (høyst én skriving i timen). Nullstiller et varsel.
create function public.touch_last_active() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_active_at = now(), inactivity_warned_at = null
  where id = auth.uid() and (last_active_at < now() - interval '1 hour' or inactivity_warned_at is not null);
$$;
revoke all on function public.touch_last_active() from public, anon;
grant execute on function public.touch_last_active() to authenticated;

create function public.inactive_accounts_to_warn()
returns table (user_id uuid, email text, display_name text, last_active_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.display_name, p.last_active_at
  from public.profiles p join auth.users u on u.id = p.id
  where p.last_active_at < now() - interval '23 months' and p.inactivity_warned_at is null
$$;

create function public.mark_inactivity_warned(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set inactivity_warned_at = now() where id = p_user;
$$;

create function private.delete_inactive_accounts() returns int
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n int := 0;
begin
  for r in select id from public.profiles
           where last_active_at < now() - interval '24 months'
             and inactivity_warned_at is not null
             and inactivity_warned_at < now() - interval '30 days'
  loop
    perform private.delete_account(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.inactive_accounts_to_warn(), public.mark_inactivity_warned(uuid),
  private.delete_inactive_accounts() from public, anon, authenticated;
grant execute on function public.inactive_accounts_to_warn(), public.mark_inactivity_warned(uuid) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('slett-inaktive-kontoer', '17 3 * * *', 'select private.delete_inactive_accounts()');
  end if;
end $$;
