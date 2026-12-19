-- Sjekk av tilgangsreglene i den ekte Supabase-databasen med to testkontoer.
-- Kjøres slik:  npx supabase db query --remote -f tests/db/sjekk-mot-supabase.sql
--
-- ALT RULLES TILBAKE: blokka slutter alltid med en feil som inneholder rapporten.
-- Testkontoene og testdataene blir derfor aldri lagret. Feilmeldingen ER resultatet.
do $$
declare
  a uuid := gen_random_uuid();   -- testkonto A
  b uuid := gen_random_uuid();   -- testkonto B
  rapport text := '';
  ok int := 0;
  feil int := 0;
  n int;
  s text;
  b_okt uuid;
  b_break uuid;

  -- Hjelpere skrives inline: sett rolle og innlogget bruker
begin
  insert into auth.users (id, email, aud, role) values
    (a, 'rls-test-a@example.invalid', 'authenticated', 'authenticated'),
    (b, 'rls-test-b@example.invalid', 'authenticated', 'authenticated');

  -- 1. Ny profil har ikke forhåndsvalgt synlighet
  select count(*) into n from public.profiles where id in (a, b) and show_on_leaderboards is null;
  if n = 2 then ok := ok + 1; rapport := rapport || E'\nOK   nye profiler har synlighet ikke valgt';
  else feil := feil + 1; rapport := rapport || E'\nFEIL nye profiler: ' || n; end if;

  -- B fører egne data som innlogget spiller
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.training_sessions (user_id, session_date, duration_minutes, notes)
    values (b, current_date, 90, 'privat') returning id into b_okt;
  insert into public.breaks (user_id, points, break_date, kind)
    values (b, 62, current_date, 'turnering') returning id into b_break;
  insert into public.goals (user_id, goal_type, metric, target_value, period_start, period_end)
    values (b, 'resultat', 'hoyeste_break', 100, current_date, current_date + 365);
  select verification_status into s from public.breaks where id = b_break;
  execute 'reset role';
  if s = 'venter' then ok := ok + 1; rapport := rapport || E'\nOK   turneringsbreak får status «venter»';
  else feil := feil + 1; rapport := rapport || E'\nFEIL turneringsbreak fikk status ' || coalesce(s, 'null'); end if;

  -- A prøver å lese og endre Bs data
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.profiles;
  if n = 1 then ok := ok + 1; rapport := rapport || E'\nOK   A ser bare egen profil';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A ser ' || n || ' profiler'; end if;

  select count(*) into n from public.training_sessions where user_id = b;
  if n = 0 then ok := ok + 1; rapport := rapport || E'\nOK   A ser ikke Bs treningsøkter';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A ser Bs økter'; end if;

  select count(*) into n from public.breaks where user_id = b;
  if n = 0 then ok := ok + 1; rapport := rapport || E'\nOK   A ser ikke Bs breaks';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A ser Bs breaks'; end if;

  select count(*) into n from public.goals where user_id = b;
  if n = 0 then ok := ok + 1; rapport := rapport || E'\nOK   A ser ikke Bs mål';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A ser Bs mål'; end if;

  update public.training_sessions set notes = 'endret av A' where id = b_okt;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke endre Bs økt';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A endret Bs økt'; end if;

  delete from public.breaks where id = b_break;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke slette Bs break';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A slettet Bs break'; end if;

  update public.profiles set display_name = 'Hacket', show_on_leaderboards = true where id = b;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke endre Bs profil';
  else feil := feil + 1; rapport := rapport || E'\nFEIL A endret Bs profil'; end if;

  begin
    insert into public.breaks (user_id, points, break_date, kind) values (b, 147, current_date, 'trening');
    feil := feil + 1; rapport := rapport || E'\nFEIL A førte break i Bs navn';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke føre break i Bs navn';
  end;

  begin
    insert into public.breaks (user_id, points, break_date, kind, verification_status)
      values (a, 147, current_date, 'turnering', 'godkjent');
    feil := feil + 1; rapport := rapport || E'\nFEIL A satte eget break som godkjent';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke sette eget break som godkjent';
  end;

  begin
    perform public.review_break(b_break, true);
    feil := feil + 1; rapport := rapport || E'\nFEIL A godkjente Bs break uten å være klubbkontakt';
  exception when insufficient_privilege or no_data_found then
    ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke godkjenne breaks uten å være klubbkontakt';
  end;

  begin
    update public.profiles set cuescore_player_id = 1 where id = a;
    feil := feil + 1; rapport := rapport || E'\nFEIL A kan skrive CueScore-ID rett i profilen';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke skrive CueScore-ID rett i profilen';
  end;

  begin
    insert into public.app_roles (user_id, role) values (a, 'admin');
    feil := feil + 1; rapport := rapport || E'\nFEIL A gjorde seg til administrator';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke gjøre seg til administrator';
  end;

  begin
    perform 1 from public.reminder_deliveries;
    feil := feil + 1; rapport := rapport || E'\nFEIL A kan lese utsendte påminnelser';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   A kan ikke lese utsendte påminnelser';
  end;
  execute 'reset role';

  -- Besøkende uten konto
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  begin
    perform 1 from public.profiles;
    feil := feil + 1; rapport := rapport || E'\nFEIL besøkende kan lese profiler';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   besøkende kan ikke lese profiler';
  end;
  begin
    perform 1 from public.training_sessions;
    feil := feil + 1; rapport := rapport || E'\nFEIL besøkende kan lese treningsøkter';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   besøkende kan ikke lese treningsøkter';
  end;
  begin
    perform 1 from public.activity_summary;
    perform 1 from public.leaderboard_tournament_breaks;
    perform 1 from public.leaderboard_tournament_best;
    perform 1 from public.leaderboard_training_best;
    perform 1 from public.leaderboard_training_hours;
    ok := ok + 1; rapport := rapport || E'\nOK   besøkende kan lese de offentlige visningene';
  exception when others then
    feil := feil + 1; rapport := rapport || E'\nFEIL besøkende får ikke lese visningene: ' || sqlerrm;
  end;
  begin
    perform public.cuescore_next_task();
    feil := feil + 1; rapport := rapport || E'\nFEIL besøkende kan styre CueScore-hentingen';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   besøkende kan ikke styre CueScore-hentingen';
  end;
  begin
    perform 1 from public.newsletter_recipients(current_date);
    feil := feil + 1; rapport := rapport || E'\nFEIL besøkende kan lese mottakerne av månedsbrevet';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   besøkende kan ikke lese mottakerne av månedsbrevet';
  end;
  begin
    perform 1 from public.due_reminders();
    feil := feil + 1; rapport := rapport || E'\nFEIL besøkende kan lese påminnelseslista';
  exception when insufficient_privilege then
    ok := ok + 1; rapport := rapport || E'\nOK   besøkende kan ikke lese påminnelseslista';
  end;
  execute 'reset role';

  -- Avslutt alltid med feil, så alt rulles tilbake
  raise exception E'RAPPORT (alt rullet tilbake): % OK, % FEIL%', ok, feil, rapport;
end $$;
