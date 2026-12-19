import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { AppContext, profileComplete } from './lib/app-context'
import { useRoute } from './lib/router'
import { initials } from './lib/format'
import type { Club, Profile } from './lib/types'
import Oppstart, { Logo } from './screens/Oppstart'
import Hjem from './screens/Hjem'
import LoggBreak from './screens/LoggBreak'
import Trening from './screens/Trening'
import Okt from './screens/Okt'
import Profil from './screens/Profil'
import Ovelser from './screens/Ovelser'
import Ovelse from './screens/Ovelse'
import NyOvelse from './screens/NyOvelse'
import Forslag from './screens/Forslag'
import Toppliste from './screens/Toppliste'
import Mal from './screens/Mal'
import Turneringer from './screens/Turneringer'
import Personvern from './screens/Personvern'
import Hjelp from './screens/Hjelp'

type Status = 'idle' | 'sending' | 'sent' | 'error'

// Feil fra innloggingslenken. Supabase sender dem tilbake i adressen (?error_code=… eller #error_code=…).
function linkErrorFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const code = params.get('error_code') ?? hash.get('error_code')
  const error = params.get('error') ?? hash.get('error')
  if (!code && !error) return null
  if (code === 'otp_expired' || error === 'access_denied') {
    return 'Innloggingslenken er brukt eller utløpt. Hver lenke virker bare én gang og i én time. Be om en ny lenke her.'
  }
  return 'Innloggingen gikk ikke. Be om en ny lenke her.'
}

// Feil når lenken ikke kan veksles inn, for eksempel fordi den er åpnet i en annen nettleser.
function linkErrorFromSession(error: { name?: string; message?: string }): string {
  if (error.name === 'AuthPKCECodeVerifierMissingError' || /code verifier/i.test(error.message ?? '')) {
    return 'Lenken må åpnes i samme nettleser som du ba om den i. Be om en ny lenke her, og åpne den på denne enheten.'
  }
  return 'Innloggingen gikk ikke. Lenken kan være brukt eller utløpt. Be om en ny lenke her.'
}

