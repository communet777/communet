import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { TRINKBAR, fetchReviews, summarize, shrinkPhoto } from '../lib/waterReviews'
import page from '../styles/KommuneProfil.module.css'
import styles from '../styles/WaterReviews.module.css'

const BUCKET = 'wasser-fotos'
const EMPTY = { sterne: 0, trinkbar: '', schild: false, bericht: '' }

export function Stars({ value }) {
  const v = Math.round(value || 0)
  return <span className={styles.stars} role="img" aria-label={`${(value || 0).toLocaleString('de-DE', { maximumFractionDigits: 1 })} von 5 Sternen`}>{'★'.repeat(v)}<span className={styles.off}>{'★'.repeat(5 - v)}</span></span>
}

// Sterne, Trinkbarkeit, Berichte und Fotos zu einer Wasserquelle (nur angemeldet)
export default function WaterReviews({ osmId, onSummary }) {
  const { user } = useAuth()
  const [reviews, setReviews] = useState([])
  const [photos, setPhotos] = useState([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const fileRef = useRef(null)
  const mine = reviews.find(r => r.user_id === user?.id)

  const loadReviews = useCallback(async () => {
    try {
      const list = await fetchReviews(osmId)
      setReviews(list)
      onSummary?.(summarize(list))
    } catch { setErr('Bewertungen konnten nicht geladen werden.') }
  }, [osmId, onSummary])

  const loadPhotos = useCallback(async () => {
    const { data, error } = await supabase.from('water_photos').select('*').eq('osm_id', osmId).order('created_at', { ascending: false })
    if (error) { setErr('Fotos konnten nicht geladen werden.'); return }
    if (!data.length) { setPhotos([]); return }
    const { data: urls } = await supabase.storage.from(BUCKET).createSignedUrls(data.map(p => p.pfad), 3600)
    const byPath = Object.fromEntries((urls || []).map(u => [u.path, u.signedUrl]))
    setPhotos(data.map(p => ({ ...p, url: byPath[p.pfad] })).filter(p => p.url))
  }, [osmId])

  useEffect(() => { loadReviews(); loadPhotos() }, [loadReviews, loadPhotos])
  useEffect(() => { supabase.rpc('is_admin').then(({ data }) => setIsAdmin(!!data)) }, [user])

  function openForm() {
    setErr('')
    setForm(mine ? { sterne: mine.sterne, trinkbar: mine.trinkbar, schild: mine.schild_kein_trinkwasser, bericht: mine.bericht || '' } : EMPTY)
  }

  async function save(e) {
    e.preventDefault()
    if (!form.sterne) return setErr('Bitte Sterne vergeben.')
    if (!form.trinkbar) return setErr('Bitte angeben, ob du das Wasser getrunken hast.')
    setBusy('save'); setErr('')
    const row = { sterne: form.sterne, trinkbar: form.trinkbar, schild_kein_trinkwasser: form.schild, bericht: form.bericht.trim() || null }
    const { error } = mine
      ? await supabase.from('water_reviews').update(row).eq('id', mine.id)
      : await supabase.from('water_reviews').insert({ osm_id: osmId, ...row })
    setBusy('')
    if (error) return setErr('Speichern fehlgeschlagen: ' + error.message)
    setForm(null)
    loadReviews()
  }

  async function delReview(r) {
    if (!window.confirm('Bewertung löschen?')) return
    const { error } = await supabase.from('water_reviews').delete().eq('id', r.id)
    if (error) return setErr('Löschen fehlgeschlagen: ' + error.message)
    setForm(null)
    loadReviews()
  }

  async function upload(e) {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    setBusy('photo'); setErr('')
    for (const file of files) {
      try {
        const blob = await shrinkPhoto(file)
        const pfad = `${user.id}/${crypto.randomUUID()}.jpg`
        const up = await supabase.storage.from(BUCKET).upload(pfad, blob, { contentType: 'image/jpeg' })
        if (up.error) throw up.error
        const { error } = await supabase.from('water_photos').insert({ osm_id: osmId, user_id: user.id, pfad })
        if (error) { await supabase.storage.from(BUCKET).remove([pfad]); throw error }
      } catch (x) { setErr('Foto nicht hochgeladen: ' + x.message); break }
    }
    setBusy('')
    loadPhotos()
  }

  async function delPhoto(p) {
    if (!window.confirm('Foto löschen?')) return
    const st = await supabase.storage.from(BUCKET).remove([p.pfad])
    if (st.error) return setErr('Löschen fehlgeschlagen: ' + st.error.message)
    const { error } = await supabase.from('water_photos').delete().eq('id', p.id)
    if (error) setErr('Löschen fehlgeschlagen: ' + error.message)
    loadPhotos()
  }

  const sum = summarize(reviews)
  return (
    <div className={page.section}>
      <div className={page.sectionTitle}>Erfahrungen</div>
      {sum.n > 0
        ? <div className={styles.summary}><Stars value={sum.avg} /> <b>{sum.avg.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b> <span className={styles.muted}>({sum.n} {sum.n === 1 ? 'Bewertung' : 'Bewertungen'})</span></div>
        : <p className={styles.muted}>Noch keine Bewertung. Warst du hier?</p>}

      {photos.length > 0 && (
        <div className={styles.photos}>
          {photos.map(p => (
            <figure key={p.id} className={styles.photo}>
              <a href={p.url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`Foto von ${p.autor}`} loading="lazy" />
              </a>
              <figcaption>{p.autor}</figcaption>
              {(p.user_id === user?.id || isAdmin) && <button type="button" onClick={() => delPhoto(p)} aria-label="Foto löschen">✕</button>}
            </figure>
          ))}
        </div>
      )}

      {!form && (
        <div className={styles.actions}>
          <button type="button" className="btn-primary" onClick={openForm}>{mine ? 'Meine Bewertung ändern' : 'Quelle bewerten'}</button>
          <button type="button" className="btn-secondary" disabled={busy === 'photo'} onClick={() => fileRef.current?.click()}>{busy === 'photo' ? 'Lädt hoch …' : '📷 Foto hinzufügen'}</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={upload} />
        </div>
      )}

      {form && (
        <form className={styles.form} onSubmit={save}>
          <div role="radiogroup" aria-label="Sterne" className={styles.pick}>
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} type="button" role="radio" aria-checked={form.sterne === n} aria-label={`${n} ${n === 1 ? 'Stern' : 'Sterne'}`} className={n <= form.sterne ? styles.on : styles.off} onClick={() => setForm({ ...form, sterne: n })}>★</button>
            ))}
          </div>
          <div className={styles.label}>Hast du das Wasser getrunken?</div>
          <div className={styles.chips}>
            {Object.entries(TRINKBAR).map(([k, v]) => (
              <button key={k} type="button" aria-pressed={form.trinkbar === k} className={form.trinkbar === k ? styles.chipOn : styles.chip} onClick={() => setForm({ ...form, trinkbar: k })}>{v.icon} {v.label}</button>
            ))}
          </div>
          <label className={styles.check}><input type="checkbox" checked={form.schild} onChange={e => setForm({ ...form, schild: e.target.checked })} /> Vor Ort hängt ein Schild „kein Trinkwasser“</label>
          <textarea value={form.bericht} maxLength={1000} rows={4} aria-label="Dein Bericht" placeholder="Wie war es? z. B. Geschmack, Wassermenge, Zufahrt" onChange={e => setForm({ ...form, bericht: e.target.value })} />
          <p className={styles.muted}>Sofort für angemeldete Mitglieder sichtbar, mit deinem Vornamen.</p>
          <div className={styles.actions}>
            <button type="submit" className="btn-primary" disabled={busy === 'save'}>{busy === 'save' ? 'Speichert …' : 'Speichern'}</button>
            <button type="button" className="btn-secondary" onClick={() => { setForm(null); setErr('') }}>Abbrechen</button>
          </div>
        </form>
      )}
      {err && <p role="alert" className={styles.err}>{err}</p>}

      {reviews.map(r => (
        <article key={r.id} className={styles.review}>
          <div className={styles.head}>
            <b>{r.autor}</b> <Stars value={r.sterne} />
            <span className={styles.muted}>{new Date(r.updated_at).toLocaleDateString('de-DE')}</span>
            {(r.user_id === user?.id || isAdmin) && <button type="button" className={styles.del} onClick={() => delReview(r)}>Löschen</button>}
          </div>
          <div className={styles.tag}>{TRINKBAR[r.trinkbar]?.icon} {TRINKBAR[r.trinkbar]?.label}{r.schild_kein_trinkwasser ? ' · Schild „kein Trinkwasser“' : ''}</div>
          {r.bericht && <p className={styles.text}>{r.bericht}</p>}
        </article>
      ))}
    </div>
  )
}
