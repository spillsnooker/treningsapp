// Kulene i snooker: farge, navn og hvordan en oppstilling beskrives i tekst.
import type { BallColour, Setup } from './types'

export const KULER: { c: BallColour; navn: string; farge: string; kant?: boolean }[] = [
  { c: 'white', navn: 'Køball', farge: '#F4F1EA' },
  { c: 'red', navn: 'Rød', farge: '#C8322B' },
  { c: 'yellow', navn: 'Gul', farge: '#E8C33D' },
  { c: 'green', navn: 'Grønn', farge: '#0b5c33', kant: true },
  { c: 'brown', navn: 'Brun', farge: '#8A5A32' },
  { c: 'blue', navn: 'Blå', farge: '#2E77C4' },
  { c: 'pink', navn: 'Rosa', farge: '#E58BA6' },
  { c: 'black', navn: 'Svart', farge: '#14100F', kant: true },
]
/** Kort tekst om oppstillingen, for skjermlesere. */
export function beskrivOppstilling(setup: Setup | null | undefined): string {
  if (!setup?.balls?.length) return 'Tomt bord'
  const antall: Record<string, number> = {}
  for (const b of setup.balls) antall[b.c] = (antall[b.c] ?? 0) + 1
  const deler = KULER.filter((k) => antall[k.c]).map((k) => {
    const n = antall[k.c]
    return n === 1 ? k.navn.toLowerCase() : `${n} ${k.c === 'red' ? 'røde' : k.navn.toLowerCase()}`
  })
  return `Bordet sett ovenfra med ${deler.join(', ')}`
}

