import Pfeil from '../../components/Pfeil'
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import Nav from '../../components/Nav'
import ProjektTermin from '../../components/ProjektTermin'
import { useAuth } from '../../lib/AuthContext'
import { supabase } from '../../lib/supabase'
import styles from '../../styles/ProfilBearbeiten.module.css'

// Eigene Seite für einen Termin (z. B. Weihnachtsfeier) oder ein Projekt (z. B. Dach decken) im Internen Bereich.
// Eine Sache pro Seite: oben Name und Datum, darunter nur das, was man für diesen Termin tut.
const card = { background: 'var(--card)', borderRadius: 12, padding: '14px 16px', marginBottom: 12 }
const btn = { border: 'none', background: 'var(--g)', color: 'white', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 13, minHeight: 36 }
const btnLight = { ...btn, background: 'none', color: 'var(--g)', border: '1px solid var(--border)' }
const input = { padding: '8px 10px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, width: '100%', boxSizing: 'border-box' }
const SICHT = { bewohner: 'nur Bewohner', gast: 'Bewohner und Gäste', oeffentlich: 'auch für draußen (Angebot)' }
const STATUS = [['offen', 'Offen'], ['arbeit', 'In Arbeit'], ['fertig', 'Erledigt']]

function pad(n) { return String(n).padStart(2, '0') }
function dayKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const lang = s => new Date(s + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })

