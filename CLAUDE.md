# CLAUDE.md – treningsappen for snooker

Les denne fila før du gjør noe i repoet. Den gjelder i alle økter.

## Hva dette er
En nettapp (PWA) for seriøse snookerspillere i Norge: break-logg, treningslogg, øvelsesbank, egne mål, påminnelser om NBF-turneringer og topplister som også vises på spillsnooker.no.

- Kravspesifikasjon: `docs/Kravspesifikasjon - treningsappen.md` (levende versjon: https://claude.ai/artifact/YNqiearMJxisrCvJ1cPVfA)
- Øvelsesbank, 12 øvelser: `docs/Ovelsesbank - utkast.md`
- Skjermskisser, 10 skjermer: https://claude.ai/artifact/THbx7oqLtGC7r7n8KxHMiR
- Designsystem «spillsnooker.no»: https://claude.ai/artifact/4gjGwWamXhExpBsAJGE2Km (mørk bakgrunn, Inter, lampe #E07A4D bare på hovedknapp og valgt tilstand, filt-lys #2FA86D på lenker og etiketter, gul #E8C33D bare på det som ikke er verifisert)
- Status og beslutninger: `docs/Treningsapp - status 2026-12-19.md`

## Rammer som ligger fast
- Eier og behandlingsansvarlig: Roger André Strand, til tjenesten overføres til NBF eller en klubb. Alt skal kunne overtas uten ombygging.
- Driften skal kreve under én time i måneden. Det som kan automatiseres, automatiseres. Spillerne skal klare seg selv (kode på e-post, selvbetjent eksport og sletting).
- Personvern: samlet aktivitet uten navn er alltid på. Navn på topplister er et aktivt valg ved opprettelse, aldri forhåndsvalgt (GDPR art. 25). Treningsøktene i detalj ser bare spilleren selv. Aldersgrense 13 år. Data i EU.
- Turneringsbreaks vises aldri på turneringslista uten verifisering (CueScore eller godkjenning fra klubbkontakt). Treningsbreaks er merket egenrapportert.
- All tekst i appen på norsk bokmål.

## Kontoer
| Tjeneste | Hva |
|---|---|
| GitHub | Organisasjon `spillsnooker`. Repoet heter `treningsapp` |
| Supabase | Prosjekt `treningsapp`, ref `jxfrimjxdynlgscqbhui`, Frankfurt (eu-central-1), Free-plan |
| Brevo | SMTP for innloggingslenker og månedsbrev, Free (300/dag). Avsender på spillsnooker.no er ikke satt opp ennå |
| Domene | spillsnooker.no hos domene.no. Appen skal ligge på `app.spillsnooker.no` |
| E-post for alle kontoer | spillsnooker.app@gmail.com |

## Teknisk valg
- Vite + React + TypeScript. Få avhengigheter. Velg det vanlige framfor det smarte, så en annen utvikler kan overta.
- Supabase: Postgres, Auth (kode på e-post, 8 siffer, maler i `supabase/templates/`), Edge Functions og planlagte jobber.
- Hosting: GitHub Pages fra repoet, med `app.spillsnooker.no` som eget domene.
- Topplistene på spillsnooker.no leser offentlige visninger (views) i databasen med anon-nøkkelen. Nettsiden ligger i et annet repo (`rogerstrand147/spillsnooker`) og endres ikke uten at Roger ber om det.

## Sikkerhet – absolutte regler
- Radnivåsikkerhet (RLS) på alle tabeller, uten unntak. Automatisk API-tilgang til nye tabeller er slått av i prosjektet, så hver tabell trenger eksplisitte grants.
- Tester for tilgangsreglene skal finnes og passere før noe publiseres: en spiller skal aldri kunne lese eller endre andres private data.
- Hemmeligheter (service role-nøkkel, databasepassord, SMTP-passord, tilgangstokener) skal aldri i repoet, i commits eller i chat. De ligger i `.env.local` (i `.gitignore`) eller i Supabase/GitHub sine hemmeligheter. Roger legger dem inn selv.
- Anon-nøkkelen og prosjektadressen er offentlige og kan stå i frontend-koden.
- Ingen databaseendring uten migrasjonsfil i `supabase/migrations/`.

## CueScore
- API: `https://api.cuescore.com/tournament/?id=<id>` (og `&participants=Participants+list`). NBFs kalender: `https://api.cuescore.com/organization/?id=1000714&season=<år>`.
- Breaks ligger per kamp i `highBreaksA`/`highBreaksB` som kommaliste, bare fra 25 og opp. Påmeldingsfrist i feltet `deadline`. Spillere har fast `playerId`.
- Minst 60 sekunder mellom kall i planlagte jobber. Hent bare turneringer som er ferdige og ikke hentet før. Kilden «CueScore» skal vises ved hvert turneringsbreak.

## Slik jobber vi
- Roger er fagansvarlig og tidligere landslagsansvarlig i snooker, men ikke utvikler. Forklar valg kort og på norsk. Tall framfor retorikk.
- Si fra når noe er et anslag, og hva som må etterprøves.
- Gjør selv det du kan. Be Roger bare om det som krever ham: passord, nøkler, godkjenning av vilkår, DNS hos domene.no.
- Små commits med norsk beskrivelse. Ikke push uten at Roger har sett hva som går ut.
- Avslutt hver økt med å oppdatere `docs/STATUS.md`: hva er gjort, hva gjenstår, hva er usikkert.

## Samarbeid med Cowork
- Les `docs/BESKJEDER.md` ved starten av hver økt, og utfør åpne oppgaver merket «Til Claude Code».
- Steg i nettleseren som Cowork kan gjøre i Rogers Chrome (Supabase-dashbordet, Brevo, Gmail til spillsnooker.app) og kritiske gjennomganger legges som oppgave i `docs/BESKJEDER.md`. Si så til Roger: «Si "se gjennom" i Cowork». Ikke be Roger kopiere tekst mellom Claude Code og Cowork.
- Aldri hemmeligheter eller innloggingslenker i `docs/BESKJEDER.md`.

## Byggeplan (7 økter, anslag)
1. Database, tilgangsregler, innlogging og tester
2. Break-logg, treningslogg og personlige rekorder
3. Øvelsesbank, egne øvelser og «Send inn»
4. Topplister i appen og på spillsnooker.no, med bryter for visning
5. CueScore-henting, breaks fra 2026 og månedsbrev
6. Egne mål og påminnelser om turneringer
7. Spørsmål og svar, personvernerklæring, mobiltest og lansering
