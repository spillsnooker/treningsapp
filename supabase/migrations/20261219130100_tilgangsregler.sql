-- Økt 1: radnivåsikkerhet (RLS) og grants på alle tabeller.
-- Prinsipp: ingen tilgang som standard. Hver tabell får RLS, og anon/authenticated får bare
-- de rettighetene som står eksplisitt her. Offentlige tall går gjennom visningene i neste migrasjon.

-- ---------------------------------------------------------------------------
-- Hjelpefunksjoner i et eget skjema som ikke er eksponert i API-et
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_roles where user_id = (select auth.uid()) and role = 'admin');
$$;

create function private.is_fagansvarlig() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_roles where user_id = (select auth.uid()) and role in ('fagansvarlig', 'admin'));
$$;

create function private.is_club_contact(p_club_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_contacts where user_id = (select auth.uid()) and club_id = p_club_id);
$$;

create function private.my_club_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select club_id from public.profiles where id = (select auth.uid());
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated;

-- Funksjonene i public skal ikke kunne kalles fra API-et
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS på alle tabeller, uten unntak
-- ---------------------------------------------------------------------------
alter table public.clubs               enable row level security;
alter table public.profiles            enable row level security;
alter table public.app_roles           enable row level security;
alter table public.club_contacts       enable row level security;
alter table public.tournaments         enable row level security;
alter table public.breaks              enable row level security;
alter table public.training_sessions   enable row level security;
alter table public.exercises           enable row level security;
alter table public.exercise_results    enable row level security;
alter table public.goals               enable row level security;
alter table public.reminders           enable row level security;
alter table public.reminder_deliveries enable row level security;

-- Start fra null: ingen rettigheter for API-rollene
revoke all on all tables in schema public from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Klubber og turneringer: offentlig lesbare, bare administrator skriver
-- ---------------------------------------------------------------------------
grant select on public.clubs, public.tournaments to anon, authenticated;
grant insert, update, delete on public.clubs, public.tournaments to authenticated;

create policy "Alle kan lese klubber" on public.clubs for select to anon, authenticated using (true);
create policy "Admin legger inn klubber" on public.clubs for insert to authenticated with check ((select private.is_admin()));
create policy "Admin endrer klubber" on public.clubs for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admin sletter klubber" on public.clubs for delete to authenticated using ((select private.is_admin()));

create policy "Alle kan lese turneringer" on public.tournaments for select to anon, authenticated using (true);
create policy "Admin legger inn turneringer" on public.tournaments for insert to authenticated with check ((select private.is_admin()));
create policy "Admin endrer turneringer" on public.tournaments for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admin sletter turneringer" on public.tournaments for delete to authenticated using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Profiler: bare egen rad. Raden lages automatisk ved ny bruker.
-- Kolonnegrants hindrer at id, created_at osv. endres.
-- ---------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (display_name, club_id, years_played, avatar_path, cuescore_player_id,
              show_on_leaderboards, visibility_chosen_at, goals_public, newsletter,
              age_confirmed_at, last_active_at)
  on public.profiles to authenticated;

create policy "Spiller leser egen profil" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "Spiller endrer egen profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Roller og klubbkontakter: lesbare for den det gjelder. Skrives bare av
-- administrator (klubbkontakter) eller med service role (roller).
-- ---------------------------------------------------------------------------
grant select on public.app_roles to authenticated;
create policy "Spiller ser egne roller" on public.app_roles for select to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.club_contacts to authenticated;
create policy "Se egne klubbkontaktverv" on public.club_contacts for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Admin utnevner klubbkontakt" on public.club_contacts for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin fjerner klubbkontakt" on public.club_contacts for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Breaks
-- ---------------------------------------------------------------------------
grant select, delete on public.breaks to authenticated;
grant insert (user_id, points, break_date, kind, club_id, table_label, tournament_id, cuescore_match_url)
  on public.breaks to authenticated;
grant update (points, break_date, kind, club_id, table_label, tournament_id, cuescore_match_url)
  on public.breaks to authenticated;

create policy "Spiller leser egne breaks" on public.breaks for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Klubbkontakt ser klubbens turneringsbreaks" on public.breaks for select to authenticated
  using (kind = 'turnering' and (select private.is_club_contact(club_id)));
create policy "Spiller fører egne breaks" on public.breaks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Spiller endrer egne breaks" on public.breaks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Spiller sletter egne breaks" on public.breaks for delete to authenticated
  using (user_id = (select auth.uid()));

-- Vakt: en spiller kan aldri sette sitt eget break som verifisert.
-- Treningsbreak = egenrapportert. Turneringsbreak = «venter» til klubbkontakt eller CueScore godkjenner.
-- Verifiserte breaks og breaks fra CueScore kan ikke endres av spilleren (de kan slettes).
create function private.breaks_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Gjelder bare API-rollene. Planlagte jobber (service role) og godkjenningsfunksjonen går forbi.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'UPDATE' and (old.verification_status = 'godkjent' or old.source = 'cuescore') then
    raise exception 'Verifiserte breaks kan ikke endres' using errcode = '42501';
  end if;

  new.source := 'egenrapportert';
  new.verification_status := case when new.kind = 'trening' then 'ikke_aktuelt' else 'venter' end;
  new.verified_by := null;
  new.verified_at := null;
  return new;
end $$;
revoke all on function private.breaks_guard() from public, anon, authenticated;

create trigger breaks_guard before insert or update on public.breaks
  for each row execute function private.breaks_guard();

