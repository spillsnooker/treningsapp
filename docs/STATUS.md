# Status – treningsappen

Sist oppdatert: 19.12.2026, etter økt 1.

## Kort fortalt
Database, tilgangsregler, offentlige visninger, innlogging med engangslenke og 49 tester er laget og ligger lokalt. **Ingenting er sendt til Supabase eller GitHub.** Det venter på at Roger logger inn i Supabase CLI og godkjenner det som går ut.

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

## Hva som går ut til Supabase når du godkjenner
De tre migrasjonene over, og ingenting annet. De lager tabellene, reglene og visningene. De sletter ingenting (prosjektet er tomt). Før push kjører jeg `npx supabase db push --dry-run` og viser deg lista.

Innstillingene i `supabase/config.jsonc` (lenker etter innlogging, minst 60 sekunder mellom lenker) gjelder bare lokalt til de sendes med `supabase config push`. Det gjør jeg ikke uten å spørre.

## Gjenstår
- **Koble CLI til prosjektet** og vise «dry run» (venter på Roger, se under).
- Push av migrasjonene til Supabase, etter godkjenning. Deretter sjekk med to testkontoer mot ekte Supabase.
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
8. **Sjekk mot ekte Supabase:** gjøres med to testkontoer rett etter push.

## Usikkert
- Testene etterligner Supabase sine roller i minnet. De er ikke kjørt mot ekte Supabase før sjekken i punkt 8 over.

## Det du må gjøre selv
1. **Logg inn i Supabase CLI.** I en terminal i `C:\Repos\treningsapp`: `npx supabase login`. Lag tokenet i Supabase under Account → Access Tokens, logget inn som spillsnooker.app. Ikke lim det i chatten.
2. **Koble til prosjektet:** `npx supabase link --project-ref jxfrimjxdynlgscqbhui`. Den spør om databasepassordet. Skriv det inn selv.
3. Si fra, så kjører jeg «dry run» og viser deg hva som går ut før noe pushes.
4. **Anon-nøkkelen:** kopier `.env.example` til `.env.local` og lim inn nøkkelen fra Project Settings → API Keys («anon public» eller «publishable»). Den er offentlig, men legg den inn selv. Eller la meg hente den med CLI etter at du er logget inn.
5. **GitHub:** opprett `spillsnooker/treningsapp` (tomt, privat eller offentlig etter ønske), eller installer `gh` så jeg kan gjøre det. Ingen push før du har sett lista.