// Fjerner feil og kode fra adressen, så meldingen ikke kommer igjen ved ny lasting.
function cleanUrl() {
  if (window.location.search || window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname)
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [linkError, setLinkError] = useState<string | null>(null)

  useEffect(() => {
    const fromUrl = linkErrorFromUrl()
    const hadCode = new URLSearchParams(window.location.search).has('code')
    // initialize() gir resultatet av innlesingen av lenken, også feilen. getSession() gjør ikke det.
    supabase.auth.initialize().then(async ({ error }) => {
      const { data } = await supabase.auth.getSession()
      setSession(data.session)
      if (fromUrl) setLinkError(fromUrl)
      // Kode i adressen, men ingen innlogging: enten feilet innvekslingen, eller lenken er åpnet i en
      // annen nettleser. I det siste tilfellet ser supabase-js bort fra koden uten å melde feil.
      else if (hadCode && !data.session) {
        setLinkError(linkErrorFromSession(error ?? { name: 'AuthPKCECodeVerifierMissingError' }))
      }
      if (fromUrl || hadCode) cleanUrl()
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (loading) return <main className="side"><p>Laster …</p></main>
  return session ? <Innlogget session={session} /> : <Utlogget linkError={linkError} />
}

// Personvern og spørsmål og svar kan leses uten å logge inn.
function Utlogget({ linkError }: { linkError: string | null }) {
  const route = useRoute()
  if (route === '/personvern' || route === '/hjelp') {
    return (
      <main className="side">
        <p><a href="#/">← Til innloggingen</a></p>
        {route === '/personvern' ? <Personvern /> : <Hjelp />}
      </main>
    )
  }
  return <Innlogging linkError={linkError} />
}

// Innlogging med kode på e-post. Spilleren skriver inn e-postadressen, får en kode på 8 siffer
// og skriver den inn her. Koden virker på alle enheter (i motsetning til lenken, som bare virket
// i nettleseren som ba om den). E-posten har ingen lenker, så Brevo kan ikke legge inn klikksporing.
const KODELENGDE = 8

function Innlogging({ linkError }: { linkError: string | null }) {
  const [email, setEmail] = useState('')
  const [kode, setKode] = useState('')
  const [steg, setSteg] = useState<'epost' | 'kode'>('epost')
  const [status, setStatus] = useState<Status>(linkError ? 'error' : 'idle')
  const [message, setMessage] = useState(linkError ?? '')

  async function sendKode(e?: FormEvent) {
    e?.preventDefault()
    setStatus('sending')
    setMessage('')
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() })
    if (error) {
      setStatus('error')
      setMessage(
        error.status === 429
          ? 'Det er sendt mange koder på kort tid. Vent en stund, opptil en time, og prøv igjen.'
          : 'Vi fikk ikke sendt koden. Sjekk e-postadressen og prøv igjen.',
      )
      return
    }
    setStatus('sent')
    setSteg('kode')
    setKode('')
    setMessage(`Vi har sendt en kode på ${KODELENGDE} siffer til ${email.trim()}. Sjekk også søppelpost.`)
  }

  async function bekreft(e: FormEvent) {
    e.preventDefault()
    if (kode.length !== KODELENGDE) {
      setStatus('error')
      setMessage(`Koden har ${KODELENGDE} siffer.`)
      return
    }
    setStatus('sending')
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: kode, type: 'email' })
    if (error) {
      setStatus('error')
      setMessage(
        error.status === 429
          ? 'For mange forsøk. Vent litt og prøv igjen.'
          : 'Koden stemmer ikke, eller den er brukt eller utløpt. Sjekk sifrene, eller be om en ny kode.',
      )
    }
    // Ved riktig kode tar onAuthStateChange over og viser appen.
  }

  return (
    <main className="side">
      <Logo />
      <h1>Treningsappen</h1>
      {steg === 'epost' ? (
        <>
          <p>Logg inn eller lag konto med e-postadressen din. Du får en kode på e-post. Ingen passord.</p>
          <form onSubmit={sendKode} className="skjema">
            <label htmlFor="email">E-postadresse</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status === 'sending'}
            />
            <button type="submit" className="hovedknapp" disabled={status === 'sending' || !email}>
              {status === 'sending' ? 'Sender …' : 'Send kode'}
            </button>
          </form>
        </>
      ) : (
        <form onSubmit={bekreft} className="skjema">
          <label htmlFor="kode">Kode fra e-posten</label>
          <input
            id="kode"
            className="kodefelt"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={KODELENGDE}
            value={kode}
            onChange={(e) => setKode(e.target.value.replace(/\D/g, '').slice(0, KODELENGDE))}
            disabled={status === 'sending'}
            autoFocus
          />
          <button type="submit" className="hovedknapp" disabled={status === 'sending' || kode.length !== KODELENGDE}>
            {status === 'sending' ? 'Sjekker …' : 'Logg inn'}
          </button>
          <div className="rad">
            <button type="button" className="lenkeknapp" onClick={() => { setSteg('epost'); setStatus('idle'); setMessage('') }}>
              Bytt e-postadresse
            </button>
            <button type="button" className="lenkeknapp" onClick={() => sendKode()} disabled={status === 'sending'}>
              Send ny kode
            </button>
          </div>
        </form>
      )}
      <p role="status" aria-live="polite" className={status === 'error' ? 'feil' : undefined}>
        {message}
      </p>
      <p className="liten">Du må være 13 år eller eldre for å lage konto. <a href="#/personvern">Personvern</a> · <a href="#/hjelp">Spørsmål og svar</a></p>
    </main>
  )
}