export default function TerminSeite() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : null
  const offerParam = typeof router.query.offer === 'string' ? router.query.offer : null
  const [projekt, setProjekt] = useState(null)
  const [kommune, setKommune] = useState(null)
  const [offer, setOffer] = useState(null)
  const [members, setMembers] = useState([])
  const [aufgaben, setAufgaben] = useState([])
  const [state, setState] = useState('lade')
  const [msg, setMsg] = useState('')
  const [toast, setToast] = useState('')
  const [sichtWahl, setSichtWahl] = useState(false)
  const [neu, setNeu] = useState({ offen: false, titel: '', zustaendig: '', faellig: '' })
  const timer = useRef(null)

  useEffect(() => { if (!loading && !user) router.replace('/auth/login') }, [user, loading])

  async function laden() {
    let p = null
    if (id) p = (await supabase.from('kommune_projekte').select('*').eq('id', id).maybeSingle()).data
    else if (offerParam) {
      p = (await supabase.from('kommune_projekte').select('*').eq('offer_id', offerParam).maybeSingle()).data
      if (!p) { router.replace(`/angebote/${offerParam}`); return }
    }
    if (!p) { setState('nein'); return }
    setProjekt(p)
    const [k, m, a] = await Promise.all([
      supabase.from('profiles').select('id,name,hidden').eq('id', p.kommune_id).maybeSingle(),
      supabase.rpc('kommune_members_roles', { p_kommune: p.kommune_id }),
      supabase.from('kommune_aufgaben').select('*').eq('projekt_id', p.id).order('created_at'),
    ])
    setKommune(k.data)
    setMembers(m.data || [])
    setAufgaben(a.data || [])
    setState('ok')
  }
  useEffect(() => { if (user && router.isReady) laden() }, [user, router.isReady, id, offerParam])

  useEffect(() => {
    if (router.query.neu !== '1' || state !== 'ok' || !projekt) return
    zeige(`✓ ${projekt.offer_id ? 'Termin' : 'Projekt'} „${projekt.titel}“ angelegt${projekt.offer_id ? ' und im Kalender eingetragen' : ''}`)
    const { neu: _n, ...rest } = router.query
    router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true })
  }, [router.query.neu, state])

  function zeige(t) { setToast(t); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 3500) }

  function zurueck() {
    if (window.history.length > 1) router.back()
    else router.push(`/profil/intern?id=${projekt?.kommune_id || ''}&tab=aufgaben`)
  }

  async function sichtbarkeit(v) {
    const { error } = await supabase.from('offers').update({ sichtbarkeit: v }).eq('id', offer.id)
    if (error) { setMsg('Ändern fehlgeschlagen: ' + error.message); return }
    setOffer(o => ({ ...o, sichtbarkeit: v })); setSichtWahl(false)
  }

  async function aufgabeAnlegen(e) {
    e.preventDefault()
    if (!neu.titel.trim()) return
    const { error } = await supabase.from('kommune_aufgaben').insert({ kommune_id: projekt.kommune_id, projekt_id: projekt.id, titel: neu.titel.trim(), zustaendig: neu.zustaendig || null, faellig: neu.faellig || null, ort_id: projekt.ort_id || null })
    if (error) { setMsg('Speichern fehlgeschlagen: ' + error.message); return }
    zeige(`✓ Aufgabe „${neu.titel.trim()}“ angelegt`)
    setNeu({ offen: true, titel: '', zustaendig: '', faellig: '' })
    setMsg('')
    laden()
  }
  async function aendern(a, patch) {
    const { error } = await supabase.from('kommune_aufgaben').update(patch).eq('id', a.id)
    if (error) { setMsg('Ändern fehlgeschlagen: ' + error.message); return }
    setAufgaben(l => l.map(x => x.id === a.id ? { ...x, ...patch } : x))
  }
  function erledigt(a) {
    if (a.intervall_tage) {
      const d = new Date(); d.setDate(d.getDate() + a.intervall_tage)
      return aendern(a, { status: 'offen', zustaendig: null, zuletzt_erledigt: dayKey(new Date()), faellig: dayKey(d) })
    }
    return aendern(a, { status: 'fertig' })
  }
  async function loeschen() {
    if (!window.confirm(`„${projekt.titel}“ mit allen Aufgaben löschen? Das lässt sich nicht rückgängig machen.`)) return
    await supabase.from('kommune_aufgaben').delete().eq('projekt_id', projekt.id)
    if (projekt.offer_id) await supabase.from('offers').delete().eq('id', projekt.offer_id)
    const { error } = await supabase.from('kommune_projekte').delete().eq('id', projekt.id)
    if (error) { setMsg('Löschen fehlgeschlagen: ' + error.message); return }
    router.replace(`/profil/intern?id=${projekt.kommune_id}&tab=aufgaben`)
  }

  if (loading || !user) return <div className={styles.loading}><div className={styles.spinner}/></div>

  const wer = uid => uid === user.id ? 'Ich' : (members.find(m => m.user_id === uid)?.name || (uid ? 'Bewohner' : 'noch frei'))
  const personen = [{ user_id: user.id, name: 'Ich' }, ...members.filter(m => m.rolle === 'bewohner' && m.user_id !== user.id)]
  const datumZeile = offer ? `${lang(offer.datum || offer.von)}${offer.bis ? ' – ' + lang(offer.bis) : ''}${offer.uhrzeit ? ' · ' + offer.uhrzeit.slice(0, 5) + ' Uhr' : ''}` : null
  const istTermin = !!projekt?.offer_id

  return (
    <div className={styles.page}>
      <Nav/>
      <div className={styles.container} style={{ maxWidth: 860 }}>
        <div className={styles.header}>
          <button type="button" onClick={zurueck} className={styles.back} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}><Pfeil r="links"/> Zurück</button>
          {state === 'ok' && <>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>{istTermin ? '📅 Termin' : '🛠️ Projekt'}{kommune?.name ? ` · ${kommune.name}` : ''}</div>
            <h1 className={styles.title} style={{ marginTop: 4 }}>{projekt.titel}</h1>
            {datumZeile && <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4 }}>{datumZeile}</div>}
            {offer && (
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
                {sichtWahl
                  ? <select value={offer.sichtbarkeit} onChange={e => sichtbarkeit(e.target.value)} style={{ border: 'none', background: 'none', color: 'var(--muted)', fontSize: 12, textDecoration: 'underline' }}>{Object.entries(SICHT).filter(([v]) => !(kommune?.hidden && v === 'oeffentlich')).map(([v, l]) => <option key={v} value={v}>Sichtbar: {l}</option>)}</select>
                  : <>Sichtbar: {SICHT[offer.sichtbarkeit]} · <button type="button" onClick={() => setSichtWahl(true)} style={{ border: 'none', background: 'none', padding: 0, color: 'var(--muted)', fontSize: 12, textDecoration: 'underline', cursor: 'pointer' }}>ändern</button></>}
              </div>
            )}
            {projekt.beschreibung && <p style={{ fontSize: 14, color: 'var(--muted)', margin: '8px 0 0' }}>{projekt.beschreibung}</p>}
          </>}
        </div>

        {state === 'lade' && <p style={{ color: 'var(--muted)' }}>Lädt…</p>}
        {state === 'nein' && <p style={{ color: 'var(--muted)' }}>Nicht gefunden oder kein Zugriff.</p>}
        {msg && <p style={{ color: '#b3261e', fontSize: 13 }}>{msg}</p>}

        {state === 'ok' && (
          <>
            {/* Termin: Aufgaben, Ablauf, Essen, Anreise, Chat. Projekt ohne Datum: kann hier ein Datum bekommen */}
            <ProjektTermin pid={projekt.kommune_id} user={user} projekt={projekt} versteckt={!!kommune?.hidden} setMsg={setMsg} ohneKopf
              onOffer={setOffer}
              onVerknuepft={offer_id => { setProjekt(p => ({ ...p, offer_id })); zeige('✓ Datum eingetragen, steht jetzt im Kalender') }}/>

            {(!istTermin || aufgaben.length > 0) && (
              <div style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <strong>Aufgaben</strong>
                  {!neu.offen && <button type="button" style={btn} onClick={() => setNeu(n => ({ ...n, offen: true }))}>+ Aufgabe</button>}
                </div>
                {neu.offen && (
                  <form onSubmit={aufgabeAnlegen} style={{ display: 'grid', gap: 8, margin: '6px 0 12px' }}>
                    <input style={input} autoFocus required placeholder="Was ist zu tun?" value={neu.titel} onChange={e => setNeu({ ...neu, titel: e.target.value })}/>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8 }}>
                      <select style={input} value={neu.zustaendig} onChange={e => setNeu({ ...neu, zustaendig: e.target.value })} aria-label="Wer macht es"><option value="">Noch frei</option>{personen.map(p => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select>
                      <input style={{ ...input, minWidth: 0 }} type="date" value={neu.faellig} onChange={e => setNeu({ ...neu, faellig: e.target.value })} aria-label="Fällig am"/>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}><button type="submit" style={btn}>Anlegen</button><button type="button" style={btnLight} onClick={() => setNeu({ offen: false, titel: '', zustaendig: '', faellig: '' })}>Fertig</button></div>
                  </form>
                )}
                {aufgaben.length === 0 && !neu.offen && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Noch keine Aufgaben.</div>}
                {STATUS.map(([st, label]) => {
                  const liste = aufgaben.filter(a => a.status === st)
                  if (!liste.length) return null
                  return (
                    <div key={st} style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', margin: '6px 0' }}>{label} · {liste.length}</div>
                      {liste.map(a => (
                        <div key={a.id} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', borderTop: '1px solid var(--border)', padding: '8px 0' }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, textDecoration: st === 'fertig' ? 'line-through' : 'none' }}>{a.intervall_tage ? <><Pfeil r="wieder"/> </> : ''}{a.titel}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{wer(a.zustaendig)}{a.faellig ? ' · fällig ' + new Date(a.faellig + 'T12:00').toLocaleDateString('de-DE', { day: '2-digit', month: 'short' }) : ''}</div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {!a.zustaendig && st !== 'fertig' && <button type="button" style={btnLight} onClick={() => aendern(a, { zustaendig: user.id })}>Übernehmen</button>}
                            {st !== 'fertig' && <button type="button" style={btnLight} onClick={() => erledigt(a)}>Erledigt</button>}
                            {st === 'fertig' && <button type="button" style={btnLight} onClick={() => aendern(a, { status: 'offen' })}>Wieder öffnen</button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>
            )}

            <div style={{ textAlign: 'center', margin: '28px 0' }}>
              <button type="button" onClick={loeschen} style={{ border: 'none', background: 'none', color: 'var(--muted)', fontSize: 12, textDecoration: 'underline', cursor: 'pointer' }}>{istTermin ? 'Termin' : 'Projekt'} löschen</button>
            </div>
          </>
        )}
      </div>
      {toast && <div role="status" aria-live="polite" style={{ position: 'fixed', left: '50%', bottom: 96, transform: 'translateX(-50%)', zIndex: 1000, background: '#173F4A', color: '#fff', padding: '12px 18px', borderRadius: 12, fontSize: 14, fontWeight: 600, boxShadow: '0 6px 20px rgba(0,0,0,0.25)', maxWidth: 'calc(100vw - 32px)', textAlign: 'center' }}>{toast}</div>}
    </div>
  )
}
