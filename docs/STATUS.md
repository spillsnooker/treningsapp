# Status – treningsappen

Sist oppdatert: 19.12.2026, økt 7 (personvern, spørsmål og svar, eksport og sletting, publisering forberedt).

## Kort fortalt
Database, tilgangsregler, offentlige visninger, innlogging med engangslenke og 49 tester er laget. **Migrasjonene er sendt til Supabase 19.12.2026** etter at Roger godkjente prøvekjøringen, og sjekket med to testkontoer i den ekte databasen (17 av 17 OK). Koden ligger på GitHub i spillsnooker/treningsapp.

## Økt 3 – 19.12.2026
**Gjort**
- Migrasjon `20261219170000_okt3_ovelser.sql`, **sendt til Supabase 19.12** etter godkjenning. Kontrollert etterpå: 12 bankøvelser med tegning (2 foreløpige), privat bøtte `ovelsesbilder` med 4 tilgangsregler, de tre nye funksjonene kan ikke kjøres av besøkende, og trigger for klubbytte finnes. Sjekken med to testkontoer: 17 av 17 OK.
  - Tegninger av oppstillingene i banken (kuleplassering i `setup`). T-line-up og Korset er merket foreløpige, fordi de skal tegnes med Rogers oppstilling.
  - Egne øvelser med tegning eller bilde. Bilder ligger i spillerens egen mappe, høyst 300 kB, og kan bare ses av dem som kan se øvelsen.
  - «Send inn»: status «innsendt» settes av databasen. Fagansvarlig får lista med `list_submissions()` og tar inn eller avslår med `review_submission()`. Tatt inn gir en kopi i banken med mål per nivå og navnet som kilde hvis spilleren ville. Spillerens øvelse er uendret.
  - Klubbkontakt kan fjerne en øvelse fra klubben (`remove_club_exercise`). Eieren beholder den, men kan ikke dele den med klubben igjen.
  - Klubbytte: øvelser delt med den gamle klubben blir private (punkt 6 fra økt 1).
- 22 nye tester i `tests/db/okt3.test.ts`, 85 til sammen, alle grønne. Testen av bildene fant en feil før sending: regelen for å lese bilder sammenlignet med øvelsens navn i stedet for filnavnet.
- Skjermer: Øvelser (mine, klubbens, banken), Øvelse (skisse 5, med «Start øvelsen»), Ny og Endre øvelse (skisse 10, tegn eller bilde), Innsendte forslag (bare fagansvarlig). Bildet krympes i nettleseren til høyst 1280 punkter, og EXIF med GPS-posisjon forsvinner.

**Prøvd innlogget 19.12 (testkontoen)**
- Lista over øvelser, og visningen av Line-up med 15 røde, T-line-up og Korset med tegning, mål og gul merknad om foreløpige mål og oppstilling.
- Ny øvelse: kuler plassert og fjernet på bordet, delt med klubben, sendt inn med navn som kilde. Takketeksten fra kravspesifikasjonen vises, og øvelsen viser status «Sendt inn som forslag».
- «Start øvelsen» åpner en treningsøkt med øvelsen lagt til.
- Bytte til bilde: et testbilde på 2400 × 1200 ble krympet til 1280 × 640, lastet opp i testkontoens egen mappe og vist på øvelsen.

**Mine valg som bør bekreftes**
- Sletter eieren en øvelse som er delt med klubben, slettes også resultatene andre har ført på den. Spilleren får en advarsel.
- Bildet tas ikke med inn i banken. Der tegnes oppstillingen.
- Spilleren ser status på øvelsen sin, men får ingen e-post når forslaget tas inn.
- Fagansvarlig kan ennå ikke endre målene på øvelser som allerede ligger i banken, i appen.

