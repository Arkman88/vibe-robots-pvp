import { useSyncExternalStore } from 'react'

import { type ArgusAmmo, REFILL_SECONDS, RELOAD_SECONDS, ROCKETS } from '../robots/argus/weapons/createArgusAmmo'
import { PRIMARY_WEAPONS } from '../robots/argus/weapons/primaryWeapons'
import './argusHud.css'

type MeterProps = {
  label: string
  count: number
  capacity: number
  remaining: number
  duration: number
  icon: string
}

const GUN_ICON = 'M2 12h9l3-3h13l2 3h8v2h8v3h-8v2H22l3 7h-7l-3-7h-3l-3 7H4l3-9H2zM16 5h9v3h-9zM32 20h3l4 6h-3z'
const ROCKET_ICON = 'M10 21l6-8 18-9 10-1-6 9-17 9-10 1 3-4zM15 12l-7-1 7-4 7 1zM23 22l-5 7-2-5zM9 21l-7 6 9-3z'

const Meter = ({ label, count, capacity, remaining, duration, icon }: MeterProps) => {
  const progress = 1 - remaining / duration

  return <div className="ammo-meter" aria-label={label}>
    <svg width="48" height="48" viewBox="0 0 54 54" aria-hidden="true">
      <circle cx="27" cy="27" r="23" stroke="#526063" fill="#0d171d" />
      <path d={icon} transform="translate(8 14) scale(.82)" fill="currentColor" />
      {remaining > 0 && <>
        <circle cx="27" cy="27" r="23" fill="none" stroke="currentColor" strokeWidth="3"
          pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress} transform="rotate(-90 27 27)" />
        <g key={count} style={{ transform: `rotate(${360 * progress}deg)` }}>
          <path d="M27 27V4" stroke="currentColor" strokeWidth="1.5" />
          <path d="M23 0l10 4-10 5z" fill="currentColor" />
        </g>
      </>}
    </svg>
    <div>
      <span>{count}</span> / {capacity}
      <small>{remaining > 0 ? `${remaining.toFixed(1)} с` : label}</small>
    </div>
  </div>
}

type ArgusHudProps = { ammo: ArgusAmmo, primary?: boolean, primaryName?: string, secondaryName?: string, secondaryDelay?: number, secondaryIcon?: string }

export const ArgusHud = ({ ammo: { subscribe, getSnapshot, weapon }, primary = true, primaryName, secondaryName = 'Ракеты', secondaryDelay = 0, secondaryIcon = ROCKET_ICON }: ArgusHudProps) => {
  const { name, magazine } = PRIMARY_WEAPONS[weapon]
  const { rounds, rockets, gunTime, rocketTime } = useSyncExternalStore(subscribe, getSnapshot)

  return <aside className="argus-hud" aria-label="Боезапас">
    {primary && <Meter label={primaryName ?? name} count={rounds} capacity={magazine} remaining={gunTime} duration={RELOAD_SECONDS} icon={GUN_ICON} />}
    <Meter label={secondaryName} count={rockets} capacity={ROCKETS} remaining={rocketTime} duration={rockets > 0 && secondaryDelay > 0 ? secondaryDelay : REFILL_SECONDS} icon={secondaryIcon} />
  </aside>
}
