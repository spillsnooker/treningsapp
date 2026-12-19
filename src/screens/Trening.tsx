// Trening: summer for uka og måneden, og de siste øktene.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { clubName, useApp } from '../lib/app-context'
import { hours, minutesToText, monthName, monthStartIso, shortDate, weekStartIso } from '../lib/format'
import type { TrainingSession, TrainingTotal } from '../lib/types'

const antallOkter = (n: number | undefined) => (n === 1 ? '1 økt' : `${n ?? 0} økter`)

export default function Trening() {
  const { user, clubs } = useApp()
  const [totaler, setTotaler] = useState<TrainingTotal[] | null>(null)
  const [okter, setOkter] = useState<TrainingSession[]>([])
  const [feil, setFeil] = useState('')

  const hent = useCallback(async () => {
    const [t, o] = await Promise.all([
      supabase.from('my_training_totals').select('*'),
      supabase.from('training_sessions').select('id, session_date, duration_minutes, club_id, exercise_results(count)')
        .eq('user_id', user.id).order('session_date', { ascending: false }).order('created_at', { ascending: false }).limit(20),
    ])
    if (t.error || o.error) return setFeil('Vi fikk ikke hentet øktene dine. Last siden på nytt.')
    setTotaler(t.data as TrainingTotal[])
    setOkter(o.data as unknown as TrainingSession[])
  }, [user.id])

  useEffect(() => { void hent() }, [hent])

  async function slett(o: TrainingSession) {
    if (!window.confirm(`Slette økta ${shortDate(o.session_date)} (${minutesToText(o.duration_minutes)})? Resultatene i økta slettes også.`)) return
    const { error } = await supabase.from('training_sessions').delete().eq('id', o.id)
    if (error) return setFeil('Vi fikk ikke slettet økta. Prøv igjen.')
    await hent()
  }

  if (feil) return <p className="feil" role="alert">{feil}</p>
  if (!totaler) return <p className="svak">Laster …</p>

  const uke = totaler.find((t) => t.period === 'uke' && t.period_start === weekStartIso())
  const maaned = totaler.find((t) => t.period === 'maaned' && t.period_start === monthStartIso())

  return (
    <div className="stabel">
      <h1>Trening</h1>
      <div className="to-kort">
        <div className="kort tall-kort">
          <span className="etikett">Denne uka</span>
          <span className="tall">{hours(uke?.hours)} t</span>
          <span className="svak liten">{antallOkter(uke?.sessions)}</span>
        </div>
        <div className="kort tall-kort">
          <span className="etikett">{monthName()}</span>
          <span className="tall">{hours(maaned?.hours)} t</span>
          <span className="svak liten">{antallOkter(maaned?.sessions)}</span>
        </div>
      </div>

      <div className="knapperad">
        <a className="knapp hovedknapp" href="#/trening/okt">Start økt nå</a>
        <a className="knapp" href="#/trening/okt?etterpaa">Før inn en økt i etterkant</a>
      </div>

      <a className="kort rad radlenke" href="#/ovelser">
        <span className="ovelse-tekst">
          <strong>Øvelser</strong>
          <span className="svak liten">Øvelsesbanken, dine egne og klubbens</span>
        </span>
        <span aria-hidden="true">›</span>
      </a>

      <section aria-labelledby="siste">
        <h2 id="siste" className="etikett">Siste økter</h2>
        {okter.length === 0 && <p className="svak">Ingen økter ennå.</p>}
        <ul className="liste">
          {okter.map((o) => {
            const antall = o.exercise_results[0]?.count ?? 0
            return (
              <li key={o.id} className="kort rad">
                <span>
                  <strong>{shortDate(o.session_date)}</strong> · {minutesToText(o.duration_minutes)}
                  <br />
                  <span className="svak liten">
                    {clubName(clubs, o.club_id)} · {antall === 0 ? 'ingen øvelser' : antall === 1 ? '1 øvelse' : `${antall} øvelser`}
                  </span>
                </span>
                <button type="button" className="lenkeknapp" onClick={() => slett(o)} aria-label={`Slett økta ${shortDate(o.session_date)}`}>Slett</button>
              </li>
            )
          })}
        </ul>
      </section>
      <p className="svak liten">Treningsøktene dine i detalj ser bare du.</p>
    </div>
  )
}
