# Kravspesifikasjon – treningsappen for snooker

Dec 19, 2026 · @Roger André Strand

Fremdrift og åpne spørsmål vises på [tavla for treningsappen](https://claude.ai/artifact/B3Mmnq5VVsKhJSZD65bd2f).

## Formål og rammer

Appen skal gjøre trening og break synlig for seriøse snookerspillere i Norge, og sende trafikk til spillsnooker.no. Den rulles ut som full versjon, og etter en prøveperiode avgjør vi om den skal fortsette.

**Mål**

- Spillerne har ett sted for treningsøvelser, treningslogg og break-historikk.
- Topplister og samlet aktivitet vises på spillsnooker.no, ikke bare i appen.
- Månedlige resultatlister gir spillerne en grunn til å komme tilbake, og peker til nettsiden.

**Rammer som ligger fast**

- Driften skal kreve så lite som mulig av Roger, på linje med nettsiden. Det som kan automatiseres, skal automatiseres.
- Alt skal kunne overtas av en klubb eller koalisjonen uten at noe må bygges om.
- Turneringsbreaks skal verifiseres. Treningsbreaks er egenrapporterte og står på egne lister.
- Ingen spørreundersøkelser i forkant. Vi tilbyr appen og vurderer bruken etterpå.

## Brukere og roller

Appen har fem roller. Fagansvarlig øvelser er en egen rolle, slik at den kan overtas av en annen enn eieren. Roger har rollen inntil videre og går gjennom forslag når det passer.

| Rolle | Hvem | Kan gjøre |
| --- | --- | --- |
| Spiller | Alle fra 13 år med konto | Føre trening og break, se egen historikk, velge synlighet, koble CueScore-profil |
| Besøkende | Alle på spillsnooker.no, uten konto | Se topplister og samlet aktivitet |
| Klubbkontakt | Én eller to per klubb | Godkjenne turneringsbreaks som ikke kommer fra CueScore, se klubbens samlede tall |
| Fagansvarlig øvelser | Roger, til tjenesten overtas | Gå gjennom innsendte øvelser, legge øvelser inn i banken, kvalitetssikre mål per nivå |
| Administrator | Eieren av tjenesten | Utnevne klubbkontakter, rette feil, slette kontoer ved forespørsel |

Aldersgrensen på 13 år gjør at ingen kontoer trenger samtykke fra foreldre. Juniorer under 13 kan vurderes i en senere versjon.

## Funksjoner i full versjon

Full versjon har ti deler. De tre første er kjernen. Uten dem gir topplistene ingen mening.

**1. Konto og profil**

- Innlogging med e-post og engangslenke, eller med Google. Ingen passord å glemme.
- Profil: navn, klubb, år spilt, valgfritt bilde, valgfri spiller-ID fra CueScore.
- Valg av synlighet ved opprettelse (se Personvern og deling).
- Eksport av egne data og sletting av konto, begge selvbetjent.

**2. Break-logg**

- Registrere break: poeng, dato, type (trening eller turnering), klubb og bord.
- Turneringsbreak hentes fra CueScore eller får lenke til kampen og godkjennes av klubbkontakt.
- Personlig rekord oppdateres automatisk, både samlet og per type.
- Milepæler: første 20, 30, 50, 70 og 100, og første century.

**3. Treningslogg**

- Økt med dato, varighet, klubb og øvelser.
- Resultat per øvelse lagres, slik at framgang vises over tid.
- Ukes- og månedstotal for timer og økter.

**4. Øvelsesbank**

- Standardøvelser: line-up, T-line-up, rødkryss, kuler på tid, plassering etter rød, langstøt.
- Hver øvelse har formål, oppstilling som tegning, regler for poeng og mål per nivå.
- Nivåene følger Snookerskolen, slik at appen passer inn i samme søknadsramme.
- Støtbibliotek: forklaring og tegning av grunnstøtene (stopp, trekk, følg, side).
- Egne øvelser: navn, definisjon, hvordan resultatet måles (treff av forsøk, poeng eller tid) og eget mål.
- Oppstillingen legges inn på to måter: tegnet på et bord sett ovenfra, der spilleren plasserer kulene, eller som bilde tatt ovenfra.
- Egne øvelser er private, eller delt med egen klubb. Ingen deling med hele Norge i første versjon, slik at ingen trenger å moderere bilder og tekst nasjonalt.
- Bilder skal vise bordet, ikke personer. Bildet krympes før lagring. En øvelse delt med klubben kan meldes av klubbkontakten.
- «Send inn»: en egen øvelse kan sendes inn som forslag til øvelsesbanken. Forslagene samles i en liste som gås gjennom når det passer, for eksempel et par ganger i året. Det gis ingen frist og ingen varsel ved nye forslag.
- Spilleren får beskjed om dette når forslaget sendes: «Takk. Forslagene gås gjennom et par ganger i året. Du får beskjed hvis øvelsen tas inn.»
- Ved innsending godtar spilleren at øvelsen kan brukes og endres i banken, med navnet hans eller hennes som kilde hvis han eller hun vil.
- Forslaget er fortsatt spillerens egen øvelse, uansett hva som skjer med det.

**5. Statistikk for spilleren**

- Utvikling i høyeste break per måned.
- Antall break over 20, 30 og 50 per måned.
- Treningstimer per uke, og resultat per øvelse over tid.

**6. Topplister og aktivitet på spillsnooker.no**

- Høyeste turneringsbreak: denne sesongen og gjennom tidene.
- Høyeste treningsbreak denne måneden, merket som egenrapportert.
- Flest treningstimer denne måneden.
- Én bryter for visning: egne breaks, egen klubb, en annen klubb eller hele Norge. Samme bryter i appen og på spillsnooker.no.
- Samlet aktivitet uten navn: timer, økter og nye personlige rekorder i Norge denne måneden.

**7. Månedsbrev**

- Sendes automatisk den første i hver måned.
- Inneholder høyeste break, nye personlige rekorder, milepæler og kudos for flest timer.
- Hver spiller får også sin egen måned i tall.
- Alle lenker går til spillsnooker.no. Avmelding med ett klikk.

**8. Egne mål**

- Spilleren setter mål for sesongen eller året, av to typer.
- Resultatmål: høyeste break, antall break over 30, timer trening per uke.
- Deltakelsesmål: for eksempel to regionale turneringer og NM i 2027.
- Framdriften vises på profilen. Deltakelse krysses av automatisk når spilleren står på en deltakerliste i CueScore. At deltakerlister kan hentes fra API-et, er bekreftet i august 2026.
- Målene er private. Spilleren kan velge å vise dem.

**9. Påminnelser om turneringer**

- Kalender med NBFs snookerturneringer: NC, RT, NM og Masters.
- Kilden er NBFs kalender i CueScore, den samme som nullpunktmålingen og årsrapportutkastet bygger på.
- Spilleren velger turneringer eller regioner og får påminnelse før påmeldingsfristen og før turneringen, som varsel på telefonen eller e-post.
- En turnering som er et deltakelsesmål, får påminnelse automatisk.
- Påmeldingsfristen ligger som eget felt i CueScore, testet 19.12.2026. Påminnelsen kan derfor settes ut fra den faktiske fristen.
- Varsler på iPhone krever trolig at appen er lagt på hjemskjermen. Det må testes på begge telefontyper.

**10. Oppstart med breaks fra 2026**

- Gir API-et ut breaks, hentes alle registrerte breaks fra norske snookerturneringer i 2026 før lansering. Da har topplistene innhold fra første dag.
- Spillere uten konto vises uten navn, for eksempel «Spiller i Trondheim Snooker: 87». Ved siden av står «Er dette deg?», som fører til ny konto og kobling til CueScore-profilen.
- Grunnen er regelen om at navn på topplistene er et aktivt valg. Den gjelder også for resultater som er offentlige i CueScore.
- Bare breaks på 25 eller mer kommer med, fordi CueScore ikke har lavere breaks. I NM 2026 og NC1 i august 2026 ble det registrert 97 slike breaks til sammen. Det skal stå på lista at den gjelder breaks fra 25 og opp som er ført i CueScore.

**Utenfor full versjon:** chat mellom spillere, kampregistrering, video, betalingsløsninger og egen app i App Store og Google Play. Appen er en PWA, altså en nettapp som legges på hjemskjermen.

## Personvern og deling

Deling skjer på to nivåer. Samlet aktivitet uten navn er alltid på. Synlighet med navn er et aktivt valg spilleren gjør når kontoen opprettes.

Grunnen er personvernreglene om innebygd personvern (GDPR artikkel 25). Etter dem skal en profil ikke være offentlig som standard, og den registrerte skal selv velge mer deling. Et forhåndsavkrysset «del alt» holder derfor ikke.

| Nivå | Hva vises | Standard |
| --- | --- | --- |
| Samlet, uten navn | Timer, økter og nye rekorder i Norge og per klubb | Alltid på |
| Topplister med navn | Navn, klubb, break og timer | Spilleren velger ved opprettelse |
| Treningsøktene i detalj | Øvelser og resultat per økt | Bare for spilleren selv |

**Skjermbildet ved opprettelse**

- Kan ikke hoppes over.
- Spørsmål: «Vil du stå med navn på topplistene på spillsnooker.no?»
- «Ja» er den tydelige knappen. «Nei» er en vanlig knapp ved siden av.
- Under står i to setninger hva som vises, og at valget kan endres når som helst i innstillingene.

**Krav som må være på plass før lansering**

- Personvernerklæring i appen og på spillsnooker.no, med navn på behandlingsansvarlig.
- Data lagres i EU.
- Spilleren kan selv eksportere og slette alle egne data.
- Konto som ikke har vært brukt på 24 måneder, slettes automatisk etter varsel på e-post.

## Verifisering av turneringsbreaks

Løsning A, henting fra CueScore, er mulig. Det viste en test av API-et 19.12.2026. Godkjenning fra klubbkontakt beholdes for turneringer som ikke ligger i CueScore. Det som gjenstår, er om CueScore godtar jevnlige oppslag (spurt 19.12.2026, sak 2233602).

**Test av API-et 19.12.2026**

| Turnering | Spilte kamper | Kamper med breaks | Breaks registrert | Laveste | Høyeste |
| --- | --- | --- | --- | --- | --- |
| NC1 Snooker Åpen, august 2026 | 52 | 19 | 27 | 25 | 69 |
| NM Åpen 15 Rød, mai 2026 | 83 | 36 | 70 | 25 | 89 |

- Breaks ligger per kamp, som en liste per spiller (feltene highBreaksA og highBreaksB, for eksempel «52,38,30»). Ikke per frame, og uten dato for hvert break. Kampens tidspunkt gir datoen.
- Laveste registrerte break er 25 i begge turneringene. Grensen ser ut til å være 25. Breaks under 25 finnes ikke i CueScore.
- Poeng per frame er tomme i alle 318 frames i NM. Poengene føres altså ikke ball for ball i CueScore.
- Hver spiller har en fast spiller-ID, synlig i adressen til profilen i CueScore. Den kan brukes til koblingen.
- Turneringene har påmeldingsfrist som eget felt (deadline), også de som er satt opp for sesongen 2026/27.
- Ikke kjent: om alle breaks over 25 faktisk blir ført. En kamp uten breaks kan bety at ingen ble gjort, eller at ingen førte dem.

**Det som er kjent**

- CueScore har et åpent API. Deltakerlister er hentet derfra i august 2026, via /tournament/?id= med deltakerlisten.
- CueScore støtter føring ball for ball, men det brukes ikke i NM 2026. Der er breaks ført per kamp.
- CueScore svarte i august ut fra en engangsjobb, med ett til to minutter mellom kallene som god praksis.

**Det som ikke er kjent**

- Om det krever nøkkel eller abonnement. Jevnlige oppslag regnes som greit ut fra svaret i august, med minst ett minutt mellom kallene og bare noen få turneringer i uka.
- Om alle breaks fra 25 og opp blir ført i alle turneringer, også regionale og klubbturneringer.

**Løsning A: henting fra CueScore**

1. Spilleren legger inn spiller-ID fra CueScore i profilen.
2. Etter hver avsluttet norsk turnering henter en planlagt jobb breakene, med god avstand mellom kallene.
3. Breaks som hører til en spiller med kobling, legges inn som verifisert, med lenke til kampen.
4. Kilden «CueScore» står ved hvert turneringsbreak på topplista.

**Løsning B: lenke og godkjenning**

1. Spilleren registrerer breaket og limer inn lenken til kampen i CueScore.
2. Klubbkontakten får varsel og godkjenner eller avviser med ett trykk.
3. Breaket står som «venter» til det er godkjent, og vises ikke på turneringslista før det.

Uansett løsning vises et turneringsbreak aldri på turneringslista uten verifisering.

## Teknisk løsning

Appen er en PWA på et eget underdomene, med Supabase som database og innlogging. Nettsiden blir liggende på GitHub Pages som i dag og henter topplistene fra den samme databasen.

| Del | Løsning | Kostnad per måned |
| --- | --- | --- |
| App | PWA, publisert fra eget repo på GitHub Pages, f.eks. app.spillsnooker.no | 0 kr |
| Database og innlogging | Supabase i EU-region, med tilgangsregler per rad | 0 kr på gratisnivå, ca. 25 USD på betalt nivå |
| Topplister på nettsiden | Offentlige visninger i databasen, lest av spillsnooker.no | 0 kr |
| Planlagte jobber | Supabase-funksjoner: månedsbrev og henting fra CueScore | Inngår |
| E-post | E-posttjeneste med EU-lagring for innlogging og månedsbrev | 0 kr på gratisnivå ved noen hundre mottakere |
| Feilvarsel | Automatisk e-post til eieren når en planlagt jobb feiler | 0 kr |

Alle kostnader er anslag og må sjekkes mot leverandørenes priser før bygging. Gratisnivået hos Supabase kan sette prosjekter på pause etter en periode uten trafikk. Det må undersøkes, og kan avgjøre om betalt nivå trengs fra start.

**Krav til koden**

- Alt i ett repo under en GitHub-organisasjon, ikke under en personlig konto.
- README som forklarer oppsett, drift og overtakelse på én side.
- Automatiske tester for tilgangsreglene: en spiller skal aldri kunne endre andres data.
- Universell utforming etter WCAG 2.1 AA. Om kravet gjelder juridisk for en idrettsklubb, må sjekkes, men det følges uansett.

## Drift med minimalt arbeid

Målet er under én time i måneden for eieren, når appen er i gang. Det er et anslag som må måles etter tre måneder.

| Oppgave | Løst av | Arbeid for eieren |
| --- | --- | --- |
| Ny konto, innlogging, glemt tilgang | Selvbetjent med engangslenke på e-post | Ingen |
| Endre synlighet, eksport, sletting | Selvbetjent i innstillingene | Ingen |
| Godkjenne turneringsbreaks | CueScore automatisk, ellers klubbkontakten | Ingen |
| Månedsbrev og topplister | Planlagt jobb | Ingen |
| Feil i en planlagt jobb | Automatisk varsel på e-post | Rette ved behov |
| Spørsmål fra brukere | Spørsmål og svar i appen først, deretter e-post | Svare på det spørsmål og svar ikke dekker |
| Ny klubbkontakt | Administrator | Ett par minutter per klubb |

**Spørsmål og svar i appen**

Siden skal være søkbar og ligge én tapp unna overalt i appen. Dette er første utkast til spørsmålene:

1. Hvordan lager jeg en konto?
2. Jeg fikk ingen innloggingslenke. Hva gjør jeg?
3. Hvordan legger jeg appen på hjemskjermen på iPhone og Android?
4. Hvem ser breakene og treningen min?
5. Hvordan skjuler jeg meg fra topplistene?
6. Hvorfor vises ikke turneringsbreaket mitt?
7. Hvor finner jeg spiller-ID-en min i CueScore?
8. Hva er forskjellen på trenings- og turneringsbreak?
9. Jeg har byttet klubb. Hvordan endrer jeg det?
10. Hvordan sletter jeg kontoen og alle dataene mine?
11. Hvordan melder jeg meg av månedsbrevet?
12. Jeg har funnet en feil. Hvor sier jeg fra?

Svarene skrives når skjermbildene er ferdige, slik at de stemmer med det spilleren faktisk ser. Spørsmål som kommer inn på e-post mer enn to ganger, legges til i lista.

## Eierskap og overtakelse

Roger er eier og behandlingsansvarlig inntil videre (besluttet 19.12.2026), på samme måte som for resten av systemet. Overføres tjenesten til NBF eller en klubb, går hele ansvaret over til den nye eieren: personvern, kontoer, kostnader og beslutninger.

- **Repo:** i en GitHub-organisasjon for spillsnooker fra dag én. Overtakelse er å legge til en ny eier.
- **Kontoer hos leverandører:** registrert på en felles e-postadresse som kan overføres, ikke på Rogers private adresse.
- **Domene:** spillsnooker.no er i dag registrert på Roger. Underdomenet for appen følger domenet når det overføres.
- **Kostnader:** dekkes av eieren. Er det 0 kr de første månedene, trengs ingen avtale om betaling før det endrer seg.
- **Overleveringsdokument:** README i repoet, personvernerklæringen og denne spesifikasjonen.

## Byggeplan og evaluering

Bygging skjer i Claude Code i sju økter etter at spesifikasjonen og skissene er godkjent. Antall økter er et anslag. Koblingen til CueScore er den største usikkerheten.

1. **Avklaringer:** svar fra CueScore, valg av eier, kontoer hos leverandørene. Ikke koding.
2. **Skisser:** hovedskjermene i Claude Design (opprettelse, logg break, treningsøkt, profil, toppliste, mål).
3. **Økt 1:** database, tilgangsregler, innlogging og tester for tilgangsreglene.
4. **Økt 2:** break-logg, treningslogg og personlige rekorder.
5. **Økt 3:** øvelsesbank med tegninger av oppstillingene.
6. **Økt 4:** topplister i appen og på spillsnooker.no, med bryter for visning og samlet aktivitet.
7. **Økt 5:** verifisering av turneringsbreaks (løsning A eller B), henting av breaks fra 2026 og månedsbrev.
8. **Økt 6:** egne mål og påminnelser om turneringer.
9. **Økt 7:** spørsmål og svar, personvernerklæring, testing på mobil og lansering.
10. **Lansering:** e-post til klubbene og innlegg på spillsnooker.no.

**Evaluering etter seks måneder**

Appen fortsetter hvis minst én av disse er oppfylt. Tallene er forslag og bør bekreftes av Roger før lansering. Til sammenligning: 30 aktive er 18 % av de 166 aktive snookerspillerne i CueScore i 2025, ifølge utkastet til årsrapport.

| Mål | Grense for å fortsette |
| --- | --- |
| Aktive spillere (minst én registrering siste 30 dager) | 30 |
| Klubber med minst én aktiv spiller | 4 av 5 |
| Besøk på topplistene på spillsnooker.no per måned, målt i GoatCounter | 300 |

Treffer ingen av dem, legges appen ned. Dataene eksporteres til spillerne, og kontoene slettes.

## Åpne spørsmål

De tre første må avklares før koding starter.

- [ ] Jevnlige oppslag: Roger vurderer det som greit 19.12.2026, ut fra CueScores svar i august (god praksis, ikke hamre, ett til to minutter mellom kallene). Det er en tolkning. Svaret på e-posten fra 19.12 bekrefter eller endrer den.
- [ ] Avklart 19.12.2026: Roger er eier og behandlingsansvarlig til tjenesten overføres til NBF eller en klubb.
- [ ] Holder Supabase sitt gratisnivå, eller trengs betalt nivå fra start?
- [ ] Hvilken e-posttjeneste, og holder gratisnivået for månedsbrevet?
- [ ] Hvem er klubbkontakt i hver av de fem klubbene?
- [ ] Navn på appen, og adresse: app.spillsnooker.no eller noe annet?
- [ ] Grensene for evaluering etter seks måneder: er 30 aktive spillere riktig nivå?
- [ ] Automatisk sletting etter 24 måneder uten bruk: riktig lengde?
- [ ] Skal juniorer under 13 år med i en senere versjon, med samtykke fra foreldre?
- [ ] Øvelsene er avklart 19.12.2026: startbanken er de 12 i «Øvelsesbank – utkast». Målene per nivå er godkjent som foreløpige samme dag.
- [ ] Føres breaks fra 25 og opp i alle regionale turneringer og klubbturneringer, eller bare i NC og NM? Kan telles i API-et før lansering.
- [ ] Avklart 19.12.2026: påmeldingsfristen ligger som eget felt (deadline) i CueScore.
- [ ] Virker varsler fra appen på både iPhone og Android? Må testes.
- [ ] Hvor stor lagringsplass trenger bilder av egne øvelser, og holder gratisnivået? Anslag: under 200 kB per bilde etter krymping.
- [ ] Avklart 19.12.2026: Roger går gjennom innsendte øvelser og kvalitetssikrer øvelsesbanken, som tidligere landslagsansvarlig for snooker, til tjenesten er overtatt av en klubb eller NBF.
