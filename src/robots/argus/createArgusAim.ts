import { Euler, MathUtils, type Object3D, Quaternion, Vector3 } from 'three'

import { ARGUS_MUZZLE } from './weapons/primaryWeapons'

// Local offset of the held model's forward axis from the Arms pivot, in metres.
const [AXIS_X, AXIS_Y] = ARGUS_MUZZLE
const YAW_LIMIT = MathUtils.degToRad(55)
const PITCH_LIMIT = MathUtils.degToRad(75)

export const createArgusAim = (model: Object3D) => {
  const arms = model.getObjectByName('Arms')
  const chest = arms?.parent

  if (arms && chest) {
    const local = new Vector3()
    const angles = new Euler(0, 0, 0, 'YXZ')
    const offset = new Quaternion()
    const animatedArms = arms.quaternion.clone()
    const animatedChest = chest.quaternion.clone()
    const facing = model.quaternion.clone()
    const twist = new Quaternion()
    const previousTwist = new Quaternion()
    let applied = false

    return {
      restore() {
        if (applied) {
          chest.quaternion.copy(animatedChest)
          arms.quaternion.copy(animatedArms)
          applied = false
        }
      },
      turnChest(target: Quaternion, maxAngle: number) {
        previousTwist.copy(twist)
        facing.rotateTowards(target, maxAngle)
        twist.copy(model.quaternion).invert().multiply(facing)
        animatedChest.copy(chest.quaternion)
        animatedArms.copy(arms.quaternion)
        applied = true
        chest.quaternion.premultiply(twist)
        return maxAngle > 0 ? previousTwist.angleTo(twist) / maxAngle : 0
      },
      track(point: Vector3) {
        const { x, y, z } = chest.worldToLocal(local.copy(point)).sub(arms.position)
        const horizontal = Math.max(Math.hypot(x, z), Math.abs(AXIS_X))
        const yaw = Math.atan2(x, z) - Math.asin(AXIS_X / horizontal)
        const depth = Math.sqrt(Math.max(0, horizontal * horizontal - AXIS_X * AXIS_X))
        const range = Math.max(Math.hypot(y, depth), Math.abs(AXIS_Y))
        const pitch = Math.atan2(y, depth) - Math.asin(AXIS_Y / range)

        angles.y = MathUtils.clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -YAW_LIMIT, YAW_LIMIT)
        angles.x = MathUtils.clamp(-pitch, -PITCH_LIMIT, PITCH_LIMIT)
        arms.quaternion.premultiply(offset.setFromEuler(angles))
      }
    }
  }
  throw new Error('Argus requires an Arms bone with a parent')
}
