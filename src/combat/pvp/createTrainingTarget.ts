import { PRIMARY_WEAPONS } from '../../robots/argus/weapons/primaryWeapons'
import { MODULES } from './balance'
import { type getPvpStats } from './getPvpStats'

export const createTrainingTarget = (stats: ReturnType<typeof getPvpStats>) => {
  const { hp } = stats
  const maxArmor = Math.round(hp * .2)
  const maxHull = hp - maxArmor
  const { delay, hpPerSecond } = MODULES.Regenerator
  let remaining: number = hp
  let quiet = 0

  return {
    maxHull, maxArmor,
    get hull() {
      return Math.min(maxHull, this.health)
    },
    get armor() {
      return Math.max(0, this.health - maxHull)
    },
    get health() {
      return Math.max(0, Math.ceil(remaining - 1e-8))
    },
    get repairSeconds() {
      return remaining > 0 && remaining < hp ? Math.max(0, Math.ceil(delay - quiet - 1e-8)) : 0
    },
    heal(delta: number) {
      quiet += delta
      if (remaining > 0 && quiet > delay) {
        remaining = Math.min(hp, remaining + Math.min(delta, quiet - delay) * hpPerSecond)
      }
    },
    hit(damage: number = PRIMARY_WEAPONS.Bullet.damage, factor = 1, penetration = 0) {
      if (remaining > 0) {
        quiet = 0
        remaining -= damage * factor * (1 - stats.reduction * (1 - penetration))
        if (remaining < 1e-8) {
          remaining = 0
          return true
        }
      }
      return false
    }
  }
}
