// Spørsmål og svar (kravspesifikasjonen, «Drift med minimalt arbeid»). Søkbar, én tapp unna overalt.
// Spørsmål som kommer på e-post mer enn to ganger, legges til her.
import { useState } from 'react'
import { KONTAKT } from './Personvern'

type Svar = { s: string; a: string }

const SPORSMAAL: Svar[] = [
  { s: 'Hvordan lager jeg en konto?', a: 'Skriv e-postadressen din på innloggingssiden og trykk «Send kode». Du får en kode på 8 siffer på e-post. Skriv den inn, så er du inne. Første gang velger du navn, klubb og om navnet ditt skal stå på topplistene. Du må være 13 år eller eldre.' },
  { s: 'Jeg fikk ingen kode. Hva gjør jeg?', a: 'Sjekk søppelpost og kampanjer. Vent et par minutter. Har du bedt om mange koder på kort tid, må du vente opptil en time før du kan få en ny. Hver kode virker bare én gang. Har du trykket «Meld deg av» i en e-post fra appen, kan adressen din være sperret for flere e-poster. Send e-post til ' + KONTAKT + ', så opphever vi det.' },
  { s: 'Kan jeg trykke «Meld deg av» i e-posten med koden?', a: 'Nei, ikke gjør det. E-posttjenesten sperrer da adressen din, og du får ingen flere koder. Vil du slutte å få månedsbrevet, slår du det av under Profil. Har du trykket allerede, send e-post til ' + KONTAKT + ', så opphever vi sperren.' },
  { s: 'Hvordan legger jeg appen på hjemskjermen på iPhone og Android?', a: 'iPhone: åpne appen i Safari, trykk Del-knappen (firkanten med pil opp) og velg «Legg til på Hjem-skjerm». Android: åpne appen i Chrome, trykk menyen (tre prikker) og velg «Installer app» eller «Legg til på startskjermen».' },
  { s: 'Hvem ser breakene og treningen min?', a: 'Treningsøktene, notatene, målene og påminnelsene ser bare du. Breakene og timene dine vises med navn på topplistene bare hvis du har valgt det. Verifiserte turneringsbreaks vises uansett, men uten navn hvis du har sagt nei. Samlet aktivitet uten navn vises alltid.' },
  { s: 'Hvordan skjuler jeg meg fra topplistene?', a: 'Gå til Profil, og slå av «Vis navnet mitt på topplistene» under Innstillinger. Det virker med en gang, både i appen og på spillsnooker.no.' },
  { s: 'Hvorfor vises ikke turneringsbreaket mitt?', a: 'Turneringsbreaks må være verifisert. Har du koblet kontoen til CueScore, kommer breakene automatisk noen timer etter at turneringen er ferdig. CueScore har bare breaks fra 25 og opp, og bare de som er ført i kampen. Et break du har logget selv, står som «venter» til klubbkontakten har godkjent det.' },
  { s: 'Hvor finner jeg spiller-ID-en min i CueScore?', a: 'Åpne profilen din på cuescore.com. Adressen slutter med et tall, for eksempel cuescore.com/player/Ola+Nordmann/1234567. Lim inn hele adressen under Profil → CueScore. Navnet ditt i appen må være likt navnet i CueScore, og du må ha spilt en norsk snookerturnering fra 2026.' },
  { s: 'Hva er forskjellen på trenings- og turneringsbreak?', a: 'Treningsbreaks fører du selv. De er merket egenrapportert og kontrolleres ikke. Turneringsbreaks er verifisert, enten fra CueScore eller av klubbkontakten, og bare de kommer på turneringslista.' },
  { s: 'Jeg har byttet klubb. Hvordan endrer jeg det?', a: 'Gå til Profil, velg ny klubb under Innstillinger og trykk «Lagre endringer». Øvelser du har delt med den gamle klubben, blir private igjen.' },
  { s: 'Hvordan sletter jeg kontoen og alle dataene mine?', a: 'Gå til Profil → Innstillinger → «Slett kontoen». Alt slettes med en gang og kan ikke hentes tilbake. Last gjerne ned dataene dine først. Turneringsbreaks fra CueScore blir stående uten navn, fordi de er offentlige resultater.' },
  { s: 'Hvordan melder jeg meg av månedsbrevet?', a: 'Trykk på lenken nederst i brevet, eller slå av «Månedsbrev på e-post» under Profil → Innstillinger.' },
  { s: 'Jeg har funnet en feil. Hvor sier jeg fra?', a: 'Send e-post til ' + KONTAKT + '. Skriv hva du gjorde, hva som skjedde, og hvilken telefon eller nettleser du bruker.' },
]

const norm = (t: string) => t.toLowerCase().normalize('NFKD')

export default function Hjelp() {
  const [sok, setSok] = useState('')
  const ord = norm(sok).split(/\s+/).filter(Boolean)
  const treff = SPORSMAAL.filter((x) => ord.every((o) => norm(x.s + ' ' + x.a).includes(o)))

  return (
    <div className="stabel tekstside">
      <h1 className="liten-tittel">Spørsmål og svar</h1>
      <label htmlFor="sok" className="etikett">Søk</label>
      <input id="sok" type="search" value={sok} onChange={(e) => setSok(e.target.value)} placeholder="For eksempel CueScore eller slette" autoComplete="off" />
      {treff.length === 0 && <p className="svak">Ingen svar passer. Send e-post til <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a>.</p>}
      <div className="stabel liten-gap">
        {treff.map((x) => (
          <details key={x.s} className="kort" open={ord.length > 0 && treff.length <= 3}>
            <summary>{x.s}</summary>
            <p>{x.a}</p>
          </details>
        ))}
      </div>
      <p className="liten"><a href="#/personvern">Personvern</a> · <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a></p>
    </div>
  )
}
