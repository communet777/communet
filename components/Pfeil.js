import { ArrowLeft, ArrowRight, ArrowUpRight, ArrowUp, ArrowDown, ArrowClockwise } from '@phosphor-icons/react/dist/ssr'

// Pfeile aus Phosphor statt Textzeichen (← → ↗ ↑ ↓ ↻)
const ARTEN = { links: ArrowLeft, rechts: ArrowRight, extern: ArrowUpRight, hoch: ArrowUp, runter: ArrowDown, wieder: ArrowClockwise }

export default function Pfeil({ r = 'rechts', size = '1em', style }) {
  const I = ARTEN[r] || ArrowRight
  return <I size={size} weight="regular" aria-hidden="true" style={{ verticalAlign: '-0.125em', flexShrink: 0, ...style }} />
}
