// Innsendte forslag til øvelsesbanken. Bare for fagansvarlig øvelser.
// Ta inn: en kopi legges i banken med mål per nivå. Spillerens øvelse er uendret.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'
import { STATUSTEKST, measureLabel, shortDate } from '../lib/format'
import Bord from '../components/Bord'
import type { Submission } from '../lib/types'

export default function Forslag() {
  const { isFagansvarlig } = useApp()
  const [liste, setListe] = useState<Submission[] | null>(null)
  const [feil, setFeil] = useState('')

  const hent = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_submissions')
    if (error) return setFeil('Vi fikk ikke hentet forslagene.')
    setListe(data as Submission[])
  }, [])

  useEffect(() => { if (isFagansvarlig) void hent() }, [hent, isFagansvarlig])

  if (!isFagansvarlig) return <p className="feil" role="alert">Denne siden er bare for fagansvarlig øvelser.</p>
  if (feil) return <p className="feil" role="alert">{feil}</p>
  if (!liste) return <p className="svak">Laster …</p>

  const nye = liste.filter((s) => s.submission_status === 'innsendt')
  const ferdige = liste.filter((s) => s.submission_status !== 'innsendt')

  return (
    <div className="stabel">
      <div className="topplinje">
        <a href="#/ovelser">Tilbake</a>
        <h1 className="liten-tittel">Innsendte forslag</h1>
        <span />
      </div>
      <p className="svak liten">Forslagene gås gjennom når det passer. Spilleren ser status på øvelsen sin.</p>

      <section aria-labelledby="nye" className="stabel">
        <h2 id="nye" className="etikett filt">Ikke gått gjennom ({nye.length})</h2>
        {nye.length === 0 && <p className="svak">Ingen nye forslag.</p>}
        {nye.map((s) => <Forslagskort key={s.id} s={s} onFerdig={hent} />)}
      </section>

      {ferdige.length > 0 && (
        <section aria-labelledby="ferdige">
          <h2 id="ferdige" className="etikett">Gått gjennom</h2>
          <ul className="liste">
            {ferdige.map((s) => (
              <li key={s.id} className="kort rad">
                <span className="ovelse-tekst">
                  <strong>{s.name}</strong>
                  <span className="svak liten">{s.submitter_name ?? 'Ukjent'} · {shortDate(s.submitted_at)}</span>
                </span>
                {s.bank_exercise_id
                  ? <a href={`#/ovelse/${s.bank_exercise_id}`}>{STATUSTEKST[s.submission_status]}</a>
                  : <span className="svak liten">{STATUSTEKST[s.submission_status]}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Forslagskort({ s, onFerdig }: { s: Submission; onFerdig: () => Promise<void> }) {
  const [bildeUrl, setBildeUrl] = useState<string | null>(null)
  const [n, setN] = useState('')
  const [v, setV] = useState('')
  const [k, setK] = useState('')
  const [melding, setMelding] = useState('')
  const [jobber, setJobber] = useState(false)

  useEffect(() => {
    if (!s.setup_image_path) return
    supabase.storage.from('ovelsesbilder').createSignedUrl(s.setup_image_path, 3600)
      .then(({ data }) => setBildeUrl(data?.signedUrl ?? null))
  }, [s.setup_image_path])

  const tall = (x: string) => (x === '' ? null : Number(x))

  async function avgjor(ta: boolean) {
    const sporsmal = ta
      ? `Ta «${s.name}» inn i øvelsesbanken?${s.setup_image_path ? ' Bildet tas ikke med. Tegn oppstillingen i banken senere.' : ''}`
      : `Ikke ta inn «${s.name}»? Spilleren ser at forslaget ikke er tatt inn.`
    if (!window.confirm(sporsmal)) return
    setJobber(true)
    const { error } = await supabase.rpc('review_submission', {
      p_exercise_id: s.id, p_accept: ta,
      p_target_beginner: ta ? tall(n) : null, p_target_intermediate: ta ? tall(v) : null, p_target_club: ta ? tall(k) : null,
    })
    setJobber(false)
    if (error) return setMelding('Det gikk ikke. Prøv igjen.')
    await onFerdig()
  }

  const malfelt = (id: string, tekst: string, verdi: string, sett: (x: string) => void) => (
    <span className="stabel-tett">
      <label htmlFor={id} className="liten">{tekst}</label>
      <input id={id} inputMode="decimal" value={verdi} onChange={(e) => sett(e.target.value.replace(/[^\d.]/g, '').slice(0, 6))} />
    </span>
  )

  return (
    <article className="kort stabel" aria-label={`Forslag: ${s.name}`}>
      <div className="stabel-tett">
        <h3 className="liten-tittel">{s.name}</h3>
        <p className="svak liten">
          Fra {s.submitter_name ?? 'ukjent'}{s.submission_credit ? ' (vil stå som kilde)' : ' (vil ikke stå som kilde)'} · {shortDate(s.submitted_at)}
        </p>
        {s.purpose && <p className="liten">Trener: {s.purpose}</p>}
      </div>
      {bildeUrl ? <img className="oppstillingsbilde" src={bildeUrl} alt={`Oppstillingen for ${s.name}`} /> : s.setup && <Bord setup={s.setup} />}
      {s.description && <p className="beskrivelse">{s.description}</p>}
      <p className="liten">{measureLabel(s.measure_type, s.attempts, s.max_score)}{s.own_target != null ? ` · Spillerens eget mål: ${Number(s.own_target)}` : ''}</p>
      <div className="tre-kort">
        {malfelt(`n-${s.id}`, 'Mål nybegynner', n, setN)}
        {malfelt(`v-${s.id}`, 'Viderekommen', v, setV)}
        {malfelt(`k-${s.id}`, 'Klubbspiller', k, setK)}
      </div>
      <p role="status" className="feil">{melding}</p>
      <div className="to-kort">
        <button type="button" className="hovedknapp" disabled={jobber} onClick={() => avgjor(true)}>Ta inn i banken</button>
        <button type="button" disabled={jobber} onClick={() => avgjor(false)}>Ikke ta inn</button>
      </div>
    </article>
  )
}
