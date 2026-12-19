// Egne mål (kravspesifikasjonen punkt 8): resultatmål og deltakelsesmål, med framdrift.
// Deltakelse krysses av automatisk fra CueScore når kontoen er koblet til CueScore-ID.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'
import { sesong, shortDate, todayIso } from '../lib/format'

type Maal = {
  id: string
  goal_type: 'resultat' | 'deltakelse'
  metric: string | null
  category: string | null
  tournament_id: string | null
  tournament_name: string | null
  tournament_starts_at: string | null
  period_start: string
  period_end: string
  current_value: number | null
  goal_value: number
  period_over: boolean
}

type Turnering = { id: string; name: string; starts_at: string }

type Valg = 'hoyeste_break' | 'antall_break_over_30' | 'timer_per_uke' | 'turnering' | 'antall_turneringer'

const VALG: { id: Valg; tekst: string }[] = [
  { id: 'hoyeste_break', tekst: 'Høyeste break' },
  { id: 'antall_break_over_30', tekst: 'Antall break på 30+' },
  { id: 'timer_per_uke', tekst: 'Timer trening per uke' },
  { id: 'turnering', tekst: 'Delta i en turnering' },
  { id: 'antall_turneringer', tekst: 'Antall turneringer' },
]

const TYPER = ['NC', 'RT', 'NM', 'Masters']

/** Sesongen 1. august–31. juli som inneholder dagen. */
function sesongPeriode(iso = todayIso()): [string, string] {
  const aar = Number(iso.slice(0, 4))
  const start = Number(iso.slice(5, 7)) >= 8 ? aar : aar - 1
  return [`${start}-08-01`, `${start + 1}-07-31`]
}

function maalTittel(m: Pick<Maal, 'metric' | 'goal_value' | 'category' | 'tournament_name'>): string {
  const v = Number(m.goal_value).toLocaleString('nb-NO')
  switch (m.metric) {
    case 'hoyeste_break': return `Break på ${v}`
    case 'antall_break_over_30': return `${v} break på 30 eller mer`
    case 'timer_per_uke': return `${v} timer trening i uka`
    case 'antall_turneringer': return `${v} ${m.category ?? ''} ${Number(m.goal_value) === 1 ? 'turnering' : 'turneringer'}`.replace(/\s+/g, ' ')
    default: return m.tournament_name ? `Delta i ${m.tournament_name}` : 'Delta i turnering'
  }
}

export function Framdrift({ m }: { m: Maal }) {
  const naa = Number(m.current_value ?? 0)
  const maal = Number(m.goal_value)
  const andel = maal > 0 ? Math.min(1, naa / maal) : 0
  const naadd = naa >= maal
  const verdi = m.metric === 'timer_per_uke' ? naa.toLocaleString('nb-NO', { maximumFractionDigits: 1 }) : String(naa)
  return (
    <div className="stabel liten-gap">
      <div className="rad">
        <span>{maalTittel(m)}</span>
        <span className={naadd ? 'filt' : 'svak'}>{naadd ? 'Nådd' : m.goal_type === 'deltakelse' && !m.metric ? 'Ikke ennå' : `${verdi} av ${maal.toLocaleString('nb-NO')}`}</span>
      </div>
      <div className="fremdrift" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(andel * 100)} aria-label={maalTittel(m)}>
        <span style={{ width: `${andel * 100}%` }} className={naadd ? 'naadd' : undefined} />
      </div>
    </div>
  )
}

