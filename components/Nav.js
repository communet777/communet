import TypIcon from './TypIcon'
import Icon from './Icon'
import { ICONS } from '../lib/typIcons'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState } from 'react'
import { useLang } from '../lib/LanguageContext'
import { useAuth } from '../lib/AuthContext'
import { useActiveProfile } from '../lib/ActiveProfileContext'
import ProfileSwitcher from './ProfileSwitcher'
import IdentityToggle from './IdentityToggle'
import ThemeSwitch from './ThemeSwitch'
import styles from './Nav.module.css'

// Menü: links zum Entdecken, rechts das Eigene (Umschalter Person | Gemeinschaft, Nachrichten, Menü ☰).
export default function Nav() {
  const router = useRouter()
  const { lang, setLang, t } = useLang()
  const { user, signOut } = useAuth()
  const { earlyAccess, unread, profiles, person, setActiveId } = useActiveProfile()
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => { setOpen(false); setMenu(false) }, [router.asPath])
  useEffect(() => {
    if (!menu) return
    const zu = e => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false) }
    const esc = e => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', zu); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', zu); document.removeEventListener('keydown', esc) }
  }, [menu])

  const cls = (on, extra = '') => `${styles.link}${extra ? ' ' + extra : ''}${on ? ' ' + styles.active : ''}`
  async function abmelden() { await signOut(); router.push('/') }
  function meinProfil() { if (person) setActiveId(person.id); router.push('/profil') }
  const sprache = (
    <div className={styles.langSwitch}>
      <button className={`${styles.langBtn}${lang === 'de' ? ' ' + styles.langActive : ''}`} onClick={e => { e.stopPropagation(); setLang('de') }}>DE</button>
      <button className={`${styles.langBtn}${lang === 'en' ? ' ' + styles.langActive : ''}`} onClick={e => { e.stopPropagation(); setLang('en') }}>EN</button>
    </div>
  )

  return (
    <>
      <nav className={styles.nav}>
        <Link href="/" className={styles.logo} aria-label="Communet Startseite"><Icon name="globus" size={32}/><span className={styles.logoText}><span className={styles.logoName}>COMMUNET</span><span className={styles.logoClaim}>CONNECT · LIVE · CREATE</span></span></Link>
        <div className={styles.links}>
          <Link href="/karte" className={cls(router.pathname === '/karte')}>{t('nav_map')}</Link>
          <Link href="/kommunen" className={cls(router.pathname.startsWith('/kommunen'))}>{t('nav_communities')}</Link>
          <Link href="/angebote" className={cls(router.pathname === '/angebote')}>{t('nav_offers')}</Link>
          <Link href="/versorgung" className={cls(router.pathname === '/versorgung', styles.navSupply)}><TypIcon src={ICONS.korb} size={15}/> {t('nav_supply')}</Link>
          {user && earlyAccess && <Link href="/leute" className={cls(router.pathname.startsWith('/leute'))}>Leute</Link>}
        </div>
        <div className={styles.rechts}>
          {user && <span className={styles.toggleVoll}><IdentityToggle/></span>}
          {user && <span className={styles.toggleKompakt}><IdentityToggle kompakt/></span>}
          {user && earlyAccess && (
            <Link href="/nachrichten" aria-label={unread > 0 ? `Nachrichten, ${unread} neu` : 'Nachrichten'} className={styles.rund}>
              <Icon name="brief" size={18}/>
              {unread > 0 && <span className={styles.zaehler}>{unread > 9 ? '9+' : unread}</span>}
            </Link>
          )}
          {user ? (
            <div ref={menuRef} className={styles.menuWrap}>
              <button type="button" className={styles.rund} aria-label="Menü" aria-expanded={menu} onClick={() => setMenu(m => !m)}>{menu ? '✕' : '☰'}</button>
              {menu && (
                <div className={styles.dropdown} role="menu">
                  <button type="button" role="menuitem" className={styles.ddItem} onClick={meinProfil}>Mein Profil</button>
                  <Link role="menuitem" href="/favoriten" className={styles.ddItem}>Favoriten</Link>
                  <Link role="menuitem" href="/app" className={styles.ddItem}>App installieren (Handy &amp; PC)</Link>
                  {profiles.length > 2 && <div className={styles.ddRow}><span>Profil</span><ProfileSwitcher/></div>}
                  <div className={styles.ddTrenner}/>
                  <div className={styles.ddRow}><span>Sprache</span>{sprache}</div>
                  <div className={styles.ddRow}><span>Darstellung</span><ThemeSwitch/></div>
                  <div className={styles.ddTrenner}/>
                  <button type="button" role="menuitem" className={styles.ddItem} style={{ color: 'var(--muted)' }} onClick={abmelden}>Abmelden</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link href="/auth/login" className={styles.cta}>Anmelden</Link>
              <div className={styles.switchCol}>{sprache}<ThemeSwitch/></div>
            </>
          )}
          <button className={styles.hamburger} onClick={() => setOpen(o => !o)} aria-label="Menü">{open ? '✕' : '☰'}</button>
        </div>
      </nav>
      {open && (
        <div className={styles.mobileMenu} onClick={() => setOpen(false)}>
          <Link href="/karte" className={styles.mobileLink}><Icon name="karte"/> {t('nav_map')}</Link>
          <Link href="/kommunen" className={styles.mobileLink}><Icon name="globus"/> {t('nav_communities')}</Link>
          <Link href="/angebote" className={styles.mobileLink}><Icon name="stern"/> {t('nav_offers')}</Link>
          <Link href="/versorgung" className={styles.mobileLink}><TypIcon src={ICONS.korb} size={15}/> {t('nav_supply')}</Link>
          {user && earlyAccess && <Link href="/leute" className={styles.mobileLink}><Icon name="person"/> Leute</Link>}
          {user && <Link href="/favoriten" className={styles.mobileLink}>✧ Favoriten</Link>}
          {user && <Link href="/app" className={styles.mobileLink}>📲 App installieren</Link>}
          <div className={styles.mobileLang}>{sprache}</div>
          <div className={styles.mobileLang}><ThemeSwitch/></div>
          {user && profiles.length > 2 && <div style={{ padding: '4px 0' }}><ProfileSwitcher style={{ width: '100%', maxWidth: 'none' }}/></div>}
          {user
            ? <button type="button" className={styles.mobileCta} style={{ border: 'none', background: 'none', color: 'var(--muted)' }} onClick={abmelden}>Abmelden</button>
            : <Link href="/auth/login" className={styles.mobileCta}>Anmelden</Link>}
        </div>
      )}
    </>
  )
}
