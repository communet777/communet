import { useRouter } from 'next/router'
import { useActiveProfile } from '../lib/ActiveProfileContext'

// Umschalter mit einem Klick: links die Person (mit Profilbild), rechts die Gemeinschaft.
// Ein Klick auf die Gemeinschaft wechselt dorthin und öffnet ihren internen Bereich.
export function Avatar({ p, size = 26 }) {
  const initialen = (p?.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
  if (p?.avatar_url) return <img src={p.avatar_url} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}/>
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', background: '#E9AD55', color: '#173F4A', fontSize: Math.round(size * 0.4), fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{initialen}</span>
}

// Seiten, die zu einer Gemeinschaft gehören: beim Wechsel zur Person zurück auf das eigene Profil
const GEM_SEITEN = ['/profil/mitglieder', '/profil/kommune', '/profil/intern', '/profil/termin', '/profil/raum']

export function useGemeinschaft() {
  const { profiles, active } = useActiveProfile()
  const kommunen = profiles.filter(p => p.typ === 'kommune')
  return active?.typ === 'kommune' ? active : (kommunen.find(p => !p.managed) || kommunen[0] || null)
}

export default function IdentityToggle({ kompakt }) {
  const { person, active, setActiveId } = useActiveProfile()
  const router = useRouter()
  const gem = useGemeinschaft()
  if (!person || !gem) return null
  const alsGem = active?.typ === 'kommune'
  const seite = on => ({
    display: 'flex', alignItems: 'center', gap: 6, border: 'none', cursor: 'pointer', font: 'inherit',
    fontSize: kompakt ? 12 : 13, whiteSpace: 'nowrap', borderRadius: 999, minHeight: kompakt ? 30 : 34,
    padding: kompakt ? '3px 10px 3px 3px' : '4px 12px 4px 4px',
    background: on ? '#173F4A' : 'transparent', color: on ? '#fff' : 'var(--muted)', fontWeight: on ? 600 : 400,
  })
  return (
    <div role="group" aria-label="Unterwegs als" style={{ display: 'flex', alignItems: 'center', padding: 3, borderRadius: 999, background: 'var(--card)', border: '1px solid var(--border)', flexShrink: 0 }}>
      <button type="button" aria-pressed={!alsGem} onClick={() => { const warSchon = !alsGem; setActiveId(person.id); if ((warSchon || GEM_SEITEN.some(x => router.pathname.startsWith(x))) && router.pathname !== '/profil') router.push('/profil') }} style={seite(!alsGem)}>
        <Avatar p={person} size={kompakt ? 22 : 26}/>{kompakt ? null : (person.name || 'Ich')}
      </button>
      <button type="button" aria-pressed={alsGem} onClick={() => { setActiveId(gem.id); if (router.pathname !== '/profil') router.push('/profil') }}
        style={{ ...seite(alsGem), padding: kompakt ? '3px 10px' : '4px 14px', boxShadow: alsGem ? '0 0 0 2px #E9AD55' : 'none' }}>
        🏡 {gem.name || 'Gemeinschaft'}
      </button>
    </div>
  )
}