- Fagansvarlig (testkontoen fikk rollen midlertidig, godkjent av Roger): forslaget viste bilde, innsender og «vil stå som kilde». Tatt inn med målene 3/5/7 ble det nr. 13 i banken med «Forslag fra Test Testesen» og gule foreløpige mål. Spilleren så «Tatt inn i øvelsesbanken».
- Ryddet etterpå: testøvelsen slettet i appen (bildet med), bankkopien nr. 13 og den midlertidige rollen fjernet. Databasen har 12 bankøvelser, 0 egne øvelser, 0 bilder og 0 roller.

- T-line-up og Korset tegnet på nytt etter Rogers oppstilling (godkjent 19.12, via BESKJEDER), med ny tekst. Migrasjonene `20261219180000_oppstilling_tline_korset.sql` og `20261219181000_tekst_tline_korset.sql` er sendt til Supabase 19.12. Merket «foreløpig» er fjernet.
  - T-line-up: 10 røde mellom blå og svart (5 på hver side av rosa) og 5 på tvers gjennom rosa. Fordi rosa står midt i tverraden, står 3 røde på den ene siden og 2 på den andre. **Claude Codes valg.**
  - Korset: 7 røde mellom blå og svart (4 før rosa, 3 etter) og 8 på tvers gjennom blå (4 på hver side). **Fordelingen er Claude Codes forslag**, Roger justerer den hvis den er feil.

**Roller**
- Roger har rollen fagansvarlig på sin egen konto, lagt inn 19.12.2026 med hans godkjenning. Det er den eneste rollen i databasen. Testkontoen har ingen rolle.
- Slik gis rollen på nytt, for eksempel ved overføring til NBF eller en klubb. Personen logger inn i appen først, så kjøres dette i SQL-editoren i Supabase:
  ```sql
  insert into public.app_roles (user_id, role)
  select id, 'fagansvarlig' from auth.users where email = '<e-postadresse>'
  on conflict do nothing;
  ```
  Bytt `'fagansvarlig'` med `'admin'` for administrator. For å fjerne rollen: `delete from public.app_roles where role = 'fagansvarlig' and user_id = (select id from auth.users where email = '<e-postadresse>');`
- E-postadresser skrives ikke i migrasjoner, fordi repoet er offentlig.

**Gjenstår i økt 3**
- Pushe til GitHub etter at Roger har sett lista.

## Økt 2 – 19.12.2026
**Gjort**
- Migrasjon `20261219160000_okt2_rekorder_og_bank.sql`, **sendt til Supabase 19.12** etter godkjenning:
  - De sju klubbene i koalisjonen og de 12 øvelsene i banken med mål per nivå (tegningene kommer i økt 3).
  - Fem visninger med egne tall: `my_personal_records`, `my_record_break`, `my_milestones`, `my_training_totals`, `my_exercise_bests`. Alle kjører med spillerens egne rettigheter (security_invoker), så hver spiller ser bare sine egne. Besøkende uten konto får ikke lese dem.
  - Kontrollert i Supabase etterpå: 7 klubber, 12 bankøvelser, 5 visninger med security_invoker, anon uten lesetilgang. Sjekken med to testkontoer: 17 av 17 OK.
- 14 nye tester i `tests/db/okt2.test.ts`, 63 til sammen, alle grønne.
- Skjermer: oppstart (navn, klubb, år, 13 år+, så synlighetsvalget uten forhåndsvalg), Hjem, Logg break, Trening (summer og siste økter), Treningsøkt (med klokke eller i etterkant, resultat per øvelse med «Beste hittil»), Profil (rekorder, milepæler, mine breaks, synlighetsbryter, navn og klubb, logg ut). Enkel navigasjon med `#/` i adressen. Inter ligger i appen, ikke hos Google.

**Mine valg som bør bekreftes**
- Milepæler 20, 30, 50, 70 og 100, der 100 er «første century».
- Turneringsbreaks som venter teller ikke i rekordene før de er godkjent.
- Skissen sier «Stord Snookerklubb». Riktig navn er «Stord Snooker», og det er brukt.
- Menyen har bare Hjem, Trening og Profil til topplistene (økt 4) og turneringene (økt 6) kommer.

