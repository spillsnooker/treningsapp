-- Økt 2: klubbene, øvelsesbanken og spillerens egne tall (rekorder, milepæler, summer).
--
-- De fire visningene her er security_invoker: de kjører med spillerens egne rettigheter,
-- så RLS gjelder fullt ut og hver spiller ser bare sine egne tall. (Motsatt av de offentlige
-- visningene fra økt 1, som viser summer på tvers av spillere.)

-- ---------------------------------------------------------------------------
-- De sju klubbene i koalisjonen (FAKTA.md, avklart 06.08.2026)
-- ---------------------------------------------------------------------------
insert into public.clubs (name) values
  ('Helgeland Snooker'),
  ('Ishavsbyen Biljard og Snookerklubb'),
  ('Os Biljard og Snookerklubb'),
  ('Oslo Snooker'),
  ('Sarpsborg Snookerklubb'),
  ('Stord Snooker'),
  ('Trondheim Snooker')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Øvelsesbanken: de 12 standardøvelsene (docs/Ovelsesbank - utkast.md).
-- Målene per nivå er foreløpige, godkjent av Roger 19.12.2026.
-- Oppstillingstegningene (setup) kommer i økt 3.
-- ---------------------------------------------------------------------------
insert into public.exercises
  (sharing, bank_number, name, purpose, measure_type, attempts, max_score,
   target_beginner, target_intermediate, target_club, description)
values
  ('bank', 1, 'Køføring langs baulklinja', 'Rett køføring', 'treff_av_forsok', 10, 10, 4, 7, 9,
   'Køballen på baulklinja ved den ene langvanten. Spill den langs linja til motsatt vant og tilbake. Treff: køballen kommer tilbake innenfor en ballbredde fra køspissen. 10 forsøk.'),
  ('bank', 2, 'Svart fra merket', 'Potting under press', 'pa_rad', null, null, 3, 8, 20,
   'Svart på merket, køballen plassert for et nesten rett støt inn i hjørnehullet. Senk svart, sett den tilbake og spill fra der køballen ligger. Tell svarte på rad.'),
  ('bank', 3, 'Langstøt på blå', 'Lange støt', 'treff_av_forsok', 10, 10, 3, 5, 7,
   'Blå på merket, køballen i D-en. Senk blå i et av hjørnehullene i toppen, annenhver gang til venstre og høyre. 10 forsøk.'),
  ('bank', 4, 'Stopp, følg og trekk', 'Køballkontroll', 'treff_av_forsok', 15, 15, 6, 10, 13,
   'Rød på blåmerket, køballen rett bak, omtrent 40 cm unna. Senk rød i midthullet med stopp (5 forsøk), følg til en markert flekk (5) og trekk tilbake til en markert flekk (5). Treff: køballen stopper innenfor 30 cm fra målet. 15 forsøk.'),
  ('bank', 5, 'Lag til baulk', 'Lengdekontroll', 'treff_av_forsok', 10, 10, 3, 5, 7,
   'Køballen på baulklinja. Spill opp til toppvanten og tilbake. Treff: køballen stopper innenfor 30 cm fra baulkvanten uten å treffe den. 10 forsøk.'),
  ('bank', 6, 'Fargeklarering', 'Posisjon på fargene', 'poeng', null, 27, 9, 20, 27,
   'Alle fargene på merket, køballen i D-en. Senk gul, grønn, brun, blå, rosa og svart i rekkefølge. Bom avslutter forsøket.'),
  ('bank', 7, 'Én rød og fargene', 'Avslutte en frame', 'poeng', null, 35, 10, 25, 35,
   'Én rød mellom blå og rosa, fargene på merket. Rød, en farge, så fargeklarering. Bom avslutter forsøket.'),
  ('bank', 8, 'Seks røde med svart', 'Posisjon på svart', 'poeng', null, 48, 16, 32, 48,
   'Seks røde spredt rundt svartmerket, bare svart på bordet ellers. Rød, svart, rød, svart. Bom avslutter forsøket.'),
  ('bank', 9, 'Line-up med 10 røde', 'Breakbygging', 'poeng', null, 107, 15, 35, 60,
   'Fargene på merket, 10 røde jevnt fordelt på midtlinja mellom brun og svart, utenom merkene. Klarer bordet. Bom avslutter forsøket.'),
  ('bank', 10, 'Line-up med 15 røde', 'Breakbygging', 'poeng', null, 147, 15, 40, 70,
   'Som line-up med 10 røde, men med 15 røde. Bom avslutter forsøket.'),
  ('bank', 11, 'T-line-up', 'Spill rundt pakken', 'poeng', null, 147, 10, 30, 55,
   'Fargene på merket, 15 røde i T-form ved rosa: én rad på tvers av bordet og én rad langs midtlinja. Bom avslutter forsøket.'),
  ('bank', 12, 'Korset', 'Vinkler og planlegging', 'poeng', null, 147, 10, 30, 50,
   'Fargene på merket, 15 røde i et kors rundt rosamerket: én rad langs midtlinja og én på tvers. Bom avslutter forsøket.')
