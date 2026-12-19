// Ny øvelse eller endre egen øvelse (skisse 10): navn, definisjon, oppstilling tegnet eller
// som bilde, hvordan resultatet måles, eget mål, hvem som ser den, og «Send inn».
import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'
import { go } from '../lib/router'
import { krympBilde } from '../lib/bilde'
import Bord from '../components/Bord'
import { KULER } from '../lib/kuler'
import { EXERCISE_COLUMNS, type Ball, type BallColour, type Exercise, type MeasureType } from '../lib/types'

const MALING: { v: MeasureType; tekst: string }[] = [
  { v: 'treff_av_forsok', tekst: 'Treff av forsøk' },
  { v: 'poeng', tekst: 'Poeng' },
  { v: 'tid', tekst: 'Tid i sekunder' },
  { v: 'pa_rad', tekst: 'Antall på rad' },
]

export default function NyOvelse({ id }: { id?: string }) {
  const { user, profile } = useApp()
  const [lastet, setLastet] = useState(!id)
  const [gammel, setGammel] = useState<Exercise | null>(null)
  const [navn, setNavn] = useState('')
  const [formal, setFormal] = useState('')
  const [definisjon, setDefinisjon] = useState('')
  const [modus, setModus] = useState<'tegn' | 'bilde'>('tegn')
  const [kuler, setKuler] = useState<Ball[]>([])
  const [valgtKule, setValgtKule] = useState<BallColour>('white')
  const [bilde, setBilde] = useState<Blob | null>(null)
  const [bildeUrl, setBildeUrl] = useState<string | null>(null)
  const [maling, setMaling] = useState<MeasureType>('treff_av_forsok')
  const [forsok, setForsok] = useState('10')
  const [maks, setMaks] = useState('')
  const [mal, setMal] = useState('')
  const [deling, setDeling] = useState<'privat' | 'klubb'>('privat')
  const [sendInn, setSendInn] = useState(false)
  const [kilde, setKilde] = useState(false)
  const [feil, setFeil] = useState('')
  const [lagrer, setLagrer] = useState(false)
  const [takk, setTakk] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    supabase.from('exercises').select(EXERCISE_COLUMNS).eq('id', id).eq('owner_id', user.id).maybeSingle()
      .then(async ({ data, error }) => {
        if (error || !data) { setFeil('Fant ikke øvelsen.'); setLastet(true); return }
        const o = data as unknown as Exercise
        setGammel(o)
        setNavn(o.name)
        setFormal(o.purpose ?? '')
        setDefinisjon(o.description ?? '')
        setKuler(o.setup?.balls ?? [])
        setMaling(o.measure_type)
        setForsok(o.attempts?.toString() ?? '10')
        setMaks(o.max_score?.toString() ?? '')
        setMal(o.own_target?.toString() ?? '')
        setDeling(o.sharing === 'klubb' ? 'klubb' : 'privat')
        setKilde(o.submission_credit)
        if (o.setup_image_path) {
          setModus('bilde')
          const { data: url } = await supabase.storage.from('ovelsesbilder').createSignedUrl(o.setup_image_path, 3600)
          setBildeUrl(url?.signedUrl ?? null)
        }
        setLastet(true)
      })
  }, [id, user.id])

  async function velgBilde(fil: File | undefined) {
    if (!fil) return
    setFeil('')
    try {
      const b = await krympBilde(fil)
      setBilde(b)
      setBildeUrl(URL.createObjectURL(b))
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Vi fikk ikke lest bildet.')
    }
  }

  const kanDele = !!profile.club_id && !gammel?.club_removed_at
  const alleredeInnsendt = !!gammel?.submitted_at

  async function lagre(e: FormEvent) {
    e.preventDefault()
    setFeil('')
    if (navn.trim().length < 2) return setFeil('Navnet må ha minst 2 tegn.')
    const attempts = maling === 'treff_av_forsok' ? Number(forsok) : null
    if (maling === 'treff_av_forsok' && (!Number.isInteger(attempts) || attempts! < 1 || attempts! > 500)) {
      return setFeil('Antall forsøk må være et helt tall fra 1 til 500.')
    }
    const maxScore = maling === 'treff_av_forsok' ? attempts : maks === '' ? null : Number(maks)
    if (maxScore !== null && (!Number.isInteger(maxScore) || maxScore < 0 || maxScore > 30000)) return setFeil('Maks må være et helt tall.')
    const ownTarget = mal === '' ? null : Number(mal)
    if (ownTarget !== null && (Number.isNaN(ownTarget) || ownTarget < 0)) return setFeil('Målet må være et tall.')
    if (maxScore !== null && ownTarget !== null && ownTarget > maxScore) return setFeil(`Målet kan ikke være høyere enn ${maxScore}.`)
    if (modus === 'bilde' && !bilde && !gammel?.setup_image_path) return setFeil('Velg et bilde av bordet, eller tegn oppstillingen.')

    setLagrer(true)
    let nyBildesti: string | null = null
    if (modus === 'bilde' && bilde) {
      nyBildesti = `${user.id}/${crypto.randomUUID()}.jpg`
      const { error } = await supabase.storage.from('ovelsesbilder').upload(nyBildesti, bilde, { contentType: 'image/jpeg' })
      if (error) {
        setLagrer(false)
        return setFeil('Vi fikk ikke lastet opp bildet. Prøv igjen.')
      }
    }
    const bildesti = modus === 'bilde' ? (nyBildesti ?? gammel?.setup_image_path ?? null) : null

    const felter = {
      name: navn.trim(),
      purpose: formal.trim() || null,
      description: definisjon.trim() || null,
      measure_type: maling,
      attempts,
      max_score: maxScore,
      own_target: ownTarget,
      setup: modus === 'tegn' && kuler.length > 0 ? { balls: kuler } : null,
      setup_image_path: bildesti,
      sharing: deling === 'klubb' && kanDele ? 'klubb' : 'privat',
      club_id: deling === 'klubb' && kanDele ? profile.club_id : null,
      submission_credit: kilde,
      ...(sendInn && !alleredeInnsendt ? { submitted_at: new Date().toISOString() } : {}),
    }

    const res = gammel
      ? await supabase.from('exercises').update(felter).eq('id', gammel.id).select('id').single()
      : await supabase.from('exercises').insert({ owner_id: user.id, ...felter }).select('id').single()

    if (res.error || !res.data) {
      if (nyBildesti) await supabase.storage.from('ovelsesbilder').remove([nyBildesti])
      setLagrer(false)
      return setFeil('Vi fikk ikke lagret øvelsen. Prøv igjen.')
    }
    // Det gamle bildet trengs ikke lenger
    if (gammel?.setup_image_path && gammel.setup_image_path !== bildesti) {
      await supabase.storage.from('ovelsesbilder').remove([gammel.setup_image_path])
    }
    setLagrer(false)
    if (sendInn && !alleredeInnsendt) return setTakk(res.data.id)
    go(`/ovelse/${res.data.id}`)
  }

  if (takk) {
    return (
      <div className="stabel">
        <h1>Øvelsen er sendt inn</h1>
        <p className="kort feiring" role="status">Takk. Forslagene gås gjennom et par ganger i året. Du får beskjed hvis øvelsen tas inn.</p>
        <p className="svak">Øvelsen er fortsatt din, uansett hva som skjer med forslaget.</p>
        <a className="knapp hovedknapp" href={`#/ovelse/${takk}`}>Se øvelsen</a>
      </div>
    )
  }
  if (!lastet) return <p className="svak">Laster …</p>

  return (
    <form className="stabel" onSubmit={lagre} noValidate>
      <div className="topplinje">
        <a href={gammel ? `#/ovelse/${gammel.id}` : '#/ovelser'}>Avbryt</a>
        <h1 className="liten-tittel">{gammel ? 'Endre øvelse' : 'Ny øvelse'}</h1>
        <span />
      </div>

      <div className="skjema">
        <label htmlFor="o-navn">Navn</label>
        <input id="o-navn" value={navn} onChange={(e) => setNavn(e.target.value)} maxLength={100} required />
        <label htmlFor="o-formal">Hva trener øvelsen <span className="svak">(valgfritt)</span></label>
        <input id="o-formal" value={formal} onChange={(e) => setFormal(e.target.value)} maxLength={300} placeholder="For eksempel lange støt" />
        <label htmlFor="o-def">Definisjon</label>
        <textarea id="o-def" rows={4} value={definisjon} onChange={(e) => setDefinisjon(e.target.value)} maxLength={4000}
          placeholder="Hvor ligger kulene, hva skal du gjøre, og hva teller som treff?" />
      </div>

      <section aria-labelledby="oppst" className="stabel-tett">
        <div className="rad">
          <h2 id="oppst" className="etikett">Oppstilling</h2>
          <div className="valg smal" role="radiogroup" aria-label="Oppstilling som">
            {(['tegn', 'bilde'] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={modus === m} className={modus === m ? 'valgt' : undefined} onClick={() => setModus(m)}>
                {m === 'tegn' ? 'Tegn' : 'Bilde'}
              </button>
            ))}
          </div>
        </div>
        {modus === 'tegn' ? (
          <>
            <Bord setup={{ balls: kuler }} plasser={valgtKule} onChange={setKuler} />
            <div className="palett" role="radiogroup" aria-label="Kule å plassere">
              {KULER.map((k) => (
                <button key={k.c} type="button" role="radio" aria-checked={valgtKule === k.c} aria-label={k.navn} title={k.navn}
                  className={valgtKule === k.c ? 'kulevalg valgt' : 'kulevalg'} onClick={() => setValgtKule(k.c)}>
                  <span style={{ background: k.farge, boxShadow: k.kant ? 'inset 0 0 0 1px #EDEFEA' : undefined }} />
                </button>
              ))}
            </div>
            <p className="svak liten">Velg en kule og trykk på bordet. Trykk på en kule for å fjerne den. {kuler.length} kuler.</p>
            {kuler.length > 0 && <button type="button" className="lenkeknapp venstre" onClick={() => setKuler([])}>Tøm bordet</button>}
          </>
        ) : (
          <>
            {bildeUrl && <img className="oppstillingsbilde" src={bildeUrl} alt="Bildet av oppstillingen" />}
            <label className="knapp bildeknapp" htmlFor="o-bilde">
              {bildeUrl ? 'Bytt bilde' : 'Ta bilde av bordet ovenfra'}
            </label>
            <input id="o-bilde" className="skjult" type="file" accept="image/*" capture="environment" onChange={(e) => velgBilde(e.target.files?.[0])} />
            <p className="svak liten">Bare bordet, ingen personer på bildet. Bildet krympes før det lagres.</p>
          </>
        )}
      </section>

      <div className="skjema">
        <label htmlFor="o-maling">Resultat måles i</label>
        <select id="o-maling" value={maling} onChange={(e) => setMaling(e.target.value as MeasureType)}>
          {MALING.map((m) => <option key={m.v} value={m.v}>{m.tekst}</option>)}
        </select>
        {maling === 'treff_av_forsok' && (
          <>
            <label htmlFor="o-forsok">Antall forsøk</label>
            <input id="o-forsok" inputMode="numeric" value={forsok} onChange={(e) => setForsok(e.target.value.replace(/\D/g, '').slice(0, 3))} />
          </>
        )}
        {maling === 'poeng' && (
          <>
            <label htmlFor="o-maks">Høyeste mulige poeng <span className="svak">(valgfritt)</span></label>
            <input id="o-maks" inputMode="numeric" value={maks} onChange={(e) => setMaks(e.target.value.replace(/\D/g, '').slice(0, 5))} />
          </>
        )}
        <label htmlFor="o-mal">Mitt mål <span className="svak">(valgfritt)</span></label>
        <input id="o-mal" inputMode="decimal" value={mal} onChange={(e) => setMal(e.target.value.replace(/[^\d.]/g, '').slice(0, 6))} />
      </div>

      <section aria-labelledby="hvem" className="stabel-tett">
        <h2 id="hvem" className="etikett">Hvem ser øvelsen</h2>
        <div className="valg" role="radiogroup" aria-labelledby="hvem">
          <button type="button" role="radio" aria-checked={deling === 'privat'} className={deling === 'privat' ? 'valgt' : undefined} onClick={() => setDeling('privat')}>Bare meg</button>
          <button type="button" role="radio" aria-checked={deling === 'klubb'} disabled={!kanDele} className={deling === 'klubb' ? 'valgt' : undefined} onClick={() => setDeling('klubb')}>Min klubb</button>
        </div>
        {!profile.club_id && <p className="svak liten">Velg klubb under Profil for å dele med klubben.</p>}
        {gammel?.club_removed_at && <p className="svak liten">Klubbkontakten har fjernet øvelsen fra klubben, så den kan ikke deles der igjen.</p>}
      </section>

      {alleredeInnsendt ? (
        <p className="kort svak liten">Øvelsen er sendt inn som forslag til øvelsesbanken.</p>
      ) : (
        <div className="stabel-tett">
          <label className="avkryss">
            <input type="checkbox" checked={sendInn} onChange={(e) => setSendInn(e.target.checked)} />
            <span>Send inn som forslag til øvelsesbanken</span>
          </label>
          {sendInn && (
            <div className="kort stabel-tett">
              <p className="liten">
                Når du sender inn, godtar du at øvelsen kan brukes og endres i øvelsesbanken. Øvelsen er fortsatt din, uansett hva som skjer med forslaget.
                Bildet tas ikke med i banken.
              </p>
              <label className="avkryss">
                <input type="checkbox" checked={kilde} onChange={(e) => setKilde(e.target.checked)} />
                <span>Vis navnet mitt som kilde hvis øvelsen tas inn</span>
              </label>
            </div>
          )}
        </div>
      )}

      <p role="alert" className="feil">{feil}</p>
      <button type="submit" className="hovedknapp" disabled={lagrer}>
        {lagrer ? 'Lagrer …' : sendInn && !alleredeInnsendt ? 'Lagre og send inn' : 'Lagre øvelse'}
      </button>
    </form>
  )
}
