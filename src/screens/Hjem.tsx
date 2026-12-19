// Hjem (skisse 2): denne måneden, personlig rekord, neste milepæl.
// Mål og kommende frister fra påminnelsene (økt 6).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'
import { breakDate, hours, monthName, monthStartIso } from '../lib/format'
import type { Milestone, RecordBreak, TrainingTotal } from '../lib/types'
import { Framdrift } from './Mal'

const MILEPAELER = [20, 30, 50, 70, 100]

type Data = {
  maaned: TrainingTotal | null
  hoyesteIMaaned: number | null
  rekord: RecordBreak | null
  milepaeler: Milestone[]
  venter: number
  maal: Parameters<typeof Framdrift>[0]['m'][]
  frister: { tournament_id: string; tournament_name: string; remind_before: string; at: string }[]
}

export default function Hjem() {
  const { user } = useApp()
  const [data, setData] = useState<Data | null>(null)
  const [feil, setFeil] = useState(false)

  useEffect(() => {
    const start = monthStartIso()
    Promise.all([
      supabase.from('my_training_totals').select('*').eq('period', 'maaned').eq('period_start', start).maybeSingle(),
      supabase.from('breaks').select('points').eq('user_id', user.id).gte('break_date', start).eq('break_date_precision', 'dag')
        .or('kind.eq.trening,verification_status.eq.godkjent').order('points', { ascending: false }).limit(1),
      supabase.from('my_record_break').select('points, break_date, kind, break_date_precision').maybeSingle(),
      supabase.from('my_milestones').select('*'),
      supabase.from('breaks').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('verification_status', 'venter'),
      supabase.from('my_goal_progress').select('*').eq('period_over', false).order('created_at').limit(3),
      supabase.rpc('my_upcoming_reminders', { p_days: 14 }),
    ]).then(([m, h, r, mp, v, g, f]) => {
      if (m.error || h.error || r.error || mp.error || v.error || g.error || f.error) return setFeil(true)
      setData({
        maaned: m.data as TrainingTotal | null,
        hoyesteIMaaned: (h.data as { points: number }[])[0]?.points ?? null,
        rekord: r.data as RecordBreak | null,
        milepaeler: (mp.data ?? []) as Milestone[],
        venter: v.count ?? 0,
        maal: (g.data ?? []) as Data['maal'],
        frister: (f.data ?? []) as Data['frister'],
      })
    })
  }, [user.id])

  if (feil) return <p className="feil" role="alert">Vi fikk ikke hentet tallene dine. Last siden på nytt.</p>
  if (!data) return <p className="svak">Laster …</p>

  const naadd = new Set(data.milepaeler.map((m) => m.threshold))
  const neste = MILEPAELER.find((t) => !naadd.has(t))

  return (
    <div className="stabel">
      <section aria-labelledby="maaned">
        <h2 id="maaned" className="etikett filt">{monthName()}</h2>
        <div className="tre-kort">
          <Tall verdi={hours(data.maaned?.hours)} tekst="timer trent" />
          <Tall verdi={String(data.maaned?.sessions ?? 0)} tekst="økter" />
          <Tall verdi={data.hoyesteIMaaned?.toString() ?? '–'} tekst="høyeste break" uthevet />
        </div>
      </section>

      <section className="kort rad" aria-label="Personlig rekord">
        <div>
          <h2 className="etikett">Personlig rekord</h2>
          <p className="svak liten">
            {data.rekord
              ? `${data.rekord.kind === 'trening' ? 'Trening' : 'Turnering'} · ${breakDate(data.rekord.break_date, data.rekord.break_date_precision)}`
              : 'Logg ditt første break'}
          </p>
        </div>
        <span className="stort-tall">{data.rekord?.points ?? '–'}</span>
      </section>

      {neste && (
        <section className="kort" aria-label="Neste milepæl">
          <h2 className="etikett">Neste milepæl</h2>
          <p>Første break på {neste}{neste === 100 ? ' (century)' : ''}</p>
        </section>
      )}

      <section className="kort stabel" aria-labelledby="h-maal">
        <div className="rad">
          <h2 id="h-maal" className="etikett">Mine mål</h2>
          <a className="liten" href="#/mal">{data.maal.length ? 'Alle mål' : 'Sett et mål'}</a>
        </div>
        {data.maal.length === 0 && <p className="svak liten">Sett mål for sesongen: høyeste break, timer i uka eller turneringer du vil delta i.</p>}
        {data.maal.map((m) => <Framdrift key={m.id} m={m} />)}
      </section>

      <section className="kort stabel" aria-labelledby="h-frist">
        <div className="rad">
          <h2 id="h-frist" className="etikett">Turneringer</h2>
          <a className="liten" href="#/turneringer">Kalender og påminnelser</a>
        </div>
        {data.frister.length === 0
          ? <p className="svak liten">Ingen påminnelser de neste 14 dagene.</p>
          : <ul className="liste">{data.frister.map((f) => (
              <li key={f.tournament_id + f.remind_before} className="rad">
                <span>{f.tournament_name}</span>
                <span className="gul liten">{f.remind_before === 'pameldingsfrist' ? 'Påmelding' : 'Start'} {new Date(f.at).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', timeZone: 'Europe/Oslo' })}</span>
              </li>))}
            </ul>}
      </section>

      {data.venter > 0 && (
        <p className="kort gul liten">
          {data.venter === 1 ? 'Ett turneringsbreak venter' : `${data.venter} turneringsbreaks venter`} på godkjenning fra klubbkontakten.
        </p>
      )}

      <div className="knapperad">
        <a className="knapp hovedknapp" href="#/break">Logg break</a>
        <a className="knapp" href="#/trening/okt">Start treningsøkt</a>
      </div>
    </div>
  )
}

function Tall({ verdi, tekst, uthevet }: { verdi: string; tekst: string; uthevet?: boolean }) {
  return (
    <div className="kort tall-kort">
      <span className={uthevet ? 'tall filt' : 'tall'}>{verdi}</span>
      <span className="svak liten">{tekst}</span>
    </div>
  )
}
