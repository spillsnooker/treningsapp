// Krymper et bilde i nettleseren før det lastes opp: høyst 1280 punkter på den lengste siden,
// JPEG, under 280 kB. Når bildet tegnes på nytt, forsvinner også EXIF-data som GPS-posisjon.
const MAKS_SIDE = 1280
const MAKS_BYTES = 280_000

export async function krympBilde(fil: File): Promise<Blob> {
  if (!fil.type.startsWith('image/')) throw new Error('Fila er ikke et bilde.')
  const bitmap = await createImageBitmap(fil, { imageOrientation: 'from-image' })
  const skala = Math.min(1, MAKS_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * skala)
  canvas.height = Math.round(bitmap.height * skala)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Nettleseren kan ikke behandle bildet.')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const kvalitet of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', kvalitet))
    if (blob && blob.size <= MAKS_BYTES) return blob
  }
  throw new Error('Bildet ble for stort selv etter krymping.')
}
