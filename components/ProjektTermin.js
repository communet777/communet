import Pfeil from './Pfeil'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import OfferOrganisation from './OfferOrganisation'
import { supabase } from '../lib/supabase'

// Ein Projekt mit Termin ist zugleich ein Angebot: es steht im Kalender und bekommt
// Ablauf, Aufgaben, Essen und Chat. "Wer sieht es" steuert offers.sichtbarkeit.
const TYPEN = ['Veranstaltung', 'Workshop', 'Workaway', 'Volontariat', 'Sonstiges']
const SICHT = [['bewohner', 'Nur Bewohner'], ['gast', 'Bewohner und Gäste'], ['oeffentlich', 'Angebot auch für draußen']]

const card = { background: 'var(--card)', borderRadius: 12, padding: '14px 16px', marginBottom: 12 }
const btn = { border: 'none', background: 'var(--g)', color: 'white', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 13, minHeight: 36 }
const input = { padding: '8px 10px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, width: '100%', boxSizing: 'border-box' }
const label = { fontSize: 12, color: 'var(--muted)', display: 'grid', gap: 4 }

export default function ProjektTermin({ pid, user, projekt, versteckt, setMsg, onVerknuepft, onOffer, ohneKopf }) {
  const [offer, setOffer] = useState(null)
  const [isOwner, setIsOwner] = useState(false)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState({ datum: '', bis: '', uhrzeit: '', typ: 'Veranstaltung', sichtbarkeit: 'bewohner' })
  const optionen = versteckt ? SICHT.filter(s => s[0] !== 'oeffentlich') : SICHT

  useEffect(() => {
    setOffer(null)
    if (!projekt.offer_id) return
    supabase.from('offers').select('*').eq('id', projekt.offer_id).maybeSingle().then(({ data }) => { setOffer(data); onOffer && onOffer(data) })
  }, [projekt.offer_id])

  useEffect(() => {
    // Chat und Dateien: alle Bewohner (Prüfung in der Datenbank)
    if (!projekt.offer_id) { setIsOwner(false); return }
    supabase.rpc('offer_chat_access', { p_offer: projekt.offer_id }).then(({ data }) => setIsOwner(!!data))
  }, [pid, user.id, projekt.offer_id])

  async function anlegen(e) {
    e.preventDefault()
    if (!f.datum || busy) return
    setBusy(true)
    const mehrtaegig = f.bis && f.bis > f.datum
    const { data: k } = await supabase.from('profiles').select('name').eq('id', pid).maybeSingle()
    const { data, error } = await supabase.from('offers').insert({
      kommune_id: pid, kommune_name: k?.name || '', titel: projekt.titel, beschreibung: projekt.beschreibung || null, typ: f.typ,
      datum: mehrtaegig ? null : f.datum, von: mehrtaegig ? f.datum : null, bis: mehrtaegig ? f.bis : null,
      uhrzeit: f.uhrzeit || null, sichtbarkeit: f.sichtbarkeit,
    }).select().single()
    if (error) { setBusy(false); setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    const { error: e2 } = await supabase.from('kommune_projekte').update({ offer_id: data.id }).eq('id', projekt.id)
    setBusy(false)
    if (e2) {
      await supabase.from('offers').delete().eq('id', data.id)
      setMsg('Speichern fehlgeschlagen: ' + e2.message); return
    }
    setMsg('')
    onVerknuepft(data.id)
  }

  async function sichtbarkeit(v) {
    const { error } = await supabase.from('offers').update({ sichtbarkeit: v }).eq('id', offer.id)
    if (error) { setMsg('Ändern fehlgeschlagen: ' + error.message); return }
    setOffer(o => ({ ...o, sichtbarkeit: v }))
  }

  if (!projekt.offer_id) return (
    <form onSubmit={anlegen} style={{ ...card, display: 'grid', gap: 8 }}>
      <strong>Datum für „{projekt.titel}“ festlegen (optional)</strong>
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>Mit Datum steht das Projekt im Kalender und bekommt Ablauf, Aufgaben, Essen und Chat.</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
        <label style={label}>Datum<input style={input} type="date" required value={f.datum} onChange={e => setF({ ...f, datum: e.target.value })}/></label>
        <label style={label}>Bis (optional)<input style={input} type="date" min={f.datum} value={f.bis} onChange={e => setF({ ...f, bis: e.target.value })}/></label>
        <label style={label}>Uhrzeit (optional)<input style={input} type="time" value={f.uhrzeit} onChange={e => setF({ ...f, uhrzeit: e.target.value })}/></label>
        <label style={label}>Art<select style={input} value={f.typ} onChange={e => setF({ ...f, typ: e.target.value })}>{TYPEN.map(t => <option key={t}>{t}</option>)}</select></label>
        <label style={label}>Wer sieht es<select style={input} value={f.sichtbarkeit} onChange={e => setF({ ...f, sichtbarkeit: e.target.value })}>{optionen.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <div><button type="submit" style={btn} disabled={busy}>{busy ? 'Speichert…' : 'Termin anlegen'}</button></div>
    </form>
  )

  if (!offer) return null
  const tag = s => new Date(s + 'T12:00').toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' })
  return (
    <div>
      {!ohneKopf && <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', justifyContent: 'space-between' }}>
        <div>
          <strong>{offer.titel}</strong>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>📅 {tag(offer.datum || offer.von)}{offer.bis ? ' – ' + tag(offer.bis) : ''}{offer.uhrzeit ? ' · ' + offer.uhrzeit.slice(0, 5) + ' Uhr' : ''} · {offer.typ}</div>
          <Link href={`/angebote/${offer.id}`} style={{ fontSize: 13, color: 'var(--g)' }}>Eigene Seite öffnen <Pfeil/></Link>
        </div>
        <label style={label}>Wer sieht es<select style={input} value={offer.sichtbarkeit} onChange={e => sichtbarkeit(e.target.value)}>{optionen.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>}
      <OfferOrganisation offer={offer} asId={pid} role="owner" selbstDabei chat={isOwner} onOfferChange={p => setOffer(o => ({ ...o, ...p }))}/>
    </div>
  )
}
