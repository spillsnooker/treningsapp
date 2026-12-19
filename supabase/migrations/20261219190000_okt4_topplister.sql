-- Økt 4: topplister med ett beste break per spiller, «Meg»-markering, og usikker dato på gamle breaks.
--
-- 1. Usikker dato (bestemt av Roger 19.12.2026): et gammelt break kan føres med bare år.
--    Da lagres 1. januar det året, og break_date_precision = 'aar'. Appen viser «ca. 2013».
--    Breaket teller i personlige rekorder, men aldri på månedslistene.
-- 2. Nye visninger for topplistene: ett beste break per spiller og periode, regnet ut i databasen,
--    så ingen spiller-ID trenger å forlate databasen. Kolonnen is_me er sann bare for den
--    innloggede spillerens egen rad, og brukes til å markere «deg» på lista.
--    Klubb på lista = spillerens klubb i profilen (for breaks fra CueScore uten konto: klubben på breaket).

-- ---------------------------------------------------------------------------
-- 1. Usikker dato
-- ---------------------------------------------------------------------------
alter table public.breaks
  add column break_date_precision text not null default 'dag'
    check (break_date_precision in ('dag', 'aar')),
  add constraint breaks_year_precision_is_jan_1
    check (break_date_precision = 'dag'
           or (extract(month from break_date) = 1 and extract(day from break_date) = 1));

comment on column public.breaks.break_date_precision is
  '''dag'' = eksakt dato. ''aar'' = bare året er kjent, break_date er da 1. januar det året.';

grant insert (break_date_precision), update (break_date_precision) on public.breaks to authenticated;

-- Rekordbreaket og milepælene får presisjonen med, så appen kan skrive «ca. 2013».
create or replace view public.my_record_break
with (security_invoker = true) as
select distinct on (b.user_id)
  b.user_id, b.id, b.points, b.break_date, b.kind, b.club_id, b.tournament_id, b.break_date_precision
from public.breaks b
where b.user_id = (select auth.uid())
  and (b.kind = 'trening' or b.verification_status = 'godkjent')
order by b.user_id, b.points desc, b.break_date, b.created_at;

create or replace view public.my_milestones
with (security_invoker = true) as
select distinct on (m.threshold)
  m.threshold,
  b.id         as break_id,
  b.points,
  b.break_date,
  b.kind,
  b.break_date_precision
from unnest(array[20, 30, 50, 70, 100]) as m(threshold)
join public.breaks b
  on b.points >= m.threshold
 and b.user_id = (select auth.uid())
 and (b.kind = 'trening' or b.verification_status = 'godkjent')
order by m.threshold, b.break_date, b.created_at;

-- ---------------------------------------------------------------------------
-- 2. Topplister
-- Kjører med eierens rettigheter (som visningene fra økt 1), fordi de viser tall på tvers av
-- spillere. Ingen user_id, e-post eller CueScore-ID. Navn bare med ja til navn.
-- ---------------------------------------------------------------------------

-- Turnering: beste verifiserte break per spiller, per sesong («2026/27») og gjennom tidene («alltid»).
-- Spillere uten ja til navn eller uten konto vises uten navn («Spiller i <klubb>»).
create view public.leaderboard_tournament_best as
with v as (
  select b.id, b.user_id, b.points, b.break_date, b.break_date_precision, b.club_id, b.tournament_id,
         b.source, b.cuescore_match_url, b.created_at,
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
  c.name                                                                 as club_name,
  t.name                                                                 as tournament_name,
  best.source,
  case when p.show_on_leaderboards is true then best.cuescore_match_url end as cuescore_match_url,
  coalesce(best.user_id = (select auth.uid()), false)                    as is_me
from best
left join public.profiles p    on p.id = best.user_id
left join public.clubs c       on c.id = coalesce(p.club_id, best.club_id)
left join public.tournaments t on t.id = best.tournament_id;

comment on view public.leaderboard_tournament_best is
  'Beste verifiserte turneringsbreak per spiller, per sesong og «alltid». Navn bare med ja til navn.';

-- Trening: beste egenrapporterte break per spiller og måned. Bare spillere med ja til navn.
-- Breaks med usikker dato (bare år) er ikke med på månedslistene.
create view public.leaderboard_training_best as
select distinct on (date_trunc('month', b.break_date), b.user_id)
  date_trunc('month', b.break_date)::date   as month,
  b.points,
  b.break_date,
  p.display_name                            as player_name,
  p.club_id,
  c.name                                    as club_name,
  true                                      as self_reported,
  coalesce(b.user_id = (select auth.uid()), false) as is_me
from public.breaks b
join public.profiles p   on p.id = b.user_id
left join public.clubs c on c.id = p.club_id
where b.kind = 'trening'
  and b.break_date_precision = 'dag'
  and p.show_on_leaderboards is true
order by date_trunc('month', b.break_date), b.user_id, b.points desc, b.break_date, b.created_at;

comment on view public.leaderboard_training_best is
  'Beste treningsbreak per spiller og måned, egenrapportert. Bare spillere som har sagt ja til navn.';

-- Timer: samme som før, med is_me lagt til på slutten.
create or replace view public.leaderboard_training_hours as
select
  date_trunc('month', s.session_date)::date       as month,
  p.display_name                                   as player_name,
  p.club_id,
  c.name                                           as club_name,
  round(sum(s.duration_minutes) / 60.0, 1)         as hours,
  count(*)                                         as sessions,
  coalesce(s.user_id = (select auth.uid()), false) as is_me
from public.training_sessions s
join public.profiles p   on p.id = s.user_id
left join public.clubs c on c.id = p.club_id
where p.show_on_leaderboards is true
group by 1, s.user_id, p.display_name, p.club_id, c.name;

-- Lesing for alle, ingen skriving.
revoke all on public.leaderboard_tournament_best, public.leaderboard_training_best from anon, authenticated;
grant select on public.leaderboard_tournament_best, public.leaderboard_training_best to anon, authenticated;