-- Klubbkontakt godkjenner eller avviser et turneringsbreak i egen klubb. Ikke sine egne.
create function public.review_break(p_break_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.breaks;
begin
  select * into b from public.breaks where id = p_break_id;
  if not found or b.kind <> 'turnering' or b.verification_status <> 'venter' then
    raise exception 'Fant ikke et turneringsbreak som venter' using errcode = 'P0002';
  end if;
  if not private.is_club_contact(b.club_id) then
    raise exception 'Bare klubbkontakten i klubben kan godkjenne' using errcode = '42501';
  end if;
  if b.user_id = (select auth.uid()) then
    raise exception 'Du kan ikke godkjenne dine egne breaks' using errcode = '42501';
  end if;

  update public.breaks
     set verification_status = case when p_approve then 'godkjent' else 'avvist' end,
         verified_by = (select auth.uid()),
         verified_at = now()
   where id = p_break_id;
end $$;
revoke all on function public.review_break(uuid, boolean) from public, anon;
grant execute on function public.review_break(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Treningsøkter, resultater, mål og påminnelser: bare eieren
-- ---------------------------------------------------------------------------
grant select, delete on public.training_sessions to authenticated;
grant insert (user_id, session_date, duration_minutes, club_id, notes) on public.training_sessions to authenticated;
grant update (session_date, duration_minutes, club_id, notes) on public.training_sessions to authenticated;
create policy "Eier leser egne økter"   on public.training_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy "Eier fører egne økter"   on public.training_sessions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Eier endrer egne økter"  on public.training_sessions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Eier sletter egne økter" on public.training_sessions for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.exercise_results to authenticated;
grant insert (user_id, session_id, exercise_id, score, attempts, duration_seconds) on public.exercise_results to authenticated;
grant update (score, attempts, duration_seconds) on public.exercise_results to authenticated;
create policy "Eier leser egne resultater" on public.exercise_results for select to authenticated using (user_id = (select auth.uid()));
-- Økta må være spillerens egen, og øvelsen må være en spilleren har lov til å se (RLS på exercises gjelder i delspørringen).
create policy "Eier fører egne resultater" on public.exercise_results for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.training_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.id = exercise_id)
  );
create policy "Eier endrer egne resultater" on public.exercise_results for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Eier sletter egne resultater" on public.exercise_results for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.goals to authenticated;
grant insert (user_id, goal_type, metric, target_value, tournament_id, description, period_start, period_end) on public.goals to authenticated;
grant update (goal_type, metric, target_value, tournament_id, description, period_start, period_end, achieved_at) on public.goals to authenticated;
create policy "Eier leser egne mål"   on public.goals for select to authenticated using (user_id = (select auth.uid()));
create policy "Eier setter egne mål"  on public.goals for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Eier endrer egne mål"  on public.goals for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Eier sletter egne mål" on public.goals for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.reminders to authenticated;
grant insert (user_id, tournament_id, region, category, remind_before, days_before, channel) on public.reminders to authenticated;
grant update (tournament_id, region, category, remind_before, days_before, channel) on public.reminders to authenticated;
create policy "Eier leser egne påminnelser"   on public.reminders for select to authenticated using (user_id = (select auth.uid()));
create policy "Eier lager egne påminnelser"   on public.reminders for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Eier endrer egne påminnelser"  on public.reminders for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Eier sletter egne påminnelser" on public.reminders for delete to authenticated using (user_id = (select auth.uid()));

-- reminder_deliveries: ingen grants. Bare planlagt jobb (service role) skriver og leser.

-- ---------------------------------------------------------------------------
-- Øvelser
-- Banken: lesbar for alle innloggede, skrives bare med service role (migrasjon/SQL) i økt 1.
-- Egne: private eller delt med egen klubb. Fagansvarlig ser innsendte forslag.
-- ---------------------------------------------------------------------------
grant select, delete on public.exercises to authenticated;
grant insert (owner_id, sharing, club_id, name, purpose, description, measure_type, attempts,
              max_score, own_target, setup, setup_image_path, submitted_at, submission_credit)
  on public.exercises to authenticated;
grant update (sharing, club_id, name, purpose, description, measure_type, attempts,
              max_score, own_target, setup, setup_image_path, submitted_at, submission_credit)
  on public.exercises to authenticated;

create policy "Les bank, egne og klubbens øvelser" on public.exercises for select to authenticated
  using (
    sharing = 'bank'
    or owner_id = (select auth.uid())
    or (sharing = 'klubb' and club_id = (select private.my_club_id()))
    or (submitted_at is not null and (select private.is_fagansvarlig()))
  );
create policy "Spiller lager egne øvelser" on public.exercises for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (sharing = 'privat' or (sharing = 'klubb' and club_id = (select private.my_club_id())))
  );
create policy "Spiller endrer egne øvelser" on public.exercises for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (sharing = 'privat' or (sharing = 'klubb' and club_id = (select private.my_club_id())))
  );
create policy "Spiller sletter egne øvelser" on public.exercises for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Innsending: status settes automatisk til «innsendt», og spilleren kan ikke sette den selv.
create function private.exercises_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.submitted_at is not null and (tg_op = 'INSERT' or old.submitted_at is null) then
    new.submitted_at := now();
    new.submission_status := 'innsendt';
  elsif tg_op = 'UPDATE' then
    new.submitted_at := old.submitted_at;
    new.submission_status := old.submission_status;
  end if;
  return new;
end $$;
revoke all on function private.exercises_guard() from public, anon, authenticated;

create trigger exercises_guard before insert or update on public.exercises
  for each row execute function private.exercises_guard();
