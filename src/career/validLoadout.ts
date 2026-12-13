import { XP_PER_LEVEL } from './duelMission'
import { BASIC_LOADOUT, type Loadout, TALENTS } from './loadout'

import { ENERGY, MODULE_IDS } from './modules'
import { moduleEnergy } from './moduleEnergy'

export const validLoadout = (value: unknown, xp: number, cleared: boolean, blitzCleared = false): value is Loadout => {
  if (value && typeof value === 'object' && 'weapon' in value && 'talents' in value) {
    const { weapon, talents } = value
    const modules = 'modules' in value ? value.modules : []

    return weapon === BASIC_LOADOUT.weapon &&
      Array.isArray(modules) && (cleared || modules.length === 0) &&
      modules.every(id => MODULE_IDS.includes(id) && (id !== 'Capacitor' || blitzCleared)) && new Set(modules).size === modules.length &&
      moduleEnergy(modules) <= ENERGY &&
      Array.isArray(talents) && talents.length <= Math.floor(xp / XP_PER_LEVEL) &&
      talents.every(item => TALENTS.some(({ id }) => id === item)) && new Set(talents).size === talents.length
  }
  return false
}
