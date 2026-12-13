import { MODULES } from '../../career/modules'
import { PRIMARY_WEAPONS } from '../../robots/argus/weapons/primaryWeapons'
import { type Attack } from '../createDuel'

export const canyonDamage = (attack: Attack) => attack === 'Rocket' ? 48 : attack === 'Satellite' ? MODULES.Satellite.damage :
  attack === 'Pulse' ? PRIMARY_WEAPONS.Pulse.damage : 10
