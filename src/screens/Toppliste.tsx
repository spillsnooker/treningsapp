// Toppliste (skisse 6): bryter for Meg / Min klubb / Annen klubb / Norge, og fanene
// Turnering (sesong eller gjennom tidene), Trening (denne måneden) og Timer (denne måneden).
// Under lista: samlet aktivitet uten navn for samme utvalg.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { clubName, useApp } from '../lib/app-context'
import { breakDate, hours, monthName, monthStartIso, sesong } from '../lib/format'
import type { DatePrecision } from '../lib/types'

type Utvalg = 'meg' | 'klubb' | 'annen' | 'norge'
type Fane = 'turnering' | 'trening' | 'timer'
type Periode = 'sesong' | 'alltid'

type Rad = {
  key: string
  navn: string
  anonym: boolean
  klubb: string | null
  verdi: string
  merke: string
  merkeKlasse: string
  meg: boolean
  detalj?: string
  erDetteDeg?: boolean
}

type Aktivitet = { hours: number; sessions: number; active_players: number; new_personal_records: number }

const LAGRING = 'treningsapp.toppliste'
const MAKS = 50

function lesValg(): { utvalg: Utvalg; fane: Fane; periode: Periode; annenKlubb: string } {
  try {
    const v = JSON.parse(localStorage.getItem(LAGRING) ?? '{}')
    return { utvalg: v.utvalg ?? 'norge', fane: v.fane ?? 'turnering', periode: v.periode ?? 'sesong', annenKlubb: v.annenKlubb ?? '' }
  } catch {
    return { utvalg: 'norge', fane: 'turnering', periode: 'sesong', annenKlubb: '' }
  }
}

