// Snookerbordet sett ovenfra, som i skissene. Viser en oppstilling, og kan brukes til å
// plassere kuler (redigerbar). Koordinatene er 0–1: x fra baulkvanten til toppvanten, y på tvers.
import type { MouseEvent } from 'react'
import type { Ball, BallColour, Setup } from '../lib/types'
import { KULER, beskrivOppstilling } from '../lib/kuler'

const KULE = Object.fromEntries(KULER.map((k) => [k.c, k]))

// Spilleflaten i tegningen: x 10–350, y 10–186 (forholdet 3569 × 1778 mm).
const X0 = 10, B = 340, Y0 = 10, H = 176
const R = 3.8
const px = (x: number) => X0 + x * B
const py = (y: number) => Y0 + y * H

type Props = {
  setup: Setup | null | undefined
  /** Når satt: trykk på bordet plasserer denne kula, trykk på en kule fjerner den. */
  plasser?: BallColour | null
  onChange?: (balls: Ball[]) => void
}

export default function Bord({ setup, plasser, onChange }: Props) {
  const balls = setup?.balls ?? []
  const redigerbar = !!onChange

  function klikk(e: MouseEvent<SVGSVGElement>) {
    if (!onChange) return
    const svg = e.currentTarget
    const rect = svg.getBoundingClientRect()
    const vx = ((e.clientX - rect.left) / rect.width) * 360
    const vy = ((e.clientY - rect.top) / rect.height) * 196
    const x = (vx - X0) / B
    const y = (vy - Y0) / H
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    // Trykk nær en kule fjerner den
    const naer = balls.findIndex((b) => Math.hypot(px(b.x) - vx, py(b.y) - vy) <= R * 1.8)
    if (naer >= 0) return onChange(balls.filter((_, i) => i !== naer))
    if (!plasser || balls.length >= 40) return
    onChange([...balls, { c: plasser, x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 }])
  }

  return (
    <svg viewBox="0 0 360 196" className={redigerbar ? 'bord redigerbar' : 'bord'} role="img"
      aria-label={beskrivOppstilling(setup)} onClick={klikk}>
      <rect x="0" y="0" width="360" height="196" rx="8" fill="#2a1e15" />
      <rect x="6" y="6" width="348" height="184" rx="3" fill="#0E5533" />
      <rect x="10" y="10" width="340" height="176" fill="#157F4C" />
      <line x1="80.2" y1="10" x2="80.2" y2="186" stroke="#EDEFEA" strokeOpacity="0.45" strokeWidth="1" />
      <path d="M80.2 69.1 A28.9 28.9 0 0 0 80.2 126.9" fill="none" stroke="#EDEFEA" strokeOpacity="0.45" strokeWidth="1" />
      {[[8, 8, 7], [180, 6, 6], [352, 8, 7], [8, 188, 7], [180, 190, 6], [352, 188, 7]].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="#0C0E0D" />
      ))}
      {balls.map((b, i) => {
        const k = KULE[b.c] ?? KULE.red
        return (
          <circle key={i} cx={px(b.x)} cy={py(b.y)} r={R} fill={k.farge}
            stroke={k.kant ? '#EDEFEA' : undefined} strokeWidth={k.kant ? 0.7 : undefined} />
        )
      })}
    </svg>
  )
}
