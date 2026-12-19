# Treningsappen for snooker

Nettapp (PWA) for snookerspillere i Norge: break-logg, treningslogg, øvelsesbank, egne mål, påminnelser om NBF-turneringer og topplister som også vises på spillsnooker.no.

Les `CLAUDE.md` først. Kravene står i `docs/Kravspesifikasjon - treningsappen.md`. Status står i `docs/STATUS.md`.

## Oppsett på en ny maskin

Krever Node 22 eller nyere. Docker trengs ikke.

```
npm install
cp .env.example .env.local     # fyll inn anon-nøkkelen
npm run dev                    # appen på http://localhost:5173
npm test                       # testene for tilgangsreglene
```

## Slik er det bygd

| Del | Hvor |
|---|---|
| Frontend (Vite + React + TypeScript) | `src/` |
| Database: tabeller, tilgangsregler, offentlige visninger | `supabase/migrations/` |
| Tester for tilgangsreglene | `tests/db/` |
| Supabase-oppsett (innlogging, lenker) | `supabase/config.jsonc` |

**Testene** kjører hele databasen i minnet med PGlite (ekte Postgres i WebAssembly). De kjører alle migrasjonene og sjekker som ulike spillere at ingen kan lese eller endre andres private data. De rører aldri Supabase.

**Offentlige tall** (topplister og samlet aktivitet) leses fra visningene `leaderboard_tournament_breaks`, `leaderboard_training_breaks`, `leaderboard_training_hours` og `activity_summary` med anon-nøkkelen.

## Databaseendringer

Ingen endring uten migrasjonsfil. Ny endring:

```
npx supabase migration new kort_navn     # skriv SQL i fila som lages
npm test                                 # må passere
npx supabase db push --dry-run           # vis hva som går ut
npx supabase db push                     # først når det er godkjent
```

## Roller

Spiller, besøkende, klubbkontakt (tabellen `club_contacts`), fagansvarlig øvelser og administrator (tabellen `app_roles`). Roller i `app_roles` settes bare i SQL-editoren i Supabase:

```sql
insert into public.app_roles (user_id, role)
select id, 'admin' from auth.users where email = 'navn@eksempel.no';
```

## Overtakelse

Repoet ligger i GitHub-organisasjonen `spillsnooker`. Supabase-prosjektet ligger i organisasjonen `spillsnooker` hos Supabase. Overtakelse er å legge til ny eier begge steder og bytte hemmeligheter (databasepassord, SMTP, tilgangstokener). Ingen hemmeligheter ligger i repoet.
