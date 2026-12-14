import { useSyncExternalStore } from 'react'

import { type TrainingHud } from '../modelViewer/createTrainingFire'
import { REFILL_SECONDS, RELOAD_SECONDS } from '../robots/argus/weapons/createArgusAmmo'

type Props = { hud: Pick<TrainingHud, 'ammo'> & Partial<Pick<TrainingHud, 'slots' | 'selected'>>, secondaryDelay?: number }

export const PvpTouchAmmo = ({ hud: { ammo, slots, selected = 1 }, secondaryDelay }: Props) => {
  const { rounds, rockets, gunTime, rocketTime } = useSyncExternalStore(ammo.subscribe, ammo.getSnapshot)
  const weapon = slots?.[selected - 2]?.ammo
  const secondary = secondaryDelay !== undefined
  const count = secondary ? rockets : weapon?.rounds ?? rounds
  const remaining = secondary ? rocketTime : weapon?.remaining ?? gunTime
  const duration = secondary ? (rockets > 0 && secondaryDelay > 0 ? secondaryDelay : REFILL_SECONDS) :
    weapon?.cooldown ?? RELOAD_SECONDS
  const progress = remaining > 0 ? 1 - remaining / duration : secondary ? 0 : weapon?.charge ?? 0

  return <span className="touch-ammo" aria-hidden="true">
    {(remaining > 0 || progress > 0) && <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="24" cy="24" r="22" opacity=".25" />
      <circle cx="24" cy="24" r="22" transform="rotate(-90 24 24)" pathLength="1"
        strokeDasharray="1" strokeDashoffset={1 - Math.max(0, progress)} />
      {remaining > 0 && <path d="M30 14a7 7 0 1 0 1 6M30 9v6h-6" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>}
    <strong>{count}</strong>
  </span>
}
