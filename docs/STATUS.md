# Status – treningsappen

Sist oppdatert: 19.12.2026, etter økt 1.

## Kort fortalt
Database, tilgangsregler, offentlige visninger, innlogging med engangslenke og 48 tester er laget og ligger lokalt. **Ingenting er sendt til Supabase eller GitHub.** Det venter på at Roger logger inn i Supabase CLI og godkjenner det som går ut.

## Gjort i økt 1
- Dokumentene kopiert inn: `CLAUDE.md`, og i `docs/` kravspesifikasjonen, øvelsesbanken og statusnotatet fra 19.12.
- Prosjektet satt opp: Vite + React + TypeScript, git (lokalt, 6 commits), `.gitignore` med `.env`, `.env.local` og Supabase sine lokale filer. Supabase CLI (3.7.0) installert i prosjektet og `supabase/` laget.
- Datamodell, tre migrasjoner i `supabase/migrations/`:
  1. `..._tabeller.sql`: klubber, profiler (synlighetsvalg som står tomt til spilleren velger, CueScore-ID), roller, klubbkontakter, turneringer, breaks, treningsøkter, øvelser, øvelsesresultater, mål, påminnelser og utsendte påminnelser. Ny bruker får automatisk en tom profil.
  2. `..._tilgangsregler.sql`: RLS på alle 12 tabeller, eksplisitte grants per kolonne, vakt som gjør at en spiller aldri kan sette sitt eget turneringsbreak som godkjent, og funksjonen `review_break` der klubbkontakten godkjenner eller avviser (ikke sine egne).
  3. `..._offentlige_visninger.sql`: fire visninger for topplister og samlet aktivitet. Ingen user_id, e-post eller CueScore-ID. Navn bare for spillere som har sagt ja.
- Innlogging med engangslenke i `src/App.tsx`. Bare innlogging og utlogging, ingen andre skjermer.
- 48 tester i `tests/db/tilgangsregler.test.ts`, alle grønne. De kjører databasen i minnet (PGlite), uten Docker og uten å røre Supabase. Kontrollert at de slår ut: da jeg med vilje åpnet to regler, feilet 6 tester.
- README med oppsett og drift.

## Hva som går ut til Supabase når du godkjenner
De tre migrasjonene over, og ingenting annet. De lager tabellene, reglene og visningene. De sletter ingenting (prosjektet er tomt). Før push kjører jeg `npx supabase db push --dry-run` og viser deg lista.

Innstillingene i `supabase/config.jsonc` (lenker etter innlogging, minst 60 sekunder mellom lenker) gjelder bare lokalt til de sendes med `supabase config push`. Det gjør jeg ikke uten å spørre.

## Gjenstår
- **Koble CLI til prosjektet** og vise «dry run» (venter på Roger, se under).
- Push av migrasjonene til Supabase, etter godkjenning.
- Legge inn anon-nøkkelen i `.env.local` og teste innlogging mot ekte Supabase.
- I Supabase: sette Site URL og tillatte lenker (`http://localhost:5173`, `https://app.spillsnooker.no`).
- Brevo som SMTP for innloggingslenker. Supabase sin innebygde e-post tåler bare et par e-poster i timen og er ikke til bruk med ekte spillere.
- GitHub: opprette `spillsnooker/treningsapp` og pushe, etter at du har sett hva som går ut.
- Fra spesifikasjonen, men ikke i økt 1: innlogging med Google, eksport og sletting av konto (krever en Edge Function), automatisk sletting etter 24 måneder, de 12 øvelsene i banken (økt 3), lagring av bilder.

## Usikkert – trenger din avgjørelse
1. **Spillere som har sagt nei til navn, på turneringslista.** Jeg har gjort det slik: verifiserte turneringsbreaks vises uten navn, som «Spiller i <klubb>», på samme måte som spillere uten konto. På treningslistene og timelista vises de ikke i det hele tatt. Alternativet er å holde dem helt utenfor turneringslista også.
2. **Samlet aktivitet per klubb i små klubber.** Har en klubb bare én aktiv spiller i en måned, kan hvem som helst se timene hans eller hennes. Forslag: vis klubbtall bare når minst tre spillere har vært aktive. Ikke gjort, fordi spesifikasjonen sier «per klubb, alltid på».
3. **Sesong.** Jeg har antatt 1. august til 31. juli («2026/27»). Må bekreftes mot NBF.
4. **CueScore-ID kan i dag legges inn av hvem som helst.** En spiller kan skrive inn en annens ID og få dennes CueScore-breaks koblet til seg. ID-en kan bare brukes av én konto. Bør løses i økt 5, for eksempel ved at klubbkontakt bekrefter, eller ved at navnet må stemme med CueScore.
5. **Høyeste break** er satt til 155 (mulig med fri ball), ikke 147.
6. **Øvelser delt med klubben** forblir delt med den gamle klubben hvis spilleren bytter klubb. Kan ryddes i økt 3.
7. **Supabase sin kontroll («Security Advisor») vil varsle om visningene** som «security definer view». Det er tilsiktet: de skal vise summer på tvers av spillere. Kolonnene er valgt så de ikke lekker noe, og en test sjekker det.
8. Testene etterligner Supabase sine roller i minnet. De er ikke kjørt mot ekte Supabase. Etter push bør vi gjøre en kort sjekk mot prosjektet med to testkontoer.

## Det du må gjøre selv
1. **Logg inn i Supabase CLI.** I en terminal i `C:\Repos\treningsapp`: `npx supabase login`. Lag tokenet i Supabase under Account → Access Tokens, logget inn som spillsnooker.app. Ikke lim det i chatten.
2. **Koble til prosjektet:** `npx supabase link --project-ref jxfrimjxdynlgscqbhui`. Den spør om databasepassordet. Skriv det inn selv.
3. Si fra, så kjører jeg «dry run» og viser deg hva som går ut før noe pushes.
4. **Anon-nøkkelen:** kopier `.env.example` til `.env.local` og lim inn nøkkelen fra Project Settings → API Keys («anon public» eller «publishable»). Den er offentlig, men legg den inn selv. Eller la meg hente den med CLI etter at du er logget inn.
5. **GitHub:** opprett `spillsnooker/treningsapp` (tomt, privat eller offentlig etter ønske), eller installer `gh` så jeg kan gjøre det. Ingen push før du har sett lista.
6. Ta stilling til punktene under «Usikkert».
