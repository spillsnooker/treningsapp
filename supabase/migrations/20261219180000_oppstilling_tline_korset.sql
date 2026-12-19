-- Oppstillingen for T-line-up (nr. 11) og Korset (nr. 12), godkjent av Roger 19.12.2026.
-- Erstatter de foreløpige tegningene fra 20261219170000_okt3_ovelser.sql og fjerner merket «foreløpig».
-- Koordinater: x fra baulkvanten (0) til toppvanten (1), y på tvers (0–1).
-- Merkene: baulklinja x 0,2065 (gul y 0,664, brun 0,5, grønn 0,336); blå 0,5; rosa 0,75; svart 0,9092.

create or replace function pg_temp.ball(c text, x numeric, y numeric) returns jsonb language sql immutable
  as $$ select jsonb_build_object('c', c, 'x', x, 'y', y) $$;
create or replace function pg_temp.colours() returns jsonb language sql immutable as $$
  select jsonb_build_array(
    pg_temp.ball('yellow', 0.2065, 0.664), pg_temp.ball('green', 0.2065, 0.336),
    pg_temp.ball('brown', 0.2065, 0.5), pg_temp.ball('blue', 0.5, 0.5),
    pg_temp.ball('pink', 0.75, 0.5), pg_temp.ball('black', 0.9092, 0.5)) $$;
-- n røde jevnt fordelt på midtlinja mellom x_from og x_to (endepunktene ikke med)
create or replace function pg_temp.reds_line(n int, x_from numeric, x_to numeric) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(pg_temp.ball('red', round(x_from + (x_to - x_from) * i / (n + 1), 4), 0.5)), '[]'::jsonb)
  from generate_series(1, n) i $$;
-- røde på tvers gjennom (x, 0,5), med 0,09 mellomrom (ca. 160 mm)
create or replace function pg_temp.reds_across(x numeric, ys numeric[]) returns jsonb language sql immutable as $$
  select jsonb_agg(pg_temp.ball('red', x, y)) from unnest(ys) y $$;

-- T-line-up: 10 røde på linja blå–svart (5 mellom blå og rosa, 5 mellom rosa og svart)
-- og 5 røde på tvers gjennom rosa (3 på den ene siden, 2 på den andre).
update public.exercises set setup = jsonb_build_object('balls', pg_temp.colours()
    || pg_temp.reds_line(5, 0.5, 0.75) || pg_temp.reds_line(5, 0.75, 0.9092)
    || pg_temp.reds_across(0.75, array[0.23, 0.32, 0.41, 0.59, 0.68])
    || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where sharing = 'bank' and bank_number = 11;

-- Korset: 15 røde. 7 på linja blå–svart (4 mellom blå og rosa, 3 mellom rosa og svart)
-- og 8 på tvers gjennom blå (4 på hver side). Fordelingen er Claude Codes forslag.
update public.exercises set setup = jsonb_build_object('balls', pg_temp.colours()
    || pg_temp.reds_line(4, 0.5, 0.75) || pg_temp.reds_line(3, 0.75, 0.9092)
    || pg_temp.reds_across(0.5, array[0.14, 0.23, 0.32, 0.41, 0.59, 0.68, 0.77, 0.86])
    || jsonb_build_array(pg_temp.ball('white', 0.17, 0.44)))
  where sharing = 'bank' and bank_number = 12;
