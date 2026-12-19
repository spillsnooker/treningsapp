// Øvelser: banken, mine egne og klubbens. Herfra lages nye øvelser.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { clubName, useApp } from '../lib/app-context'
import { STATUSTEKST, measureLabel } from '../lib/format'
import { EXERCISE_COLUMNS, type Exercise, type ExerciseBest } from '../lib/types'

export default function Ovelser() {
  const { user, profile, clubs, isFagansvarlig } = useApp()
  const [ovelser, setOvelser] = useState<Exercise[] | null>(null)
  const [beste, setBeste] = useState<Record<string, ExerciseBest>>({})
  const [feil, setFeil] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('exercises').select(EXERCISE_COLUMNS)
        .order('bank_number', { ascending: true, nullsFirst: false }).order('name'),
      supabase.from('my_exercise_bests').select('*'),
    ]).then(([e, b]) => {
      if (e.error || b.error) return setFeil('Vi fikk ikke hentet øvelsene. Last siden på nytt.')
      setOvelser(e.data as unknown as Exercise[])
      setBeste(Object.fromEntries((b.data as ExerciseBest[]).map((x) => [x.exercise_id, x])))
    })
  }, [])

  if (feil) return <p className="feil" role="alert">{feil}</p>
  if (!ovelser) return <p className="svak">Laster …</p>

  const bank = ovelser.filter((o) => o.sharing === 'bank')
  const mine = ovelser.filter((o) => o.owner_id === user.id)
  // Klubbens: delt med min klubb av andre. Forslag fagansvarlig ser, hører ikke hjemme her.
  const klubbens = ovelser.filter((o) => o.sharing === 'klubb' && o.owner_id !== user.id && o.club_id === profile.club_id)

  const rad = (o: Exercise, ekstra?: string) => {
    const b = beste[o.id]
    return (
      <li key={o.id}>
        <a className="kort rad radlenke" href={`#/ovelse/${o.id}`}>
          <span className="ovelse-tekst">
            <strong>{o.bank_number ? `${o.bank_number}. ` : ''}{o.name}</strong>
            <span className="svak liten">
              {o.purpose ? `${o.purpose} · ` : ''}{measureLabel(o.measure_type, o.attempts, o.max_score)}
              {ekstra ? ` · ${ekstra}` : ''}
            </span>
          </span>
          {b && <span className="tall-inline filt" aria-label={`Beste resultat ${Number(b.best_score)}`}>{Number(b.best_score)}</span>}
        </a>
      </li>
    )
  }

  return (
    <div className="stabel">
      <div className="topplinje">
        <a href="#/trening">Tilbake</a>
        <h1 className="liten-tittel">Øvelser</h1>
        <span />
      </div>

      <a className="knapp hovedknapp" href="#/ovelser/ny">Ny øvelse</a>
      {isFagansvarlig && <a className="knapp" href="#/forslag">Innsendte forslag</a>}

      <section aria-labelledby="mine">
        <h2 id="mine" className="etikett">Mine øvelser</h2>
        {mine.length === 0 && <p className="svak liten">Du har ingen egne øvelser ennå.</p>}
        <ul className="liste">
          {mine.map((o) => rad(o, [o.sharing === 'klubb' ? 'Delt med klubben' : 'Bare meg', o.submission_status ? STATUSTEKST[o.submission_status] : '']
            .filter(Boolean).join(' · ')))}
        </ul>
      </section>

      {profile.club_id && (
        <section aria-labelledby="klubb">
          <h2 id="klubb" className="etikett">{clubName(clubs, profile.club_id)}</h2>
          {klubbens.length === 0 && <p className="svak liten">Ingen i klubben har delt øvelser ennå.</p>}
          <ul className="liste">{klubbens.map((o) => rad(o))}</ul>
        </section>
      )}

      <section aria-labelledby="bank">
        <h2 id="bank" className="etikett filt">Øvelsesbanken</h2>
        <ul className="liste">{bank.map((o) => rad(o))}</ul>
      </section>
    </div>
  )
}