function Innlogget({ session }: { session: Session }) {
  const user = session.user
  const [profile, setProfile] = useState<Profile | null>(null)
  const [clubs, setClubs] = useState<Club[]>([])
  const [isFagansvarlig, setIsFagansvarlig] = useState(false)
  const [contactFor, setContactFor] = useState<string[]>([])
  const [feil, setFeil] = useState(false)
  const route = useRoute()

  const reloadProfile = useCallback(async () => {
    const { data, error } = await supabase.from('profiles')
      .select('id, display_name, club_id, years_played, show_on_leaderboards, visibility_chosen_at, age_confirmed_at, newsletter')
      .eq('id', user.id).single()
    if (error) return setFeil(true)
    setProfile(data as Profile)
  }, [user.id])

  useEffect(() => {
    void reloadProfile()
    void supabase.rpc('touch_last_active')
    supabase.from('clubs').select('id, name').order('name').then(({ data, error }) => {
      if (error) return setFeil(true)
      setClubs(data as Club[])
    })
    // Roller og klubbkontaktverv. Spilleren ser bare sine egne (tilgangsregler i databasen).
    supabase.from('app_roles').select('role').then(({ data }) => {
      setIsFagansvarlig((data ?? []).some((r: { role: string }) => r.role === 'fagansvarlig' || r.role === 'admin'))
    })
    supabase.from('club_contacts').select('club_id').eq('user_id', user.id).then(({ data }) => {
      setContactFor((data ?? []).map((r: { club_id: string }) => r.club_id))
    })
  }, [reloadProfile, user.id])

  if (feil) {
    return (
      <main className="side">
        <p className="feil" role="alert">Vi fikk ikke kontakt med databasen. Last siden på nytt om litt.</p>
        <button type="button" onClick={() => supabase.auth.signOut()}>Logg ut</button>
      </main>
    )
  }
  if (!profile) return <main className="side"><p className="svak">Laster …</p></main>
  if (!profileComplete(profile)) return <Oppstart profile={profile} clubs={clubs} onDone={reloadProfile} />

  const [path, query] = route.split('?')
  const params = new URLSearchParams(query ?? '')
  const ovelseMatch = path.match(/^\/ovelse\/([0-9a-f-]{36})(\/rediger)?$/)
  let skjerm
  let aktiv: 'hjem' | 'trening' | 'toppliste' | 'profil' = 'hjem'
  if (path === '/break') skjerm = <LoggBreak />
  else if (path === '/trening/okt') {
    skjerm = <Okt etterpaa={params.has('etterpaa')} ovelse={params.get('ovelse')} key={query ?? 'naa'} />
    aktiv = 'trening'
  }
  else if (path === '/trening') { skjerm = <Trening />; aktiv = 'trening' }
  else if (path === '/ovelser') { skjerm = <Ovelser />; aktiv = 'trening' }
  else if (path === '/ovelser/ny') { skjerm = <NyOvelse key="ny" />; aktiv = 'trening' }
  else if (ovelseMatch && ovelseMatch[2]) { skjerm = <NyOvelse id={ovelseMatch[1]} key={`r-${ovelseMatch[1]}`} />; aktiv = 'trening' }
  else if (ovelseMatch) { skjerm = <Ovelse id={ovelseMatch[1]} key={ovelseMatch[1]} />; aktiv = 'trening' }
  else if (path === '/forslag') { skjerm = <Forslag />; aktiv = 'profil' }
  else if (path === '/toppliste') { skjerm = <Toppliste />; aktiv = 'toppliste' }
  else if (path === '/mal') { skjerm = <Mal />; aktiv = 'hjem' }
  else if (path === '/turneringer') { skjerm = <Turneringer />; aktiv = 'hjem' }
  else if (path === '/personvern') { skjerm = <Personvern />; aktiv = 'profil' }
  else if (path === '/hjelp') { skjerm = <Hjelp />; aktiv = 'profil' }
  else if (path === '/profil') { skjerm = <Profil />; aktiv = 'profil' }
  else skjerm = <Hjem />

  return (
    <AppContext.Provider value={{ user, profile, clubs, reloadProfile, isFagansvarlig, contactFor }}>
      <div className="ramme">
        <header className="appheader">
          <a href="#/" className="logo-lenke"><Logo /></a>
          <span className="rad">
            <a href="#/hjelp" className="hjelpknapp" aria-label="Spørsmål og svar">?</a>
            <a href="#/profil" className="avatar" aria-label="Profil">{initials(profile.display_name)}</a>
          </span>
        </header>
        <main className="innhold">{skjerm}</main>
        <nav className="meny" aria-label="Hovedmeny">
          <a href="#/" aria-current={aktiv === 'hjem' ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
            Hjem
          </a>
          <a href="#/trening" aria-current={aktiv === 'trening' ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" /></svg>
            Trening
          </a>
          <a href="#/toppliste" aria-current={aktiv === 'toppliste' ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 20V10M12 20V4M19 20v-7" /></svg>
            Toppliste
          </a>
          <a href="#/profil" aria-current={aktiv === 'profil' ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
            Profil
          </a>
        </nav>
      </div>
    </AppContext.Provider>
  )
}