**E-post og innlogging (19.12)**
- Brevo er SMTP i Supabase (lagt inn av Roger). Kontrollert med CLI uten å lese passordet. Innstillingene uten passord ligger i `supabase/config.jsonc`, og passordfeltet peker på miljøvariabelen `SUPABASE_AUTH_SMTP_PASS`. **Ikke kjør `config push` uten at den er satt.**
- Første testlenke via Brevo kom fram i innboksen (ikke søppelpost), men fra `…@13208938.brevosend.com`, og lenken var pakket inn i klikksporing (sendibt2.com). Klikksporing på SMTP kan ikke slås av på gratisplanen (bare etter avtale, ifølge Brevos forum).
- Derfor er innloggingen lagt om til **kode på 8 siffer** i e-posten. Malene `supabase/templates/innloggingskode.html` (Magic link) og `bekreft-konto.html` (Confirm signup) har ingen lenker. Koden virker på alle enheter, så problemet med at lenken bare virket i samme nettleser er borte.
- Malene skal legges inn i Supabase for hånd (Authentication → Emails → Templates), med emnelinjene fra `config.jsonc`. Etterpå skal `config diff` vise 0 forskjeller.

- Testkode sendt 17:01 og sjekket av Cowork: kom i innboksen, SPF, DKIM og DMARC er godkjent, koden har 8 siffer og innholdet har ingen lenker.
- **Brevo legger likevel til** en sporingspiksel for åpning (`sendibt2.com/tr/op`) og `List-Unsubscribe` med ett-klikks avmelding. Følgene:
  - Trykker en spiller «Meld deg av», havner adressen trolig på sperrelisten i Brevo, og spilleren får aldri flere koder. Ikke testet. Hjelpetekst og driftsrutine: se under Brevo → Contacts → Blocklisted.
  - Brevo må stå som databehandler i personvernerklæringen (økt 7), med sporingen, så lenge den ikke kan slås av.
  - Uavklart: om pikselen og avmeldingen kan slås av på Brevo Free. Hvis ikke, bør vi vurdere en annen SMTP-leverandør med drift i EU før lansering.

**Prøvd innlogget i nettleseren 19.12 (testkontoen spillsnooker.app@gmail.com)**
- Innlogging med kode på 8 siffer virker. Ny konto går rett til oppstart.
- Oppstart: stopper uten aldersbekreftelse. Synlighetsvalget vises uten noe forhåndsvalgt. Testkontoen valgte «Nei».
- Logg break: et treningsbreak på 34 ga melding om første break og milepælene 20 og 30. Et turneringsbreak på 72 fikk status «venter», talte ikke i rekorden, og Hjem viste en gul merknad. En lenke som ikke går til cuescore.com ble avvist.
- Treningsøkt: en økt på 90 minutter ført i etterkant, med to øvelser, ga 1,5 t i både uke og måned. Et resultat over maks (150 på Line-up) ble stoppet. «Start økt nå» viser klokka og «Beste hittil: 52», og økta overlever at siden lastes på nytt.
- Profil: riktige rekorder, milepæler og breaks med status. Bryteren for navn på topplistene virker begge veier.
- Sletting av break og økt virker. Etterpå var det 0 breaks, 0 økter og 0 resultater i databasen, og 1 profil (testkontoen, uten navn på topplistene).
- Rettet underveis: «1 økter» heter nå «1 økt», og bryteren har fått et navn som skjermlesere leser opp.
- Ikke prøvd: på ekte mobil, «Bytt e-postadresse» og «Send ny kode», og godkjenning av et turneringsbreak fra en klubbkontakt i appen. Det siste har ingen skjerm ennå, bare tester i databasen.

**Gjenstår i økt 2**
- Ingenting. Pushet til GitHub 19.12.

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
- GitHub Pages med `app.spillsnooker.no`: publisering fra repoet og DNS hos domene.no.
- Fra spesifikasjonen, men ikke i økt 1: innlogging med Google, eksport og sletting av konto (krever en Edge Function), automatisk sletting etter 24 måneder, de 12 øvelsene i banken (økt 3), lagring av bilder.

