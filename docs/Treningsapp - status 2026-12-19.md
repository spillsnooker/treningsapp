---
title: Treningsappen for snooker – oppstart
dato: 2026-12-19
status: spesifikasjon, skisser og øvelsesbank ferdig; kontoer gjenstår før koding
prosjekt: Snooker
tags: [snooker, treningsapp, beslutning]
---

# Treningsappen for snooker – oppstart 19.12.2026

Se også [[Treningsapp MOC]] · [[Kravspesifikasjon - treningsappen]] · [[Ovelsesbank - utkast]] · [[Treningsapp - designprompt]]

## Rogers beslutninger
- Full versjon rulles ut uten undersøkelser i forkant. Bruken vurderes etter en stund.
- Driften skal kreve minst mulig av Roger, på linje med nettsiden. Spørsmål og svar i appen tar de vanligste problemene.
- Deling på to nivåer: samlet aktivitet uten navn alltid på, og navn på topplister som et aktivt valg ved opprettelse (GDPR art. 25).
- Turneringsbreaks verifiseres fra CueScore. Spilleren eller turneringslederen fører poengene på nettbrettet.
- Bygges i Claude Code etter spesifikasjon og skisser.
- Lagt til samme dag: bryter for visning (egne, klubb, andre klubber, Norge), egne mål (resultat og deltakelse, f.eks. to RT og NM), påminnelser om NBF-turneringer og påmeldingsfrister, og oppstart med alle registrerte breaks fra 2026 hvis API-et gir dem.
- Mitt forslag, ikke avgjort: spillere uten konto vises uten navn på 2026-lista, med «Er dette deg?».
- Roger er eier og behandlingsansvarlig inntil videre, som for resten av systemet. Ved overføring til NBF eller en klubb går hele ansvaret over til den nye eieren.
- Roger er fagansvarlig for øvelsene (tidligere landslagsansvarlig). Startbanken er 12 øvelser med foreløpige mål per nivå.
- «Send inn»: egne øvelser kan sendes inn som forslag, gås gjennom når det passer.

## Fakta fra CueScore-tråden (sak 2233602)
- Åpent API, brukt i august 2026: /tournament/?id= og deltakerliste.
- Poeng kan føres ball for ball (Jan Otto, 11.08.2026).
- JS-API kun for Network/Nexus.
- Ny e-post sendt 19.12.2026: lagres breaks, kan de hentes, er jevnlige oppslag greit, er spiller-ID fast.

## Test av CueScore-API-et 19.12.2026
- NM Åpen 15 Rød 2026 (62622223): 83 kamper, 36 med breaks, 70 breaks, 25–89.
- NC1 Snooker Åpen aug. 2026 (83608306): 52 spilte kamper, 19 med breaks, 27 breaks, 25–69.
- Breaks per kamp i highBreaksA/highBreaksB som kommaliste. Ikke per frame. Poeng per frame tomme i alle 318 frames i NM.
- Laveste break 25 i begge: grensen er trolig 25.
- Fast playerId i profiladressen. Feltet deadline finnes, også for sesong 2026/27.
- Skyen nådde api.cuescore.com direkte denne gangen (HTTP 200). I september var den sperret (403).

## Leveranser
| Leveranse | Hvor |
|---|---|
| Kravspesifikasjon | [[Kravspesifikasjon - treningsappen]] · https://claude.ai/artifact/YNqiearMJxisrCvJ1cPVfA |
| Tavle med faser og åpne spørsmål | https://claude.ai/artifact/B3Mmnq5VVsKhJSZD65bd2f |
| Skjermskisser, 10 skjermer (Claude Design) | https://claude.ai/artifact/THbx7oqLtGC7r7n8KxHMiR |
| Øvelsesbank, 12 øvelser | [[Ovelsesbank - utkast]] · https://claude.ai/artifact/KsG8KYqayqQxh1W7XcgMbv |
| Designprompt | [[Treningsapp - designprompt]] |
| E-post til CueScore | Gmail, sak «Spørsmål om ratebegrensning … [Ticket#2233602]», sendt 19.12 |

## Kontoer opprettet 19.12.2026
| Tjeneste | Konto | Plan | Merknad |
|---|---|---|---|
| Gmail | spillsnooker.app@gmail.com | Gratis | Personlig tilpasning og tilpassede annonser slått av |
| GitHub | Organisasjon «spillsnooker» (github.com/spillsnooker), eid av rogerstrand147 | Free | Kontakt-e-post spillsnooker.app |
| Supabase | Konto spillsnooker.app, organisasjon «spillsnooker», prosjekt «treningsapp» | Free | Frankfurt (eu-central-1), jxfrimjxdynlgscqbhui.supabase.co. Data API på, automatisk API-tilgang av, RLS på nye tabeller |
| Brevo | Konto spillsnooker.app (Google-innlogging), organisasjon Spillsnooker | Free, 300 e-poster/dag | Reservert mot markedsføring. «Sent with Brevo» i e-postene. Avsender på spillsnooker.no krever DNS hos domene.no |

Passord for Gmail og databasen ligger hos Roger. Ingen kostnad så langt.

Kostnader å følge med på:
- Supabase Free pauser prosjektet etter 7 dager med lite aktivitet, og har ingen automatisk sikkerhetskopi. Pro koster 25 USD/mnd og fjerner begge. Planlagte jobber og en ukentlig eksport via GitHub Actions holder gratisplanen trygg til appen har brukere.
- Brevo Free holder for noen hundre spillere. Starter fra 9 USD/mnd bare ved over 300 e-poster per dag.

## Neste (ved laptop)
1. ~~Opprette kontoer~~ Ferdig 19.12. Gjenstår: adresse for organisasjonen i Brevo, og avsenderdomene spillsnooker.no (DNS).
2. Adresse valgt: app.spillsnooker.no.
3. Deretter økt 1 i Claude Code: database, tilgangsregler, innlogging og tester.

Avklart 19.12: eier (Roger), øvelsesbank (12 øvelser, foreløpige mål), jevnlige oppslag i CueScore (tolkning av svaret fra august, 1–2 min mellom kall).
Venter: svar fra Jan Otto i sak 2233602. Klubbkontakter trengs ved lansering.
