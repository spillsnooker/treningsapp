// Personvernerklæring. Vises både for innloggede og for den som ikke er logget inn.
// Teksten skal stemme med det appen faktisk gjør. Endres appen, endres teksten.
// Sist gjennomgått: 20.12.2026. Overføringsgrunnlaget for Supabase er etterprøvd 20.12.2026 (DPA med EUs standardkontrakter, 2021/914).

export const KONTAKT = 'spillsnooker.app@gmail.com'

export default function Personvern() {
  return (
    <article className="stabel tekstside">
      <h1 className="liten-tittel">Personvern</h1>
      <p className="svak liten">Sist endret 20. desember 2026</p>

      <h2>Hvem er ansvarlig</h2>
      <p>Behandlingsansvarlig for treningsappen på spillsnooker.no er Roger André Strand. Spørsmål om personvern sendes til <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a>. Appen er ikke et tilbud fra Norges Biljardforbund.</p>

      <h2>Hva vi lagrer om deg</h2>
      <ul>
        <li>E-postadressen din, for innlogging og e-post fra appen.</li>
        <li>Navn, klubb og hvor lenge du har spilt, slik du har skrevet det.</li>
        <li>Breakene, treningsøktene (med notatene dine), øvelsesresultatene, egne øvelser og bilder av oppstillinger, mål og påminnelser du legger inn.</li>
        <li>CueScore-ID hvis du kobler kontoen til CueScore, og turneringsbreakene og deltakelsen som da hentes derfra.</li>
        <li>Valgene dine: om navnet ditt skal stå på topplistene, og om du vil ha månedsbrevet.</li>
        <li>Når du sist brukte appen, så ubrukte kontoer kan slettes.</li>
      </ul>

      <h2>Hvorfor, og hva som gir oss lov</h2>
      <ul>
        <li><strong>For å levere appen</strong> til deg: logge trening og break, regne ut rekorder og mål, sende påminnelser du har bedt om. Grunnlaget er avtalen med deg når du lager konto (personvernforordningen artikkel 6 nr. 1 b).</li>
        <li><strong>Navnet ditt på topplistene</strong> bare hvis du selv har valgt det. Det er aldri forhåndsvalgt, og du kan slå det av når som helst. Grunnlaget er samtykket ditt (artikkel 6 nr. 1 a).</li>
        <li><strong>Samlet aktivitet uten navn</strong>, for eksempel timer trent i Norge eller i en klubb denne måneden. Klubbtall vises bare når minst tre spillere har vært aktive. Grunnlaget er en berettiget interesse i å vise aktiviteten i snookermiljøet (artikkel 6 nr. 1 f).</li>
        <li><strong>Månedsbrevet</strong> med dine egne tall fra forrige måned. Det er slått på når du lager konto, og du kan slå det av under Profil eller med ett klikk i hvert brev. Grunnlaget er en berettiget interesse i å gi deg oversikt over din egen trening (artikkel 6 nr. 1 f).</li>
      </ul>

      <h2>Hvem ser hva</h2>
      <ul>
        <li>Treningsøktene dine i detalj, notatene, målene og påminnelsene ser bare du.</li>
        <li>Breakene og timene dine vises med navn på topplistene i appen og på spillsnooker.no bare hvis du har valgt det.</li>
        <li>Verifiserte turneringsbreaks vises på turneringslista uansett, men uten navn hvis du har sagt nei: «Spiller i [klubb]».</li>
        <li>Egne øvelser er private, med mindre du deler dem med klubben eller sender dem inn til øvelsesbanken.</li>
      </ul>

      <h2>Resultater fra CueScore om spillere uten konto</h2>
      <p>Appen henter offentlige resultater fra norske snookerturneringer i CueScore fra 2026: spillerens navn og spiller-ID i CueScore, klubben og breakene fra 25 og opp. Breakene vises på topplistene uten navn. Navnet lagres bare for at spilleren selv skal kunne koble kontoen sin til breakene, og det lagres så lenge breakene vises i appen. Grunnlaget er en berettiget interesse i å vise verifiserte resultater (artikkel 6 nr. 1 f). Vil du ikke at resultatene dine skal være med, send e-post til <a href={`mailto:${KONTAKT}`}>{KONTAKT}</a>, så sletter vi navnet og breakene dine.</p>

      <h2>Hvem som behandler dataene for oss</h2>
      <ul>
        <li><strong>Supabase</strong> (Supabase Pte. Ltd., Singapore): database, innlogging og lagring av bilder. Dataene ligger på servere i Frankfurt i EU. Supabase og underleverandørene kan få tilgang fra Singapore og USA for drift og support. Overføringen bygger på EUs standardkontrakter i Supabase sin databehandleravtale. Supabase lagrer IP-adressen din i tekniske logger for innlogging og oppslag i en kort periode, for drift og sikkerhet.</li>
        <li><strong>Brevo</strong> (Frankrike): sender e-posten med innloggingskode. Brevo legger inn et usynlig bilde som registrerer om e-posten blir åpnet, og en «Meld deg av»-lenke. Når e-posten åpnes, kan Brevo se tidspunktet og IP-adressen din. Vi bruker ikke dette til noe.</li>
        <li><strong>GitHub</strong> (USA): leverer filene appen består av. GitHub ser IP-adressen din når appen lastes, men ingen data du legger inn i appen. Overføringen bygger på EUs rammeverk for personvern mellom EU og USA.</li>
      </ul>
      <p>Appen bruker ikke informasjonskapsler til sporing eller annonser. Innloggingen og valgene dine lagres i nettleseren din.</p>

      <h2>Hvor lenge</h2>
      <ul>
        <li>Så lenge du har konto. Sletter du kontoen, slettes dataene dine med en gang.</li>
        <li>En konto som ikke er brukt på 24 måneder, slettes. Du får e-post minst 30 dager før.</li>
        <li>Turneringsbreaks fra CueScore blir stående uten navn når en konto slettes, fordi de er offentlige resultater.</li>
      </ul>

      <h2>Rettighetene dine</h2>
      <ul>
        <li>Du kan laste ned alle dataene dine under Profil → Innstillinger.</li>
        <li>Du kan rette navn, klubb og valg under Profil, og slette enkeltbreaks og økter.</li>
        <li>Du kan slette kontoen og alle dataene under Profil → Innstillinger.</li>
        <li>Du kan protestere mot behandling som bygger på berettiget interesse, og trekke tilbake samtykket til navn på topplistene.</li>
        <li>Du kan klage til Datatilsynet hvis du mener vi behandler personopplysninger i strid med reglene.</li>
      </ul>

      <h2>Alder</h2>
      <p>Du må være 13 år eller eldre for å lage konto.</p>
    </article>
  )
}
