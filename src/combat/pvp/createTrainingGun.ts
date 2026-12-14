import { createArgusAmmo } from '../../robots/argus/weapons/createArgusAmmo'
import { PRIMARY_WEAPONS } from '../../robots/argus/weapons/primaryWeapons'
import { type createBattleKit } from './createBattleKit'

export const createTrainingGun = (interval?: number) => {
  const ammo = createArgusAmmo()
  let cooldown = 0
  let held = false
  let pending = false

  return {
    ammo,
    takeTrigger() {
      const requested = held || pending

      pending = false
      return requested
    },
    press() {
      held = true
      pending = true
    },
    release() {
      held = false
    },
    cancel() {
      held = false
      pending = false
    },
    update(delta: number, kit?: ReturnType<typeof createBattleKit>) {
      const requested = held || pending
      const moduleShot = kit?.updateWeapons(delta, requested) ?? false

      ammo.update(delta)
      if (cooldown > 0) {
        cooldown -= delta
      }
      if (kit?.weapon) {
        pending = false
        cooldown = Math.max(0, cooldown)
        return moduleShot
      }
      if (cooldown <= 1e-9) {
        pending = false
        if (requested && ammo.fire()) {
          cooldown += kit ? 1 / kit.primary.rate : interval ?? PRIMARY_WEAPONS.Bullet.interval
          return true
        }
        cooldown = 0
      }
      return false
    }
  }
}
