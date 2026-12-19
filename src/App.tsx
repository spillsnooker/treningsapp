import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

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
  return session ? <Innlogget session={session} /> : <Innlogging linkError={linkError} />
}

function Innlogging({ linkError }: { linkError: string | null }) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>(linkError ? 'error' : 'idle')
  const [message, setMessage] = useState(linkError ?? '')

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    setStatus('sending')
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
    })
    if (error) {
      setStatus('error')
      setMessage(
        error.status === 429
          ? 'Du har bedt om mange lenker på kort tid. Vent et minutt og prøv igjen.'
          : 'Vi fikk ikke sendt lenken. Sjekk e-postadressen og prøv igjen.',
      )
      return
    }
    setStatus('sent')
    setMessage(`Vi har sendt en innloggingslenke til ${email.trim()}. Åpne e-posten på denne enheten og trykk på lenken.`)
  }

  return (
    <main className="side">
      <h1>Treningsappen</h1>
      <p>Logg inn eller lag konto med e-postadressen din. Du får en lenke på e-post. Ingen passord.</p>
      <form onSubmit={sendLink} noValidate={false}>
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
          {status === 'sending' ? 'Sender …' : 'Send innloggingslenke'}
        </button>
      </form>
      <p role="status" aria-live="polite" className={status === 'error' ? 'feil' : undefined}>
        {message}
      </p>
      <p className="liten">Du må være 13 år eller eldre for å lage konto.</p>
    </main>
  )
}

function Innlogget({ session }: { session: Session }) {
  return (
    <main className="side">
      <h1>Du er logget inn</h1>
      <p>Innlogget som {session.user.email}.</p>
      <p className="liten">Resten av appen bygges i de neste øktene.</p>
      <button type="button" onClick={() => supabase.auth.signOut()}>
        Logg ut
      </button>
    </main>
  )
}
