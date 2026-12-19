// Treningsøkt (skisse 4). To måter:
//  - «Start økt nå»: klokka går, og varigheten regnes ut når økta avsluttes.
//  - «Før inn i etterkant»: dato og varighet skrives inn.
// Økta som pågår lagres i nettleseren, så den overlever at telefonen låses eller siden lastes på nytt.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'
import { go } from '../lib/router'
import { measureLabel, todayIso } from '../lib/format'
import type { Exercise, ExerciseBest } from '../lib/types'

type Resultat = { exerciseId: string; score: string }
type Utkast = {
  modus: 'naa' | 'etterpaa'
  startet: number          // ms, for «nå»
  dato: string             // for «etterpaa»
  minutter: string         // for «etterpaa», og redigerbar ved avslutning
  klubb: string
  resultater: Resultat[]
}

const NOKKEL = 'treningsapp.aktiv-okt'

function lesUtkast(): Utkast | null {
  try {
    const s = localStorage.getItem(NOKKEL)
    return s ? (JSON.parse(s) as Utkast) : null
  } catch {
    return null
  }
}

function klokke(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sek = s % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(sek).padStart(2, '0')}`
}

export default function Okt({ etterpaa, ovelse }: { etterpaa: boolean; ovelse?: string | null }) {
  const { user, profile, clubs } = useApp()
  const [utkast, setUtkast] = useState<Utkast>(() => {
    const lagret = lesUtkast()
    const start: Utkast = lagret && lagret.modus === (etterpaa ? 'etterpaa' : 'naa') ? lagret : {
      modus: etterpaa ? 'etterpaa' : 'naa',
      startet: Date.now(),
      dato: todayIso(),
      minutter: '',
      klubb: profile.club_id ?? '',
      resultater: [],
    }
    // «Start øvelsen» fra en øvelse: legg den til i økta hvis den ikke er der fra før
    if (ovelse && !start.resultater.some((r) => r.exerciseId === ovelse)) {
      return { ...start, resultater: [...start.resultater, { exerciseId: ovelse, score: '' }] }
    }
    return start
  })
  const [naa, setNaa] = useState(() => Date.now())
  const [ovelser, setOvelser] = useState<Exercise[]>([])
  const [beste, setBeste] = useState<Record<string, ExerciseBest>>({})
  const [velger, setVelger] = useState('')
  const [avslutter, setAvslutter] = useState(false)
  const [feil, setFeil] = useState('')
  const [lagrer, setLagrer] = useState(false)

  // Lagre utkastet i nettleseren ved hver endring
  useEffect(() => { localStorage.setItem(NOKKEL, JSON.stringify(utkast)) }, [utkast])

  // Klokka
  useEffect(() => {
    if (utkast.modus !== 'naa') return
    const t = window.setInterval(() => setNaa(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [utkast.modus])

  useEffect(() => {
    Promise.all([
      supabase.from('exercises').select('id, bank_number, name, purpose, description, measure_type, attempts, max_score, target_beginner, target_intermediate, target_club')
        .order('bank_number', { ascending: true, nullsFirst: false }).order('name'),
      supabase.from('my_exercise_bests').select('*'),
    ]).then(([e, b]) => {
      if (e.error || b.error) return setFeil('Vi fikk ikke hentet øvelsene. Last siden på nytt.')
      setOvelser(e.data as Exercise[])
      setBeste(Object.fromEntries((b.data as ExerciseBest[]).map((x) => [x.exercise_id, x])))
    })
  }, [])

  const ovelseMap = useMemo(() => Object.fromEntries(ovelser.map((o) => [o.id, o])), [ovelser])
  const endre = (patch: Partial<Utkast>) => setUtkast((u) => ({ ...u, ...patch }))

  function leggTil() {
    if (!velger) return
    endre({ resultater: [...utkast.resultater, { exerciseId: velger, score: '' }] })
    setVelger('')
  }

  function settResultat(i: number, score: string) {
    endre({ resultater: utkast.resultater.map((r, j) => (j === i ? { ...r, score: score.replace(/[^\d]/g, '').slice(0, 4) } : r)) })
  }

  function fjern(i: number) {
    endre({ resultater: utkast.resultater.filter((_, j) => j !== i) })
  }

  function forkast() {
    if (!window.confirm('Forkaste økta? Ingenting blir lagret.')) return
    localStorage.removeItem(NOKKEL)
    go('/trening')
  }

  function startAvslutning() {
    setFeil('')
    if (utkast.modus === 'naa' && !utkast.minutter) {
      endre({ minutter: String(Math.max(1, Math.round((Date.now() - utkast.startet) / 60000))) })
    }
    setAvslutter(true)
  }

  async function lagre() {
    const min = Number(utkast.minutter)
    if (!Number.isInteger(min) || min < 1 || min > 720) return setFeil('Varigheten må være mellom 1 og 720 minutter.')
    const dato = utkast.modus === 'naa' ? todayIso() : utkast.dato
    if (dato > todayIso()) return setFeil('Datoen kan ikke være fram i tid.')
    for (const r of utkast.resultater) {
      const o = ovelseMap[r.exerciseId]
      if (r.score === '') return setFeil(`Skriv inn resultatet for ${o?.name ?? 'øvelsen'}, eller fjern den.`)
      if (o?.max_score != null && Number(r.score) > o.max_score) return setFeil(`${o.name}: høyeste mulige er ${o.max_score}.`)
    }

    setLagrer(true)
    const { data: okt, error } = await supabase.from('training_sessions')
      .insert({ user_id: user.id, session_date: dato, duration_minutes: min, club_id: utkast.klubb || null })
      .select('id').single()
    if (error || !okt) {
      setLagrer(false)
      return setFeil('Vi fikk ikke lagret økta. Prøv igjen.')
    }
    if (utkast.resultater.length > 0) {
      const { error: rErr } = await supabase.from('exercise_results').insert(
        utkast.resultater.map((r) => ({ user_id: user.id, session_id: okt.id, exercise_id: r.exerciseId, score: Number(r.score) })),
      )
      if (rErr) {
        // Ikke la en halv økt bli liggende
        await supabase.from('training_sessions').delete().eq('id', okt.id)
        setLagrer(false)
        return setFeil('Vi fikk ikke lagret resultatene. Økta er ikke lagret. Prøv igjen.')
      }
    }
    localStorage.removeItem(NOKKEL)
    setLagrer(false)
    go('/trening')
  }

  const valgt = new Set(utkast.resultater.map((r) => r.exerciseId))

  return (
    <div className="stabel">
      <div className="topplinje">
        <a href="#/trening">Tilbake</a>
        <h1 className="liten-tittel">Treningsøkt</h1>
        <span />
      </div>

      {utkast.modus === 'naa' ? (
        <div className="kort midtstilt">
          <span className="etikett filt">Pågår</span>
          <span className="kjempetall" role="timer" aria-label="Tid brukt">{klokke(naa - utkast.startet)}</span>
        </div>
      ) : (
        <div className="skjema">
          <label htmlFor="dato">Dato</label>
          <input id="dato" type="date" value={utkast.dato} max={todayIso()} onChange={(e) => endre({ dato: e.target.value })} />
          <label htmlFor="min">Varighet i minutter</label>
          <input id="min" inputMode="numeric" value={utkast.minutter} onChange={(e) => endre({ minutter: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
        </div>
      )}

      <div className="skjema">
        <label htmlFor="klubb">Klubb</label>
        <select id="klubb" value={utkast.klubb} onChange={(e) => endre({ klubb: e.target.value })}>
          <option value="">Ingen av disse</option>
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <section aria-labelledby="ovelser">
        <h2 id="ovelser" className="etikett">Øvelser i økta</h2>
        <ul className="liste">
          {utkast.resultater.map((r, i) => {
            const o = ovelseMap[r.exerciseId]
            if (!o) return null
            const b = beste[o.id]
            const id = `res-${i}`
            return (
              <li key={`${r.exerciseId}-${i}`} className="kort rad">
                <label htmlFor={id} className="ovelse-tekst">
                  <strong>{o.name}</strong>
                  <span className="svak liten">
                    {measureLabel(o.measure_type, o.attempts, o.max_score)}
                    {b ? ` · Beste hittil: ${Number(b.best_score)}` : ''}
                  </span>
                </label>
                <span className="resultat">
                  <input id={id} className="tallfelt" inputMode="numeric" value={r.score} onChange={(e) => settResultat(i, e.target.value)} />
                  <button type="button" className="lenkeknapp" onClick={() => fjern(i)} aria-label={`Fjern ${o.name}`}>Fjern</button>
                </span>
              </li>
            )
          })}
        </ul>
        <div className="leggtil">
          <label htmlFor="ny-ovelse" className="skjult">Velg øvelse</label>
          <select id="ny-ovelse" value={velger} onChange={(e) => setVelger(e.target.value)}>
            <option value="">Velg øvelse …</option>
            {ovelser.filter((o) => !valgt.has(o.id)).map((o) => (
              <option key={o.id} value={o.id}>{o.bank_number ? `${o.bank_number}. ` : ''}{o.name}</option>
            ))}
          </select>
          <button type="button" onClick={leggTil} disabled={!velger}>+ Legg til</button>
        </div>
      </section>

      <p className="svak liten">Økta lagres med varighet og resultater. Treningen i detalj ser bare du.</p>

      {avslutter && utkast.modus === 'naa' && (
        <div className="skjema kort">
          <label htmlFor="min-slutt">Varighet i minutter</label>
          <input id="min-slutt" inputMode="numeric" value={utkast.minutter} onChange={(e) => endre({ minutter: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
          <p className="svak liten">Regnet ut fra klokka. Rett det hvis du hadde pause.</p>
        </div>
      )}

      <p role="alert" className="feil">{feil}</p>
      <div className="knapperad">
        {utkast.modus === 'naa' && !avslutter
          ? <button type="button" className="hovedknapp" onClick={startAvslutning}>Avslutt økt</button>
          : <button type="button" className="hovedknapp" onClick={lagre} disabled={lagrer}>{lagrer ? 'Lagrer …' : 'Lagre økta'}</button>}
        <button type="button" onClick={forkast}>Forkast</button>
      </div>
    </div>
  )
}
