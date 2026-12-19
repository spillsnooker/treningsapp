-- Økt 3: øvelsesbank med tegninger, egne øvelser med tegning eller bilde, «Send inn»,
-- gjennomgang for fagansvarlig, klubbkontakt kan fjerne en øvelse fra klubben, og
-- opprydding når en spiller bytter klubb.

-- ---------------------------------------------------------------------------
-- 1. Nye kolonner
-- ---------------------------------------------------------------------------
alter table public.exercises
  add column credit_name       text check (length(credit_name) <= 80),  -- kilde i banken, hvis spilleren ville
  add column source_exercise_id uuid references public.exercises (id) on delete set null,  -- bankøvelse laget fra et forslag
  add column reviewed_at       timestamptz,
  add column club_removed_at   timestamptz;  -- satt når klubbkontakten fjernet øvelsen fra klubben

comment on column public.exercises.setup is
  'Oppstilling tegnet på bordet sett ovenfra: {"balls":[{"c":"red","x":0.5,"y":0.5}], "forelopig":true}. '
  'x langs bordet fra baulkvanten (0) til toppvanten (1), y på tvers (0–1).';
comment on column public.exercises.submitted_at is
  'Når spilleren sendte inn øvelsen. Innsending betyr at spilleren har godtatt at øvelsen kan brukes og endres i banken.';

-- Oppstillingen må være et objekt med en liste kuler, og ikke for stor.
alter table public.exercises add constraint exercises_setup_shape check (
  setup is null or (
    jsonb_typeof(setup) = 'object'
    and coalesce(jsonb_typeof(setup -> 'balls'), '') = 'array'
    and case when jsonb_typeof(setup -> 'balls') = 'array' then jsonb_array_length(setup -> 'balls') <= 40 else false end
    and pg_column_size(setup) <= 8000
  )
);
-- Bildet ligger i spillerens egen mappe i lagringen.
alter table public.exercises add constraint exercises_image_path_shape check (
  setup_image_path is null or setup_image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|webp)$'
);

-- ---------------------------------------------------------------------------
-- 2. Tilgangsregler for egne øvelser, skjerpet:
--    deling med klubben er ikke lov etter at klubbkontakten har fjernet øvelsen.
-- ---------------------------------------------------------------------------
drop policy "Spiller lager egne øvelser" on public.exercises;
drop policy "Spiller endrer egne øvelser" on public.exercises;

create policy "Spiller lager egne øvelser" on public.exercises for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (sharing = 'privat' or (sharing = 'klubb' and club_id = (select private.my_club_id())))
  );
create policy "Spiller endrer egne øvelser" on public.exercises for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (sharing = 'privat'
         or (sharing = 'klubb' and club_id = (select private.my_club_id()) and club_removed_at is null))
  );

-- Bildet må ligge i spillerens egen mappe. Vakten sjekker det, sammen med det gamle om innsending.
create or replace function private.exercises_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.setup_image_path is not null
     and split_part(new.setup_image_path, '/', 1) <> (select auth.uid())::text then
    raise exception 'Bildet må ligge i din egen mappe' using errcode = '42501';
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

