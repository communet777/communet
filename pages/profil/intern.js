import Pfeil from '../../components/Pfeil'
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import Nav from '../../components/Nav'
import { syncFaellige } from '../../lib/icalSync'
import Dokumente from '../../components/Dokumente'
import ProjektTermin from '../../components/ProjektTermin'
import { useAuth } from '../../lib/AuthContext'
import { supabase } from '../../lib/supabase'
import styles from '../../styles/ProfilBearbeiten.module.css'

// Interner Bereich einer Gemeinschaft (nur freigeschaltet, siehe Tabelle kommune_intern).
//  Bewohner: Kalender (Termine und Anwesenheit), Karte (Grundrisse mit Räumen), Aufgaben und Projekte
//  Gast:     nur Termine, die für Gäste oder öffentlich freigegeben sind
const VIS = [
  { value: 'bewohner', label: 'Nur Bewohner' },
  { value: 'gast', label: 'Bewohner und Gäste' },
  { value: 'oeffentlich', label: 'Öffentlich' },
]
const VIS_STYLE = {
  bewohner: { bg: '#E4E4E4', fg: '#222222', tag: 'B' },
  gast: { bg: '#CFCFCF', fg: '#222222', tag: 'G' },
  oeffentlich: { bg: '#B8B8B8', fg: '#111111', tag: 'Ö' },
}
// Farben für Gruppen (z. B. Familien oder Haushalte), die im Anwesenheitskalender gemeinsam erscheinen
const PALETTE = [
  ['#C9E3D2', '#16402D'], ['#CADBF1', '#143A60'], ['#F2DCA6', '#5E3F06'], ['#EBCDE4', '#5A1F4E'],
  ['#F2CFC6', '#6B2415'], ['#C6E6EA', '#0E4A52'], ['#E2DFB8', '#4A4310'], ['#DCD0F2', '#3A2466'],
]
const STATUS = [
  { value: 'offen', label: 'Offen', next: 'Starten' },
  { value: 'arbeit', label: 'In Arbeit', next: 'Als erledigt markieren' },
  { value: 'fertig', label: 'Erledigt', next: 'Wieder öffnen' },
]
const INTERVALLE = [
  [0, 'Einmalig'], [1, 'Täglich'], [7, 'Wöchentlich'], [14, 'Alle 2 Wochen'], [30, 'Monatlich'], [90, 'Vierteljährlich'], [365, 'Jährlich'],
]
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

// Räume aus der Bachelorarbeit (Landhaus Arnaville), Position in Prozent auf dem zugeschnittenen Grundriss
const RAUM_VORLAGEN = {
  ug: { label: 'Untergeschoss', raeume: [
    { t: 'UG I · Untere Küche', x: 21.2, y: 70.0, b: 'Unteres Haus', p: [[13.5,61.0],[28.9,63.4],[28.9,77.7],[13.5,77.7]] },
    { t: 'UG II · Kaminzimmer', x: 46.2, y: 71.2, b: 'Unteres Haus', p: [[33.7,63.0],[58.8,63.0],[58.8,79.9],[33.7,78.8]] },
    { t: 'UG III · Eingangsbereich', x: 71.8, y: 79.0, b: 'Unteres Haus', p: [[61.7,72.7],[81.9,72.7],[81.9,85.2],[61.7,85.2]] },
    { t: 'UG IV · Treppenhaus', x: 71.1, y: 63.8, b: 'Unteres Haus', p: [[60.2,54.8],[81.9,54.8],[81.9,72.7],[60.2,72.7]] },
    { t: 'UG V · Flur', x: 45.8, y: 58.9, b: 'Unteres Haus', p: [[32.8,54.8],[58.8,54.8],[58.8,63.0],[32.8,63.0]] },
    { t: 'UG VI · Heizungskeller', x: 45.3, y: 43.5, b: '3. Haus', p: [[32.8,36.2],[57.8,36.2],[57.8,50.9],[32.8,50.9]] },
    { t: 'UG VII · Flur', x: 63.2, y: 44.6, b: '3. Haus, Pflaster am Boden', p: [[59.0,36.2],[67.4,36.2],[67.4,53.0],[59.2,53.0]] },
    { t: 'UG VIII · Öltankkeller', x: 75.8, y: 44.0, b: '3. Haus, Gewölbedecke', p: [[69.8,36.2],[81.9,36.2],[81.9,51.9],[69.8,51.9]] },
    { t: 'UG IX · Gewölbekeller', x: 57.4, y: 22.8, b: '4. Haus', p: [[33.2,14.7],[80.9,14.7],[82.4,30.8],[33.2,30.8]] },
  ] },
  eg: { label: 'Erdgeschoss', raeume: [
    { t: 'EG I · Chambre Christophe', x: 22.4, y: 73.3, b: 'Unteres Haus', p: [[14.6,65.2],[30.3,65.2],[30.3,81.4],[14.3,81.4]] },
    { t: 'EG II · Salon', x: 46.5, y: 72.2, b: 'Unteres Haus', p: [[33.1,59.2],[60.0,59.5],[60.0,85.8],[33.1,84.5]] },
    { t: 'EG III · Chambre Bretagne', x: 72.0, y: 80.3, b: 'Unteres Haus', p: [[62.5,73.3],[82.0,73.3],[81.6,87.1],[62.0,87.4]] },
    { t: 'EG IV · Treppenhaus', x: 71.6, y: 66.1, b: 'Unteres Haus', p: [[61.6,59.2],[81.6,59.5],[81.6,72.8],[61.6,72.8]] },
    { t: 'EG V · Flur', x: 64.2, y: 50.7, b: '3. Haus', p: [[52.2,39.8],[58.3,39.8],[58.3,52.2],[83.6,52.2],[83.6,57.3],[61.1,57.3],[52.2,56.0]] },
    { t: 'EG VI · Badezimmer', x: 41.3, y: 52.8, b: '3. Haus', p: [[33.1,52.1],[39.0,52.1],[39.0,50.3],[51.9,50.3],[51.9,55.7],[33.1,56.2]] },
    { t: 'EG VII · Büro de Bon Papa', x: 42.6, y: 44.8, b: '3. Haus', p: [[32.9,39.6],[52.2,39.6],[52.2,50.0],[33.1,50.0]] },
    { t: 'EG VIII · Chambre de Omamin', x: 71.0, y: 45.8, b: '3. Haus', p: [[58.5,39.6],[83.5,39.6],[83.5,51.9],[58.5,51.9]] },
    { t: 'EG IX · Treppenflur', x: 43.7, y: 34.0, b: '4. Haus', p: [[32.4,29.9],[55.0,29.9],[55.0,38.0],[32.4,38.0]] },
    { t: 'EG X · Küche', x: 43.0, y: 25.1, b: '4. Haus', p: [[32.4,20.3],[53.6,20.3],[53.6,29.9],[32.4,29.9]] },
    { t: 'EG XI · Esszimmer', x: 69.5, y: 29.1, b: '4. Haus', p: [[55.9,20.1],[83.2,20.1],[83.2,38.0],[55.9,38.0]] },
    { t: 'EG XII · Cave', x: 76.8, y: 13.4, b: '5. Haus', p: [[68.1,8.9],[85.5,8.9],[85.5,17.9],[68.1,17.9]] },
  ] },
  og: { label: 'Obergeschoss', raeume: [
    { t: 'OG I · Speicher 1', x: 23.1, y: 77.5, b: 'Unteres Haus, über dem Chambre Christophe', p: [[14.8,70.3],[31.4,70.3],[31.4,85.3],[15.0,84.0]] },
    { t: 'OG II · Speicher 2', x: 46.7, y: 76.3, b: 'Unteres Haus, über dem Salon', p: [[33.5,65.2],[59.9,65.3],[59.9,88.8],[33.5,85.8]] },
    { t: 'OG III · Speicher 3', x: 71.9, y: 83.5, b: 'Unteres Haus, über dem Chambre Bretagne', p: [[61.8,77.3],[82.2,77.3],[82.2,90.7],[61.3,88.5]] },
    { t: 'OG IV · Treppenhaus', x: 71.2, y: 72.3, b: 'Unteres Haus, mit Lichtschacht', p: [[61.8,65.3],[82.2,65.3],[82.2,77.3],[67.9,77.3],[61.8,76.2]] },
    { t: 'OG V · Flur', x: 57.5, y: 57.6, b: '3. Haus', p: [[52.4,48.8],[60.9,48.8],[60.9,58.7],[67.9,58.7],[67.9,63.8],[48.7,63.8],[48.7,59.3],[52.4,59.3]] },
    { t: 'OG VI · Oberes Bad', x: 39.5, y: 61.8, b: '3. Haus', p: [[32.3,59.8],[46.8,59.8],[46.8,63.8],[32.3,63.8]] },
    { t: 'OG VII · Chambre Ruelle', x: 42.1, y: 53.2, b: '3. Haus', p: [[32.3,48.3],[52.0,48.3],[52.0,58.2],[32.3,58.2]] },
    { t: 'OG VIII · Chambre Jaune', x: 72.3, y: 56.4, b: '3. Haus', p: [[61.8,49.1],[82.9,49.1],[82.9,63.7],[61.8,63.7]] },
    { t: 'OG IX · Flur mit Treppe', x: 48.2, y: 40.9, b: '4. Haus', p: [[49.4,32.5],[57.6,32.5],[57.6,47.5],[37.5,47.5],[37.5,42.7],[49.4,42.7]] },
    { t: 'OG X · Chambre de Bebe', x: 40.8, y: 37.5, b: '4. Haus', p: [[32.3,32.5],[49.2,32.5],[49.2,42.4],[32.3,42.4]] },
    { t: 'OG XI · Grande Chambre', x: 71.9, y: 39.5, b: '4. Haus', p: [[60.9,31.8],[82.9,31.8],[82.9,47.2],[60.9,47.2]] },
    { t: 'OG XII · Salon d\'été', x: 70.3, y: 23.7, b: '5. Haus', p: [[65.5,18.5],[85.4,18.5],[85.4,29.5],[59.9,29.5],[59.9,23.1],[65.5,23.1]] },
    { t: 'OG XIII · Gartenkabuff', x: 78.2, y: 11.8, b: '5. Haus', p: [[70.7,9.4],[85.7,9.4],[85.7,14.1],[70.7,14.1]] },
  ] },
  og2: { label: '2. Obergeschoss', raeume: [
    { t: '2.OG I · Speicher 4', x: 30.9, y: 76.6, b: '3. Haus, keine Stehhöhe', p: [[18.2,66.4],[43.6,66.4],[43.6,87.4],[18.2,86.3]] },
    { t: '2.OG II · Treppenflur', x: 46.7, y: 78.6, b: '3. Haus', p: [[43.9,67.0],[53.5,67.0],[53.5,88.1],[42.8,88.1],[42.8,80.8],[43.9,80.8]] },
    { t: '2.OG III · Chambre des Garçons', x: 67.8, y: 77.7, b: '3. Haus, bewohnbar', p: [[54.6,67.2],[81.1,67.2],[81.1,88.1],[54.6,88.1]] },
    { t: '2.OG IV · Großer Speicher', x: 48.6, y: 53.5, b: '4. Haus', p: [[18.2,43.0],[78.9,43.0],[78.9,63.9],[18.2,63.9]] },
    { t: '2.OG V · Speicher 6', x: 66.2, y: 35.8, b: '5. Haus', p: [[52.1,31.4],[81.9,31.4],[81.9,40.2],[49.1,40.2]] },
    { t: '2.OG VI · Dachboden über dem Salon d\'été', x: 74.8, y: 20.0, b: '5. Haus', p: [[66.0,11.6],[82.2,11.6],[82.2,28.3],[68.7,28.5]] },
  ] },
}