## Økt 7 – 19.12.2026
**Gjort**
- **Eksport og sletting, selvbetjent** (migrasjon `20261219220000_okt7_personvern.sql`): «Last ned dataene mine» gir en JSON-fil med alt om spilleren. «Slett kontoen» (skriv SLETT) sletter bildene, deretter kontoen og alt som hører til. CueScore-breaks blir stående uten navn. Navnet fjernes fra øvelser som er tatt inn i banken.
- **Sletting etter 24 måneder uten bruk:** appen registrerer bruk (høyst én gang i timen). Jobb hver natt kl. 03.17 sletter kontoer som har vært ubrukt i 24 måneder **og** fikk varsel minst 30 dager før. Varslene sendes fra lansering (`inactive_accounts_to_warn`, `mark_inactivity_warned`). Til da slettes ingenting.
- **Personvernerklæring** i appen (`#/personvern`), og **spørsmål og svar** med søk (`#/hjelp`, alle de 12 spørsmålene). Begge kan leses uten å logge inn, og «?» øverst gir ett trykk dit fra alle skjermer.
- **Månedsbrev av/på** under Profil → Innstillinger.
- **Publisering:** arbeidsflyt `.github/workflows/publiser.yml` (lint, tester, bygg, GitHub Pages ved hver push til main), `public/CNAME` = app.spillsnooker.no, `.env.production` med bare offentlige verdier, manifest og ikoner (rød ball på filt) så appen kan legges på hjemskjermen.
- 147 tester passerer.

**Mobiltest i nettleseren (375 piksler bred, 19.12):** alle 12 skjermene uten vannrett rulling og uten feil. Sletteskjemaet åpner riktig (ikke sendt). Ikke testet på ekte telefoner.

**Publisert 19.–20.12:** https://app.spillsnooker.no svarer over https (GitHub Pages, sertifikat fra Let's Encrypt). DNS er lagt inn av Cowork. Supabase har app-adressen som Site URL.
- **Hendelse:** oppgaven til Cowork ba om å verifisere spillsnooker.no i GitHub-organisasjonen. Det tok domenet fra nettsiden i `rogerstrand147/spillsnooker`, og https://spillsnooker.no var nede i rundt 3 timer (ca. 21.00–00.10). Verifiseringen er fjernet. **Regel:** spillsnooker.no verifiseres ikke i organisasjonen så lenge nettsiden ligger under Rogers personlige konto. TXT-oppføringen `_github-pages-challenge-spillsnooker` kan slettes i cPanel.
- Personvernerklæringen og spørsmål og svar er rettet etter Coworks gjennomgang (20.12). Overføringsgrunnlaget for Supabase er etterprøvd av Cowork: avtalepart er Supabase Pte. Ltd. (Singapore), med tilgang fra Singapore og USA, og grunnlaget er EUs standardkontrakter i databehandleravtalen. Det står nå i erklæringen.
- **CueScore-sjekk 20.12.2026 kl. 07.31:** første runde ferdig, siste kall 05.19. 309 turneringer, 0 ikke hentet, 260 hoppet over, 0 feil. 21 snookerturneringer ferdige (+9), 452 breaks (+200), 89 spillere (+16), 314 deltakere (+194), 0 koblede. RT2 Nord2, NC5 Åpen og RT3 Midt hentet på nytt uten nye breaks, ingen duplikater. Siste døgn: 136 HTTP-svar, alle 200; 799 cron-kjøringer, alle «succeeded». Avvik: «RT1 Snooker Nord2 - AVLYST!» og «RT1 Snooker Vest AVLYST» står som «Upcoming» (start 03.10.2026) og blir aldri ferdige; bør merkes som hoppet over.

