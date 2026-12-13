import { MAX_HP } from '../combat/createDuel'
import { DASH_SECONDS } from '../robots/argus/createArgusManeuver'
import { type Loadout } from './loadout'

export const argusStats = ({ talents, weapon, modules = [] }: Loadout) => ({
  weapon,
  modules,
  maxHp: talents.includes('health') ? Math.round(MAX_HP * 1.1) : MAX_HP,
  dashSeconds: DASH_SECONDS * (talents.includes('dash') ? .9 : 1),
  moduleCooldownFactor: talents.includes('timer') ? .9 : 1
})