-- ---------------------------------------------------------------------------
-- 3. Fagansvarlig: liste over forslag, og ta inn eller ikke.
-- ---------------------------------------------------------------------------
-- Forslagene med navnet til den som sendte inn. Bare for fagansvarlig (og admin).
create function public.list_submissions()
returns table (
  id uuid, name text, purpose text, description text, measure_type text, attempts smallint,
  max_score smallint, own_target numeric, setup jsonb, setup_image_path text,
  submitted_at timestamptz, submission_status text, submission_credit boolean,
  submitter_name text, bank_exercise_id uuid
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_fagansvarlig() then
    raise exception 'Bare fagansvarlig kan se forslagene' using errcode = '42501';
  end if;
  return query
    select e.id, e.name, e.purpose, e.description, e.measure_type, e.attempts, e.max_score,
           e.own_target, e.setup, e.setup_image_path, e.submitted_at, e.submission_status,
           e.submission_credit, p.display_name, b.id
    from public.exercises e
    left join public.profiles p on p.id = e.owner_id
    left join public.exercises b on b.source_exercise_id = e.id and b.sharing = 'bank'
    where e.submitted_at is not null
    order by e.submission_status = 'innsendt' desc, e.submitted_at;
end $$;
revoke all on function public.list_submissions() from public, anon;
grant execute on function public.list_submissions() to authenticated;

-- Tar et forslag inn i banken som en kopi (spillerens egen øvelse er uendret), eller avslår.
-- Mål per nivå settes av fagansvarlig. Bildet kopieres ikke: banken bruker tegning.
create function public.review_submission(
  p_exercise_id uuid, p_accept boolean,
  p_target_beginner numeric default null, p_target_intermediate numeric default null,
  p_target_club numeric default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e public.exercises;
  credit text;
  new_id uuid;
begin
  if not private.is_fagansvarlig() then
    raise exception 'Bare fagansvarlig kan gå gjennom forslag' using errcode = '42501';
  end if;
  select * into e from public.exercises where id = p_exercise_id and submitted_at is not null for update;
  if not found then
    raise exception 'Fant ikke forslaget' using errcode = 'P0002';
  end if;
  if e.submission_status <> 'innsendt' then
    raise exception 'Forslaget er allerede gått gjennom' using errcode = '22023';
  end if;

  if p_accept then
    if e.submission_credit then
      select display_name into credit from public.profiles where id = e.owner_id;
    end if;
    insert into public.exercises
      (sharing, owner_id, bank_number, name, purpose, description, measure_type, attempts, max_score,
       target_beginner, target_intermediate, target_club, setup, credit_name, source_exercise_id)
    values
      ('bank', null, (select coalesce(max(bank_number), 0) + 1 from public.exercises),
       e.name, e.purpose, e.description, e.measure_type, e.attempts, e.max_score,
       p_target_beginner, p_target_intermediate, p_target_club,
       case when e.setup is null then null else e.setup || '{"forelopig": true}'::jsonb end,
       credit, e.id)
    returning id into new_id;
  end if;

  update public.exercises
     set submission_status = case when p_accept then 'tatt_inn' else 'ikke_tatt_inn' end,
         reviewed_at = now()
   where id = e.id;
  return new_id;
end $$;
revoke all on function public.review_submission(uuid, boolean, numeric, numeric, numeric) from public, anon;
grant execute on function public.review_submission(uuid, boolean, numeric, numeric, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Klubbkontakt fjerner en øvelse fra klubben. Øvelsen blir privat for eieren
--    og kan ikke deles med klubben igjen.
-- ---------------------------------------------------------------------------
create function public.remove_club_exercise(p_exercise_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.exercises;
begin
  select * into e from public.exercises where id = p_exercise_id and sharing = 'klubb' for update;
  if not found then
    raise exception 'Fant ikke klubbøvelsen' using errcode = 'P0002';
  end if;
  if not private.is_club_contact(e.club_id) then
    raise exception 'Bare klubbkontakten kan fjerne øvelser fra klubben' using errcode = '42501';
  end if;
  update public.exercises
     set sharing = 'privat', club_id = null, club_removed_at = now()
   where id = e.id;
end $$;
revoke all on function public.remove_club_exercise(uuid) from public, anon;
grant execute on function public.remove_club_exercise(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Klubbytte: øvelser delt med den gamle klubben blir private.
-- ---------------------------------------------------------------------------
create function private.club_change_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.exercises
     set sharing = 'privat', club_id = null
   where owner_id = new.id and sharing = 'klubb' and club_id is distinct from new.club_id;
  return new;
end $$;
revoke all on function private.club_change_cleanup() from public, anon, authenticated;

create trigger profiles_club_change after update of club_id on public.profiles
  for each row when (old.club_id is distinct from new.club_id)
  execute function private.club_change_cleanup();

-- ---------------------------------------------------------------------------
-- 6. Bilder av oppstillinger i lagringen (Supabase Storage).
--    Privat bøtte. Spilleren skriver bare i sin egen mappe (<bruker-id>/<øvelse-id>.jpg).
--    Lesing følger øvelsen: den som kan se øvelsen, kan se bildet.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ovelsesbilder', 'ovelsesbilder', false, 300000, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "Les bilder til øvelser du kan se" on storage.objects for select to authenticated
  using (
    bucket_id = 'ovelsesbilder'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      -- objects.name må stå fullt ut: exercises har også en kolonne som heter name.
      or exists (select 1 from public.exercises e where e.setup_image_path = objects.name)
    )
  );
create policy "Last opp bilder i egen mappe" on storage.objects for insert to authenticated
  with check (bucket_id = 'ovelsesbilder' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Bytt bilder i egen mappe" on storage.objects for update to authenticated
  using (bucket_id = 'ovelsesbilder' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'ovelsesbilder' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Slett bilder i egen mappe" on storage.objects for delete to authenticated
  using (bucket_id = 'ovelsesbilder' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- 7. Tegninger av oppstillingene i banken.
--    Bordet sett ovenfra: x fra baulkvanten (0) til toppvanten (1), y på tvers (0–1).
--    Merkene: baulklinja x 0,2065; gul y 0,664, grønn y 0,336, brun y 0,5;
--    blå 0,5/0,5; rosa 0,75/0,5; svart 0,9092/0,5. T-line-up og Korset er foreløpige.
-- ---------------------------------------------------------------------------
create function pg_temp.ball(c text, x numeric, y numeric) returns jsonb language sql immutable
  as $$ select jsonb_build_object('c', c, 'x', x, 'y', y) $$;
create function pg_temp.colours() returns jsonb language sql immutable as $$
  select jsonb_build_array(
    pg_temp.ball('yellow', 0.2065, 0.664), pg_temp.ball('green', 0.2065, 0.336),
    pg_temp.ball('brown', 0.2065, 0.5), pg_temp.ball('blue', 0.5, 0.5),
    pg_temp.ball('pink', 0.75, 0.5), pg_temp.ball('black', 0.9092, 0.5)) $$;
-- Røde på midtlinja mellom to punkter, jevnt fordelt, uten å treffe endepunktene.
create function pg_temp.reds_line(n int, x_from numeric, x_to numeric) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(pg_temp.ball('red', round(x_from + (x_to - x_from) * i / (n + 1), 4), 0.5)), '[]'::jsonb)
  from generate_series(1, n) i $$;

update public.exercises set setup = jsonb_build_object('balls', jsonb_build_array(pg_temp.ball('white', 0.2065, 0.03)))
  where bank_number = 1;
update public.exercises set setup = jsonb_build_object('balls', jsonb_build_array(
    pg_temp.ball('black', 0.9092, 0.5), pg_temp.ball('white', 0.88, 0.66)))
  where bank_number = 2;
update public.exercises set setup = jsonb_build_object('balls', jsonb_build_array(
    pg_temp.ball('blue', 0.5, 0.5), pg_temp.ball('white', 0.17, 0.5)))
  where bank_number = 3;
update public.exercises set setup = jsonb_build_object('balls', jsonb_build_array(
    pg_temp.ball('red', 0.5, 0.5), pg_temp.ball('white', 0.5, 0.725)))
  where bank_number = 4;
update public.exercises set setup = jsonb_build_object('balls', jsonb_build_array(pg_temp.ball('white', 0.2065, 0.5)))
  where bank_number = 5;
update public.exercises set setup = jsonb_build_object('balls', pg_temp.colours() || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 6;
update public.exercises set setup = jsonb_build_object('balls', pg_temp.colours() || jsonb_build_array(
    pg_temp.ball('red', 0.625, 0.5), pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 7;
update public.exercises set setup = jsonb_build_object('balls', jsonb_build_array(
    pg_temp.ball('black', 0.9092, 0.5),
    pg_temp.ball('red', 0.9512, 0.5), pg_temp.ball('red', 0.9302, 0.573), pg_temp.ball('red', 0.8882, 0.573),
    pg_temp.ball('red', 0.8672, 0.5), pg_temp.ball('red', 0.8882, 0.427), pg_temp.ball('red', 0.9302, 0.427),
    pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 8;
update public.exercises set setup = jsonb_build_object('balls', pg_temp.colours()
    || pg_temp.reds_line(4, 0.2065, 0.5) || pg_temp.reds_line(3, 0.5, 0.75) || pg_temp.reds_line(3, 0.75, 0.9092)
    || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 9;
update public.exercises set setup = jsonb_build_object('balls', pg_temp.colours()
    || pg_temp.reds_line(5, 0.2065, 0.5) || pg_temp.reds_line(5, 0.5, 0.75) || pg_temp.reds_line(5, 0.75, 0.9092)
    || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 10;
-- T-line-up (foreløpig): én rad på tvers ved rosa og én rad langs midtlinja mot blå.
update public.exercises set setup = jsonb_build_object('forelopig', true, 'balls', pg_temp.colours()
    || (select jsonb_agg(pg_temp.ball('red', 0.79, y)) from unnest(array[0.32, 0.38, 0.44, 0.5, 0.56, 0.62, 0.68]) y)
    || pg_temp.reds_line(8, 0.5, 0.75)
    || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 11;
-- Korset (foreløpig): én rad langs midtlinja og én på tvers, rundt rosamerket.
update public.exercises set setup = jsonb_build_object('forelopig', true, 'balls', pg_temp.colours()
    || (select jsonb_agg(pg_temp.ball('red', x, 0.5)) from unnest(array[0.66, 0.68, 0.70, 0.72, 0.78, 0.80, 0.82, 0.84, 0.86]) x)
    || (select jsonb_agg(pg_temp.ball('red', 0.75, y)) from unnest(array[0.26, 0.34, 0.42, 0.58, 0.66, 0.74]) y)
    || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where bank_number = 12;