**Gjenstår før lansering**
- Etterprøve hvor lenge Supabase Free lagrer logger med IP-adresse (teksten sier nå «en kort periode»).
- Roger: lese personvernerklæringen. Den er ikke juridisk vurdert.
- Linje i kode-e-posten: «Ikke trykk Meld deg av, da får du ingen flere koder.» Malene må legges inn i Supabase på nytt.
- Test på ekte iPhone og Android: logg inn med kode, legg på hjemskjermen, logg break og økt.
- E-posttjeneste for månedsbrev, påminnelser og varsel om sletting. Deretter Edge Function og planlagte jobber for utsending, og `avmelding.html` på spillsnooker.no.
- Personvernerklæring også på spillsnooker.no (krav i spesifikasjonen). Nettsiden endres bare når Roger ber om det.
- Varsel på telefonen (push) er ikke laget.
- Lansering på spillsnooker.no: fjern `noindex` i topplister.html, sitemap, lenke fra forsiden.

## Økt 6 – 19.12.2026
**Gjort** (migrasjon `20261219210000_okt6_mal_og_paminnelser.sql`, sendt til Supabase 19.12 etter Rogers ja)
- **Mål** (skjerm Mine mål, lenke fra Hjem): høyeste break, antall break på 30 eller mer, timer trening i uka (snitt hittil), delta i en bestemt turnering, antall turneringer (eventuelt én type, f.eks. RT). Gjelder inneværende sesong. Private. Framdrift regnes i databasen (`my_goal_progress`). Hjem viser de tre første målene.
- **Deltakelse fra CueScore:** alle som har spilt en kamp i en hentet turnering, lagres i `private.tournament_participants` (ikke lesbar via API-et, «Walk Over» teller ikke). Deltakelsesmål krysses av automatisk når kontoen er koblet til CueScore. Spillere uten breaks lagres nå også, så de kan kobles. De 3 turneringene som alt var hentet, hentes én gang til.
- **Turneringer og påminnelser** (skjerm Turneringer, lenke fra Hjem): kalender med kommende NC, RT, NM og Masters (`upcoming_tournaments`, offentlig). «Påminn meg» per turnering, eller alltid for alle NC, NM, Masters eller RT i en region (regionen leses fra navnet, «RT1 Vest» → Vest). Deltakelsesmål på en turnering gir påminnelse automatisk. Hjem viser frister de neste 14 dagene.
- `due_reminders()` og `mark_reminder_sent()` (bare service role) er klare for utsending på e-post ved lansering. Samme påminnelse sendes aldri to ganger.
- Turneringer som starter innen 45 dager, hentes på nytt én gang i døgnet, så endret påmeldingsfrist kommer med.
- 140 tester passerer. Sjekken mot Supabase: 21 av 21 OK.

**Prøvd i appen 19.12 (testkontoen):** Hjem viser Mine mål og Turneringer. Et mål (break på 60) ble lagret, vist på Hjem og slettet. Kalenderen var tom, fordi ingen kommende turneringer var hentet ennå.

**Mine valg som bør bekreftes:** «break over 30» = 30 eller mer. Påminnelse 3 dager før fristen. Mål kan ikke vises for andre ennå (ingen side for det). Varsel på telefonen er ikke laget, hører til økt 7.

**Rettelse:** «Fant ikke spilleren» ved kobling til CueScore ga svar 500 fra API-et. Ny migrasjon `20261219211000_cuescore_feilkode.sql` gir 400. Spilleren så riktig melding også før.

**Gjenstår**
- Prøv kalenderen og «Påminn meg» når kommende turneringer er hentet.
- Utsending av påminnelser på e-post ved lansering, sammen med månedsbrevet.