const card = { background: 'var(--card)', borderRadius: 12, padding: '14px 16px', marginBottom: 12 }
const btn = { border: 'none', background: 'var(--g)', color: 'white', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 13, minHeight: 36 }
const btnLight = { ...btn, background: 'none', color: 'var(--g)', border: '1px solid var(--border)' }
const input = { padding: '8px 10px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, width: '100%', boxSizing: 'border-box' }
const label = { fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }

// Gesetzliche Feiertage in Frankreich (ohne die Sonderregeln für Elsass und Moselle)
function ostern(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, mo - 1, da)
}
function frFeiertage(y) {
  const o = ostern(y)
  const plus = n => { const x = new Date(o); x.setDate(x.getDate() + n); return x }
  return [
    ['Neujahr', new Date(y, 0, 1)], ['Ostermontag', plus(1)], ['Tag der Arbeit', new Date(y, 4, 1)], ['Tag des Sieges 1945', new Date(y, 4, 8)],
    ['Christi Himmelfahrt', plus(39)], ['Pfingstmontag', plus(50)], ['Nationalfeiertag', new Date(y, 6, 14)], ['Mariä Himmelfahrt', new Date(y, 7, 15)],
    ['Allerheiligen', new Date(y, 10, 1)], ['Waffenstillstand 1918', new Date(y, 10, 11)], ['Weihnachten', new Date(y, 11, 25)],
  ]
}
const FEIERTAG_GRUPPE = 'Feiertage Frankreich'
const ANGEBOT_GRUPPE = 'Angebote'

function pad(n) { return String(n).padStart(2, '0') }
function dayKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x }
function diffDays(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / 86400000) }
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h }
function farbeFuer(t, farbeGruppe) {
  if (t.gruppe) return farbeGruppe(t.gruppe)
  return [VIS_STYLE[t.sichtbarkeit].bg, VIS_STYLE[t.sichtbarkeit].fg]
}
function intervallLabel(n) { return INTERVALLE.find(i => i[0] === n)?.[1] || `Alle ${n} Tage` }

// Inhalt des Internen Bereichs (Reiter Kalender, Karte, Aufgaben). Wird auf der Profilseite der Gemeinschaft
// und auf der eigenen Seite /profil/intern verwendet.
export function InternInhalt({ pid, user, onName }) {
  const router = useRouter()
  const [versteckt, setVersteckt] = useState(false)
  const [state, setState] = useState('lade') // lade | nein | ok
  const [bewohner, setBewohner] = useState(false)
  const [members, setMembers] = useState([])
  const [tab, setTab] = useState('kalender')
  const [msg, setMsg] = useState('')
  const [refresh, setRefresh] = useState(0)

  const TABS_OK = ['aufgaben', 'kalender', 'raeume', 'dokumente']
  useEffect(() => {
    const q = router.query.tab === 'karte' ? 'raeume' : router.query.tab
    let t = TABS_OK.includes(q) ? q : null
    if (!t) {
      try {
        const g = JSON.parse(window.localStorage.getItem('cn-intern-tab:' + pid) || 'null')
        if (g && g.t && Date.now() - g.at < 20 * 60 * 1000) t = g.t
      } catch {}
    }
    if (TABS_OK.includes(t)) setTab(t)
  }, [router.query.tab, pid])
  function waehleTab(t) {
    setTab(t)
    try { window.localStorage.setItem('cn-intern-tab:' + pid, JSON.stringify({ t, at: Date.now() })) } catch {}
    router.replace({ pathname: router.pathname, query: { ...router.query, tab: t } }, undefined, { shallow: true, scroll: false })
  }

  useEffect(() => {
    if (!user || !pid) return
    setState('lade')
    ;(async () => {
      const { data: p } = await supabase.from('profiles').select('name,owner_id,hidden').eq('id', pid).eq('typ', 'kommune').maybeSingle()
      const { data: flag } = await supabase.from('kommune_intern').select('aktiv').eq('kommune_id', pid).maybeSingle()
      if (!p || !flag?.aktiv) { setState('nein'); return }
      onName && onName(p.name || '')
      setVersteckt(!!p.hidden)
      const { data: list } = await supabase.rpc('kommune_members_roles', { p_kommune: pid })
      setMembers(list || [])
      const isB = p.owner_id === user.id || (list || []).some(m => m.user_id === user.id && m.rolle === 'bewohner')
      setBewohner(isB)
      setState('ok')
      // Verknüpfte Kalender (iCal) automatisch aktualisieren, dann Ansicht neu laden
      if (isB) syncFaellige(pid).then(n => { if (n) setRefresh(r => r + 1) }).catch(() => {})
    })()
  }, [user, pid])

  const tabs = bewohner ? [['kalender', 'Kalender'], ['aufgaben', 'Projekte & Termine'], ['raeume', 'Räume & Karte'], ['dokumente', 'Dokumente']] : [['kalender', 'Kalender']]
  const tabStyle = on => ({ ...btn, background: on ? 'var(--text)' : 'transparent', color: on ? 'var(--bg)' : 'var(--text)', border: '1px solid ' + (on ? 'var(--text)' : 'var(--border)'), borderRadius: 999, padding: '7px 14px', whiteSpace: 'nowrap', flexShrink: 0 })

  return (
    <div>
      <style jsx global>{`
        @media (max-width: 600px) { .intern-reiter button { padding: 6px 11px !important; font-size: 12px !important; } }
      `}</style>
      {state === 'lade' && <p style={{ color: 'var(--muted)' }}>Lädt…</p>}
      {state === 'nein' && <p style={{ color: 'var(--muted)' }}>Dieser Bereich ist für diese Gemeinschaft nicht freigeschaltet, oder du hast keinen Zugriff.</p>}
      {state === 'ok' && (
        <div>
          <div className="intern-reiter" style={{ display: 'flex', gap: 6, flexWrap: 'nowrap', overflowX: 'auto', marginBottom: 16, paddingBottom: 2, WebkitOverflowScrolling: 'touch' }}>
            {tabs.map(([v, l]) => <button key={v} type="button" onClick={() => waehleTab(v)} aria-pressed={tab === v} style={tabStyle(tab === v)}>{l}</button>)}
          </div>
          {msg && <p style={{ color: '#b3261e', fontSize: 13 }}>{msg}</p>}
          {tab === 'kalender' && <Kalender key={'k' + refresh} pid={pid} bewohner={bewohner} versteckt={versteckt} setMsg={setMsg} onProjekt={() => waehleTab('aufgaben')}/>}
          {tab === 'raeume' && bewohner && <Karte pid={pid} setMsg={setMsg} startOrt={typeof router.query.ort === 'string' ? router.query.ort : null}/>}
          {tab === 'dokumente' && bewohner && <Dokumente pid={pid} setMsg={setMsg}/>}
          {tab === 'aufgaben' && bewohner && <Aufgaben pid={pid} user={user} members={members} versteckt={versteckt} setMsg={setMsg}/>}
        </div>
      )}
    </div>
  )
}