export default function Mal() {
  const { user } = useApp()
  const [maal, setMaal] = useState<Maal[] | null>(null)
  const [turneringer, setTurneringer] = useState<Turnering[]>([])
  const [valg, setValg] = useState<Valg>('hoyeste_break')
  const [verdi, setVerdi] = useState('')
  const [type, setType] = useState('')
  const [turnering, setTurnering] = useState('')
  const [feil, setFeil] = useState('')
  const [melding, setMelding] = useState('')
  const [koblet, setKoblet] = useState(true)

  const hent = useCallback(async () => {
    const [m, t, k] = await Promise.all([
      supabase.from('my_goal_progress').select('*').order('period_over').order('created_at'),
      supabase.from('upcoming_tournaments').select('id, name, starts_at').order('starts_at').limit(60),
      supabase.rpc('my_cuescore_link'),
    ])
    if (m.error || t.error) return setFeil('Vi fikk ikke hentet målene dine. Last siden på nytt.')
    setMaal(m.data as Maal[])
    setTurneringer(t.data as Turnering[])
    setKoblet(!k.error && (k.data as unknown[]).length > 0)
  }, [])

  useEffect(() => { void hent() }, [hent])

  async function lagre(e: FormEvent) {
    e.preventDefault()
    setFeil(''); setMelding('')
    const [start, slutt] = sesongPeriode()
    const rad: Record<string, unknown> = { user_id: user.id, period_start: start, period_end: slutt }
    if (valg === 'turnering') {
      if (!turnering) return setFeil('Velg en turnering.')
      Object.assign(rad, { goal_type: 'deltakelse', tournament_id: turnering })
    } else {
      const tall = Number(verdi.replace(',', '.'))
      if (!(tall > 0) || (valg === 'hoyeste_break' && tall > 155)) return setFeil(valg === 'hoyeste_break' ? 'Skriv et break mellom 1 og 155.' : 'Skriv et tall større enn 0.')
      Object.assign(rad, valg === 'antall_turneringer'
        ? { goal_type: 'deltakelse', metric: valg, target_value: Math.round(tall), category: type || null }
        : { goal_type: 'resultat', metric: valg, target_value: tall })
    }
    const { error } = await supabase.from('goals').insert(rad)
    if (error) return setFeil('Vi fikk ikke lagret målet. Prøv igjen.')
    setVerdi(''); setTurnering(''); setMelding('Målet er lagret.')
    await hent()
  }

  async function slett(m: Maal) {
    if (!window.confirm(`Slette målet «${maalTittel(m)}»?`)) return
    const { error } = await supabase.from('goals').delete().eq('id', m.id)
    if (error) return setFeil('Vi fikk ikke slettet målet. Prøv igjen.')
    await hent()
  }

  const deltakelse = valg === 'turnering' || valg === 'antall_turneringer'

  return (
    <div className="stabel">
      <h1 className="liten-tittel">Mine mål</h1>
      <p className="svak liten">Målene ser bare du. De gjelder sesongen {sesong()}.</p>

      {feil && <p className="feil" role="alert">{feil}</p>}
      {!maal && !feil && <p className="svak">Laster …</p>}
      {maal?.length === 0 && <p className="svak">Du har ingen mål ennå.</p>}

      <ul className="liste">
        {maal?.map((m) => (
          <li key={m.id} className={m.period_over ? 'kort dempet' : 'kort'}>
            <Framdrift m={m} />
            <div className="rad">
              <span className="svak liten">
                {m.tournament_starts_at ? `${shortDate(m.tournament_starts_at.slice(0, 10))} · ` : ''}
                {m.goal_type === 'deltakelse' ? 'Krysses av fra CueScore' : m.metric === 'timer_per_uke' ? 'Snitt hittil i perioden' : `Til ${shortDate(m.period_end)}`}
              </span>
              <button type="button" className="lenkeknapp" onClick={() => slett(m)} aria-label={`Slett målet ${maalTittel(m)}`}>Slett</button>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={lagre} className="skjema kort">
        <h2 className="etikett">Nytt mål</h2>
        <label htmlFor="m-valg">Hva vil du nå?</label>
        <select id="m-valg" value={valg} onChange={(e) => { setValg(e.target.value as Valg); setFeil('') }}>
          {VALG.map((v) => <option key={v.id} value={v.id}>{v.tekst}</option>)}
        </select>

        {valg === 'turnering' ? (
          <>
            <label htmlFor="m-turn">Turnering</label>
            <select id="m-turn" value={turnering} onChange={(e) => setTurnering(e.target.value)}>
              <option value="">Velg turnering</option>
              {turneringer.map((t) => <option key={t.id} value={t.id}>{t.name} · {shortDate(t.starts_at.slice(0, 10))}</option>)}
            </select>
            {turneringer.length === 0 && <p className="svak liten">Ingen kommende turneringer er hentet fra CueScore ennå.</p>}
          </>
        ) : (
          <>
            <label htmlFor="m-verdi">{valg === 'hoyeste_break' ? 'Break' : valg === 'timer_per_uke' ? 'Timer i uka' : 'Antall'}</label>
            <input id="m-verdi" value={verdi} onChange={(e) => setVerdi(e.target.value)} inputMode="decimal" autoComplete="off" />
          </>
        )}

        {valg === 'antall_turneringer' && (
          <>
            <label htmlFor="m-type">Type turnering</label>
            <select id="m-type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Alle</option>
              {TYPER.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </>
        )}

        {deltakelse && (
          <p className="svak liten">
            {koblet
              ? 'Turneringen krysses av når du har spilt en kamp i den i CueScore.'
              : 'Koble kontoen til CueScore under Profil, så krysses turneringene av automatisk.'}
            {valg === 'turnering' && ' Du får også påminnelse før påmeldingsfristen.'}
          </p>
        )}
        <button type="submit" className="hovedknapp">Lagre mål</button>
        <p role="status" className="liten">{melding}</p>
      </form>

      <p className="svak liten">Framdriften regnes av breakene og øktene du logger. Turneringsbreaks teller når de er verifisert.</p>
    </div>
  )
}
