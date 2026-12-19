// Logg break (skisse 3): talltastatur, trening eller turnering, dato, klubb og bord.
// Etter lagring vises ny rekord eller milepæl hvis breaket ga det.
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app-context'
import { todayIso } from '../lib/format'
import type { BreakKind, Milestone, PersonalRecords } from '../lib/types'

type Resultat = { points: number; kind: BreakKind; meldinger: string[] }

// Årstall for gamle breaks med usikker dato: i år og 60 år bakover
const AARSTALL = Array.from({ length: 61 }, (_, i) => String(new Date().getFullYear() - i))

export default function LoggBreak() {
  const { user, profile, clubs } = useApp()
  const [verdi, setVerdi] = useState('')
  const [type, setType] = useState<BreakKind>('trening')
  const [dato, setDato] = useState(todayIso())
  const [usikker, setUsikker] = useState(false)
  const [aar, setAar] = useState(() => String(new Date().getFullYear() - 5))
  const [klubb, setKlubb] = useState(profile.club_id ?? '')
  const [bord, setBord] = useState('')
  const [lenke, setLenke] = useState('')
  const [feil, setFeil] = useState('')
  const [lagrer, setLagrer] = useState(false)
  const [resultat, setResultat] = useState<Resultat | null>(null)

  const poeng = Number(verdi || '0')

  function trykk(t: string) {
    setFeil('')
    if (t === 'slett') return setVerdi((v) => v.slice(0, -1))
    if (t === 'tom') return setVerdi('')
    setVerdi((v) => (v.length >= 3 ? v : (v === '0' ? '' : v) + t))
  }

  async function hentTall() {
    const [r, m] = await Promise.all([
      supabase.from('my_personal_records').select('*').maybeSingle(),
      supabase.from('my_milestones').select('*'),
    ])
    return { rekord: r.data as PersonalRecords | null, milepaeler: (m.data ?? []) as Milestone[] }
  }

  async function lagre() {
    if (poeng < 1 || poeng > 155) return setFeil('Et break må være mellom 1 og 155 poeng.')
    if (!usikker && dato > todayIso()) return setFeil('Datoen kan ikke være fram i tid.')
    if (lenke && !/^https:\/\/(www\.)?cuescore\.com\//i.test(lenke.trim())) {
      return setFeil('Lenken må gå til cuescore.com.')
    }
    setLagrer(true)
    const foer = await hentTall()
    const { error } = await supabase.from('breaks').insert({
      user_id: user.id,
      points: poeng,
      break_date: usikker ? `${aar}-01-01` : dato,
      break_date_precision: usikker ? 'aar' : 'dag',
      kind: type,
      club_id: klubb || null,
      table_label: bord.trim() || null,
      cuescore_match_url: type === 'turnering' && lenke.trim() ? lenke.trim() : null,
    })
    if (error) {
      setLagrer(false)
      return setFeil('Vi fikk ikke lagret breaket. Prøv igjen.')
    }
    const etter = await hentTall()
    setLagrer(false)

    const meldinger: string[] = []
    if (type === 'turnering') {
      meldinger.push('Turneringsbreaket venter på godkjenning. Det teller i rekordene og vises på topplista når det er verifisert.')
    } else {
      const gammel = foer.rekord?.best_overall ?? null
      if (etter.rekord?.best_overall === poeng && (gammel === null || poeng > gammel)) {
        meldinger.push(gammel === null ? 'Ditt første break er registrert.'
          : usikker ? `Rekordbreaket ditt er registrert. Forrige rekord var ${gammel}.`
          : `Ny personlig rekord! Forrige var ${gammel}.`)
      }
      const nye = etter.milepaeler.filter((m) => !foer.milepaeler.some((f) => f.threshold === m.threshold))
      for (const m of nye) meldinger.push(m.threshold === 100 ? 'Ditt første century!' : `Ditt første break på ${m.threshold} eller mer!`)
    }
    setResultat({ points: poeng, kind: type, meldinger })
  }

  if (resultat) {
    return (
      <div className="stabel">
        <h1>Lagret</h1>
        <div className="kort rad">
          <span>{resultat.kind === 'trening' ? 'Treningsbreak' : 'Turneringsbreak'}</span>
          <span className="stort-tall">{resultat.points}</span>
        </div>
        {resultat.meldinger.map((m) => <p key={m} className="kort feiring" role="status">{m}</p>)}
        <div className="knapperad">
          <button type="button" className="hovedknapp" onClick={() => { setResultat(null); setVerdi('') }}>Logg et break til</button>
          <a className="knapp" href="#/">Til Hjem</a>
        </div>
      </div>
    )
  }

  const taster = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'tom', '0', 'slett']

  return (
    <div className="stabel">
      <div className="topplinje">
        <a href="#/">Avbryt</a>
        <h1 className="liten-tittel">Logg break</h1>
        <span />
      </div>

      <div className="breakvisning" aria-live="polite">
        <span className="kjempetall">{verdi === '' ? '0' : verdi}</span>
        <span className="svak">poeng</span>
      </div>
      {poeng > 147 && <p className="gul liten">Over 147 er bare mulig med fri ball.</p>}

      <div className="tastatur" role="group" aria-label="Talltastatur">
        {taster.map((t) => (
          <button key={t} type="button" onClick={() => trykk(t)}
            aria-label={t === 'tom' ? 'Tøm' : t === 'slett' ? 'Slett siste siffer' : t}>
            {t === 'tom' ? 'C' : t === 'slett' ? '⌫' : t}
          </button>
        ))}
      </div>

      <div className="valg" role="radiogroup" aria-label="Type break">
        {(['trening', 'turnering'] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={type === k}
            className={type === k ? 'valgt' : undefined} onClick={() => setType(k)}>
            {k === 'trening' ? 'Trening' : 'Turnering'}
          </button>
        ))}
      </div>

      <div className="skjema">
        {usikker ? (
          <>
            <label htmlFor="aar">År</label>
            <select id="aar" value={aar} onChange={(e) => setAar(e.target.value)}>
              {AARSTALL.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </>
        ) : (
          <>
            <label htmlFor="dato">Dato</label>
            <input id="dato" type="date" value={dato} max={todayIso()} onChange={(e) => setDato(e.target.value)} />
          </>
        )}
        <label className="avkryss">
          <input type="checkbox" checked={usikker} onChange={(e) => setUsikker(e.target.checked)} />
          <span>Jeg husker bare året</span>
        </label>
        {usikker && <p className="svak liten">Breaket vises som «ca. {aar}». Det teller som personlig rekord, men kommer ikke på topplistene for måneden.</p>}

        <label htmlFor="klubb">Klubb</label>
        <select id="klubb" value={klubb} onChange={(e) => setKlubb(e.target.value)}>
          <option value="">Ingen av disse</option>
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <label htmlFor="bord">Bord <span className="svak">(valgfritt)</span></label>
        <input id="bord" value={bord} onChange={(e) => setBord(e.target.value)} maxLength={40} />

        {type === 'turnering' && (
          <>
            <label htmlFor="lenke">Lenke til kampen i CueScore</label>
            <input id="lenke" type="url" inputMode="url" placeholder="https://cuescore.com/…" value={lenke} onChange={(e) => setLenke(e.target.value)} />
            <p className="svak liten">
              Turneringsbreaks vises ikke på topplista før de er verifisert av klubbkontakten. Henting direkte fra CueScore kommer senere.
            </p>
          </>
        )}
      </div>

      <p role="alert" className="feil">{feil}</p>
      <button type="button" className="hovedknapp" onClick={lagre} disabled={lagrer || verdi === ''}>
        {lagrer ? 'Lagrer …' : 'Lagre break'}
      </button>
    </div>
  )
}
