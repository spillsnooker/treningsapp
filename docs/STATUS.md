# Status – treningsappen

Sist oppdatert: 19.12.2026, etter økt 1.

## Kort fortalt
Database, tilgangsregler, offentlige visninger, innlogging med engangslenke og 49 tester er laget. **Migrasjonene er sendt til Supabase 19.12.2026** etter at Roger godkjente prøvekjøringen, og sjekket med to testkontoer i den ekte databasen (17 av 17 OK). Ingenting er pushet til GitHub.

## Gjort i økt 1
- Dokumentene kopiert inn: `CLAUDE.md`, og i `docs/` kravspesifikasjonen, øvelsesbanken og statusnotatet fra 19.12.
- Prosjektet satt opp: Vite + React + TypeScript, git (lokalt, 6 commits), `.gitignore` med `.env`, `.env.local` og Supabase sine lokale filer. Supabase CLI (3.7.0) installert i prosjektet og `supabase/` laget.
- Datamodell, tre migrasjoner i `supabase/migrations/`:
  1. `..._tabeller.sql`: klubber, profiler (synlighetsvalg som står tomt til spilleren velger, CueScore-ID), roller, klubbkontakter, turneringer, breaks, treningsøkter, øvelser, øvelsesresultater, mål, påminnelser og utsendte påminnelser. Ny bruker får automatisk en tom profil.
  2. `..._tilgangsregler.sql`: RLS på alle 12 tabeller, eksplisitte grants per kolonne, vakt som gjør at en spiller aldri kan sette sitt eget turneringsbreak som godkjent, og funksjonen `review_break` der klubbkontakten godkjenner eller avviser (ikke sine egne).
  3. `..._offentlige_visninger.sql`: fire visninger for topplister og samlet aktivitet. Ingen user_id, e-post eller CueScore-ID. Navn bare for spillere som har sagt ja.
- Innlogging med engangslenke i `src/App.tsx`. Bare innlogging og utlogging, ingen andre skjermer.
- 49 tester i `tests/db/tilgangsregler.test.ts`, alle grønne. De kjører databasen i minnet (PGlite), uten Docker og uten å røre Supabase. Kontrollert at de slår ut: da jeg med vilje åpnet to regler, feilet 6 tester.
- README med oppsett og drift.

## Sendt til Supabase 19.12.2026
- De tre migrasjonene i `supabase/migrations/`, etter prøvekjøring som Roger godkjente. Ingen frødata, roller eller endrede innstillinger for innlogging.
- Kontrollert etterpå (bare lesing): RLS på alle 12 tabeller, 39 policyer, 4 visninger, trigger for nye brukere. Besøkende (anon) kan bare lese klubber, turneringer og de fire visningene.
- Sjekk med to testkontoer: `tests/db/sjekk-mot-supabase.sql`. Kjører alt i én transaksjon som alltid rulles tilbake, så ingenting lagres. Resultat 17 av 17 OK. Etterpå: 0 brukere, 0 profiler, 0 breaks og 0 økter i databasen.
- Kjør sjekken igjen etter hver endring i tilgangsreglene: `npx supabase db query --remote -f tests/db/sjekk-mot-supabase.sql`. Resultatet kommer som en «feilmelding» som starter med RAPPORT.

Merk: denne versjonen av CLI-en går mot en lokal database som standard. Mot Supabase må `--remote` alltid være med.

## Gjenstår
- Legge inn anon-nøkkelen i `.env.local` og teste innlogging mot ekte Supabase.
- I Supabase: sette Site URL og tillatte lenker (`http://localhost:5173`, `https://app.spillsnooker.no`).
- Brevo som SMTP for innloggingslenker. Supabase sin innebygde e-post tåler bare et par e-poster i timen og er ikke til bruk med ekte spillere.
- GitHub: opprette `spillsnooker/treningsapp` og pushe, etter at du har sett hva som går ut.
- Fra spesifikasjonen, men ikke i økt 1: innlogging med Google, eksport og sletting av konto (krever en Edge Function), automatisk sletting etter 24 måneder, de 12 øvelsene i banken (økt 3), lagring av bilder.

## Avgjort av Roger 19.12.2026
1. **Spillere som har sagt nei til navn:** verifiserte turneringsbreaks vises uten navn («Spiller i <klubb>»). På treningslistene og timelista vises de ikke. Slik det er bygd.
2. **Klubbtall i samlet aktivitet:** vises bare de månedene minst 3 spillere har vært aktive i klubben. Aktiv = minst én treningsøkt eller ett break den måneden. Lagt inn i visningen `activity_summary` og testet. Tallene for hele Norge vises alltid.
3. **Sesong:** 1. august til 31. juli, skrevet «2026/27». Bekreftet.
4. **CueScore-ID kan legges inn av hvem som helst:** løses i økt 5.
5. **Høyeste break:** 155 (fri ball). Riktig.
6. **Klubbdelte øvelser ved klubbytte:** ryddes i økt 3.
7. **Varsel fra Security Advisor om visningene:** godtatt.
8. **Sjekk mot ekte Supabase:** gjort med to testkontoer rett etter push, 17 av 17 OK.

## Usikkert
- Innloggingen med engangslenke er ikke prøvd mot ekte Supabase ennå. Den krever anon-nøkkelen i `.env.local` og tillatte lenker i Supabase.

## Det du må gjøre selv
1. ~~Logge inn i Supabase CLI og koble til prosjektet.~~ Gjort 19.12.
2. **Anon-nøkkelen:** kopier `.env.example` til `.env.local` og lim inn nøkkelen fra Project Settings → API Keys («anon public» eller «publishable»). Den er offentlig, så jeg kan også hente den med CLI hvis du vil.
3. **Tillatte lenker i Supabase:** Authentication → URL Configuration. Site URL `http://localhost:5173` nå, og legg til `https://app.spillsnooker.no` under Redirect URLs. Eller la meg sende dem med `supabase config push` (jeg spør først).
4. **GitHub:** opprett `spillsnooker/treningsapp` (tomt, privat eller offentlig etter ønske), eller installer `gh` så jeg kan gjøre det. Ingen push før du har sett lista.