export default function Intern() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const pid = typeof router.query.id === 'string' ? router.query.id : null
  const [name, setName] = useState('')

  useEffect(() => { if (!loading && !user) router.replace('/auth/login') }, [user, loading])

  if (loading || !user) return <div className={styles.loading}><div className={styles.spinner}/></div>

  return (
    <div className={styles.page}>
      <Nav/>
      <div className={styles.container} style={{ maxWidth: 1080 }}>
        <div className={styles.header}>
          <Link href="/profil" className={styles.back}><Pfeil r="links"/> Profil</Link>
          <h1 className={styles.title}>Interner Bereich{name ? ` – ${name}` : ''}</h1>
        </div>
        {pid && <InternInhalt pid={pid} user={user} onName={setName}/>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Kalender
const LEER = { art: 'anwesenheit', titel: '', gruppe: '', datum: '', datumBis: '', von: '', bis: '', ort: '', beschreibung: '', sichtbarkeit: 'bewohner' }

function Kalender({ pid, bewohner, versteckt, setMsg, onProjekt }) {
  const [monat, setMonat] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [termine, setTermine] = useState([])
  const router = useRouter()
  // Termin mit eigener Seite (Weihnachtsfeier usw.) direkt öffnen, alles andere als Fenster in der Mitte
  const oeffne = t => t.angebot ? router.push(`/profil/termin?offer=${t.angebot}`) : setSel(t.id)
  const [artFilter, setArtFilter] = useState('alle')
  const [visFilter, setVisFilter] = useState('bewohner')
  const [gruppenAlle, setGruppenAlle] = useState([])
  const [angebote, setAngebote] = useState([])
  const [ausgeblendet, setAusgeblendet] = useState([])
  const [sel, setSel] = useState(null)
  const [neu, setNeu] = useState(false)
  const [f, setF] = useState(LEER)
  const visOptionen = versteckt ? VIS.filter(v => v.value !== 'oeffentlich') : VIS

  // Sichtbarer Bereich: ganze Wochen von Montag bis Sonntag
  const lead = (monat.getDay() + 6) % 7
  const tageImMonat = new Date(monat.getFullYear(), monat.getMonth() + 1, 0).getDate()
  const wochen = Math.ceil((lead + tageImMonat) / 7)
  const rasterStart = addDays(monat, -lead)
  const rasterEnde = addDays(rasterStart, wochen * 7)

  async function load() {
    const a = rasterStart.toISOString()
    const b = rasterEnde.toISOString()
    const { data, error } = await supabase.from('kommune_termine').select('*').eq('kommune_id', pid)
      .lt('beginn', b).or(`ende.gte.${a},beginn.gte.${a}`).order('beginn')
    if (error) { setMsg(error.message); return }
    setTermine(data || [])
    // Eigene Angebote der Gemeinschaft (z. B. Workaway) erscheinen automatisch als Termine
    const von = dayKey(rasterStart), bis = dayKey(rasterEnde)
    const { data: off } = await supabase.from('offers').select('id,titel,typ,von,bis,datum,uhrzeit,ort,sichtbarkeit').eq('kommune_id', pid)
      .or(`and(von.lte.${bis},bis.gte.${von}),and(datum.gte.${von},datum.lte.${bis})`)
    setAngebote(off || [])
  }
  useEffect(() => { load() }, [pid, monat])

  // Alle Gruppen der Gemeinschaft (verknüpfte Kalender zuerst, in fester Reihenfolge), unabhängig vom sichtbaren Monat
  useEffect(() => {
    ;(async () => {
      const [fd, tm] = await Promise.all([
        supabase.from('kommune_ical_feeds').select('gruppe,name').eq('kommune_id', pid).order('created_at'),
        supabase.from('kommune_termine').select('gruppe').eq('kommune_id', pid).not('gruppe', 'is', null).limit(3000),
      ])
      const aus = [...(fd.data || []).map(x => x.gruppe || x.name), ...[...new Set((tm.data || []).map(x => x.gruppe))].sort()]
      setGruppenAlle([...new Set(aus)].filter(g => g && g !== 'Feiertage' && g !== FEIERTAG_GRUPPE))
    })()
  }, [pid, termine.length])

  // Nächte-Zähler: bis Ende Oktober Vorjahr + laufendes Jahr, ab November laufendes + nächstes Jahr
  const jetzt = new Date()
  const basisJahr = jetzt.getMonth() >= 10 ? jetzt.getFullYear() : jetzt.getFullYear() - 1
  const zaehlJahre = [basisJahr, basisJahr + 1]
  const [anwAlle, setAnwAlle] = useState([])
  useEffect(() => {
    const a = new Date(basisJahr, 0, 1).toISOString(), b = new Date(basisJahr + 2, 0, 1).toISOString()
    supabase.from('kommune_termine').select('titel,gruppe,beginn,ende').eq('kommune_id', pid).eq('art', 'anwesenheit')
      .lt('beginn', b).or(`ende.gte.${a},beginn.gte.${a}`).limit(5000)
      .then(({ data }) => setAnwAlle((data || []).filter(t => t.gruppe !== 'Feiertage')))
  }, [pid, termine.length])

  async function speichern(e) {
    e.preventDefault()
    if (!f.titel.trim() || !f.datum) return
    const istAnw = f.art === 'anwesenheit'
    const bisDatum = f.datumBis || f.datum
    const beginn = new Date(`${f.datum}T${istAnw ? '00:00' : (f.von || '00:00')}`).toISOString()
    let ende = null
    if (istAnw) ende = new Date(`${bisDatum}T23:59`).toISOString()
    else if (f.datumBis || f.bis) ende = new Date(`${bisDatum}T${f.bis || '23:59'}`).toISOString()
    const { error } = await supabase.from('kommune_termine').insert({
      kommune_id: pid, art: f.art, titel: f.titel.trim(), gruppe: f.gruppe.trim() || null,
      beschreibung: f.beschreibung.trim() || null, beginn, ende, ort: f.ort.trim() || null,
      sichtbarkeit: versteckt && f.sichtbarkeit === 'oeffentlich' ? 'gast' : f.sichtbarkeit,
    })
    if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    setMsg('')
    setF({ ...LEER, art: f.art, gruppe: f.gruppe })
    setNeu(false)
    load()
  }

  async function loeschen(id) {
    const { error } = await supabase.from('kommune_termine').delete().eq('id', id)
    if (error) { setMsg('Löschen fehlgeschlagen: ' + error.message); return }
    setTermine(t => t.filter(x => x.id !== id))
    setSel(null)
  }

  // Feste Farbe je Gruppe: nach Reihenfolge der Gruppen der Gemeinschaft, ändert sich nicht mit dem Monat
  const farbeGruppe = g => g === FEIERTAG_GRUPPE ? ['#E6E1D3', '#4A4636'] : g === ANGEBOT_GRUPPE ? ['#D9E8C8', '#2F4A18']
    : (gruppenAlle.indexOf(g) >= 0 ? PALETTE[gruppenAlle.indexOf(g) % PALETTE.length] : PALETTE[hash(g.toLowerCase()) % PALETTE.length])

  // Termine auf Tage abbilden
  const feiertage = [...new Set([rasterStart.getFullYear(), rasterEnde.getFullYear()])].flatMap(y => frFeiertage(y))
    .filter(([, d]) => d >= rasterStart && d < rasterEnde)
    .map(([name, d]) => ({ id: 'fr-' + dayKey(d), art: 'anwesenheit', feiertag: true, titel: name, gruppe: FEIERTAG_GRUPPE, sichtbarkeit: 'bewohner', beginn: d.toISOString(), ende: d.toISOString(), beschreibung: null, ort: null }))
  const angebotTermine = angebote.map(o => {
    const a = o.von || o.datum, b = o.bis || o.datum
    const einTag = !o.von && o.datum
    return { id: 'ang-' + o.id, angebot: o.id, art: 'termin', titel: o.titel, beschreibung: o.typ ? `Angebot (${o.typ})` : 'Angebot', gruppe: ANGEBOT_GRUPPE, sichtbarkeit: versteckt && o.sichtbarkeit === 'oeffentlich' ? 'gast' : o.sichtbarkeit, ort: o.ort,
      beginn: new Date(`${a}T${einTag && o.uhrzeit ? o.uhrzeit.slice(0, 5) : '00:00'}`).toISOString(), ende: new Date(`${b}T23:59`).toISOString() }
  })
  // Die importierten deutschen Feiertage aus kalender.digital werden nicht angezeigt
  const alle = [...termine.filter(t => t.gruppe !== 'Feiertage'), ...feiertage, ...angebotTermine].map(t => {
    const s = startOfDay(new Date(t.beginn))
    let e = t.ende ? startOfDay(new Date(t.ende)) : s
    if (e < s) e = s
    return { ...t, s, e, farbe: farbeFuer(t, farbeGruppe) }
  })
  const gruppen = [...new Set([...gruppenAlle, FEIERTAG_GRUPPE, ANGEBOT_GRUPPE, ...alle.map(t => t.gruppe).filter(Boolean)])]
  const sichtbar = alle.filter(t =>
    (artFilter === 'alle' || t.art === artFilter) &&
    (visFilter === 'alle' || t.sichtbarkeit === visFilter || t.angebot) &&
    !(t.gruppe && ausgeblendet.includes(t.gruppe)))
  const heute = dayKey(new Date())
  const zeit = t => new Date(t.beginn).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  const datum = d => d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' })

  const naechteGesamt = (() => {
    const set = new Set()
    for (const t of anwAlle) {
      const s0 = startOfDay(new Date(t.beginn))
      const e0 = t.ende ? startOfDay(new Date(t.ende)) : s0
      const n = Math.max(1, diffDays(s0, e0))
      for (let i = 0; i < n && i < 800; i++) set.add(dayKey(addDays(s0, i)))
    }
    return zaehlJahre.map(y => [...set].filter(d => d.startsWith(y + '-')).length)
  })()

  const wochenListe = Array.from({ length: wochen }, (_, w) => {
    const ws = addDays(rasterStart, w * 7)
    const segs = sichtbar
      .filter(t => t.s < addDays(ws, 7) && t.e >= ws)
      .map(t => {
        const c0 = Math.max(0, diffDays(ws, t.s))
        const c1 = Math.min(6, diffDays(ws, t.e))
        return { t, c0, c1, vorher: t.s < ws, nachher: t.e > addDays(ws, 6) }
      })
      .sort((a, b) => a.c0 - b.c0 || (b.c1 - b.c0) - (a.c1 - a.c0))
    const lanes = []
    segs.forEach(sg => {
      let l = lanes.findIndex(row => !row.some(o => sg.c0 <= o.c1 && o.c0 <= sg.c1))
      if (l === -1) { lanes.push([]); l = lanes.length - 1 }
      lanes[l].push(sg)
      sg.lane = l
    })
    return { ws, segs, anzahl: lanes.length }
  })

  const gewaehlt = alle.find(t => t.id === sel)
  const liste = sichtbar.filter(t => (t.art !== 'anwesenheit' || t.feiertag) && t.e >= monat && t.s < new Date(monat.getFullYear(), monat.getMonth() + 1, 1))
  const kopf = { fontSize: 12, fontWeight: 600, color: 'var(--muted)', padding: '2px 4px' }

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" style={btnLight} aria-label="Vorheriger Monat" onClick={() => setMonat(new Date(monat.getFullYear(), monat.getMonth() - 1, 1))}>‹</button>
          <strong style={{ minWidth: 150, textAlign: 'center' }}>{MONATE[monat.getMonth()]} {monat.getFullYear()}</strong>
          <button type="button" style={btnLight} aria-label="Nächster Monat" onClick={() => setMonat(new Date(monat.getFullYear(), monat.getMonth() + 1, 1))}>›</button>
          <button type="button" style={btnLight} onClick={() => { const d = new Date(); setMonat(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Heute</button>
        </div>
        <div className="kal-werkzeug">
          <div className="kal-paar">
          <select value={artFilter} onChange={e => setArtFilter(e.target.value)} aria-label="Art filtern" style={{ ...input, width: 'auto', minWidth: 0 }}>
            <option value="alle">Alles anzeigen</option>
            <option value="anwesenheit">Nur Anwesenheit</option>
            <option value="termin">Nur Projekte & Termine</option>
          </select>
          <select value={visFilter} onChange={e => setVisFilter(e.target.value)} aria-label="Sichtbarkeit filtern" style={{ ...input, width: 'auto', minWidth: 0 }}>
            <option value="alle">Alle Sichtbarkeiten</option>
            {visOptionen.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
          </div>
          {bewohner && <div className="kal-paar">
          <button type="button" style={btn} onClick={() => { setF(x => ({ ...x, art: 'anwesenheit' })); setNeu(n => !n) }}>{neu ? 'Abbrechen' : '+ Anwesenheit'}</button>
          {onProjekt && <button type="button" style={btnLight} onClick={onProjekt}>+ Projekt / Termin</button>}
          </div>}
        </div>
      </div>

      {neu && bewohner && (
        <form onSubmit={speichern} style={{ ...card, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <strong>Anwesenheit eintragen: wer ist wann da</strong>
          </div>
          <div>
            <label style={label}>{f.art === 'anwesenheit' ? 'Wer ist da? (Namen)' : 'Titel'}</label>
            <input style={input} required value={f.titel} onChange={e => setF({ ...f, titel: e.target.value })} placeholder={f.art === 'anwesenheit' ? 'z. B. Jan Lucas, Lola, Anna' : ''}/>
          </div>
          <div>
            <label style={label}>Gruppe oder Haushalt (bestimmt die Farbe, optional)</label>
            <input style={input} list="gruppen-liste" value={f.gruppe} onChange={e => setF({ ...f, gruppe: e.target.value })} placeholder="z. B. Familie Abram"/>
            <datalist id="gruppen-liste">{gruppen.map(g => <option key={g} value={g}/>)}</datalist>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            <div><label style={label}>{f.art === 'anwesenheit' ? 'Von (Tag)' : 'Datum'}</label><input style={input} type="date" required value={f.datum} onChange={e => setF({ ...f, datum: e.target.value })}/></div>
            <div><label style={label}>{f.art === 'anwesenheit' ? 'Bis (Tag)' : 'Bis Tag (mehrtägig)'}</label><input style={input} type="date" min={f.datum || undefined} value={f.datumBis} onChange={e => setF({ ...f, datumBis: e.target.value })}/></div>
            {f.art === 'termin' && <div><label style={label}>Uhrzeit von</label><input style={input} type="time" value={f.von} onChange={e => setF({ ...f, von: e.target.value })}/></div>}
            {f.art === 'termin' && <div><label style={label}>Uhrzeit bis</label><input style={input} type="time" value={f.bis} onChange={e => setF({ ...f, bis: e.target.value })}/></div>}
          </div>
          {f.art === 'termin' && <div><label style={label}>Ort</label><input style={input} value={f.ort} onChange={e => setF({ ...f, ort: e.target.value })}/></div>}
          <div><label style={label}>Notiz</label><textarea style={{ ...input, minHeight: 60 }} value={f.beschreibung} onChange={e => setF({ ...f, beschreibung: e.target.value })}/></div>
          <div>
            <label style={label}>Wer sieht den Eintrag?</label>
            <select style={input} value={f.sichtbarkeit} onChange={e => setF({ ...f, sichtbarkeit: e.target.value })}>
              {visOptionen.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
            {versteckt && <p style={{ fontSize: 12, color: 'var(--muted)', margin: '6px 0 0' }}>Diese Gemeinschaft ist versteckt, deshalb gibt es keine öffentlichen Einträge.</p>}
            {!versteckt && f.sichtbarkeit === 'oeffentlich' && <p style={{ fontSize: 12, color: 'var(--muted)', margin: '6px 0 0' }}>Öffentlich heißt: alle, die diese Gemeinschaft sehen können, sehen den Eintrag.</p>}
          </div>
          <div><button type="submit" style={btn}>Speichern</button></div>
        </form>
      )}

      {gruppen.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>Gruppen</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6 }}>
          {gruppen.map(g => {
            const c = farbeGruppe(g)
            const an = !ausgeblendet.includes(g)
            return (
              <button key={g} type="button" aria-pressed={an} onClick={() => setAusgeblendet(a => an ? [...a, g] : a.filter(x => x !== g))}
                title={g} style={{ border: '1px solid transparent', borderRadius: 999, padding: '4px 10px', fontSize: 12, minHeight: 28, cursor: 'pointer', background: an ? c[0] : 'transparent', borderColor: an ? 'transparent' : 'var(--border)', color: an ? c[1] : 'var(--muted)', textDecoration: an ? 'none' : 'line-through', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left' }}>{g}</button>
            )
          })}
          </div>
        </div>
      )}

      <style jsx global>{`
        .kal-werkzeug { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
        .kal-paar { display: flex; gap: 8px; align-items: center; }
        .kal-paar > * { white-space: nowrap; }
        @media (max-width: 700px) { .kal-werkzeug, .kal-paar { width: 100%; } .kal-paar > * { flex: 1 1 0; } }
        .kal-raster { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
        @media (min-width: 900px) { .kal-raster { grid-template-columns: minmax(0, 1fr) 110px; } }
        .kal-naechte { font-size: 12px; color: var(--muted); display: flex; flex-direction: column; gap: 2px; padding-top: 30px; }
        .kal-naechte .z { display: flex; justify-content: space-between; gap: 8px; }
        @media (max-width: 899px) { .kal-naechte { flex-direction: row; flex-wrap: wrap; gap: 4px 14px; padding-top: 0; } .kal-naechte .z { gap: 6px; } }
      `}</style>
      <div className="kal-raster">
      <div style={{ overflowX: 'auto', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginBottom: 4 }}>
            {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => <div key={d} style={kopf}>{d}</div>)}
          </div>
          {wochenListe.map((w, wi) => {
            const hoehe = Math.max(88, 30 + w.anzahl * 27 + 8)
            return (
              <div key={wi} style={{ position: 'relative', marginBottom: 4 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = addDays(w.ws, i)
                    const imMonat = d.getMonth() === monat.getMonth()
                    const istHeute = dayKey(d) === heute
                    return (
                      <div key={i} style={{ height: hoehe, borderRadius: 8, padding: 4, boxSizing: 'border-box', background: imMonat ? 'var(--card)' : 'transparent', border: istHeute ? '2px solid var(--g)' : '1px solid ' + (imMonat ? 'transparent' : 'var(--border)'), opacity: imMonat ? 1 : 0.6 }}>
                        <div style={{ fontSize: 13, fontWeight: istHeute ? 700 : 500, textAlign: 'right' }}>{d.getDate()}</div>
                      </div>
                    )
                  })}
                </div>
                <div style={{ position: 'absolute', left: 0, right: 0, top: 26, display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', columnGap: 4, rowGap: 3, gridAutoRows: 24, pointerEvents: 'none' }}>
                  {w.segs.map(sg => (
                    <button key={sg.t.id + '-' + wi} type="button" onClick={() => oeffne(sg.t)} title={sg.t.titel}
                      style={{ gridColumn: `${sg.c0 + 1} / ${sg.c1 + 2}`, gridRow: sg.lane + 1, pointerEvents: 'auto', border: sel === sg.t.id ? '2px solid var(--text)' : 'none', background: sg.t.farbe[0], color: sg.t.farbe[1], fontSize: 12, textAlign: 'left', padding: '0 7px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer', minHeight: 24, margin: '0 1px',
                        borderRadius: `${sg.vorher ? 0 : 12}px ${sg.nachher ? 0 : 12}px ${sg.nachher ? 0 : 12}px ${sg.vorher ? 0 : 12}px` }}>
                      {sg.t.art === 'termin' && <b>{VIS_STYLE[sg.t.sichtbarkeit].tag} </b>}{sg.t.art === 'termin' && sg.t.s.getTime() === sg.t.e.getTime() ? zeit(sg.t) + ' ' : ''}{sg.t.titel}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="kal-naechte">
        <span>Nächte gesamt</span>
        {zaehlJahre.map((y, i) => <span key={y} className="z"><span>{y}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{naechteGesamt[i]}</span></span>)}
      </div>
      </div>

      {gewaehlt && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <div role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ ...card, margin: 0, width: '100%', maxWidth: 440, padding: 22, boxShadow: '0 12px 40px rgba(0,0,0,0.25)', display: 'grid', gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 20 }}>{gewaehlt.titel}</div>
            <div style={{ fontSize: 15, color: 'var(--muted)', marginTop: 4 }}>
              {gewaehlt.angebot ? 'Angebot' : gewaehlt.feiertag ? 'Feiertag in Frankreich' : gewaehlt.art === 'anwesenheit' ? 'Anwesenheit' : 'Termin'} · {datum(gewaehlt.s)}{gewaehlt.e > gewaehlt.s ? ' bis ' + datum(gewaehlt.e) : ''}{gewaehlt.art === 'termin' && gewaehlt.s.getTime() === gewaehlt.e.getTime() ? ' · ' + zeit(gewaehlt) + ' Uhr' : ''}{gewaehlt.ort ? ' · ' + gewaehlt.ort : ''}
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              <span style={{ padding: '2px 8px', borderRadius: 6, background: VIS_STYLE[gewaehlt.sichtbarkeit].bg, color: VIS_STYLE[gewaehlt.sichtbarkeit].fg }}>{VIS.find(v => v.value === gewaehlt.sichtbarkeit)?.label}</span>
              {gewaehlt.gruppe && <span style={{ marginLeft: 8, color: 'var(--muted)' }}>Gruppe: {gewaehlt.gruppe}</span>}
            </div>
            {gewaehlt.beschreibung && <div style={{ fontSize: 14, marginTop: 6 }}>{gewaehlt.beschreibung}</div>}
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            {gewaehlt.angebot && <Link href={`/angebote/${gewaehlt.angebot}`} style={{ ...btn, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Angebot öffnen</Link>}
            {bewohner && !gewaehlt.feiertag && !gewaehlt.angebot && <button type="button" style={btnLight} onClick={() => loeschen(gewaehlt.id)}>Löschen</button>}
            <button type="button" style={btnLight} onClick={() => setSel(null)}>Schließen</button>
          </div>
        </div>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 13, margin: '14px 0', alignItems: 'center' }}>
        <strong>Termine:</strong>
        {visOptionen.map(v => <span key={v.value}><span style={{ display: 'inline-block', padding: '1px 8px', borderRadius: 6, fontWeight: 600, background: VIS_STYLE[v.value].bg, color: VIS_STYLE[v.value].fg }}>{VIS_STYLE[v.value].tag}</span> {v.label}</span>)}
        <span style={{ color: 'var(--muted)' }}>Anwesenheit hat die Farbe der Gruppe.</span>
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, margin: '8px 0' }}>Termine im {MONATE[monat.getMonth()]} ({liste.length})</div>
      {liste.length === 0 && <p style={{ color: 'var(--muted)', fontSize: 13 }}>Keine Termine in diesem Monat.</p>}
      {liste.map(t => (
        <button key={t.id} type="button" onClick={() => oeffne(t)} style={{ ...card, display: 'block', width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer', color: 'var(--text)', borderLeft: `6px solid ${t.farbe[1]}` }}>
          <div style={{ fontWeight: 600 }}>{t.titel}</div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>{t.angebot ? 'Angebot' : t.feiertag ? 'Feiertag' : t.art === 'anwesenheit' ? 'Anwesend' : 'Termin'} · {datum(t.s)}{t.e > t.s ? ' bis ' + datum(t.e) : ''}{t.art === 'termin' && t.s.getTime() === t.e.getTime() ? ' · ' + zeit(t) + ' Uhr' : ''}</div>
        </button>
      ))}

    </div>
  )
}

// ---------------------------------------------------------------- Karte
function bereichArt(o) { return o.kategorie === 'dach' || /^dach/i.test(o.titel || '') ? 'dach' : 'aussen' }

// Räume: alle Stockwerke untereinander, je links die Räume und rechts der Plan. Die Knöpfe oben springen zum Stockwerk.
function Karte({ pid, setMsg, startOrt }) {
  const [karten, setKarten] = useState([])
  const [urls, setUrls] = useState({})
  const [orte, setOrte] = useState([])
  const [offen, setOffen] = useState({})
  const [sel, setSel] = useState(null)
  const [hover, setHover] = useState(null)
  const [zoom, setZoom] = useState({})
  const [setzen, setSetzen] = useState(null)   // id des Stockwerks, auf dem gerade eine Markierung gesetzt wird
  const [pin, setPin] = useState(null)         // { karte, x, y }
  const [pf, setPf] = useState({ titel: '', beschreibung: '' })
  const [neu, setNeu] = useState({})           // Eingabe "Raum anlegen" je Stockwerk
  const [bearbeiten, setBearbeiten] = useState({})
  const [vorlage, setVorlage] = useState({})
  const [busy, setBusy] = useState(false)
  const [up, setUp] = useState({ titel: '', datei: null })
  const [alle, setAlle] = useState({ busy: false, info: '' })
  const refs = useRef({})

  async function laden() {
    const [k, o, a] = await Promise.all([
      supabase.from('kommune_karten').select('*').eq('kommune_id', pid).order('sort').order('created_at'),
      supabase.from('kommune_orte').select('*').eq('kommune_id', pid).order('created_at'),
      supabase.from('kommune_aufgaben').select('ort_id').eq('kommune_id', pid).neq('status', 'fertig').not('ort_id', 'is', null),
    ])
    if (k.error || o.error) { setMsg((k.error || o.error).message); return }
    setKarten(k.data || [])
    setOrte(o.data || [])
    const m = {}
    ;(a.data || []).forEach(x => { m[x.ort_id] = (m[x.ort_id] || 0) + 1 })
    setOffen(m)
    const pfade = (k.data || []).map(x => x.bild_pfad).filter(Boolean)
    if (pfade.length) {
      const { data: signed } = await supabase.storage.from('kommune-karten').createSignedUrls(pfade, 3600)
      const u = {}
      ;(signed || []).forEach(x => { if (x.signedUrl) u[x.path] = x.signedUrl })
      setUrls(u)
    }
  }
  useEffect(() => { laden() }, [pid])

  const stockwerke = [
    ...karten,
    ...(karten.some(x => x.titel === 'Außenbereich') ? [] : [{ id: 'v-aussen', titel: 'Außenbereich', virtuell: true }]),
    ...(karten.some(x => x.titel === 'Dach') ? [] : [{ id: 'v-dach', titel: 'Dach', virtuell: true }]),
  ]
  const artVon = k => k.titel === 'Dach' ? 'dach' : k.titel === 'Außenbereich' ? 'aussen' : null
  const orteVon = k => {
    const art = artVon(k)
    return orte.filter(o => (!k.virtuell && o.karte_id === k.id) || (art && !o.karte_id && bereichArt(o) === art))
  }
  const stockwerkVonOrt = o => stockwerke.find(k => orteVon(k).some(x => x.id === o.id))

  function springe(id) {
    const el = refs.current[id]
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Rücksprung von der Raumseite: zum Stockwerk springen und den Raum auswählen
  const [startDone, setStartDone] = useState(false)
  useEffect(() => {
    if (!startOrt || startDone || !orte.length) return
    const o = orte.find(x => x.id === startOrt)
    setStartDone(true)
    if (!o) return
    setSel(o.id)
    const k = stockwerkVonOrt(o)
    if (k) setTimeout(() => springe(k.id), 300)
  }, [startOrt, orte, karten])

  async function datenHochladen(datei) {
    const ext = (datei.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '')
    const pfad = `${pid}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('kommune-karten').upload(pfad, datei, { contentType: datei.type || undefined })
    if (error) { setMsg('Hochladen fehlgeschlagen: ' + error.message); return null }
    return pfad
  }

  async function planFuerStockwerk(k, e) {
    const datei = e.target.files?.[0]
    e.target.value = ''
    if (!datei) return
    setBusy(true)
    const pfad = await datenHochladen(datei)
    if (pfad) {
      const res = k.virtuell
        ? await supabase.from('kommune_karten').insert({ kommune_id: pid, titel: k.titel, bild_pfad: pfad, sort: karten.length })
        : await supabase.from('kommune_karten').update({ bild_pfad: pfad }).eq('id', k.id)
      if (res.error) setMsg('Speichern fehlgeschlagen: ' + res.error.message)
      else { setMsg(''); await laden() }
    }
    setBusy(false)
  }

  async function hochladen(e) {
    e.preventDefault()
    if (!up.datei || !up.titel.trim()) return
    setBusy(true)
    const pfad = await datenHochladen(up.datei)
    if (pfad) {
      const { error } = await supabase.from('kommune_karten').insert({ kommune_id: pid, titel: up.titel.trim(), bild_pfad: pfad, sort: karten.length })
      if (error) setMsg('Speichern fehlgeschlagen: ' + error.message)
      else { setMsg(''); setUp({ titel: '', datei: null }); await laden() }
    }
    setBusy(false)
  }

  // Alle vier Grundrisse auf einmal: Stockwerk wird am Dateinamen erkannt, Plan und Räume werden automatisch angelegt
  function stockwerkAusName(name) {
    const n = name.toLowerCase()
    if (n.includes('roh')) return null
    if (/3-2|2\.\s*ober|2og|og2/.test(n)) return 'og2'
    if (/unter|ug/.test(n)) return 'ug'
    if (/erd|eg/.test(n)) return 'eg'
    if (/ober|og/.test(n)) return 'og'
    return null
  }
  async function alleHochladen(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    const paare = ['ug', 'eg', 'og', 'og2'].map(x => [x, files.find(f => stockwerkAusName(f.name) === x)]).filter(x => x[1])
    if (!paare.length) { setMsg('Keine passenden Dateien erkannt. Die Namen müssen Untergeschoss, Erdgeschoss, Obergeschoss oder 2-Obergeschoss enthalten.'); return }
    for (let i = 0; i < paare.length; i++) {
      const [key, datei] = paare[i]
      setAlle({ busy: true, info: `${RAUM_VORLAGEN[key].label} (${i + 1} von ${paare.length})…` })
      const pfad = await datenHochladen(datei)
      if (!pfad) { setAlle({ busy: false, info: '' }); return }
      const ins = await supabase.from('kommune_karten').insert({ kommune_id: pid, titel: RAUM_VORLAGEN[key].label, bild_pfad: pfad, sort: i }).select().single()
      if (ins.error) { setMsg('Speichern fehlgeschlagen: ' + ins.error.message); setAlle({ busy: false, info: '' }); return }
      const rows = RAUM_VORLAGEN[key].raeume.map(r => ({ karte_id: ins.data.id, kommune_id: pid, titel: r.t, beschreibung: r.b, kategorie: 'raum', x: r.x, y: r.y, umriss: r.p || null }))
      const ro = await supabase.from('kommune_orte').insert(rows)
      if (ro.error) { setMsg('Räume anlegen fehlgeschlagen: ' + ro.error.message); setAlle({ busy: false, info: '' }); return }
    }
    setMsg('')
    setAlle({ busy: false, info: '' })
    laden()
  }

  async function raeumeAusVorlage(k) {
    const v = RAUM_VORLAGEN[vorlage[k.id]]
    if (!v) return
    const rows = v.raeume.map(r => ({ karte_id: k.id, kommune_id: pid, titel: r.t, beschreibung: r.b, kategorie: 'raum', x: r.x, y: r.y, umriss: r.p || null }))
    const { error } = await supabase.from('kommune_orte').insert(rows)
    if (error) { setMsg('Räume anlegen fehlgeschlagen: ' + error.message); return }
    setMsg('')
    laden()
  }

  async function raumAnlegen(k, e) {
    e.preventDefault()
    const titel = (neu[k.id] || '').trim()
    if (!titel) return
    const art = artVon(k)
    const row = k.virtuell ? { kommune_id: pid, titel, kategorie: art } : { kommune_id: pid, karte_id: k.id, titel, kategorie: art || 'raum' }
    const { error } = await supabase.from('kommune_orte').insert(row)
    if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    setMsg('')
    setNeu(n => ({ ...n, [k.id]: '' }))
    laden()
  }

  async function karteLoeschen(k) {
    if (!window.confirm(`Plan "${k.titel}" mit allen Markierungen löschen?`)) return
    if (k.bild_pfad) await supabase.storage.from('kommune-karten').remove([k.bild_pfad])
    const { error } = await supabase.from('kommune_karten').delete().eq('id', k.id)
    if (error) { setMsg('Löschen fehlgeschlagen: ' + error.message); return }
    laden()
  }

  async function ortLoeschen(o) {
    if (!window.confirm(`„${o.titel}“ löschen?`)) return
    const { error } = await supabase.from('kommune_orte').delete().eq('id', o.id)
    if (error) { setMsg('Löschen fehlgeschlagen: ' + error.message); return }
    setSel(null)
    setOrte(list => list.filter(x => x.id !== o.id))
  }

  function klick(k, e) {
    if (setzen !== k.id) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10
    const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10
    setPin({ karte: k.id, x, y })
    setSel(null)
  }

  async function pinSpeichern(e) {
    e.preventDefault()
    if (!pin || !pf.titel.trim()) return
    const { error } = await supabase.from('kommune_orte').insert({ karte_id: pin.karte, kommune_id: pid, titel: pf.titel.trim(), beschreibung: pf.beschreibung.trim() || null, x: pin.x, y: pin.y })
    if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    setMsg('')
    setPin(null); setSetzen(null); setPf({ titel: '', beschreibung: '' })
    laden()
  }

  const kurz = (o, i) => o.titel.includes(' · ') ? o.titel.split(' · ')[0].replace(/^(UG|EG|OG|2\.OG) /, '') : String(i + 1)
  const pill = { ...btn, background: 'var(--card)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 999 }

  function Info({ o }) {
    return (
      <div style={{ ...card, border: '2px solid var(--g)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <strong style={{ fontSize: 15 }}>{o.titel}</strong>
          <button type="button" aria-label="Schließen" onClick={() => setSel(null)} style={{ border: 'none', background: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 20, minHeight: 32, minWidth: 32 }}>×</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, margin: '6px 0', fontSize: 13 }}>
          <div><span style={label}>Größe</span><strong>{o.flaeche_m2 ? `${String(o.flaeche_m2).replace('.', ',')} m²` : '–'}</strong></div>
          <div><span style={label}>Höhe</span><strong>{o.hoehe_m ? `${String(o.hoehe_m).replace('.', ',')} m` : '–'}</strong></div>
          <div><span style={label}>Offen</span><strong>{offen[o.id] || 0}</strong></div>
        </div>
        <div style={{ fontSize: 13, margin: '4px 0 8px', color: o.probleme ? '#b3261e' : 'var(--muted)' }}><span style={label}>Probleme</span>{o.probleme || 'Keine eingetragen'}</div>
        {o.beschreibung && <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--muted)' }}>{o.beschreibung}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={`/profil/raum?id=${o.id}`} style={{ ...btn, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Raumseite öffnen <Pfeil/></Link>
          <button type="button" style={btnLight} onClick={() => ortLoeschen(o)}>Löschen</button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <style jsx global>{`
        .raum-stock { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: start; }
        @media (min-width: 900px) { .raum-stock { grid-template-columns: 270px minmax(0, 1fr); } }
      `}</style>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg)', padding: '8px 0' }}>
        {stockwerke.map(k => <button key={k.id} type="button" onClick={() => springe(k.id)} style={pill}>{k.titel}</button>)}
      </div>

      {stockwerke.map(k => {
        const liste = orteVon(k)
        const bild = k.bild_pfad ? urls[k.bild_pfad] : null
        const z = zoom[k.id] || 100
        const mitPunkt = liste.filter(o => o.x != null && o.y != null)
        const gewaehlt = liste.find(o => o.id === sel)
        return (
          <section key={k.id} ref={el => { refs.current[k.id] = el }} style={{ marginBottom: 28, scrollMarginTop: 70 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 18 }}>{k.titel}</h3>
            <div className="raum-stock">
              <div style={{ minWidth: 0 }}>
                {gewaehlt && !pin && <Info o={gewaehlt}/>}
                {pin?.karte === k.id && (
                  <form onSubmit={pinSpeichern} style={{ ...card, display: 'grid', gap: 8 }}>
                    <strong>Neue Markierung</strong>
                    <input style={input} required autoFocus placeholder="Name, z. B. Kompostplatz" value={pf.titel} onChange={e => setPf({ ...pf, titel: e.target.value })}/>
                    <textarea style={{ ...input, minHeight: 60 }} placeholder="Notiz (optional)" value={pf.beschreibung} onChange={e => setPf({ ...pf, beschreibung: e.target.value })}/>
                    <div style={{ display: 'flex', gap: 8 }}><button type="submit" style={btn}>Speichern</button><button type="button" style={btnLight} onClick={() => { setPin(null); setSetzen(null) }}>Abbrechen</button></div>
                  </form>
                )}
                <div style={card}>
                  {liste.length === 0 && <span style={{ fontSize: 13, color: 'var(--muted)' }}>Noch keine Räume oder Bereiche.</span>}
                  {liste.map(o => {
                    const an = sel === o.id || hover === o.id
                    return (
                      <div key={o.id} onMouseEnter={() => setHover(o.id)} onMouseLeave={() => setHover(h => h === o.id ? null : h)}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, borderTop: '1px solid var(--border)', background: an ? 'var(--bg)' : 'transparent', borderLeft: `4px solid ${sel === o.id ? '#B7791F' : hover === o.id ? 'var(--g)' : 'transparent'}`, borderRadius: 4 }}>
                        <button type="button" onClick={() => { setSel(o.id); setPin(null) }} style={{ flex: 1, minWidth: 0, textAlign: 'left', border: 'none', background: 'none', color: 'var(--text)', cursor: 'pointer', padding: '8px 6px', fontSize: 14, fontWeight: an ? 600 : 400 }}>{o.titel}</button>
                        <span style={{ display: 'flex', gap: 6, fontSize: 12, flexShrink: 0, alignItems: 'center' }}>
                          {o.probleme && <span style={{ color: '#b3261e', fontWeight: 600 }}>!</span>}
                          {offen[o.id] ? <span style={{ color: 'var(--muted)' }}>{offen[o.id]} offen</span> : null}
                          <Link href={`/profil/raum?id=${o.id}`} aria-label={`Raumseite ${o.titel}`} style={{ color: 'var(--g)', textDecoration: 'none', padding: '6px 8px', fontSize: 15 }}><Pfeil/></Link>
                        </span>
                      </div>
                    )
                  })}
                  {bearbeiten[k.id] ? (
                    <form onSubmit={e => raumAnlegen(k, e)} style={{ display: 'flex', gap: 6, marginTop: 10, alignItems: 'center' }}>
                      <input style={{ ...input, flex: 1, height: 36 }} autoFocus placeholder={artVon(k) === 'aussen' ? 'Neuer Bereich, z. B. Garten' : artVon(k) === 'dach' ? 'Neuer Bereich, z. B. Dachstuhl Nord' : 'Neuer Raum'} value={neu[k.id] || ''} onChange={e => setNeu(n => ({ ...n, [k.id]: e.target.value }))}/>
                      <button type="submit" style={{ ...btn, height: 36 }}>Anlegen</button>
                      <button type="button" style={{ ...btnLight, height: 36 }} onClick={() => setBearbeiten(b => ({ ...b, [k.id]: false }))}>Fertig</button>
                    </form>
                  ) : (
                    <div style={{ textAlign: 'center', marginTop: 8 }}>
                      <button type="button" onClick={() => setBearbeiten(b => ({ ...b, [k.id]: true }))} style={{ border: 'none', background: 'none', color: 'var(--muted)', fontSize: 12, cursor: 'pointer', padding: '6px 10px', textDecoration: 'underline' }}>Bearbeiten</button>
                    </div>
                  )}
                </div>
                {!k.virtuell && bild && liste.length === 0 && (
                  <div style={card}>
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>Räume aus der Bachelorarbeit</div>
                    <select style={{ ...input, marginBottom: 8 }} value={vorlage[k.id] || ''} onChange={e => setVorlage(v => ({ ...v, [k.id]: e.target.value }))} aria-label="Stockwerk">
                      <option value="">Stockwerk wählen</option>
                      {Object.entries(RAUM_VORLAGEN).map(([key, v]) => <option key={key} value={key}>{v.label} ({v.raeume.length} Räume)</option>)}
                    </select>
                    <button type="button" style={btn} disabled={!vorlage[k.id]} onClick={() => raeumeAusVorlage(k)}>Räume anlegen</button>
                  </div>
                )}
              </div>

              <div style={{ minWidth: 0 }}>
                {bild ? (
                  <>
                    {setzen === k.id && <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 8px' }}>Tippe auf die Stelle im Plan, an die die Markierung soll.</p>}
                    <div style={{ position: 'relative' }}>
                    <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 2, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', background: 'rgba(255,255,255,0.9)', borderRadius: 10, padding: 4, boxShadow: '0 1px 4px rgba(0,0,0,0.12)' }}>
                      <button type="button" style={btnLight} onClick={() => setZoom(m => ({ ...m, [k.id]: Math.max(100, z - 50) }))} aria-label="Verkleinern">−</button>
                      <span style={{ fontSize: 13, minWidth: 44, textAlign: 'center' }}>{z}%</span>
                      <button type="button" style={btnLight} onClick={() => setZoom(m => ({ ...m, [k.id]: Math.min(400, z + 50) }))} aria-label="Vergrößern">+</button>
                      <button type="button" style={setzen === k.id ? btn : btnLight} onClick={() => { setSetzen(s => s === k.id ? null : k.id); setPin(null) }}>{setzen === k.id ? 'Abbrechen' : '+ Markierung'}</button>
                      {!k.virtuell && <button type="button" style={btnLight} onClick={() => karteLoeschen(k)}>Plan löschen</button>}
                    </div>
                    <div style={{ overflow: 'auto', maxHeight: '80vh', border: '1px solid var(--border)', borderRadius: 12, background: '#fff' }}>
                      <div style={{ position: 'relative', width: `${z}%`, cursor: setzen === k.id ? 'crosshair' : 'default' }} onClick={e => klick(k, e)}>
                        <img src={bild} alt={k.titel} style={{ display: 'block', width: '100%', height: 'auto', userSelect: 'none' }} draggable={false}/>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }}>
                          {liste.filter(o => Array.isArray(o.umriss)).map(o => {
                            const on = sel === o.id, hov = hover === o.id
                            const farbe = on ? '183,121,31' : (o.probleme ? '179,38,30' : '47,93,70')
                            return (
                              <polygon key={o.id} points={o.umriss.map(q => q.join(',')).join(' ')} tabIndex={0} role="button" aria-label={o.titel}
                                fill={`rgba(${farbe},${on ? 0.5 : hov ? 0.4 : o.probleme ? 0.22 : 0.14})`} stroke={`rgb(${farbe})`} strokeWidth={on || hov ? 3 : 1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
                                style={{ cursor: setzen === k.id ? 'crosshair' : 'pointer', outline: 'none' }}
                                onMouseEnter={() => setHover(o.id)} onMouseLeave={() => setHover(h => h === o.id ? null : h)}
                                onClick={ev => { if (setzen === k.id) return; ev.stopPropagation(); setSel(o.id); setPin(null) }}
                                onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSel(o.id); setPin(null) } }}>
                                <title>{o.titel}</title>
                              </polygon>
                            )
                          })}
                        </svg>
                        {mitPunkt.filter(o => Array.isArray(o.umriss)).map((o, i) => (
                          <span key={'l' + o.id} style={{ position: 'absolute', left: `${o.x}%`, top: `${o.y}%`, transform: 'translate(-50%,-50%)', pointerEvents: 'none', fontWeight: 700, fontSize: 12, color: '#fff', background: sel === o.id ? '#B7791F' : hover === o.id ? '#2F5D46' : 'rgba(23,37,29,0.75)', borderRadius: 10, padding: '1px 7px', whiteSpace: 'nowrap' }}>{kurz(o, i)}</span>
                        ))}
                        {mitPunkt.filter(o => !Array.isArray(o.umriss)).map((o, i) => (
                          <button key={o.id} type="button" aria-label={o.titel} title={o.titel} onClick={ev => { ev.stopPropagation(); setSel(o.id); setPin(null); setSetzen(null) }}
                            onMouseEnter={() => setHover(o.id)} onMouseLeave={() => setHover(h => h === o.id ? null : h)}
                            style={{ position: 'absolute', left: `${o.x}%`, top: `${o.y}%`, transform: 'translate(-50%,-50%)', minWidth: 32, height: 32, padding: '0 8px', borderRadius: 16, border: sel === o.id || hover === o.id ? '3px solid #17251D' : '2px solid #fff', background: sel === o.id ? '#B7791F' : '#2F5D46', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{kurz(o, i)}</button>
                        ))}
                        {pin?.karte === k.id && <span style={{ position: 'absolute', left: `${pin.x}%`, top: `${pin.y}%`, transform: 'translate(-50%,-50%)', width: 24, height: 24, borderRadius: '50%', background: '#B7791F', border: '3px solid #fff' }}/>}
                      </div>
                    </div>
                    </div>
                  </>
                ) : (
                  <div style={{ ...card, border: '2px dashed var(--border)', textAlign: 'center', padding: 28, margin: 0 }}>
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>Für „{k.titel}“ gibt es noch keinen Plan.</div>
                    <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>Bild hochladen (PNG oder JPG), z. B. Lageplan, Luftbild oder Dachaufsicht.</p>
                    <label style={{ ...btn, display: 'inline-flex', alignItems: 'center' }}>{busy ? 'Lädt hoch…' : 'Plan hochladen'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => planFuerStockwerk(k, e)} style={{ display: 'none' }}/></label>
                  </div>
                )}
              </div>
            </div>
          </section>
        )
      })}

      {karten.length === 0 && (
        <div style={{ ...card, border: '2px solid var(--g)', maxWidth: 520 }}>
          <strong>Arnaville: alle Grundrisse auf einmal</strong>
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: '6px 0 10px' }}>Wähle die vier Dateien Grundriss-0-Untergeschoss, -1-Erdgeschoss, -2-Obergeschoss und -3-2-Obergeschoss gemeinsam aus.</p>
          <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={alle.busy} onChange={alleHochladen}/>
          {alle.busy && <p style={{ fontSize: 13, margin: '8px 0 0' }}>Lädt hoch: {alle.info}</p>}
        </div>
      )}

      <details style={{ maxWidth: 520 }}>
        <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--muted)' }}>Weiteres Stockwerk oder weiteren Plan hinzufügen</summary>
        <form onSubmit={hochladen} style={{ ...card, marginTop: 10, display: 'grid', gap: 10 }}>
          <div><label style={label}>Name (z. B. Keller Scheune)</label><input style={input} required value={up.titel} onChange={e => setUp({ ...up, titel: e.target.value })}/></div>
          <div><label style={label}>Bilddatei</label><input type="file" accept="image/png,image/jpeg,image/webp" required onChange={e => setUp({ ...up, datei: e.target.files?.[0] || null })}/></div>
          <div><button type="submit" style={btn} disabled={busy}>{busy ? 'Lädt hoch…' : 'Hochladen'}</button></div>
        </form>
      </details>
    </div>
  )
}

// ---------------------------------------------------------------- Aufgaben & Projekte
function Aufgaben({ pid, user, members, versteckt, setMsg }) {
  const [projekte, setProjekte] = useState([])
  const [aufgaben, setAufgaben] = useState([])
  const [raeume, setRaeume] = useState([])
  const [pf, setPf] = useState('alle')
  const [neuProjekt, setNeuProjekt] = useState({ art: 'termin', titel: '', laufend: false, ort_id: '', datum: '', bis: '', uhrzeit: '', typ: 'Veranstaltung', sichtbarkeit: 'bewohner' })
  const [tRefresh, setTRefresh] = useState(0)
  const [neuOffen, setNeuOffen] = useState(false)
  const [neueAufgabe, setNeueAufgabe] = useState(false)
  const [offers, setOffers] = useState({})
  const router = useRouter()
  const [toast, setToast] = useState('')
  const toastTimer = useRef(null)
  const detailRef = useRef(null)
  function bestaetigen(text, zumEintrag) {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3500)
    if (zumEintrag) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
  }
  const [f, setF] = useState({ titel: '', projekt_id: '', zustaendig: '', faellig: '', intervall: 0, ort_id: '' })
  const heute = dayKey(new Date())

  async function load() {
    const [p, a, o] = await Promise.all([
      supabase.from('kommune_projekte').select('*').eq('kommune_id', pid).order('created_at'),
      supabase.from('kommune_aufgaben').select('*').eq('kommune_id', pid).order('created_at'),
      supabase.from('kommune_orte').select('id,titel').eq('kommune_id', pid).order('titel'),
    ])
    if (p.error || a.error) { setMsg((p.error || a.error).message); return }
    setProjekte(p.data || [])
    setAufgaben(a.data || [])
    setRaeume(o.data || [])
    const ids = (p.data || []).map(x => x.offer_id).filter(Boolean)
    if (ids.length) {
      const { data: off } = await supabase.from('offers').select('id,datum,von,bis,uhrzeit').in('id', ids)
      const m = {}; (off || []).forEach(x => { m[x.id] = x }); setOffers(m)
    }
  }
  useEffect(() => { load() }, [pid])

  const personen = [{ user_id: user.id, name: 'Ich' }, ...members.filter(m => m.rolle === 'bewohner' && m.user_id !== user.id)]
  const wer = id => id === user.id ? 'Ich' : (members.find(m => m.user_id === id)?.name || (id ? 'Bewohner' : 'frei'))
  const projektName = id => projekte.find(p => p.id === id)?.titel || 'Ohne Projekt'
  const raumName = id => raeume.find(r => r.id === id)?.titel || ''
  const kurzDatum = s => new Date(s + 'T12:00').toLocaleDateString('de-DE', { day: '2-digit', month: 'short' })

  async function projektAnlegen(e) {
    e.preventDefault()
    const n = neuProjekt
    if (!n.titel.trim()) return
    if (n.art === 'termin' && !n.datum) { setMsg('Bitte ein Datum für den Termin eintragen.'); return }
    const { data: pr, error } = await supabase.from('kommune_projekte').insert({ kommune_id: pid, titel: n.titel.trim(), laufend: n.art === 'projekt' && n.laufend, ort_id: n.ort_id || null }).select().single()
    if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    if (n.art === 'termin') {
      const mehrtaegig = n.mehrtaegig && n.bis && n.bis > n.datum
      const { data: k } = await supabase.from('profiles').select('name').eq('id', pid).maybeSingle()
      const { data: off, error: e2 } = await supabase.from('offers').insert({
        kommune_id: pid, kommune_name: k?.name || '', titel: n.titel.trim(), typ: n.typ,
        datum: mehrtaegig ? null : n.datum, von: mehrtaegig ? n.datum : null, bis: mehrtaegig ? n.bis : null,
        uhrzeit: n.uhrzeit || null, sichtbarkeit: versteckt && n.sichtbarkeit === 'oeffentlich' ? 'gast' : n.sichtbarkeit,
      }).select().single()
      if (e2) { await supabase.from('kommune_projekte').delete().eq('id', pr.id); setMsg('Speichern fehlgeschlagen: ' + e2.message); return }
      await supabase.from('kommune_projekte').update({ offer_id: off.id }).eq('id', pr.id)
    }
    setMsg('')
    setNeuProjekt({ ...neuProjekt, titel: '', datum: '', bis: '', uhrzeit: '', laufend: false, mehrtaegig: false, sichtWahl: false, sichtbarkeit: 'bewohner' })
    router.push(`/profil/termin?id=${pr.id}&neu=1`)
  }


  async function aufgabeAnlegen(e) {
    e.preventDefault()
    if (!f.titel.trim()) return
    const ziel = projekte.find(p => p.id === f.projekt_id)
    if (ziel?.offer_id) {
      const { error } = await supabase.rpc('task_add3', { p_offer: ziel.offer_id, p_as: pid, p_title: f.titel.trim(), p_tag: f.faellig || null })
      if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
      setMsg('')
      setF({ ...f, titel: '', faellig: '' })
      setPf(ziel.id); setTRefresh(r => r + 1)
      bestaetigen(`✓ Aufgabe „${f.titel.trim()}“ zu „${ziel.titel}“ hinzugefügt`, true)
      return
    }
    const iv = Number(f.intervall) || null
    const faellig = f.faellig || (iv ? dayKey(addDays(new Date(), iv)) : null)
    const { error } = await supabase.from('kommune_aufgaben').insert({ kommune_id: pid, titel: f.titel.trim(), projekt_id: null, zustaendig: f.zustaendig || null, faellig, intervall_tage: iv, ort_id: f.ort_id || null })
    if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    setMsg('')
    setF({ titel: '', projekt_id: f.projekt_id, zustaendig: '', faellig: '', intervall: 0, ort_id: f.ort_id })
    bestaetigen(`✓ Aufgabe „${f.titel.trim()}“ angelegt`)
    load()
  }

  async function aendern(a, patch) {
    const { error } = await supabase.from('kommune_aufgaben').update(patch).eq('id', a.id)
    if (error) { setMsg('Ändern fehlgeschlagen: ' + error.message); return }
    setAufgaben(list => list.map(x => x.id === a.id ? { ...x, ...patch } : x))
  }

  // Wiederkehrende Aufgabe erledigt: zurück auf "offen", wieder frei, nächste Fälligkeit
  function erledigt(a) {
    if (a.intervall_tage) return aendern(a, { status: 'offen', zustaendig: null, zuletzt_erledigt: heute, faellig: dayKey(addDays(new Date(), a.intervall_tage)) })
    return aendern(a, { status: 'fertig' })
  }

  async function aufgabeLoeschen(id) {
    const { error } = await supabase.from('kommune_aufgaben').delete().eq('id', id)
    if (error) { setMsg('Löschen fehlgeschlagen: ' + error.message); return }
    setAufgaben(list => list.filter(x => x.id !== id))
  }

  const sicht = aufgaben.filter(a => pf === 'alle' || (pf === 'ohne' ? !a.projekt_id : a.projekt_id === pf))
  // Projekt mit Termin: Aufgaben laufen über den Termin. Bereits vorhandene Aufgaben bleiben sichtbar.
  const gewaehlt = projekte.find(p => p.id === pf)
  const nurTermin = !!gewaehlt?.offer_id && sicht.length === 0
  const pill = on => ({ ...btn, background: on ? 'var(--text)' : 'var(--card)', color: on ? 'var(--bg)' : 'var(--text)', border: '1px solid var(--border)', borderRadius: 999 })
  const sortiert = liste => [...liste].sort((a, b) => (a.faellig || '9999') < (b.faellig || '9999') ? -1 : 1)

  const termine = projekte.filter(p => p.offer_id).map(p => ({ ...p, o: offers[p.offer_id] })).filter(p => p.o)
    .map(p => ({ ...p, von: p.o.datum || p.o.von, bis: p.o.bis || p.o.datum || p.o.von }))
    .sort((a, b) => (a.von || '') < (b.von || '') ? -1 : 1)
  const kommend = termine.filter(t => (t.bis || t.von) >= heute)
  const vergangen = termine.filter(t => (t.bis || t.von) < heute).reverse()
  const projekteOhne = projekte.filter(p => !p.offer_id)
  const offenZahl = id => aufgaben.filter(a => a.projekt_id === id && a.status !== 'fertig').length
  const einzeln = aufgaben.filter(a => !a.projekt_id)
  const langDatum = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
  const zeile = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px', background: 'var(--card)', borderRadius: 12, marginBottom: 8, color: 'var(--text)', textDecoration: 'none' }
  const kopf = { fontSize: 13, fontWeight: 600, color: 'var(--muted)', margin: '18px 0 8px' }
  const TerminZeile = ({ t }) => (
    <Link href={`/profil/termin?id=${t.id}`} style={zeile}>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 600 }}>{t.titel}</span>
        <span style={{ display: 'block', fontSize: 13, color: 'var(--muted)' }}>{langDatum(t.von)}{t.bis && t.bis !== t.von ? ' – ' + langDatum(t.bis) : ''}{t.o.uhrzeit ? ' · ' + t.o.uhrzeit.slice(0, 5) + ' Uhr' : ''}</span>
      </span>
      <span style={{ color: 'var(--g)', fontSize: 18 }}><Pfeil/></span>
    </Link>
  )

  return (
    <div>
      {!neuOffen && <button type="button" style={{ ...btn, width: '100%', minHeight: 48, fontSize: 15, fontWeight: 600, borderRadius: 12, marginBottom: 4 }} onClick={() => setNeuOffen(true)}>+ Neues Projekt oder neuer Termin</button>}
      {neuOffen && (
      <form onSubmit={projektAnlegen} style={{ ...card, display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong>Neu anlegen</strong><button type="button" onClick={() => setNeuOffen(false)} aria-label="Schließen" style={{ border: 'none', background: 'none', color: 'var(--muted)', fontSize: 20, cursor: 'pointer' }}>×</button></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={neuProjekt.art === 'termin' ? btn : btnLight} onClick={() => setNeuProjekt({ ...neuProjekt, art: 'termin' })}>📅 Termin</button>
          <button type="button" style={neuProjekt.art === 'projekt' ? btn : btnLight} onClick={() => setNeuProjekt({ ...neuProjekt, art: 'projekt' })}>🛠️ Projekt</button>
        </div>
        <input style={input} required placeholder={neuProjekt.art === 'termin' ? 'Name, z. B. Weihnachtsfeier' : 'Name, z. B. Dach Scheune'} value={neuProjekt.titel} onChange={e => setNeuProjekt({ ...neuProjekt, titel: e.target.value })}/>
        {neuProjekt.art === 'termin' ? (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
              <label style={{ ...label, minWidth: 0 }}>Datum<input style={{ ...input, minWidth: 0, minHeight: 38 }} type="date" value={neuProjekt.datum} onChange={e => setNeuProjekt({ ...neuProjekt, datum: e.target.value })}/></label>
              <label style={{ ...label, minWidth: 0 }}>Uhrzeit<input style={{ ...input, minWidth: 0, minHeight: 38 }} type="time" value={neuProjekt.uhrzeit} onChange={e => setNeuProjekt({ ...neuProjekt, uhrzeit: e.target.value })}/></label>
            </div>
            <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!neuProjekt.mehrtaegig} onChange={e => setNeuProjekt({ ...neuProjekt, mehrtaegig: e.target.checked, bis: e.target.checked ? neuProjekt.bis : '' })}/> Mehrtägig</label>
            {neuProjekt.mehrtaegig && <label style={{ ...label, minWidth: 0, maxWidth: 260 }}>Bis<input style={{ ...input, minWidth: 0, minHeight: 38 }} type="date" min={neuProjekt.datum || undefined} value={neuProjekt.bis} onChange={e => setNeuProjekt({ ...neuProjekt, bis: e.target.value })}/></label>}
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {neuProjekt.sichtWahl ? (
                <select style={{ border: 'none', background: 'none', color: 'var(--muted)', fontSize: 12, padding: 0, textDecoration: 'underline' }} value={neuProjekt.sichtbarkeit} onChange={e => setNeuProjekt({ ...neuProjekt, sichtbarkeit: e.target.value })}>{[['bewohner', 'Sichtbar: nur Bewohner'], ['gast', 'Sichtbar: Bewohner und Gäste'], ...(versteckt ? [] : [['oeffentlich', 'Sichtbar: auch für draußen (Angebot)']])].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              ) : (
                <>Sichtbar: {({ bewohner: 'nur Bewohner', gast: 'Bewohner und Gäste', oeffentlich: 'auch für draußen' })[neuProjekt.sichtbarkeit]} · <button type="button" onClick={() => setNeuProjekt({ ...neuProjekt, sichtWahl: true })} style={{ border: 'none', background: 'none', padding: 0, color: 'var(--muted)', fontSize: 12, textDecoration: 'underline', cursor: 'pointer' }}>ändern</button></>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, alignItems: 'center' }}>
            <select style={input} value={neuProjekt.ort_id} onChange={e => setNeuProjekt({ ...neuProjekt, ort_id: e.target.value })} aria-label="Raum oder Ort"><option value="">Kein bestimmter Raum</option>{raeume.map(r => <option key={r.id} value={r.id}>{r.titel}</option>)}</select>
            <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={neuProjekt.laufend} onChange={e => setNeuProjekt({ ...neuProjekt, laufend: e.target.checked })}/> Läuft dauerhaft (ohne Ende)</label>
          </div>
        )}
        <div><button type="submit" style={btn}>{neuProjekt.art === 'termin' ? 'Termin anlegen' : 'Projekt anlegen'}</button></div>
      </form>
      )}

      <div style={kopf}>📅 Termine</div>
      {kommend.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>Keine anstehenden Termine.</div>}
      {kommend.map(t => <TerminZeile key={t.id} t={t}/>)}
      {vergangen.length > 0 && (
        <details style={{ marginBottom: 8 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--muted)', padding: '4px 0' }}>Vergangene Termine ({vergangen.length})</summary>
          <div style={{ marginTop: 8, opacity: 0.75 }}>{vergangen.map(t => <TerminZeile key={t.id} t={t}/>)}</div>
        </details>
      )}

      <div style={kopf}>🛠️ Projekte</div>
      {projekteOhne.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>Keine Projekte.</div>}
      {projekteOhne.map(p => (
        <Link key={p.id} href={`/profil/termin?id=${p.id}`} style={zeile}>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 600 }}>{p.titel}{p.laufend ? <> <Pfeil r="wieder"/></> : ''}</span>
            <span style={{ display: 'block', fontSize: 13, color: 'var(--muted)' }}>{offenZahl(p.id) ? `${offenZahl(p.id)} offene Aufgaben` : 'Keine offenen Aufgaben'}{p.ort_id && raumName(p.ort_id) ? ' · ' + raumName(p.ort_id) : ''}</span>
          </span>
          <span style={{ color: 'var(--g)', fontSize: 18 }}><Pfeil/></span>
        </Link>
      ))}

      <div style={kopf}>✅ Einzelne Aufgaben</div>
      {!neueAufgabe && <button type="button" style={{ ...btnLight, width: '100%', minHeight: 44, fontSize: 14, fontWeight: 600, borderRadius: 12, marginBottom: 10, background: 'var(--card)' }} onClick={() => setNeueAufgabe(true)}>+ Neue Aufgabe</button>}
      {neueAufgabe && (
      <form onSubmit={aufgabeAnlegen} style={{ ...card, display: 'grid', gap: 8 }}>
        <strong>Neue einzelne Aufgabe</strong>
        <input style={input} required placeholder="Was ist zu tun?" value={f.titel} onChange={e => setF({ ...f, titel: e.target.value })}/>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <>
            <label style={label}>Raum<select style={input} value={f.ort_id} onChange={e => setF({ ...f, ort_id: e.target.value })}><option value="">Kein bestimmter Raum</option>{raeume.map(r => <option key={r.id} value={r.id}>{r.titel}</option>)}</select></label>
            <label style={label}>Wer macht es<select style={input} value={f.zustaendig} onChange={e => setF({ ...f, zustaendig: e.target.value })}><option value="">Noch frei</option>{personen.map(p => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select></label>
            <label style={label}>Wiederholung<select style={input} value={f.intervall} onChange={e => setF({ ...f, intervall: e.target.value })}>{INTERVALLE.map(i => <option key={i[0]} value={i[0]}>{i[1]}</option>)}</select></label>
          </>
          <label style={label}>Fällig am<input style={input} type="date" value={f.faellig} onChange={e => setF({ ...f, faellig: e.target.value })}/></label>
        </div>
        <div style={{ display: 'flex', gap: 8 }}><button type="submit" style={btn}>Anlegen</button><button type="button" style={btnLight} onClick={() => setNeueAufgabe(false)}>Fertig</button></div>
      </form>
      )}
      {einzeln.length === 0 && !neueAufgabe && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Keine einzelnen Aufgaben.</div>}
      {einzeln.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
        {STATUS.map((s, si) => {
          const liste = sortiert(einzeln.filter(a => a.status === s.value))
          return (
            <div key={s.value} style={{ flex: '1 1 260px', minWidth: 0, background: 'var(--card)', borderRadius: 12, padding: 12, boxSizing: 'border-box' }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>{s.label} · {liste.length}</div>
              {liste.map(a => {
                const ueberfaellig = a.faellig && a.faellig < heute && a.status !== 'fertig'
                return (
                  <div key={a.id} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 10, padding: 10, marginBottom: 8 }}>
                    <div style={{ fontWeight: 600 }}>{a.intervall_tage ? <><Pfeil r="wieder"/> </> : ''}{a.titel}</div>
                    <div style={{ fontSize: 13, color: 'var(--muted)', margin: '4px 0 2px' }}>{projektName(a.projekt_id)}{a.ort_id && raumName(a.ort_id) ? ' · ' + raumName(a.ort_id) : ''} · {wer(a.zustaendig)}</div>
                    {a.intervall_tage ? <div style={{ fontSize: 12, color: 'var(--muted)' }}>{intervallLabel(a.intervall_tage)}{a.zuletzt_erledigt ? ' · zuletzt erledigt ' + kurzDatum(a.zuletzt_erledigt) : ''}</div> : null}
                    {a.faellig && <div style={{ fontSize: 13, fontWeight: ueberfaellig ? 600 : 400, color: ueberfaellig ? '#b3261e' : 'var(--muted)' }}>{ueberfaellig ? 'Überfällig seit ' : 'Fällig '}{kurzDatum(a.faellig)}</div>}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      {!a.zustaendig && a.status !== 'fertig' && <button type="button" style={btnLight} onClick={() => aendern(a, { zustaendig: user.id })}>Übernehmen</button>}
                      {a.status === 'offen' && <button type="button" style={btnLight} onClick={() => aendern(a, { status: 'arbeit' })}>Starten</button>}
                      {a.status !== 'fertig' && <button type="button" style={btnLight} onClick={() => erledigt(a)}>{a.intervall_tage ? 'Erledigt, kommt wieder' : 'Erledigt'}</button>}
                      {a.status === 'fertig' && <button type="button" style={btnLight} onClick={() => aendern(a, { status: 'offen' })}>Wieder öffnen</button>}
                      <button type="button" aria-label="Aufgabe löschen" onClick={() => aufgabeLoeschen(a.id)} style={{ border: 'none', background: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 18 }}>×</button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>}
    </div>
  )
}