## Økt 5 – 19.12.2026
**Gjort**
- **Henting fra CueScore** (migrasjon `20261219200000_okt5_cuescore.sql`). En planlagt jobb i databasen (pg_cron hvert minutt, nettkall med pg_net) henter NBFs kalender for sesongene 2025/26 og 2026/27, deretter hver turnering. Ingen nøkkel eller hemmelighet. Databasen gir aldri ut et nytt kall før det har gått 60 sekunder, i praksis blir det omtrent 2 minutter mellom kallene.
  - Bare snookerturneringer fra 1.1.2026 som har status «Finished», gir breaks. Pool hoppes over. Hver turnering hentes én gang når den er ferdig. Kalenderen for inneværende sesong hentes på nytt én gang i døgnet. Startede turneringer som ikke er ferdige, sjekkes hver sjette time.
  - Breakene lagres som verifisert, kilde CueScore, med lenke til kampen. Klubben fra CueScore vises når klubben ikke er i lista vår. Klubbene i lista får CueScore-ID automatisk når navnet er likt.
  - Feil lagres per turnering (`fetch_error`) og prøves igjen etter seks timer. Kalenderfeil prøves igjen etter en time.
  - Bryter: `update private.cuescore_state set enabled = false;` stopper all henting.
- **Kobling til CueScore-ID:** under Profil limer spilleren inn adressen til profilen sin i CueScore. Godtas når navnet i appen er likt navnet i CueScore (store og små bokstaver og ekstra mellomrom teller ikke) og ingen annen konto har ID-en. Breakene blir da spillerens. Navnebytte som ikke stemmer, fjerner koblingen. Kolonnen kan ikke lenger skrives direkte. Administrator kan fjerne en kobling.
- **«Er dette deg?»** ved anonyme CueScore-rader på topplista i appen, lenke til Profil.
- **Månedsbrevet** (migrasjon `20261219201000_okt5_manedsbrev.sql` og `supabase/functions/_shared/manedsbrev.ts`): din måned i tall (timer, økter, høyeste break, ny rekord, milepæler), Norge samlet, topp 3 turneringsbreak, topp 3 treningsbreak og kudos for flest timer. Navn bare med ja til navn. Avmelding med ett klikk via hemmelig nøkkel per spiller (`unsubscribe_newsletter`). **Ikke sendt**, slik Roger bestemte.
- 129 tester passerer (31 nye). Sjekken mot ekte Supabase etter push: 20 av 20 OK.

**Sendt til Supabase 19.12** etter Rogers ja, med hentingen påslått. Første kall 17:13. Kalenderen for 2025/26 ga 122 turneringer. Hele første runde er anslått til 400–450 kall og rundt 15 timer.

**Prøvd i appen 19.12 (testkontoen):** CueScore-delen under Profil vises. Ugyldig tekst og en ukjent ID gir riktig melding. En vellykket kobling er ikke prøvd i appen, bare i testene, fordi ingen snookerturnering var hentet ennå.

**Gjenstår i økt 5**
- Sjekk i morgen at første runde er ferdig: `select public.cuescore_status();` (krever administratorrolle) eller tellingene i `public.tournaments`. Se etter `fetch_error`.
- Prøv en ekte kobling med en spiller som finnes i CueScore.
- **Ved lansering, månedsbrevet:** velg e-posttjeneste, legg API-nøkkelen inn som hemmelighet i Supabase, lag Edge Function og planlagt jobb den 1. i måneden som bruker `newsletter_general` og `newsletter_recipients`, og lag siden `avmelding.html` på spillsnooker.no (kaller `unsubscribe_newsletter`).
- «Er dette deg?» på spillsnooker.no venter til appen er lansert.
- Varsel på e-post når hentingen feiler (driftskravet) er ikke laget. Feilene ligger i databasen.

**Usikkert**
- CueScore har ikke svart på sak 2233602 om jevnlige oppslag. Tempoet følger svaret fra august (1–2 minutter mellom kallene).
- Navnekoblingen kan misbrukes av noen som gir seg et annet navn i appen. Roger har valgt dette bevisst.
- Påmeldingsfristen for framtidige turneringer hentes bare første gang. Til påminnelsene i økt 6 må den hentes på nytt før fristen.

