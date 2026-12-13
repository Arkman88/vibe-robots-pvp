import { Box3, Matrix4, Ray, Vector3 } from 'three'

import { type Attack } from '../createDuel'
import { type BattleOptions } from './createCanyonBattle'
import { canyonDamage } from './canyonDamage'

export const SHIELD_ENERGY = 400

// Bounds of the deployed Barrier mesh in Guardian's local coordinates.
const FIELD = new Box3(new Vector3(-3.18, .04, 1.86), new Vector3(3.18, 3.74, 1.89))

export const createGuardianShield = (id: number, recordHit: BattleOptions['recordHit']) => {
  const local = new Ray()
  const world = new Matrix4()
  const inverse = new Matrix4()
  let energy = SHIELD_ENERGY
  let raised = false

  return {
    get energy() { return energy },
    get active() { return raised && energy > 0 },
    raise(position: Vector3, yaw: number) {
      raised = true
      world.makeRotationY(yaw).setPosition(position)
      inverse.copy(world).invert()
    },
    lower(restart = false) {
      raised = false
      if (restart) {
        energy = SHIELD_ENERGY
      }
    },
    intersect(ray: Ray, point: Vector3) {
      if (raised && energy > 0) {
        local.copy(ray).applyMatrix4(inverse)
        if (local.direction.z < 0 && local.intersectBox(FIELD, point)) {
          point.applyMatrix4(world)
          return true
        }
      }
      return false
    },
    absorb(attack: Attack, contact: Vector3) {
      if (raised && energy > 0) {
        const amount = Math.min(energy, canyonDamage(attack))

        energy -= amount
        recordHit?.(id, amount, contact, 0)
      }
    }
  }
}