on conflict (bank_number) do nothing;

-- ---------------------------------------------------------------------------
-- Hvilke breaks som teller for rekorder og milepæler:
-- alle treningsbreaks, og turneringsbreaks som er godkjent. Et turneringsbreak som venter
-- teller ikke før det er verifisert.
-- ---------------------------------------------------------------------------

-- Personlige rekorder, samlet og per type. Én rad for innlogget spiller.
create view public.my_personal_records
with (security_invoker = true) as
select
  b.user_id,
  max(b.points)                                                         as best_overall,
  max(b.points) filter (where b.kind = 'trening')                       as best_training,
  max(b.points) filter (where b.kind = 'turnering')                     as best_tournament,
  (count(*) filter (where b.points >= 50))::int                                as breaks_over_50,
  count(*)::int                                                              as breaks_counted
from public.breaks b
where b.user_id = (select auth.uid())
  and (b.kind = 'trening' or b.verification_status = 'godkjent')
group by b.user_id;

-- Rekordbreaket med dato og type (for kortet «Personlig rekord»). Ved likt: det første.
create view public.my_record_break
with (security_invoker = true) as
select distinct on (b.user_id)
  b.user_id, b.id, b.points, b.break_date, b.kind, b.club_id, b.tournament_id
from public.breaks b
where b.user_id = (select auth.uid())
  and (b.kind = 'trening' or b.verification_status = 'godkjent')
order by b.user_id, b.points desc, b.break_date, b.created_at;

-- Milepæler: første break på 20, 30, 50, 70 og 100 (century). Bare de som er nådd.
create view public.my_milestones
with (security_invoker = true) as
select distinct on (m.threshold)
  m.threshold,
  b.id         as break_id,
  b.points,
  b.break_date,
  b.kind
from unnest(array[20, 30, 50, 70, 100]) as m(threshold)
join public.breaks b
  on b.points >= m.threshold
 and b.user_id = (select auth.uid())
 and (b.kind = 'trening' or b.verification_status = 'godkjent')
order by m.threshold, b.break_date, b.created_at;

-- Treningssummer per uke (mandag–søndag) og per måned.
create view public.my_training_totals
with (security_invoker = true) as
select 'uke'::text                                   as period,
       date_trunc('week', s.session_date)::date      as period_start,
       round(sum(s.duration_minutes) / 60.0, 1)      as hours,
       count(*)::int                                      as sessions
from public.training_sessions s
where s.user_id = (select auth.uid())
group by 2
union all
select 'maaned',
       date_trunc('month', s.session_date)::date,
       round(sum(s.duration_minutes) / 60.0, 1),
       count(*)::int
from public.training_sessions s
where s.user_id = (select auth.uid())
group by 2;

-- Beste og siste resultat per øvelse (for «Beste hittil» i treningsøkta).
-- Øvelser målt i tid: lavest er best. Alle andre: høyest er best.
create view public.my_exercise_bests
with (security_invoker = true) as
select
  r.exercise_id,
  case when e.measure_type = 'tid' then min(r.score) else max(r.score) end as best_score,
  (array_agg(r.score order by s.session_date desc, r.created_at desc))[1]   as last_score,
  max(s.session_date)                                                        as last_date,
  count(*)::int                                                                   as attempts_logged
from public.exercise_results r
join public.training_sessions s on s.id = r.session_id
join public.exercises e on e.id = r.exercise_id
where r.user_id = (select auth.uid())
group by r.exercise_id, e.measure_type;

-- Bare innloggede spillere. RLS på tabellene under gjelder i tillegg.
revoke all on public.my_personal_records, public.my_record_break, public.my_milestones,
              public.my_training_totals, public.my_exercise_bests from anon, authenticated;
grant select on public.my_personal_records, public.my_record_break, public.my_milestones,
                public.my_training_totals, public.my_exercise_bests to authenticated;