## Økt 4 – 19.12.2026
**Gjort**
- Migrasjon `20261219190000_okt4_topplister.sql`, **sendt til Supabase 19.12** etter godkjenning. Sjekken med to testkontoer: 17 av 17 OK. Den sjekker nå også at besøkende kan lese de nye visningene.
  - **Usikker dato** (bestemt av Roger): kolonnen `break_date_precision` ('dag' eller 'aar'). Med bare år lagres 1. januar, og appen viser «ca. 2013». Breaket teller i personlige rekorder, men aldri på månedslistene.
  - **Topplister med ett beste break per spiller,** regnet ut i databasen: `leaderboard_tournament_best` (per sesong og «alltid», bare verifiserte, uten navn uten ja) og `leaderboard_training_best` (per måned, bare ja til navn). `leaderboard_training_hours` har fått `is_me`. `is_me` er sann bare for den innloggede spillerens egen rad. Ingen spiller-ID forlater databasen.
  - Klubb på lista = klubben i spillerens profil (for CueScore-breaks uten konto: klubben på breaket).
- 13 nye tester i `tests/db/okt4.test.ts`, 98 til sammen, alle grønne. Testet blant annet at et gammelt break ført inn nå ikke teller som ny rekord denne måneden.
- Skjermer: ny fane **Toppliste** etter skisse 6 (Meg / Min klubb / Annen klubb / Norge, fanene Turnering, Trening og Timer, sesong eller gjennom tidene, samlet aktivitet for samme utvalg). Valgene huskes på enheten. «Logg break» har fått «Jeg husker bare året». Hjem og Profil viser «ca. 2013».

**Prøvd innlogget 19.12 (testkontoen)**
- Logget 47 i dag og 72 med bare året 2013. Meldingen ble «Rekordbreaket ditt er registrert. Forrige rekord var 47.» Hjem viste 47 som beste i desember og 72 «ca. 2013» som personlig rekord.
- Topplista, Trening, Norge: uten navn stod det at du ikke er med og hvor du endrer det. Med navn slått på midlertidig: «Test Testesen (deg)» med egen bakgrunn. «Meg» viste 47, ikke 72 fra 2013. Samlet aktivitet viste 0 nye rekorder, som er riktig.
- Ryddet etterpå: navnet slått av igjen og de to testbreakene slettet. Rogers eget break (72, 1.6.2015) er urørt.

- **spillsnooker.no:** ny side `topplister.html` i repoet `rogerstrand147/spillsnooker`, pushet 19.12 etter Rogers ja (commit 0f7b87b). Ren HTML uten bibliotek. Bryteren har bare Norge og Velg klubb, fordi besøkende ikke er logget inn. Leser de samme offentlige visningene med den offentlige nøkkelen. Prøvd lokalt mot ekte Supabase: alle faner og klubbvalg virker. Med falske rader i nettleseren ble HTML i navn vist som tekst, og en lenke som ikke går til cuescore.com ble ikke klikkbar. Siden er skjult for søkemotorer (`noindex`), står ikke i sitemap og er ikke lenket fra forsiden før appen lanseres.

**Gjenstår i økt 4**
- **Ved lansering, på spillsnooker.no:** fjern `noindex` i `topplister.html`, legg siden i `sitemap.xml` og lenk til den fra forsiden. Bytt «Appen er under utvikling» med lenke til appen.
- «Er dette deg?» ved anonyme turneringsbreaks hører sammen med CueScore-ID i økt 5.
- Breaks kan ikke endres i appen, bare slettes. Vil Roger endre 72-breaket til «ca. 2015», må det slettes og føres på nytt.
- Usikkert: et break med bare år i inneværende år lagres 1. januar og kan regnes som ny rekord i januar i samlet aktivitet. Liten risiko, ikke rettet.

