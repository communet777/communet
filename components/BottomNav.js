import Link from 'next/link'
import { useRouter } from 'next/router'
import Icon from './Icon'
import { useAuth } from '../lib/AuthContext'
import { useActiveProfile } from '../lib/ActiveProfileContext'
import { Avatar, useGemeinschaft } from './IdentityToggle'
import styles from '../styles/BottomNav.module.css'

// Untere Leiste (nur Handy-Breite, nur eingeloggt). In der Mitte, hervorgehoben: die eigene Gemeinschaft.
export default function BottomNav() {
  const { user } = useAuth()
  const { earlyAccess, unread, person, active, setActiveId } = useActiveProfile()
  const router = useRouter()
  const { pathname } = router
  const gem = useGemeinschaft()
  if (!user || pathname.startsWith('/auth') || pathname === '/offline') return null
  const aufProfil = pathname === '/profil' || pathname.startsWith('/profil/')
  const alsGem = active?.typ === 'kommune'
  const link = (href, icon, label, extra = {}) => {
    const on = extra.on ?? (pathname === href || pathname.startsWith(href + '/'))
    return (
      <Link key={href + label} href={href} onClick={extra.onClick} className={`${styles.item} ${on ? styles.active : ''}`}>
        {extra.bild || <Icon name={icon} size={24} style={{ opacity: on ? 1 : 0.7 }}/>}
        {extra.badge > 0 && <span className={styles.badge}>{extra.badge > 9 ? '9+' : extra.badge}</span>}
        {label}
      </Link>
    )
  }
  return (
    <>
      <div className={styles.spacer} aria-hidden="true"/>
      <nav className={styles.bar} aria-label="Schnellzugriff">
        {link('/karte', 'karte', 'Karte')}
        {link('/angebote', 'stern', 'Angebote')}
        {gem && (
          <Link href="/profil" onClick={() => setActiveId(gem.id)} className={`${styles.item} ${styles.mitte} ${aufProfil && alsGem ? styles.active : ''}`}>
            <span className={styles.mitteKreis} aria-hidden="true">🏡</span>
            <span className={styles.mitteName}>{gem.name || 'Gemeinschaft'}</span>
          </Link>
        )}
        {earlyAccess ? link('/nachrichten', 'brief', 'Nachrichten', { badge: unread }) : link('/kommunen', 'globus', 'Gemeinschaften')}
        {link('/profil', 'person', 'Profil', {
          on: aufProfil && !alsGem,
          onClick: () => person && setActiveId(person.id),
          bild: person ? <span style={{ opacity: aufProfil && !alsGem ? 1 : 0.85 }}><Avatar p={person} size={24}/></span> : null,
        })}
      </nav>
    </>
  )
}
