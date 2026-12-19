-- Økt 1: offentlige visninger (views) for topplister og samlet aktivitet.
-- Leses av appen og av spillsnooker.no med anon-nøkkelen.
--
-- Visningene kjører med eierens rettigheter (ikke security_invoker), fordi de skal vise tall på
-- tvers av spillere som ellers er skjult av RLS. Derfor velges kolonnene her med omhu:
--   * Ingen user_id, e-post eller CueScore-ID.
--   * Navn bare når spilleren har sagt ja (show_on_leaderboards = true).
--   * Treningsøkter i detalj vises aldri. Bare summer.
-- Supabase sin «linter» vil merke disse som «security definer view». Det er tilsiktet.

-- Sesong: 1. august til 31. juli, skrevet «2026/27». ANTAKELSE, må bekreftes mot NBF.

-- ---------------------------------------------------------------------------
-- Turneringsbreaks: bare verifiserte. Uten navn når spilleren ikke har sagt ja
-- eller ikke har konto («Spiller i <klubb>»).
-- ---------------------------------------------------------------------------
create view public.leaderboard_tournament_breaks as
select
  b.id,
  b.points,
  b.break_date,
  case when extract(month from b.break_date) >= 8
       then extract(year from b.break_date)::int || '/' || lpad(((extract(year from b.break_date)::int + 1) % 100)::text, 2, '0')
       else (extract(year from b.break_date)::int - 1) || '/' || lpad((extract(year from b.break_date)::int % 100)::text, 2, '0')
  end                                                    as season,
  (p.show_on_leaderboards is true)                       as named,
  case when p.show_on_leaderboards is true then p.display_name end as player_name,
  b.club_id,
  c.name                                                 as club_name,
  t.name                                                 as tournament_name,
  b.source,                                              -- «cuescore» vises som kilde
  case when p.show_on_leaderboards is true then b.cuescore_match_url end as cuescore_match_url
from public.breaks b
left join public.profiles p    on p.id = b.user_id
left join public.clubs c       on c.id = b.club_id
left join public.tournaments t on t.id = b.tournament_id
where b.kind = 'turnering'
  and b.verification_status = 'godkjent';

comment on view public.leaderboard_tournament_breaks is
  'Verifiserte turneringsbreaks. Navn bare for spillere som har sagt ja. Fra CueScore: bare breaks fra 25 og opp.';

-- ---------------------------------------------------------------------------
-- Treningsbreaks: egenrapporterte, bare spillere som har sagt ja til navn.
-- ---------------------------------------------------------------------------
create view public.leaderboard_training_breaks as
select
  b.id,
  b.points,
  b.break_date,
  date_trunc('month', b.break_date)::date as month,
  p.display_name                          as player_name,
  b.club_id,
  c.name                                  as club_name,
  true                                    as self_reported
from public.breaks b
join public.profiles p    on p.id = b.user_id
left join public.clubs c  on c.id = b.club_id
where b.kind = 'trening'
  and p.show_on_leaderboards is true;

comment on view public.leaderboard_training_breaks is 'Treningsbreaks, egenrapportert. Bare spillere som har sagt ja til navn.';

-- ---------------------------------------------------------------------------
-- Treningstimer per spiller og måned: bare spillere som har sagt ja til navn.
-- ---------------------------------------------------------------------------
create view public.leaderboard_training_hours as
select
  date_trunc('month', s.session_date)::date       as month,
  p.display_name                                   as player_name,
  p.club_id,
  c.name                                           as club_name,
  round(sum(s.duration_minutes) / 60.0, 1)         as hours,
  count(*)                                         as sessions
from public.training_sessions s
join public.profiles p   on p.id = s.user_id
left join public.clubs c on c.id = p.club_id
where p.show_on_leaderboards is true
group by 1, s.user_id, p.display_name, p.club_id, c.name;

comment on view public.leaderboard_training_hours is 'Treningstimer per måned. Bare spillere som har sagt ja til navn.';

