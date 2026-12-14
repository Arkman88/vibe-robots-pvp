import { useSyncExternalStore } from 'react'

import { MODULES } from '../combat/pvp/balance'
import { type TrainingHud } from '../modelViewer/createTrainingFire'
import { previewModules } from '../modelViewer/previewModules'
import { MAGAZINE, RELOAD_SECONDS } from '../robots/argus/weapons/createArgusAmmo'
import './pvpWeapons.css'

const ICONS = {
  Bullet: 'M3 9h18v4H3z M5 13v6h3l2-6 M10 9V6h6v3 M12 13l2 5h3l-2-5',
  Vulcan: 'M2 7h14v10H2z M16 8h6m-6 4h6m-6 4h6M6 7v10m6-10v10',
  Prism: 'M3 18 10 5l7 13H3Z M1 12h9l12-7M10 12h12M10 12l12 7',
  Needle: 'M3 17 16 4l5-1-1 5L7 21z M6 14l4 4M2 22l3-3',
  Bastion: 'M12 2 3 6v6q1 7 9 10 8-3 9-10V6Z M12 6v11',
  Regenerator: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  Boost: 'M3 5l7 7-7 7m10-14 7 7-7 7',
  Empty: 'M6 12h12'
}

type Props = { primaryName: string, hud: TrainingHud, select: (slot: number) => void }

export const PvpWeapons = ({ primaryName, hud: { slots, selected, hp, maxHp, repairSeconds, boostSeconds, boosting, ammo }, select }: Props) => {
  const { rounds, gunTime } = useSyncExternalStore(ammo.subscribe, ammo.getSnapshot)
  const primary = { rounds, capacity: MAGAZINE, remaining: gunTime, cooldown: RELOAD_SECONDS, charge: 0 }

  return <div className="pvp-weapons" role="group" aria-label="Вооружение">
    {[1, 2, 3, 4].map(number => {
      const item = slots[number - 2]
      const id = number === 1 ? 'Bullet' : item?.id ?? 'Empty'
      const name = number === 1 ? primaryName : previewModules.find(([key]) => key === id)?.[1] ?? 'Пусто'
      const meter = number === 1 ? primary : item?.ammo
      const boost = id === 'Boost'
      const seconds = meter?.remaining ?? (boost ? boostSeconds : 0)
      const duration = meter?.cooldown ?? (boosting ? MODULES.Boost.duration : MODULES.Boost.cooldown)
      const progress = seconds > 0 ? seconds / duration : meter?.charge ?? 0
      let label = '—'

      if (meter) {
        label = seconds > 0 ? seconds.toFixed(1) + ' с' : meter.charge > 0 ?
          Math.round(meter.charge * 100) + '%' : meter.rounds + '/' + meter.capacity
      } else if (boost) {
        label = boosting ? '+' + MODULES.Boost.bonus * 100 + '% ' + seconds + 'с' : seconds > 0 ? seconds + ' с' : 'Пуск'
      } else if (id === 'Bastion') {
        label = '−' + MODULES.Bastion.reduction * 100 + '% урона'
      } else if (id === 'Regenerator' && hp > 0) {
        label = hp === maxHp ? 'HP макс.' : repairSeconds > 0 ? 'Через ' + repairSeconds + ' с' :
          '+' + MODULES.Regenerator.hpPerSecond + ' HP/с'
      }

      return <button key={number} disabled={!meter && !boost} aria-pressed={meter ? number === selected : undefined}
        className={boost && boosting ? 'boosting' : id === 'Bastion' || id === 'Regenerator' ? 'passive' : ''}
        onPointerDown={({ button }) => {
          if (button === 0) {
            select(number)
          }
        }}
        onClick={({ detail }) => {
          if (detail === 0) {
            select(number)
          }
        }}
        aria-label={number + ' · ' + name + ' · ' + label}>
        <b>{number}</b>
        <svg viewBox="-4 -4 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d={ICONS[id]} strokeLinejoin="round" />
          {progress > 0 && <circle cx="12" cy="12" r="15" transform="rotate(-90 12 12)" pathLength="1"
            strokeDasharray="1" strokeDashoffset={1 - progress} />}
        </svg>
        <span>{name}</span>
        <small>{label}</small>
      </button>
    })}
  </div>
}
