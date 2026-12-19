// Månedsbrevet: lager emne, HTML og ren tekst av innholdet fra databasen
// (newsletter_general og newsletter_personal). Ren TypeScript uten avhengigheter, så samme kode
// kan brukes av utsendingen ved lansering og testes med vitest.
// Alle lenker går til spillsnooker.no. Avmelding med ett klikk.

export type Felles = {
  maaned: string // 'YYYY-MM-01'
  norge: { timer: number; okter: number; aktive: number; rekorder: number } | null
  turnering: { poeng: number; navn: string | null; klubb: string | null; turnering: string | null }[]
  trening: { poeng: number; navn: string; klubb: string | null }[]
  timer: { timer: number; navn: string; klubb: string | null }[]
}

export type Personlig = {
  timer: number
  okter: number
  beste: number | null
  ny_rekord: boolean
  forrige_rekord: number | null
  milepaeler: number[]
}

export type Brev = { emne: string; html: string; tekst: string }

const MAANEDER = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember']

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const tall = (n: number) => n.toLocaleString('nb-NO', { maximumFractionDigits: 1 })
const timerTekst = (n: number) => `${tall(n)} ${n === 1 ? 'time' : 'timer'}`
const hvem = (navn: string | null, klubb: string | null) => navn ?? `Spiller i ${klubb ?? 'ukjent klubb'}`

export function maanedNavn(iso: string): string {
  const [aar, mnd] = iso.split('-').map(Number)
  return `${MAANEDER[mnd - 1]} ${aar}`
}

function milepaelTekst(t: number) {
  return t === 100 ? 'ditt første century' : `ditt første break på ${t} eller mer`
}

export function lagManedsbrev(f: Felles, p: Personlig, navn: string, avmeldUrl: string): Brev {
  const mnd = maanedNavn(f.maaned)
  const Mnd = mnd.charAt(0).toUpperCase() + mnd.slice(1)

  // Personlig del
  const din: string[] = []
  if (p.okter > 0) din.push(`Du trente ${timerTekst(p.timer)} fordelt på ${p.okter} ${p.okter === 1 ? 'økt' : 'økter'}.`)
  if (p.beste !== null) din.push(`Ditt høyeste break var ${p.beste}.`)
  if (p.ny_rekord) din.push(`Det er ny personlig rekord. Forrige rekord var ${p.forrige_rekord}.`)
  for (const m of p.milepaeler) din.push(`Du nådde ${milepaelTekst(m)}.`)
  if (din.length === 0) din.push(`Du logget ingen trening eller breaks i ${MAANEDER[Number(f.maaned.slice(5, 7)) - 1]}.`)

  // Felles del
  const seksjoner: { tittel: string; linjer: string[] }[] = []
  if (f.norge) {
    seksjoner.push({ tittel: `Norge i ${mnd}`, linjer: [
      `${timerTekst(f.norge.timer)} trening fordelt på ${f.norge.okter} økter.`,
      `${f.norge.aktive} aktive spillere og ${f.norge.rekorder} nye personlige rekorder.`,
    ] })
  }
  if (f.turnering.length) {
    seksjoner.push({ tittel: 'Høyeste turneringsbreak', linjer: f.turnering.map((b) =>
      `${b.poeng}: ${hvem(b.navn, b.klubb)}${b.navn && b.klubb ? `, ${b.klubb}` : ''}${b.turnering ? ` (${b.turnering})` : ''}`) })
  }
  if (f.trening.length) {
    seksjoner.push({ tittel: 'Høyeste treningsbreak', linjer: f.trening.map((b) =>
      `${b.poeng}: ${b.navn}${b.klubb ? `, ${b.klubb}` : ''}`) })
  }
  if (f.timer.length) {
    seksjoner.push({ tittel: 'Kudos for flest timer', linjer: f.timer.map((t) =>
      `${t.navn}${t.klubb ? `, ${t.klubb}` : ''}: ${timerTekst(t.timer)}`) })
  }

  const emne = `${Mnd} i snooker: din måned i tall`
  const topp = 'https://spillsnooker.no/topplister.html'

  const tekst = [
    `Hei ${navn},`, '',
    `Din måned i tall (${mnd})`, ...din.map((l) => `- ${l}`), '',
    ...seksjoner.flatMap((s) => [s.tittel, ...s.linjer.map((l) => `- ${l}`), '']),
    'Turneringsbreaks er verifisert, mange av dem med kilde CueScore. Treningsbreaks er egenrapporterte.',
    `Se hele topplista: ${topp}`, '',
    `Meld deg av månedsbrevet: ${avmeldUrl}`,
  ].join('\n')

  const p_ = (s: string) => `<p style="margin:0 0 8px">${esc(s)}</p>`
  const html = `<!DOCTYPE html>
<html lang="no"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(emne)}</title></head>
<body style="margin:0;background:#0C0E0D;color:#EDEFEA;font-family:Inter,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:16px;line-height:1.55">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 4px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#2FA86D;font-weight:600">${esc(Mnd)}</p>
<h1 style="margin:0 0 18px;font-size:26px;line-height:1.2">Hei ${esc(navn)}</h1>
<div style="background:#161B18;border:1px solid #2A322D;border-radius:12px;padding:18px 18px 10px;margin-bottom:18px">
<h2 style="margin:0 0 10px;font-size:17px">Din måned i tall</h2>
${din.map(p_).join('\n')}
</div>
${seksjoner.map((s) => `<h2 style="margin:22px 0 8px;font-size:17px">${esc(s.tittel)}</h2>\n${s.linjer.map(p_).join('\n')}`).join('\n')}
<p style="margin:22px 0 8px;color:#9AA39C;font-size:14px">Turneringsbreaks er verifisert, mange av dem med kilde CueScore. Treningsbreaks er egenrapporterte.</p>
<p style="margin:0 0 26px"><a href="${esc(topp)}" style="color:#2FA86D">Se hele topplista</a></p>
<p style="margin:0;color:#858E88;font-size:13px;border-top:1px solid #2A322D;padding-top:16px">Du får dette brevet fordi du har konto i treningsappen på spillsnooker.no.
<a href="${esc(avmeldUrl)}" style="color:#858E88">Meld deg av månedsbrevet</a>.</p>
</div></body></html>`

  return { emne, html, tekst }
}
