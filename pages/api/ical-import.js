import { createClient } from '@supabase/supabase-js'
import { parseIcs, eventsToRows } from '../../lib/ical'
import { lookup } from 'dns/promises'
import net from 'net'

// Gleicht einen iCal-Feed (z. B. von kalender.digital) mit dem Kalender des Internen Bereichs ab.
// Läuft mit den Rechten der angemeldeten Person (Row Level Security), nicht mit einem Dienstschlüssel.

const MAX_BYTES = 5 * 1024 * 1024

function hostErlaubt(hostname) {
  const h = hostname.toLowerCase()
  if (!h.includes('.')) return false
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) return false
  if (/^[0-9.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return false
  return true
}

// Interne, lokale und reservierte Adressen (IPv4 und IPv6)
function ipIntern(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
  }
  const v = ip.toLowerCase()
  if (v.startsWith('::ffff:')) { const t = v.slice(7); return net.isIPv4(t) ? ipIntern(t) : true }
  return v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff')
}

// Prüft, wohin der Name tatsächlich zeigt: Ein öffentlich klingender Name darf nicht auf eine interne Adresse führen.
async function zielOeffentlich(hostname) {
  try {
    const adressen = await lookup(hostname, { all: true })
    return adressen.length > 0 && adressen.every(a => !ipIntern(a.address))
  } catch { return false }
}

async function holen(startUrl) {
  let url = startUrl
  for (let i = 0; i < 4; i++) {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !hostErlaubt(u.hostname) || !(await zielOeffentlich(u.hostname))) throw new Error('Nur https-Adressen von öffentlichen Servern sind erlaubt.')
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 15000)
    let r
    try { r = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': 'Communet-Kalenderabgleich', Accept: 'text/calendar, text/plain, */*' } }) }
    finally { clearTimeout(timer) }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), url).toString(); continue }
    if (!r.ok) throw new Error(`Der Kalender-Server antwortet mit Fehler ${r.status}.`)
    if (Number(r.headers.get('content-length') || 0) > MAX_BYTES) throw new Error('Die Kalenderdatei ist zu groß.')
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > MAX_BYTES) throw new Error('Die Kalenderdatei ist zu groß.')
    return buf.toString('utf8')
  }
  throw new Error('Zu viele Weiterleitungen.')
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Nur POST' })
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'Nicht angemeldet' })
  const feedId = req.body?.feedId
  if (!feedId) return res.status(400).json({ error: 'feedId fehlt' })

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: u } = await sb.auth.getUser(token)
  if (!u?.user) return res.status(401).json({ error: 'Nicht angemeldet' })

  const { data: feed } = await sb.from('kommune_ical_feeds').select('*').eq('id', feedId).maybeSingle()
  if (!feed) return res.status(404).json({ error: 'Feed nicht gefunden oder kein Zugriff' })

  try {
    const url = feed.url.trim().replace(/^webcals?:\/\//i, 'https://')
    const text = await holen(url)
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('Das ist keine iCal-Datei. Prüfe den Link.')
    // Zwei Jahre zurück, damit der Nächte-Zähler das ganze Vorjahr kennt
    const events = parseIcs(text, { vonTage: 800, bisTage: 1100 }).slice(0, 5000)
    const alleRows = eventsToRows(events, { art: feed.art, gruppe: feed.gruppe || feed.name, kommuneId: feed.kommune_id, feedId: feed.id, userId: u.user.id })
    // Doppelte UIDs im selben Feed nur einmal übernehmen
    const gesehen = new Set()
    const rows = alleRows.filter(r => { if (gesehen.has(r.ical_uid)) return false; gesehen.add(r.ical_uid); return true })

    const del = await sb.from('kommune_termine').delete().eq('feed_id', feed.id)
    if (del.error) throw new Error(del.error.message)
    for (let i = 0; i < rows.length; i += 200) {
      const teil = rows.slice(i, i + 200)
      // Gleicher Termin schon aus einem anderen Abgleich vorhanden (z. B. zwei offene Fenster gleichzeitig): ersetzen statt abbrechen
      await sb.from('kommune_termine').delete().eq('kommune_id', feed.kommune_id).in('ical_uid', teil.map(r => r.ical_uid))
      const ins = await sb.from('kommune_termine').insert(teil)
      if (ins.error) throw new Error(ins.error.message)
    }
    await sb.from('kommune_ical_feeds').update({ letzter_abruf: new Date().toISOString(), letzter_fehler: null }).eq('id', feed.id)
    return res.status(200).json({ ok: true, anzahl: rows.length })
  } catch (e) {
    await sb.from('kommune_ical_feeds').update({ letzter_abruf: new Date().toISOString(), letzter_fehler: String(e.message || e).slice(0, 300) }).eq('id', feed.id)
    return res.status(200).json({ ok: false, error: String(e.message || e) })
  }
}
