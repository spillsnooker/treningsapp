// Profil (skisse 7): rekorder, milepæler, mine breaks og innstillinger.
// Mål kommer i økt 6.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { clubName, useApp } from '../lib/app-context'
import { breakDate, initials, lesCueScoreId } from '../lib/format'
import type { BreakRow, Milestone, PersonalRecords } from '../lib/types'

const MILEPAELER = [20, 30, 50, 70, 100]

const STATUS: Record<BreakRow['verification_status'], string> = {
  ikke_aktuelt: 'Egenrapportert',
  venter: 'Venter på godkjenning',
  godkjent: 'Verifisert',
  avvist: 'Avvist',
}

export default function Profil() {
  const { user, profile, clubs } = useApp()
  const [rekord, setRekord] = useState<PersonalRecords | null>(null)
  const [milepaeler, setMilepaeler] = useState<Milestone[]>([])
  const [breaks, setBreaks] = useState<BreakRow[] | null>(null)
  const [feil, setFeil] = useState('')

  const hent = useCallback(async () => {
    const [r, m, b] = await Promise.all([
      supabase.from('my_personal_records').select('*').maybeSingle(),
      supabase.from('my_milestones').select('*'),
      supabase.from('breaks').select('id, points, break_date, kind, club_id, table_label, verification_status, source, cuescore_match_url, break_date_precision')
        .eq('user_id', user.id).order('break_date', { ascending: false }).order('created_at', { ascending: false }).limit(30),
    ])
    if (r.error || m.error || b.error) return setFeil('Vi fikk ikke hentet tallene dine. Last siden på nytt.')
    setRekord(r.data as PersonalRecords | null)
    setMilepaeler(m.data as Milestone[])
    setBreaks(b.data as BreakRow[])
  }, [user.id])

  useEffect(() => { void hent() }, [hent])

  async function slett(b: BreakRow) {
    if (!window.confirm(`Slette breaket på ${b.points} fra ${breakDate(b.break_date, b.break_date_precision)}?`)) return
    const { error } = await supabase.from('breaks').delete().eq('id', b.id)
    if (error) return setFeil('Vi fikk ikke slettet breaket. Prøv igjen.')
    await hent()
  }

  const naadd = Object.fromEntries(milepaeler.map((m) => [m.threshold, m]))

  return (
    <div className="stabel">
      <div className="profilhode">
        <span className="avatar" aria-hidden="true">{initials(profile.display_name)}</span>
        <div>
          <h1 className="liten-tittel">{profile.display_name}</h1>
          <p className="svak liten">{clubName(clubs, profile.club_id)}</p>
        </div>
      </div>

      {feil && <p className="feil" role="alert">{feil}</p>}

      <section aria-labelledby="rekorder">
        <h2 id="rekorder" className="etikett">Personlige rekorder</h2>
        <div className="tre-kort">
          <div className="kort tall-kort"><span className="tall filt">{rekord?.best_overall ?? '–'}</span><span className="svak liten">samlet</span></div>
          <div className="kort tall-kort"><span className="tall">{rekord?.best_training ?? '–'}</span><span className="svak liten">trening</span></div>
          <div className="kort tall-kort"><span className="tall">{rekord?.best_tournament ?? '–'}</span><span className="svak liten">turnering</span></div>
        </div>
        <p className="svak liten">{rekord?.breaks_over_50 ?? 0} break over 50. Turneringsbreaks teller når de er verifisert.</p>
      </section>

      <section aria-labelledby="milep">
        <h2 id="milep" className="etikett">Milepæler</h2>
        <ul className="liste">
          {MILEPAELER.map((t) => {
            const m = naadd[t]
            return (
              <li key={t} className={m ? 'kort rad' : 'kort rad dempet'}>
                <span>{t === 100 ? 'Første century' : `Første break på ${t}`}</span>
                <span className={m ? 'filt' : 'svak'}>{m ? `${m.points} · ${breakDate(m.break_date, m.break_date_precision)}` : 'Ikke nådd ennå'}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="mine">
        <h2 id="mine" className="etikett">Mine breaks</h2>
        {breaks?.length === 0 && <p className="svak">Ingen breaks ennå. <a href="#/break">Logg ditt første</a>.</p>}
        <ul className="liste">
          {breaks?.map((b) => (
            <li key={b.id} className="kort rad">
              <span>
                <strong className="tall-inline">{b.points}</strong> · {breakDate(b.break_date, b.break_date_precision)} · {b.kind === 'trening' ? 'Trening' : 'Turnering'}
                <br />
                <span className={b.verification_status === 'venter' ? 'gul liten' : 'svak liten'}>
                  {STATUS[b.verification_status]}{b.source === 'cuescore' ? ' · Kilde: CueScore' : ''}{b.club_id ? ` · ${clubName(clubs, b.club_id)}` : ''}
                </span>
              </span>
              <button type="button" className="lenkeknapp" onClick={() => slett(b)} aria-label={`Slett breaket på ${b.points} fra ${breakDate(b.break_date, b.break_date_precision)}`}>Slett</button>
            </li>
          ))}
        </ul>
      </section>

      <CueScoreKobling onEndret={() => void hent()} />

      <FagansvarligLenke />

      <Innstillinger />
    </div>
  )
}

type Kobling = { player_id: number; cuescore_name: string | null; breaks: number }

function CueScoreKobling({ onEndret }: { onEndret: () => void }) {
  const { profile } = useApp()
  const [kobling, setKobling] = useState<Kobling | null | undefined>(undefined)
  const [tekst, setTekst] = useState('')
  const [melding, setMelding] = useState('')
  const [feil, setFeil] = useState('')

  const hent = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_cuescore_link')
    setKobling(error ? null : ((data as Kobling[])[0] ?? null))
  }, [])

  // Hentes på nytt når navnet endres, fordi koblingen fjernes hvis navnet ikke lenger stemmer.
  useEffect(() => { void hent() }, [hent, profile.display_name])

  async function koble(e: FormEvent) {
    e.preventDefault()
    setFeil(''); setMelding('')
    const id = lesCueScoreId(tekst)
    if (!id) return setFeil('Lim inn adressen til profilen din i CueScore, eller bare tallet på slutten.')
    const { data, error } = await supabase.rpc('link_cuescore_player', { p_player_id: id })
    if (error) {
      const kjent = ['P0001', '22023', '23505'].includes(error.code)
      return setFeil(kjent ? error.message : 'Vi fikk ikke koblet profilen. Prøv igjen.')
    }
    setTekst('')
    setMelding(data === 1 ? '1 turneringsbreak er lagt til.' : `${data} turneringsbreaks er lagt til.`)
    await hent()
    onEndret()
  }

  async function fjern() {
    if (!window.confirm('Fjerne koblingen til CueScore? Breakene derfra vises da uten navn igjen.')) return
    const { error } = await supabase.rpc('unlink_cuescore_player')
    if (error) return setFeil('Vi fikk ikke fjernet koblingen. Prøv igjen.')
    setMelding('Koblingen er fjernet.')
    await hent()
    onEndret()
  }

  if (kobling === undefined) return null

  return (
    <section aria-labelledby="cuescore" className="stabel">
      <h2 id="cuescore" className="etikett">CueScore</h2>
      {kobling ? (
        <div className="kort stabel">
          <p>Koblet til <strong>{kobling.cuescore_name ?? `spiller ${kobling.player_id}`}</strong> i CueScore. {kobling.breaks === 1 ? '1 turneringsbreak' : `${kobling.breaks} turneringsbreaks`} er hentet derfra.</p>
          <p className="svak liten">Nye breaks fra norske turneringer i CueScore kommer automatisk, merket med kilden CueScore. Bytter du navn i appen så det ikke lenger stemmer med CueScore, fjernes koblingen.</p>
          <button type="button" className="lenkeknapp" onClick={fjern}>Fjern koblingen</button>
        </div>
      ) : (
        <form onSubmit={koble} className="skjema kort">
          <p className="liten">Koble kontoen til profilen din i CueScore, så kommer turneringsbreakene dine fra 2026 og framover automatisk.</p>
          <label htmlFor="cs-id">Adressen til profilen din i CueScore</label>
          <input id="cs-id" value={tekst} onChange={(e) => setTekst(e.target.value)} inputMode="url" autoComplete="off"
            placeholder="https://cuescore.com/player/Navn/1234567" aria-describedby="cs-hjelp" />
          <p id="cs-hjelp" className="svak liten">Navnet ditt i appen ({profile.display_name}) må være likt navnet i CueScore. Profilen må ha spilt en norsk snookerturnering i 2026 eller senere.</p>
          <button type="submit">Koble til CueScore</button>
        </form>
      )}
      {feil && <p className="feil" role="alert">{feil}</p>}
      <p role="status" className="liten">{melding}</p>
    </section>
  )
}

function FagansvarligLenke() {
  const { isFagansvarlig } = useApp()
  if (!isFagansvarlig) return null
  return <a className="knapp" href="#/forslag">Innsendte forslag til øvelsesbanken</a>
}

function Innstillinger() {
  const { profile, clubs, reloadProfile } = useApp()
  const [navn, setNavn] = useState(profile.display_name ?? '')
  const [klubb, setKlubb] = useState(profile.club_id ?? '')
  const [melding, setMelding] = useState('')

  async function lagre(e: FormEvent) {
    e.preventDefault()
    if (!navn.trim()) return setMelding('Navnet kan ikke være tomt.')
    const { error } = await supabase.from('profiles').update({ display_name: navn.trim(), club_id: klubb || null }).eq('id', profile.id)
    setMelding(error ? 'Vi fikk ikke lagret. Prøv igjen.' : 'Lagret.')
    if (!error) await reloadProfile()
  }

  async function settBrev(ja: boolean) {
    const { error } = await supabase.from('profiles').update({ newsletter: ja }).eq('id', profile.id)
    setMelding(error ? 'Vi fikk ikke lagret valget. Prøv igjen.' : ja ? 'Du får månedsbrevet.' : 'Du får ikke lenger månedsbrevet.')
    if (!error) await reloadProfile()
  }

  async function settSynlighet(ja: boolean) {
    const { error } = await supabase.from('profiles').update({ show_on_leaderboards: ja, visibility_chosen_at: new Date().toISOString() }).eq('id', profile.id)
    setMelding(error ? 'Vi fikk ikke lagret valget. Prøv igjen.' : ja ? 'Du vises nå med navn på topplistene.' : 'Du vises ikke lenger med navn på topplistene.')
    if (!error) await reloadProfile()
  }

  return (
    <section aria-labelledby="innst" className="stabel">
      <h2 id="innst" className="etikett">Innstillinger</h2>

      <div className="kort">
        <div className="rad">
          <span id="synl-tekst">Vis navnet mitt på topplistene</span>
          <button type="button" role="switch" aria-checked={profile.show_on_leaderboards === true} aria-label="Vis navnet mitt på topplistene"
            className={profile.show_on_leaderboards ? 'bryter paa' : 'bryter'} onClick={() => settSynlighet(!profile.show_on_leaderboards)}>
          </button>
        </div>
        <p className="svak liten">Samlet aktivitet uten navn vises alltid. Treningsøktene dine i detalj ser bare du.</p>
      </div>

      <form onSubmit={lagre} className="skjema kort">
        <label htmlFor="p-navn">Navn</label>
        <input id="p-navn" value={navn} onChange={(e) => setNavn(e.target.value)} maxLength={80} />
        <label htmlFor="p-klubb">Klubb</label>
        <select id="p-klubb" value={klubb} onChange={(e) => setKlubb(e.target.value)}>
          <option value="">Ingen av disse</option>
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="submit">Lagre endringer</button>
      </form>

      <div className="kort">
        <div className="rad">
          <span>Månedsbrev på e-post</span>
          <button type="button" role="switch" aria-checked={profile.newsletter !== false} aria-label="Månedsbrev på e-post"
            className={profile.newsletter !== false ? 'bryter paa' : 'bryter'} onClick={() => settBrev(profile.newsletter === false)}>
          </button>
        </div>
        <p className="svak liten">Din måned i tall, den første i hver måned.</p>
      </div>

      <p role="status" className="liten">{melding}</p>
      <button type="button" onClick={() => supabase.auth.signOut()}>Logg ut</button>

      <MineData />
      <p className="liten"><a href="#/personvern">Personvern</a> · <a href="#/hjelp">Spørsmål og svar</a></p>
    </section>
  )
}

function MineData() {
  const { user } = useApp()
  const [bekreft, setBekreft] = useState('')
  const [apen, setApen] = useState(false)
  const [status, setStatus] = useState('')

  async function lastNed() {
    setStatus('')
    const { data, error } = await supabase.rpc('export_my_data')
    if (error) return setStatus('Vi fikk ikke hentet dataene. Prøv igjen.')
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `treningsappen-mine-data-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function slett(e: FormEvent) {
    e.preventDefault()
    if (bekreft.trim().toUpperCase() !== 'SLETT') return setStatus('Skriv SLETT for å bekrefte.')
    setStatus('Sletter …')
    // Bildene først: Supabase tillater ikke sletting av filer fra databasen.
    const { data: filer } = await supabase.storage.from('ovelsesbilder').list(user.id, { limit: 1000 })
    if (filer?.length) {
      const { error } = await supabase.storage.from('ovelsesbilder').remove(filer.map((f) => `${user.id}/${f.name}`))
      if (error) return setStatus('Vi fikk ikke slettet bildene dine. Ingenting er slettet. Prøv igjen.')
    }
    const { error } = await supabase.rpc('delete_my_account')
    if (error) return setStatus('Vi fikk ikke slettet kontoen. Prøv igjen, eller send e-post til spillsnooker.app@gmail.com.')
    await supabase.auth.signOut()
  }

  return (
    <section aria-labelledby="data" className="stabel">
      <h2 id="data" className="etikett">Dataene dine</h2>
      <button type="button" onClick={lastNed}>Last ned dataene mine</button>
      {!apen
        ? <button type="button" className="lenkeknapp" onClick={() => setApen(true)}>Slett kontoen</button>
        : (
          <form onSubmit={slett} className="skjema kort fare">
            <p>Alt om deg slettes med en gang og kan ikke hentes tilbake: profil, breaks, økter, øvelser, bilder, mål og påminnelser. Turneringsbreaks fra CueScore blir stående uten navn.</p>
            <label htmlFor="slett-bekreft">Skriv SLETT for å bekrefte</label>
            <input id="slett-bekreft" value={bekreft} onChange={(e) => setBekreft(e.target.value)} autoComplete="off" />
            <button type="submit" className="fareknapp">Slett kontoen for godt</button>
            <button type="button" className="lenkeknapp" onClick={() => { setApen(false); setBekreft(''); setStatus('') }}>Avbryt</button>
          </form>
        )}
      <p role="status" className="liten">{status}</p>
    </section>
  )
}
