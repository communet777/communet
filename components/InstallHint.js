import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useLang } from '../lib/LanguageContext'
import { useAuth } from '../lib/AuthContext'
import { useActiveProfile } from '../lib/ActiveProfileContext'
import { supabase } from '../lib/supabase'

const KEY = 'communet_app_banner'
// Weggeklickt kommt der Hinweis wieder: nach 1, 3, 7 und 14 Tagen, danach alle 30 Tage
const PAUSEN = [1, 3, 7, 14, 30]

function lesen() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
function schreiben(v) { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch {} }

// Banner „Hol dir die App“: nur auf dem Handy im Browser, nie in der installierten App.
// Wer die App einmal angemeldet geöffnet hat, bekommt ihn nirgends mehr (gemerkt im Konto).
export default function InstallHint() {
  const { lang } = useLang()
  const { user } = useAuth()
  const { person, reload } = useActiveProfile()
  const [zeigen, setZeigen] = useState(false)

  useEffect(() => {
    if (!user || !person) return
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
    if (standalone) {
      if (!person.app_genutzt_am) supabase.from('profiles').update({ app_genutzt_am: new Date().toISOString() }).eq('id', person.id).then(() => reload && reload())
      return
    }
    if (person.app_genutzt_am) return
    const ua = navigator.userAgent
    const handy = /iPhone|iPod|Android/.test(ua) || (/iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    if (!handy) return
    const z = lesen()
    if (z.wieder && Date.now() < z.wieder) return
    setZeigen(true)
  }, [user, person?.id, person?.app_genutzt_am])

  function spaeter() {
    const z = lesen()
    const n = (z.mal || 0) + 1
    const tage = PAUSEN[Math.min(n - 1, PAUSEN.length - 1)]
    schreiben({ mal: n, wieder: Date.now() + tage * 86400000 })
    setZeigen(false)
  }

  if (!zeigen) return null
  const en = lang === 'en'
  return (
    <div role="dialog" aria-label={en ? 'Get the app' : 'App holen'} style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(84px + env(safe-area-inset-bottom))', zIndex: 950, margin: '0 auto', maxWidth: 440, background: '#173F4A', color: '#F0E6D2', border: '1px solid #E9AD55', borderRadius: 16, padding: '12px 36px 12px 14px', boxShadow: '0 6px 24px rgba(0,0,0,.28)', display: 'flex', alignItems: 'center', gap: 12 }}>
      <button onClick={spaeter} aria-label={en ? 'Remind me later' : 'Später erinnern'} style={{ position: 'absolute', top: 2, right: 4, width: 32, height: 32, background: 'none', border: 'none', color: '#F0E6D2', fontSize: 18, cursor: 'pointer' }}>×</button>
      <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 10, background: '#E9AD55', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>📲</span>
      <span style={{ flex: 1, fontSize: 13, lineHeight: 1.35 }}>
        <strong style={{ display: 'block', color: '#E9AD55', fontSize: 14 }}>{en ? 'Make it easier' : 'Mach’s dir einfacher'}</strong>
        {en ? 'Get Communet as an app, one tap from your home screen.' : 'Hol dir Communet als App, mit einem Tipp auf dem Home-Bildschirm.'}
      </span>
      <Link href="/app" onClick={() => setZeigen(false)} style={{ background: '#E9AD55', color: '#173F4A', fontWeight: 700, fontSize: 13, padding: '9px 12px', borderRadius: 999, whiteSpace: 'nowrap', textDecoration: 'none' }}>{en ? 'Show me' : 'Zeig mir wie'}</Link>
    </div>
  )
}
