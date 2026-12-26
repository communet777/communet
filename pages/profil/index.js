import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import Nav from '../../components/Nav'
import Icon from '../../components/Icon'
import TypIcon from '../../components/TypIcon'
import { useAuth } from '../../lib/AuthContext'
import { useActiveProfile } from '../../lib/ActiveProfileContext'
import ProfileSwitcher from '../../components/ProfileSwitcher'
import { InternInhalt } from './intern'
import { supabase } from '../../lib/supabase'
import FeedCard from '../../components/FeedCard'
import { loadFeedOffers } from '../../lib/feed'
import styles from '../../styles/Profil.module.css'

export default function Profil() {
  const { user, loading, signOut } = useAuth()
  const router = useRouter()
  const { active, earlyAccess, profiles } = useActiveProfile()
  const [profile, setProfile] = useState(null)
  const [feedOffers, setFeedOffers] = useState([])
  const [feedLoading, setFeedLoading] = useState(true)
  const [internAktiv, setInternAktiv] = useState(false)

  useEffect(() => { if (!loading && !user) router.replace('/auth/login') }, [user, loading])

  useEffect(() => {
    if (!user || !active) return
    supabase.from('profiles').select('*').eq('id', active.id).single()
      .then(({ data }) => { if (data) setProfile(data) })
  }, [user, active?.id])

  // Interner Bereich: nur sichtbar, wenn für diese Gemeinschaft freigeschaltet
  useEffect(() => {
    setInternAktiv(false)
    if (!user || !active || active.typ !== 'kommune') return
    supabase.from('kommune_intern').select('aktiv').eq('kommune_id', active.id).maybeSingle()
      .then(({ data }) => setInternAktiv(!!data?.aktiv))
  }, [user, active?.id])

  useEffect(() => {
    if (!user) return
    async function loadFeed() {
      try { setFeedOffers(await loadFeedOffers(user.id)) } catch (e) {}
      setFeedLoading(false)
    }
    loadFeed()
  }, [user])

  if (loading || !user) return <div className={styles.loading}><div className={styles.spinner}/></div>

  const name = profile?.name || user.user_metadata?.name || user.email
  const typ = profile?.typ || user.user_metadata?.typ || 'person'
  const since = new Date(profile?.created_at || user.created_at).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
  const isKommune = typ === 'kommune'
  const isPending = profile?.status === 'pending'

  async function handleSignOut() { await signOut(); router.push('/') }

  // Gemeinschaft mit Internem Bereich: volle Breite, oben nur eine schmale Kopfzeile
  if (isKommune && internAktiv) return (
    <div className={styles.page}>
      <Nav/>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px 40px', boxSizing: 'border-box' }}>
        {isPending && <div className={styles.pendingBanner}>⏳ Wartet auf Freischaltung</div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--gl, #EAD9B8)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
            {profile?.avatar_url ? <img src={profile.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/> : <TypIcon typ={profile?.kommune_typ} size={28}/>}
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <h1 style={{ margin: 0, fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 32, lineHeight: 1.1, color: 'var(--g)' }}>{name}</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>{profile?.kommune_typ || 'Gemeinschaft'}{profile?.hidden ? ' · 🔒 Versteckt – nur für Bewohner und Gäste sichtbar' : ''}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href={`/profil/mitglieder?id=${active?.id}`} style={{ fontSize: 14, color: 'var(--g)', border: '1px solid var(--border)', borderRadius: 999, padding: '8px 14px' }}>👥 Mitglieder &amp; Rollen</Link>
            <Link href={`/profil/kommune?id=${active?.id}`} style={{ fontSize: 14, color: 'var(--g)', border: '1px solid var(--border)', borderRadius: 999, padding: '8px 14px' }}>Profil bearbeiten</Link>
          </div>
        </div>
        <InternInhalt pid={active.id} user={user}/>
      </div>
    </div>
  )

  return (
    <div className={styles.page}>
      <Nav/>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          {isPending && <div className={styles.pendingBanner}>⏳ Wartet auf Freischaltung</div>}
          <div className={styles.card}>
            <div className={styles.avatar}>
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt="Avatar" className={styles.avatarImg}/>
                : <span className={styles.avatarEmoji}>{isKommune ? <TypIcon typ={profile?.kommune_typ} size={44}/> : <Icon name="person" size={44}/>}</span>
              }
            </div>
            <h1 className={styles.name}>{name}</h1>
            <div className={styles.badge}>{isKommune ? (profile?.kommune_typ || 'Kommune') : 'Person'}</div>
            {profile?.land && <div className={styles.meta}><Icon name="standort"/> {profile.land}</div>}
            {!isKommune && <div className={styles.meta}>{user.email}</div>}
            {profile?.bio && <p className={styles.bio}>{profile.bio}</p>}
            <div className={styles.since}>Mitglied seit {since}</div>
            <div className={styles.divider}/>
            <ProfileSwitcher style={{width:'100%',maxWidth:'none',marginBottom:10}}/>
            {profile?.hidden && <div className={styles.meta}>🔒 Versteckt – nur für Bewohner und Gäste sichtbar</div>}
            <Link href={isKommune ? `/profil/kommune?id=${active?.id}` : '/profil/bearbeiten'} className={styles.btnPrimary}>Profil bearbeiten</Link>
            {isKommune && <Link href={`/profil/mitglieder?id=${active?.id}`} className={styles.btnSecondary} style={{marginTop:8}}>👥 Mitglieder &amp; Rollen</Link>}
            <div className={styles.actions}>
              {earlyAccess && !profiles.some(p => p.typ === 'kommune' && !p.managed) && <Link href="/profil/kommune?neu=1" className={styles.btnSecondary}><Icon name="globus"/> Neue Kommune</Link>}
              <Link href="/favoriten" className={styles.btnSecondary}><Icon name="stern"/> Favoriten</Link>
            </div>
            <button className={styles.signOut} onClick={handleSignOut}>Abmelden</button>
          </div>
        </aside>

        <main className={styles.feed}>
          {isKommune && internAktiv ? <><h1 className={styles.feedTitle} style={{marginTop:0}}>Interner Bereich</h1><InternInhalt pid={active.id} user={user}/></> : (<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,flexWrap:'wrap'}}>
<h2 className={styles.feedTitle}>Dein Feed</h2>
<Link href="/feed" style={{fontSize:12,color:'var(--g)'}}>Als eigene Seite öffnen →</Link>
</div>
          {feedLoading && <div style={{color:'var(--muted)',fontSize:13,padding:24,textAlign:'center'}}>Lädt...</div>}
          {!feedLoading && feedOffers.length === 0 && (
            <div className={styles.feedPlaceholder}>
              <div className={styles.feedIcon}><Icon name="globus" size={44}/></div>
              <p className={styles.feedSub}>
                Hier erscheinen Angebote von Kommunen denen du folgst.<br/>
                Klick auf den Stern auf einer Gemeinschafts-Seite, um ihr zu folgen.
              </p>
              <Link href="/kommunen" className={styles.btnPrimary} style={{display:'inline-block',marginTop:16}}>Gemeinschaften entdecken</Link>
            </div>
          )}
          {feedOffers.map(o => <FeedCard key={o.id} o={o}/>)}
          </>)}
        </main>
      </div>
    </div>
  )
}
