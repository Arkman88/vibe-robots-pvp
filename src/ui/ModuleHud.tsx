import { useSyncExternalStore } from 'react'

import { MODULES } from '../career/modules'
import { type CombatModules } from '../combat/createCombatModules'
import './moduleHud.css'

type ModuleHudProps = { modules: CombatModules, touch: boolean, activate: () => void }

export const ModuleHud = ({ modules: { subscribe, getSnapshot }, touch, activate }: ModuleHudProps) => {
  const { equipped, remaining, activeSeconds, barrier } = useSyncExternalStore(subscribe, getSnapshot)

  if (equipped) {
    const { name } = MODULES[equipped]
    const timer = remaining > 0 ? remaining.toFixed(1) + ' с' : 'Готов'
    const status = barrier > 0 ? 'Щит ' + barrier + ' · ' + activeSeconds.toFixed(1) + ' с' : timer

    if (touch && equipped === 'Dome') {
      return <button className="module-hud module-action" aria-label="Купол" disabled={remaining > 0}
        onPointerDown={event => {
          event.preventDefault()
          activate()
        }}>
        {name}<br />{status}
      </button>
    }
    return <div className="module-hud">{equipped === 'Dome' ? 'E' : 'АВТО'} · {name}　{status}</div>
  }
  return null
}
