import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

type Status = 'idle' | 'sending' | 'sent' | 'error'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (loading) return <main className="side"><p>Laster …</p></main>
  return session ? <Innlogget session={session} /> : <Innlogging />
}

function Innlogging() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState('')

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