export default function Toppliste() {
  const { user, profile, clubs } = useApp()
  const [valg, setValg] = useState(lesValg)
  const [rader, setRader] = useState<Rad[] | null>(null)
  const [aktivitet, setAktivitet] = useState<Aktivitet | null>(null)
  const [feil, setFeil] = useState('')
  const { utvalg, fane, periode, annenKlubb } = valg

  const sett = (endring: Partial<typeof valg>) => {
    const ny = { ...valg, ...endring }
    setValg(ny)
    localStorage.setItem(LAGRING, JSON.stringify(ny))
  }

  const maaned = monthStartIso()
  const naaSesong = sesong()
  // Hvilken klubb lista gjelder, eller null for hele Norge og «Meg»
  const klubbId = utvalg === 'klubb' ? profile.club_id : utvalg === 'annen' ? annenKlubb || null : null
  const manglerKlubb = (utvalg === 'klubb' && !profile.club_id) || (utvalg === 'annen' && !annenKlubb)

  useEffect(() => {
    if (manglerKlubb) return
    let avbrutt = false
    setFeil('')
    hentRader({ utvalg, fane, periode, klubbId, maaned, naaSesong, userId: user.id, egenKlubb: clubName(clubs, profile.club_id) })
      .then((r) => { if (!avbrutt) setRader(r) })
      .catch(() => { if (!avbrutt) setFeil('Vi fikk ikke hentet topplista. Prøv igjen senere.') })
    // Samlet aktivitet uten navn: Norge, eller klubben hvis minst 3 var aktive
    let q = supabase.from('activity_summary').select('hours, sessions, active_players, new_personal_records').eq('month', maaned)
    q = klubbId ? q.eq('scope', 'klubb').eq('club_id', klubbId) : q.eq('scope', 'norge')
    q.maybeSingle().then(({ data }) => { if (!avbrutt) setAktivitet(data as Aktivitet | null) })
    return () => { avbrutt = true }
  }, [utvalg, fane, periode, klubbId, maaned, naaSesong, user.id, clubs, profile.club_id, manglerKlubb])

  const klubbnavn = klubbId ? clubName(clubs, klubbId) : null
  const undertittel =
    utvalg === 'meg' ? 'Dine beste'
      : utvalg === 'norge' ? 'Hele Norge'
      : klubbnavn ?? (utvalg === 'klubb' ? 'Min klubb' : 'Velg en klubb')
  const tid = fane === 'turnering' ? (periode === 'sesong' ? `sesongen ${naaSesong}` : 'gjennom tidene') : monthName().toLowerCase()

  const fotnote = {
    turnering: 'Verifiserte turneringsbreaks. Fra CueScore kommer breaks fra 25 og opp. Spillere som ikke har sagt ja til navn, vises som «Spiller i <klubb>».',
    trening: 'Treningsbreaks er egenrapporterte og kontrolleres ikke. Bare spillere som har sagt ja til navn, er med.',
    timer: 'Treningstimer ført i appen denne måneden. Bare spillere som har sagt ja til navn, er med.',
  }[fane]
  const fotnoteMeg = 'Dine egne tall. Bare du ser dem her, uansett om du står med navn på listene.'

  const skjultSelv = utvalg !== 'meg' && fane !== 'turnering' && !profile.show_on_leaderboards

  return (
    <div className="stabel">
      <div className="stabel-tett">
        <h1>Toppliste</h1>
        <p className="svak">{undertittel} · {tid}</p>
      </div>

      <div className="valg fire" role="group" aria-label="Vis">
        {([['meg', 'Meg'], ['klubb', 'Min klubb'], ['annen', 'Annen klubb'], ['norge', 'Norge']] as const).map(([v, t]) => (
          <button key={v} type="button" aria-pressed={utvalg === v} className={utvalg === v ? 'valgt' : undefined} onClick={() => sett({ utvalg: v })}>{t}</button>
        ))}
      </div>

      {utvalg === 'annen' && (
        <div className="skjema">
          <label htmlFor="annen-klubb">Klubb</label>
          <select id="annen-klubb" value={annenKlubb} onChange={(e) => sett({ annenKlubb: e.target.value })}>
            <option value="">Velg klubb</option>
            {clubs.filter((c) => c.id !== profile.club_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}

      <div className="faner" role="tablist" aria-label="Liste">
        {([['turnering', 'Turnering'], ['trening', 'Trening'], ['timer', 'Timer']] as const).map(([v, t]) => (
          <button key={v} type="button" role="tab" aria-selected={fane === v} className={fane === v ? 'valgt' : undefined} onClick={() => sett({ fane: v })}>{t}</button>
        ))}
      </div>

      {fane === 'turnering' && (
        <div className="valg smal" role="radiogroup" aria-label="Periode">
          {([['sesong', `Sesong ${naaSesong}`], ['alltid', 'Gjennom tidene']] as const).map(([v, t]) => (
            <button key={v} type="button" role="radio" aria-checked={periode === v} className={periode === v ? 'valgt' : undefined} onClick={() => sett({ periode: v })}>{t}</button>
          ))}
        </div>
      )}

      {utvalg === 'klubb' && !profile.club_id && <p className="svak">Du har ikke valgt klubb. Velg klubb under <a href="#/profil">Profil</a>.</p>}
      {feil && <p className="feil" role="alert">{feil}</p>}
      {!manglerKlubb && !feil && !rader && <p className="svak">Laster …</p>}
      {!manglerKlubb && rader?.length === 0 && <p className="svak">Ingen på denne lista ennå.</p>}

      {!manglerKlubb && rader && rader.length > 0 && (
        <ol className="toppliste" aria-label="Toppliste">
          {rader.map((r, i) => (
            <li key={r.key} className={r.meg ? 'meg' : undefined} aria-current={r.meg ? 'true' : undefined}>
              <span className="plass">{i + 1}.</span>
              <span className="hvem">
                <span className={r.anonym ? 'navn anonym' : 'navn'}>{r.navn}{r.meg && <span className="svak liten"> (deg)</span>}</span>
                {(r.klubb || r.detalj) && <span className="svak liten">{[r.klubb, r.detalj].filter(Boolean).join(' · ')}</span>}
                {r.erDetteDeg && <a className="liten" href="#/profil">Er dette deg?</a>}
              </span>
              <span className="verdi">
                <span className="tall">{r.verdi}</span>
                <span className={`merke ${r.merkeKlasse}`}>{r.merke}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {skjultSelv && (
        <p className="kort svak liten">Du er ikke med på denne lista, fordi du har valgt å ikke stå med navn. Det kan du endre under <a href="#/profil">Profil</a>.</p>
      )}
      <p className="svak liten">{utvalg === 'meg' ? fotnoteMeg : fotnote}</p>

      {aktivitet && utvalg !== 'meg' && (
        <section className="kort stabel-tett" aria-labelledby="aktivitet">
          <h2 id="aktivitet" className="etikett filt">{klubbnavn ?? 'Norge'} i {monthName().toLowerCase()}</h2>
          <div className="tre-kort">
            <span className="stabel-tett"><strong className="sterk">{hours(aktivitet.hours)}</strong><span className="svak liten">timer trent</span></span>
            <span className="stabel-tett"><strong className="sterk">{aktivitet.sessions}</strong><span className="svak liten">økter</span></span>
            <span className="stabel-tett"><strong className="sterk">{aktivitet.new_personal_records}</strong><span className="svak liten">nye rekorder</span></span>
          </div>
          <p className="svak liten">Samlet for alle med konto, uten navn.</p>
        </section>
      )}
    </div>
  )
}

type Hent = {
  utvalg: Utvalg; fane: Fane; periode: Periode; klubbId: string | null
  maaned: string; naaSesong: string; userId: string; egenKlubb: string | null
}

async function hentRader(h: Hent): Promise<Rad[]> {
  if (h.utvalg === 'meg') return hentMine(h)

  if (h.fane === 'turnering') {
    let q = supabase.from('leaderboard_tournament_best')
      .select('points, break_date, break_date_precision, named, player_name, club_id, club_name, tournament_name, source, is_me')
      .eq('period', h.periode === 'sesong' ? h.naaSesong : 'alltid')
      .order('points', { ascending: false }).order('break_date').limit(MAKS)
    if (h.klubbId) q = q.eq('club_id', h.klubbId)
    const { data, error } = await q
    if (error) throw error
    return (data ?? []).map((r, i) => ({
      key: `t${i}`,
      navn: r.named ? r.player_name : `Spiller i ${r.club_name ?? 'ukjent klubb'}`,
      anonym: !r.named,
      klubb: r.named ? r.club_name : null,
      detalj: [r.tournament_name, breakDate(r.break_date, r.break_date_precision as DatePrecision)].filter(Boolean).join(' · '),
      verdi: String(r.points),
      merke: r.source === 'cuescore' ? 'CueScore' : 'verifisert',
      merkeKlasse: 'filt',
      meg: r.is_me,
      erDetteDeg: !r.named && !r.is_me && r.source === 'cuescore',
    }))
  }

  if (h.fane === 'trening') {
    let q = supabase.from('leaderboard_training_best')
      .select('points, break_date, player_name, club_id, club_name, is_me')
      .eq('month', h.maaned).order('points', { ascending: false }).order('break_date').limit(MAKS)
    if (h.klubbId) q = q.eq('club_id', h.klubbId)
    const { data, error } = await q
    if (error) throw error
    return (data ?? []).map((r, i) => ({
      key: `b${i}`, navn: r.player_name, anonym: false, klubb: r.club_name,
      verdi: String(r.points), merke: 'egenrapportert', merkeKlasse: 'gul', meg: r.is_me,
    }))
  }

  let q = supabase.from('leaderboard_training_hours')
    .select('player_name, club_id, club_name, hours, is_me')
    .eq('month', h.maaned).order('hours', { ascending: false }).limit(MAKS)
  if (h.klubbId) q = q.eq('club_id', h.klubbId)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map((r, i) => ({
    key: `h${i}`, navn: r.player_name, anonym: false, klubb: r.club_name,
    verdi: hours(r.hours), merke: 'timer', merkeKlasse: 'svak', meg: r.is_me,
  }))
}

/** «Meg»: spillerens egne tall, også når spilleren ikke står med navn på listene. */
async function hentMine(h: Hent): Promise<Rad[]> {
  if (h.fane === 'timer') {
    const { data, error } = await supabase.from('my_training_totals').select('hours, sessions')
      .eq('period', 'maaned').eq('period_start', h.maaned).maybeSingle()
    if (error) throw error
    if (!data) return []
    return [{ key: 'mine-timer', navn: 'Deg', anonym: false, klubb: h.egenKlubb, detalj: `${data.sessions} ${data.sessions === 1 ? 'økt' : 'økter'}`,
      verdi: hours(data.hours), merke: 'timer', merkeKlasse: 'svak', meg: true }]
  }
  let q = supabase.from('breaks').select('id, points, break_date, break_date_precision, kind, verification_status, source')
    .eq('user_id', h.userId).eq('kind', h.fane)
    .order('points', { ascending: false }).order('break_date').limit(10)
  if (h.fane === 'trening') {
    q = q.gte('break_date', h.maaned).eq('break_date_precision', 'dag')
  } else {
    q = q.eq('verification_status', 'godkjent')
    if (h.periode === 'sesong') {
      const start = `${h.naaSesong.slice(0, 4)}-08-01`
      q = q.gte('break_date', start)
    }
  }
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map((r) => ({
    key: r.id, navn: breakDate(r.break_date, r.break_date_precision as DatePrecision), anonym: false, klubb: null,
    verdi: String(r.points),
    merke: r.kind === 'trening' ? 'egenrapportert' : r.source === 'cuescore' ? 'CueScore' : 'verifisert',
    merkeKlasse: r.kind === 'trening' ? 'gul' : 'filt', meg: false,
  }))
}
