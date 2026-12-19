// Turneringskalender og påminnelser (kravspesifikasjonen punkt 9).
// Kilde: NBFs kalender i CueScore. Påminnelse før påmeldingsfristen eller før turneringsstart.
// Påminnelser på e-post sendes fra lansering. Til da vises de på Hjem.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'

type Turnering = {
  id: string
  name: string
  category: string
  region: string | null
  starts_at: string
  registration_deadline: string | null
  cuescore_url: string | null
}

type Paminnelse = {
  id: string
  tournament_id: string | null
  category: string | null
  region: string | null
  remind_before: 'pameldingsfrist' | 'turneringsstart'
  days_before: number
}

const dato = (iso: string) => new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', timeZone: 'Europe/Oslo' })
const datoTid = (iso: string) => new Date(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' })

export default function Turneringer() {
  const { user } = useApp()
  const [turneringer, setTurneringer] = useState<Turnering[] | null>(null)
  const [mine, setMine] = useState<Paminnelse[]>([])
  const [feil, setFeil] = useState('')

  const hent = useCallback(async () => {
    const [t, p] = await Promise.all([
      supabase.from('upcoming_tournaments').select('*').order('starts_at').limit(100),
      supabase.from('reminders').select('id, tournament_id, category, region, remind_before, days_before'),
    ])
    if (t.error || p.error) return setFeil('Vi fikk ikke hentet kalenderen. Last siden på nytt.')
    setTurneringer(t.data as Turnering[])
    setMine(p.data as Paminnelse[])
  }, [])

  useEffect(() => { void hent() }, [hent])

  async function veksle(finnes: Paminnelse | undefined, ny: Partial<Paminnelse>) {
    setFeil('')
    const { error } = finnes
      ? await supabase.from('reminders').delete().eq('id', finnes.id)
      : await supabase.from('reminders').insert({ user_id: user.id, remind_before: 'pameldingsfrist', days_before: 3, ...ny })
    if (error) return setFeil('Vi fikk ikke lagret påminnelsen. Prøv igjen.')
    await hent()
  }

  const fast = (felt: 'category' | 'region', verdi: string) =>
    mine.find((p) => !p.tournament_id && p[felt] === verdi && (felt === 'category' ? !p.region : !p.category))
  const forTurnering = (id: string) => mine.find((p) => p.tournament_id === id)
  const regioner = [...new Set((turneringer ?? []).map((t) => t.region).filter((r): r is string => !!r))].sort()

  return (
    <div className="stabel">
      <h1 className="liten-tittel">Turneringer</h1>
      <p className="svak liten">NBFs snookerturneringer fra CueScore. Du får påminnelse 3 dager før påmeldingsfristen. Påminnelser på e-post kommer når appen lanseres. Til da ser du dem på Hjem.</p>

      {feil && <p className="feil" role="alert">{feil}</p>}

      <section aria-labelledby="alltid" className="stabel">
        <h2 id="alltid" className="etikett">Påminn meg alltid om</h2>
        <div className="valg">
          {['NC', 'NM', 'Masters'].map((k) => {
            const p = fast('category', k)
            return <button key={k} type="button" className={p ? 'valgt' : undefined} aria-pressed={!!p} onClick={() => veksle(p, { category: k })}>Alle {k}</button>
          })}
          {regioner.map((r) => {
            const p = fast('region', r)
            return <button key={r} type="button" className={p ? 'valgt' : undefined} aria-pressed={!!p} onClick={() => veksle(p, { region: r })}>RT {r}</button>
          })}
        </div>
      </section>

      <section aria-labelledby="kal" className="stabel">
        <h2 id="kal" className="etikett">Kommende</h2>
        {!turneringer && !feil && <p className="svak">Laster …</p>}
        {turneringer?.length === 0 && <p className="svak">Ingen kommende turneringer er hentet fra CueScore ennå.</p>}
        <ul className="liste">
          {turneringer?.map((t) => {
            const p = forTurnering(t.id)
            const dekket = !!fast('category', t.category) || (!!t.region && !!fast('region', t.region))
            return (
              <li key={t.id} className="kort stabel liten-gap">
                <div className="rad">
                  <strong>{t.name}</strong>
                  <span className="svak liten">{dato(t.starts_at)}</span>
                </div>
                <div className="rad">
                  <span className="svak liten">
                    {t.registration_deadline ? `Påmeldingsfrist ${datoTid(t.registration_deadline)}` : 'Ingen påmeldingsfrist i CueScore'}
                    {t.cuescore_url && <> · <a href={t.cuescore_url} target="_blank" rel="noopener">CueScore</a></>}
                  </span>
                  {dekket && !p
                    ? <span className="filt liten">Påminnes</span>
                    : <button type="button" className={p ? 'lenkeknapp filt' : 'lenkeknapp'} aria-pressed={!!p} onClick={() => veksle(p, { tournament_id: t.id })}>{p ? 'Påminnes ✓' : 'Påminn meg'}</button>}
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
