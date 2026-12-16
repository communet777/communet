import { supabase } from './supabase'

export const TRINKBAR = {
  gut: { label: 'Getrunken, war gut', icon: '💧' },
  nicht: { label: 'Besser nicht trinken', icon: '⚠️' },
  ungetestet: { label: 'Nicht getrunken', icon: '❔' },
}

export async function fetchReviews(osmId) {
  const { data, error } = await supabase.from('water_reviews').select('*').eq('osm_id', osmId).order('updated_at', { ascending: false })
  if (error) throw error
  return data || []
}

export function summarize(reviews) {
  const n = reviews.length
  return {
    n,
    avg: n ? reviews.reduce((a, r) => a + r.sterne, 0) / n : null,
    gut: reviews.filter(r => r.trinkbar === 'gut').length,
    nicht: reviews.filter(r => r.trinkbar === 'nicht').length,
    schild: reviews.some(r => r.schild_kein_trinkwasser),
  }
}

// Erfahrungen der Mitglieder ergänzen die amtliche bzw. OSM-Angabe, sie ersetzen sie nicht.
// Warnungen stehen immer zuerst.
export function drinkNotes(w, sum) {
  const notes = []
  const schild = sum.schild || w?.tags?.['drinking_water:legal'] === 'no'
  if (sum.nicht) notes.push({ warn: true, text: `⚠️ ${sum.nicht} ${sum.nicht === 1 ? 'Mitglied rät' : 'Mitglieder raten'} vom Trinken ab` })
  if (sum.gut && schild) notes.push({ warn: true, text: 'Wird getrunken, ist vor Ort aber als nicht trinkbar beschildert' })
  else if (schild) notes.push({ warn: true, text: 'Vor Ort als nicht trinkbar beschildert' })
  if (sum.gut) notes.push({ warn: false, text: `💧 ${sum.gut} ${sum.gut === 1 ? 'Mitglied hat' : 'Mitglieder haben'} hier getrunken und es gut vertragen (nicht im Labor geprüft)` })
  return notes
}

// Verkleinert Fotos im Browser. Das Neuzeichnen entfernt auch Aufnahmeort und Gerätedaten.
export async function shrinkPhoto(file, max = 1600) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, fail) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => fail(new Error(`„${file.name}“ lässt sich nicht öffnen. Bitte als JPG oder PNG hochladen.`))
      i.src = url
    })
    const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * f))
    c.height = Math.max(1, Math.round(img.naturalHeight * f))
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82))
    if (!blob) throw new Error('Foto konnte nicht verarbeitet werden.')
    return blob
  } finally { URL.revokeObjectURL(url) }
}
