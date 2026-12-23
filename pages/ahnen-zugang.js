// Brücke zur Ahnenbibliothek (weisskapp-ahnen.vercel.app):
// Wer bei Communet angemeldet ist, wird mit seinem Anmelde-Token zurückgeschickt.
// Das Token geht nur an diese eine, fest eingetragene Adresse und nur im #-Teil der URL (erreicht keinen Server).
// Ob die Person Zugang bekommt (Besitzer/Bewohner von Arnaville), prüft die Ahnenbibliothek selbst.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Head from 'next/head'
import { supabase } from '../lib/supabase'

const ZIEL = 'https://weisskapp-ahnen.vercel.app/index.html'

export default function AhnenZugang() {
  const [status, setStatus] = useState('pruefe')

  useEffect(() => {
    let aus = false
    supabase.auth.getSession().then(({ data }) => {
      if (aus) return
      const token = data && data.session && data.session.access_token
      if (token) {
        window.location.replace(ZIEL + '#ct=' + encodeURIComponent(token))
      } else {
        try { sessionStorage.setItem('nachLogin', '/ahnen-zugang') } catch (e) {}
        setStatus('login')
      }
    })
    return () => { aus = true }
  }, [])

  return (
    <main style={{ maxWidth: 480, margin: '80px auto', padding: 20, textAlign: 'center' }}>
      <Head><title>Ahnenbibliothek – Communet</title><meta name="robots" content="noindex" /></Head>
      <h1>Ahnenbibliothek</h1>
      {status === 'pruefe' ? (
        <p>Prüfe deine Communet-Anmeldung …</p>
      ) : (
        <>
          <p>Du bist bei Communet gerade nicht angemeldet. Melde dich zuerst an, danach geht es automatisch zur Ahnenbibliothek weiter.</p>
          <p><Link href="/auth/login">Zur Communet-Anmeldung</Link></p>
        </>
      )}
    </main>
  )
}
