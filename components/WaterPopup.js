import Pfeil from './Pfeil'
import { useState, useEffect } from 'react'
import Icon from'./Icon'
import Link from 'next/link'
import styles from '../styles/Karte.module.css'
import { WATER_COLORS, bestDistance, roadLabel, formatCoords } from '../lib/water'
import TypIcon from './TypIcon'
import { getWaterIcon } from '../lib/waterIcons'
import { fetchReviews, summarize, drinkNotes } from '../lib/waterReviews'

export default function WaterPopup({ w, onClose }) {
  const color = WATER_COLORS[w.typ] || '#5a8898'
  const dw = w.drinking_water
  const dist = bestDistance(w)
  const route = `https://www.google.com/maps/dir/?api=1&destination=${w.lat},${w.lon}`
  const [imgFailed, setImgFailed] = useState(false)
  useEffect(() => { setImgFailed(false) }, [w.wiki_image_url])
  const [sum, setSum] = useState(null)
  useEffect(() => {
    let alive = true
    setSum(null)
    fetchReviews(w.osm_id).then(l => { if (alive) setSum(summarize(l)) }).catch(() => {})
    return () => { alive = false }
  }, [w.osm_id])
  const showWikiImg = !!w.wiki_image_url && !imgFailed
  const creditParts = [w.wiki_image_author, w.wiki_image_license].filter(Boolean)
  const creditText = creditParts.length ? `Foto: ${creditParts.join(', ').slice(0, 80)} (Wikimedia)` : 'Foto: Wikimedia Commons'
  return (
    <div className={styles.popup}>
      <button className={styles.popupClose} onClick={onClose}>✕</button>
      {showWikiImg
        ? <>
            <a href={w.wiki_image_file_url || w.wiki_url} target="_blank" rel="noopener noreferrer" title={creditText}>
              <img src={w.wiki_image_url} alt="" onError={() => setImgFailed(true)} style={{ display: 'block', width: '100%', height: 90, objectFit: 'cover', borderRadius: 8 }} />
            </a>
            <div className={styles.popupLoc}>📷 {creditText}</div>
          </>
        : <div className={styles.popupIcon}><TypIcon src={getWaterIcon(w.typ)} size={26} badge bg={color}/></div>
      }
      <div className={styles.popupName}>{w.name || w.typ}</div>
      <span className="badge" style={{ background: color + '1f', color, alignSelf: 'flex-start' }}>{w.typ}</span>
      <div className={styles.popupLoc}><Icon name="standort"/> {formatCoords(w.lat, w.lon)}</div>
      <div className={styles.popupLoc}>
        🛣️ {dist
          ? (dist.viaTrack
              ? `${dist.m} m bis zum nächsten Feld-/Waldweg`
              : `${dist.m} m bis zur Straße (${roadLabel(dist.roadType)})`)
          : 'Keine Straße oder Weg im Umkreis von 250 m erfasst'}
      </div>
      {dist?.viaTrack && (
        <div className={styles.popupWarn}>⚠️ Nur über unbefestigten Weg — Zufahrt vor Ort prüfen, teils gesperrt oder privat</div>
      )}
      {w.access && (w.access === 'private' || w.access === 'no') && (
        <div className={styles.popupWarn}>⚠️ Als privat/gesperrt markiert (OSM: access={w.access})</div>
      )}
      <div className={styles.popupDesc}>
        {dw === 'yes' ? '✅ Als Trinkwasser gekennzeichnet'
          : dw === 'no' ? '⚠️ Laut OpenStreetMap kein Trinkwasser'
          : '❔ Trinkbarkeit ungeprüft, vor dem Trinken abkochen oder filtern'}
      </div>
      {sum?.n > 0 && <div className={styles.popupDesc}>⭐ {sum.avg.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ({sum.n})</div>}
      {drinkNotes(w, sum || {}).map(n => <div key={n.text} className={n.warn ? styles.popupWarn : styles.popupDesc}>{n.text}</div>)}
      <a href={route} target="_blank" rel="noopener noreferrer" className={styles.popupBtn} style={{ background: color }}>🧭 Route planen</a>
      <Link href={`/wasserquellen/${encodeURIComponent(w.osm_id)}`} style={{ textAlign: 'center', fontSize: 12, color: 'var(--g)', marginTop: 2 }}>Quelle öffnen <Pfeil/></Link>
      {w.wiki_url && (
        <a href={w.wiki_url} target="_blank" rel="noopener noreferrer" style={{ textAlign: 'center', fontSize: 11, color: 'var(--muted)' }}>Wikipedia <Pfeil r="extern"/></a>
      )}
    </div>
  )
}