-- ---------------------------------------------------------------------------
-- Samlet aktivitet uten navn: alltid på. Per måned for hele Norge og per klubb.
-- scope = 'norge' (club_id er null) eller 'klubb'.
-- Ny personlig rekord = et break som er høyere enn alle spillerens tidligere breaks
-- (det første breaket regnes ikke som rekord).
-- Aktiv spiller = har ført minst én treningsøkt eller ett break den måneden.
-- Personvern (besluttet av Roger 19.12.2026): en klubb vises bare de månedene minst
-- 3 spillere har vært aktive i klubben, så ingen enkeltspiller kan leses ut av klubbtallene.
-- ---------------------------------------------------------------------------
create view public.activity_summary as
with sessions as (
  select date_trunc('month', s.session_date)::date as month,
         coalesce(s.club_id, p.club_id)            as club_id,
         s.user_id,
         s.duration_minutes
  from public.training_sessions s
  left join public.profiles p on p.id = s.user_id
),
ranked as (
  select b.user_id, b.club_id, b.break_date, b.points,
         max(b.points) over (partition by b.user_id order by b.break_date, b.created_at, b.id
                             rows between unbounded preceding and 1 preceding) as previous_best
  from public.breaks b
  where b.user_id is not null
    and (b.kind = 'trening' or b.verification_status = 'godkjent')
),
records as (
  select date_trunc('month', break_date)::date as month, club_id
  from ranked
  where previous_best is not null and points > previous_best
),
active as (
  select month, club_id, user_id from sessions
  union
  select date_trunc('month', break_date)::date, club_id, user_id from ranked
),
a_agg as (
  select month,
         case when grouping(club_id) = 1 then 'norge' else 'klubb' end as scope,
         case when grouping(club_id) = 1 then null else club_id end    as club_id,
         count(distinct user_id)                as active_players
  from active
  group by grouping sets ((month), (month, club_id))
),
s_agg as (
  select month,
         case when grouping(club_id) = 1 then 'norge' else 'klubb' end as scope,
         case when grouping(club_id) = 1 then null else club_id end    as club_id,
         round(sum(duration_minutes) / 60.0, 1) as hours,
         count(*)                               as sessions
  from sessions
  group by grouping sets ((month), (month, club_id))
),
r_agg as (
  select month,
         case when grouping(club_id) = 1 then 'norge' else 'klubb' end as scope,
         case when grouping(club_id) = 1 then null else club_id end    as club_id,
         count(*) as new_personal_records
  from records
  group by grouping sets ((month), (month, club_id))
)
select
  a.month,
  a.scope,
  a.club_id,
  c.name                                        as club_name,
  coalesce(s.hours, 0)                          as hours,
  coalesce(s.sessions, 0)                       as sessions,
  a.active_players,
  coalesce(r.new_personal_records, 0)           as new_personal_records
from a_agg a
left join s_agg s
  on s.month = a.month and s.scope = a.scope and s.club_id is not distinct from a.club_id
left join r_agg r
  on r.month = a.month and r.scope = a.scope and r.club_id is not distinct from a.club_id
left join public.clubs c on c.id = a.club_id
where a.scope = 'norge'
   or (a.club_id is not null and a.active_players >= 3);

comment on view public.activity_summary is 'Samlet aktivitet uten navn per måned: timer, økter, aktive spillere og nye personlige rekorder. Klubber bare med minst 3 aktive.';

-- ---------------------------------------------------------------------------
-- Grants: lesing for alle. Ingen skriving.
-- ---------------------------------------------------------------------------
revoke all on public.leaderboard_tournament_breaks, public.leaderboard_training_breaks,
              public.leaderboard_training_hours, public.activity_summary from anon, authenticated;
grant select on public.leaderboard_tournament_breaks, public.leaderboard_training_breaks,
                public.leaderboard_training_hours, public.activity_summary to anon, authenticated;
