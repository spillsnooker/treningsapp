// Én øvelse (skisse 5): formål, oppstilling, regler, mål per nivå og egne resultater.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { clubName, useApp } from '../lib/app-context'
import { go } from '../lib/router'
import { STATUSTEKST, measureLabel } from '../lib/format'
import Bord from '../components/Bord'
import { EXERCISE_COLUMNS, type Exercise, type ExerciseBest } from '../lib/types'

export default function Ovelse({ id }: { id: string }) {
  const { user, clubs, contactFor } = useApp()
  const [o, setO] = useState<Exercise | null>(null)
  const [beste, setBeste] = useState<ExerciseBest | null>(null)
  const [bildeUrl, setBildeUrl] = useState<string | null>(null)
  const [feil, setFeil] = useState('')
  const [melding, setMelding] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('exercises').select(EXERCISE_COLUMNS).eq('id', id).maybeSingle(),
      supabase.from('my_exercise_bests').select('*').eq('exercise_id', id).maybeSingle(),
    ]).then(async ([e, b]) => {
      if (e.error || b.error) return setFeil('Vi fikk ikke hentet øvelsen. Last siden på nytt.')
      if (!e.data) return setFeil('Fant ikke øvelsen. Den kan være slettet eller ikke delt med deg.')
      const ex = e.data as unknown as Exercise
      setO(ex)
      setBeste(b.data as ExerciseBest | null)
      if (ex.setup_image_path) {
        const { data } = await supabase.storage.from('ovelsesbilder').createSignedUrl(ex.setup_image_path, 3600)
        setBildeUrl(data?.signedUrl ?? null)
      }
    })
  }, [id])

  async function slett() {
    if (!o) return
    const tekst = o.sharing === 'klubb'
      ? `Slette «${o.name}»? Øvelsen og alle resultater på den slettes, også resultatene til andre i klubben.`
      : `Slette «${o.name}»? Øvelsen og resultatene dine på den slettes.`
    if (!window.confirm(tekst)) return
    if (o.setup_image_path) await supabase.storage.from('ovelsesbilder').remove([o.setup_image_path])
    const { error } = await supabase.from('exercises').delete().eq('id', o.id)
    if (error) return setMelding('Vi fikk ikke slettet øvelsen. Prøv igjen.')
    go('/ovelser')
  }

  async function fjernFraKlubb() {
    if (!o || !window.confirm(`Fjerne «${o.name}» fra klubben? Eieren beholder øvelsen, men kan ikke dele den med klubben igjen.`)) return
    const { error } = await supabase.rpc('remove_club_exercise', { p_exercise_id: o.id })
    if (error) return setMelding('Vi fikk ikke fjernet øvelsen fra klubben. Prøv igjen.')
    go('/ovelser')
  }

  if (feil) return <div className="stabel"><a href="#/ovelser">Tilbake</a><p className="feil" role="alert">{feil}</p></div>
  if (!o) return <p className="svak">Laster …</p>

  const egen = o.owner_id === user.id
  const bank = o.sharing === 'bank'
  const etikett = bank ? `Øvelsesbanken${o.bank_number ? ` · nr. ${o.bank_number}` : ''}` : egen
    ? (o.sharing === 'klubb' ? 'Min øvelse · delt med klubben' : 'Min øvelse · bare meg')
    : `Delt i ${clubName(clubs, o.club_id)}`
  const harMal = o.target_beginner != null || o.target_intermediate != null || o.target_club != null

  return (
    <div className="stabel">
      <div className="topplinje">
        <a href="#/ovelser">Tilbake</a>
        <span />
        <span />
      </div>

      <div className="stabel-tett">
        <p className="etikett filt">{etikett}</p>
        <h1>{o.name}</h1>
        {o.purpose && <p className="svak">Trener: {o.purpose}</p>}
        {o.credit_name && <p className="svak liten">Forslag fra {o.credit_name}</p>}
      </div>

      {bildeUrl
        ? <img className="oppstillingsbilde" src={bildeUrl} alt={`Oppstillingen for ${o.name}, bilde av bordet ovenfra`} />
        : o.setup && <Bord setup={o.setup} />}
      {o.setup?.forelopig && !bildeUrl && <p className="gul liten">Foreløpig oppstilling. Den kontrolleres før lansering.</p>}

      {o.description && (
        <section aria-labelledby="slik">
          <h2 id="slik" className="etikett">Slik gjør du</h2>
          <p className="beskrivelse">{o.description}</p>
        </section>
      )}

      <section aria-labelledby="maling">
        <h2 id="maling" className="etikett">Resultat</h2>
        <p>{measureLabel(o.measure_type, o.attempts, o.max_score)}{o.measure_type === 'tid' ? '. Lavest er best.' : '.'}</p>
      </section>

      {bank && harMal && (
        <section aria-labelledby="mal">
          <div className="rad">
            <h2 id="mal" className="etikett">Mål i Snookerskolen</h2>
            <span className="gul liten">Foreløpige mål</span>
          </div>
          <div className="kort tabellkort">
            {([['Nybegynner', o.target_beginner], ['Viderekommen', o.target_intermediate], ['Klubbspiller', o.target_club]] as const).map(([navn, v]) => (
              <div key={navn} className="rad tabellrad"><span>{navn}</span><span className="tall-inline gul sterk">{v ?? '–'}</span></div>
            ))}
          </div>
        </section>
      )}
      {!bank && o.own_target != null && (
        <div className="kort rad"><span>Mitt mål</span><span className="stort-tall">{Number(o.own_target)}</span></div>
      )}

      <div className="to-kort">
        <div className="kort tall-kort">
          <span className="etikett">Beste</span>
          <span className="tall filt">{beste ? Number(beste.best_score) : '–'}</span>
        </div>
        <div className="kort tall-kort">
          <span className="etikett">Sist</span>
          <span className="tall">{beste ? Number(beste.last_score) : '–'}</span>
          <span className="svak liten">{beste ? `${beste.attempts_logged} ganger logget` : 'Ikke logget ennå'}</span>
        </div>
      </div>

      {egen && o.submission_status && (
        <p className={o.submission_status === 'tatt_inn' ? 'kort feiring' : 'kort svak liten'}>
          {STATUSTEKST[o.submission_status]}.
          {o.submission_status === 'innsendt' && ' Forslagene gås gjennom et par ganger i året.'}
        </p>
      )}
      {egen && o.club_removed_at && (
        <p className="kort svak liten">Klubbkontakten har fjernet øvelsen fra klubben. Den er nå bare din.</p>
      )}

      <p role="status" className="feil">{melding}</p>
      <div className="knapperad">
        <a className="knapp hovedknapp" href={`#/trening/okt?ovelse=${o.id}`}>Start øvelsen</a>
        {egen && <a className="knapp" href={`#/ovelse/${o.id}/rediger`}>Endre øvelsen</a>}
        {egen && <button type="button" onClick={slett}>Slett øvelsen</button>}
        {!egen && o.sharing === 'klubb' && o.club_id && contactFor.includes(o.club_id) && (
          <button type="button" onClick={fjernFraKlubb}>Fjern fra klubben (klubbkontakt)</button>
        )}
      </div>
    </div>
  )
}
