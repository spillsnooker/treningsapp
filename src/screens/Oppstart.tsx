// Første gang: navn, klubb og alder, deretter synlighetsvalget (skisse 1).
// Kan ikke hoppes over. Ingenting er forhåndsvalgt (GDPR art. 25).
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Club, Profile } from '../lib/types'

type Props = { profile: Profile; clubs: Club[]; onDone: () => Promise<void> }

export default function Oppstart({ profile, clubs, onDone }: Props) {
  const harProfil = !!profile.display_name && !!profile.age_confirmed_at
  const [steg, setSteg] = useState<'profil' | 'synlighet'>(harProfil ? 'synlighet' : 'profil')
  return steg === 'profil'
    ? <ProfilSteg profile={profile} clubs={clubs} onNext={async () => { await onDone(); setSteg('synlighet') }} />
    : <SynlighetSteg profile={profile} clubs={clubs} onDone={onDone} />
}

function ProfilSteg({ profile, clubs, onNext }: { profile: Profile; clubs: Club[]; onNext: () => Promise<void> }) {
  const [navn, setNavn] = useState(profile.display_name ?? '')
  const [klubb, setKlubb] = useState(profile.club_id ?? '')
  const [aar, setAar] = useState(profile.years_played?.toString() ?? '')
  const [alder, setAlder] = useState(!!profile.age_confirmed_at)
  const [feil, setFeil] = useState('')
  const [lagrer, setLagrer] = useState(false)

  async function lagre(e: FormEvent) {
    e.preventDefault()
    if (!navn.trim()) return setFeil('Skriv navnet ditt.')
    if (!alder) return setFeil('Du må være 13 år eller eldre for å bruke appen.')
    const years = aar === '' ? null : Number(aar)
    if (years !== null && (!Number.isInteger(years) || years < 0 || years > 90)) return setFeil('Antall år må være et helt tall fra 0 til 90.')
    setLagrer(true)
    const { error } = await supabase.from('profiles').update({
      display_name: navn.trim(),
      club_id: klubb || null,
      years_played: years,
      age_confirmed_at: profile.age_confirmed_at ?? new Date().toISOString(),
    }).eq('id', profile.id)
    setLagrer(false)
    if (error) return setFeil('Vi fikk ikke lagret. Prøv igjen.')
    await onNext()
  }

  return (
    <main className="side">
      <Logo />
      <h1>Velkommen</h1>
      <p className="svak">Fortell litt om deg selv før du starter.</p>
      <form onSubmit={lagre} className="skjema">
        <label htmlFor="navn">Navn</label>
        <input id="navn" autoComplete="name" value={navn} onChange={(e) => setNavn(e.target.value)} maxLength={80} required />

        <label htmlFor="klubb">Klubb</label>
        <select id="klubb" value={klubb} onChange={(e) => setKlubb(e.target.value)}>
          <option value="">Ingen av disse</option>
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <label htmlFor="aar">År du har spilt snooker <span className="svak">(valgfritt)</span></label>
        <input id="aar" inputMode="numeric" value={aar} onChange={(e) => setAar(e.target.value.replace(/\D/g, ''))} maxLength={2} />

        <label className="avkryss">
          <input type="checkbox" checked={alder} onChange={(e) => setAlder(e.target.checked)} />
          <span>Jeg er 13 år eller eldre</span>
        </label>

        <p role="alert" className="feil">{feil}</p>
        <button type="submit" className="hovedknapp" disabled={lagrer}>{lagrer ? 'Lagrer …' : 'Neste'}</button>
      </form>
    </main>
  )
}

function SynlighetSteg({ profile, clubs, onDone }: { profile: Profile; clubs: Club[]; onDone: () => Promise<void> }) {
  const [lagrer, setLagrer] = useState(false)
  const [feil, setFeil] = useState('')
  const klubb = clubs.find((c) => c.id === profile.club_id)?.name

  async function velg(ja: boolean) {
    setLagrer(true)
    const { error } = await supabase.from('profiles').update({
      show_on_leaderboards: ja,
      visibility_chosen_at: new Date().toISOString(),
    }).eq('id', profile.id)
    setLagrer(false)
    if (error) return setFeil('Vi fikk ikke lagret valget. Prøv igjen.')
    await onDone()
  }

  return (
    <main className="side">
      <Logo />
      <p className="etikett">Ett valg før du starter</p>
      <h1>Vil du stå med navn på topplistene på spillsnooker.no?</h1>
      <p className="svak">
        Med navn vises du med klubb, break og treningstimer. Samlet aktivitet i Norge vises alltid, men uten navn.
      </p>
      <div className="kort eksempel" aria-label="Eksempel på hvordan du vises med navn">
        <span className="svak">Slik ser det ut</span>
        <div className="rad">
          <span><strong>{profile.display_name}</strong><br /><span className="svak">{klubb ?? 'Ingen klubb'}</span></span>
          <span className="stort-tall">64</span>
        </div>
      </div>
      <p className="svak liten">Du kan endre valget når som helst under Profil. Treningsøktene dine i detalj ser bare du.</p>
      <p role="alert" className="feil">{feil}</p>
      <div className="knapperad">
        <button type="button" className="hovedknapp" disabled={lagrer} onClick={() => velg(true)}>Ja, vis navnet mitt</button>
        <button type="button" disabled={lagrer} onClick={() => velg(false)}>Nei, bare for meg</button>
      </div>
    </main>
  )
}

export function Logo() {
  return (
    <div className="logo" aria-label="spillsnooker.no">
      <span>spill</span><span className="filt">snooker</span><span className="svak">.no</span>
    </div>
  )
}
