// Datoer og tall på norsk.
import type { MeasureType } from './types'

/** Dagens dato som YYYY-MM-DD i lokal tid (ikke UTC). */
export function todayIso(): string {
  return toIso(new Date())
}

export function toIso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Mandag i uka datoen ligger i, som YYYY-MM-DD. */
export function weekStartIso(d = new Date()): string {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const offset = (copy.getDay() + 6) % 7 // mandag = 0
  copy.setDate(copy.getDate() - offset)
  return toIso(copy)
}

export function monthStartIso(d = new Date()): string {
  return toIso(new Date(d.getFullYear(), d.getMonth(), 1))
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** «3. des.» eller «3. des. 2025» når året er et annet enn i år. */
export function shortDate(iso: string): string {
  const d = parseIso(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}

export function monthName(d = new Date()): string {
  const s = d.toLocaleDateString('nb-NO', { month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Timer med komma: 14,5 */
export function hours(n: number | string | null | undefined): string {
  const v = Number(n ?? 0)
  return v.toLocaleString('nb-NO', { maximumFractionDigits: 1 })
}

export function minutesToText(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h} t`
  return `${h} t ${m} min`
}

/** Hvordan resultatet for en øvelse beskrives. */
export function measureLabel(type: MeasureType, attempts: number | null, max: number | null): string {
  switch (type) {
    case 'treff_av_forsok':
      return `Treff av ${attempts ?? '?'} forsøk`
    case 'poeng':
      return max ? `Poeng (maks ${max})` : 'Poeng'
    case 'pa_rad':
      return 'Antall på rad'
    case 'tid':
      return 'Tid i sekunder'
  }
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** Status for en øvelse som er sendt inn til øvelsesbanken. */
export const STATUSTEKST: Record<string, string> = {
  innsendt: 'Sendt inn som forslag',
  tatt_inn: 'Tatt inn i øvelsesbanken',
  ikke_tatt_inn: 'Ikke tatt inn i banken',
}

/** Dato for et break. Med usikker dato (bare år) vises «ca. 2013». */
export function breakDate(iso: string, precision?: 'dag' | 'aar' | null): string {
  return precision === 'aar' ? `ca. ${iso.slice(0, 4)}` : shortDate(iso)
}

/** Sesongen for en dato, 1. august til 31. juli, skrevet «2026/27». */
export function sesong(iso = todayIso()): string {
  const aar = Number(iso.slice(0, 4))
  const start = Number(iso.slice(5, 7)) >= 8 ? aar : aar - 1
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`
}

/** Leser spiller-ID fra et tall eller fra adressen til profilen i CueScore (…/player/Navn/1006446). */
export function lesCueScoreId(tekst: string): number | null {
  const m = tekst.trim().match(/(\d{3,12})\/?$/)
  return m ? Number(m[1]) : null
}