## Innlogging mot Supabase 19.12.2026
- Den offentlige nøkkelen (publishable) er hentet med CLI og ligger i `.env.local`. Ingen hemmelige nøkler er skrevet ut eller lagret.
- `supabase/config.jsonc` er gjort lik prosjektet på alt annet enn lenkeadressene. Grunnen er at en vanlig `config push` ellers ville slått av tofaktorinnlogging og e-postbekreftelse og endret koden i e-posten fra 8 til 6 siffer.
- Sendt med `config push` etter godkjenning: Site URL `http://localhost:5173`, tillatte lenker `http://localhost:5173` og `https://app.spillsnooker.no`. Ingenting annet ble endret.
- Innlogging prøvd og virker: testlenke fra appen til spillsnooker.app@gmail.com, åpnet i samme nettleser, appen viser «Du er logget inn». Kontoen er bekreftet, og profilen har synlighet ikke valgt. Den første lenken feilet med «otp_expired» (trolig brukt eller utløpt). Den andre virket.
- Appen viser nå en norsk melding når lenken ikke virker. Prøvd i nettleserpanelet: «Innloggingslenken er brukt eller utløpt …» når Supabase melder at lenken er brukt eller utløpt, og «Lenken må åpnes i samme nettleser som du ba om den i …» når lenken åpnes i en annen nettleser. (supabase-js ser bort fra koden uten å melde feil i det siste tilfellet, så appen sjekker det selv.)
- **Viktig:** lenken virker bare i den nettleseren som ba om den (PKCE). Ber spilleren om lenken på PC og åpner den på telefonen, feiler innloggingen. Forslag til senere økt: vise også koden på 8 siffer i e-posten og la spilleren skrive den inn i appen. Da virker det på tvers av enheter.
- Når appen flyttes til `app.spillsnooker.no`, må Site URL endres i `config.jsonc` og sendes på nytt.

## GitHub 19.12.2026
- Repoet https://github.com/spillsnooker/treningsapp er opprettet som **offentlig** (Roger valgte det, fordi GitHub Pages bare er gratis for offentlige repoer). `main` er pushet: 12 commits og 35 filer.
- Kontrollert før push: ingen nøkler, tokens, passord eller `.env`-filer i noen commit.
- Gjenopprettingskontakten for Gmail-kontoen er fjernet fra statusnotatet i hele historikken før push (Roger valgte det). Den gamle historikken er slettet lokalt.
- GitHub CLI (`gh`) er installert og logget inn som rogerstrand147. Innloggingen fornyes automatisk.

## Avgjort av Roger 19.12.2026
1. **Spillere som har sagt nei til navn:** verifiserte turneringsbreaks vises uten navn («Spiller i <klubb>»). På treningslistene og timelista vises de ikke. Slik det er bygd.
2. **Klubbtall i samlet aktivitet:** vises bare de månedene minst 3 spillere har vært aktive i klubben. Aktiv = minst én treningsøkt eller ett break den måneden. Lagt inn i visningen `activity_summary` og testet. Tallene for hele Norge vises alltid.
3. **Sesong:** 1. august til 31. juli, skrevet «2026/27». Bekreftet.
4. **CueScore-ID:** løst i økt 5. Roger valgte at koblingen godtas automatisk når navnet i appen er likt navnet i CueScore (risiko: hvem som helst kan skrive inn et annet navn).
5. **Høyeste break:** 155 (fri ball). Riktig.
6. **Klubbdelte øvelser ved klubbytte:** ryddes i økt 3.
7. **Varsel fra Security Advisor om visningene:** godtatt.
8. **Sjekk mot ekte Supabase:** gjort med to testkontoer rett etter push, 17 av 17 OK.

## Usikkert
- Vellykket innlogging er ikke prøvd på nytt med ekte lenke etter at feilmeldingene kom inn. Koden for det tilfellet er uendret, men bør sjekkes neste gang en lenke sendes.

## Det du må gjøre selv
1. ~~Logge inn i Supabase CLI og koble til prosjektet.~~ Gjort 19.12.
2. ~~Anon-nøkkelen og tillatte lenker.~~ Gjort 19.12.
3. ~~Åpne testlenken.~~ Gjort 19.12. Kontoen spillsnooker.app@gmail.com finnes nå i appen. Den kan beholdes som testkonto eller slettes i Supabase under Authentication → Users.
4. ~~GitHub.~~ Gjort 19.12: https://github.com/spillsnooker/treningsapp (offentlig).
