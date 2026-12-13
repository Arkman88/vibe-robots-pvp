import { MathUtils, type Object3D, Quaternion, Vector3 } from 'three'

export const createTurretAim = (model: Object3D) => {
  const chest = model.getObjectByName('Chest')
  const facing = model.quaternion.clone()
  const twist = new Quaternion()
  const animated = new Quaternion()
  const local = new Vector3()
  let applied = false

  if (chest) {
    return {
      restore() {
        if (applied) {
          chest.quaternion.copy(animated)
          applied = false
        }
      },
      turnChest(target: Quaternion, maxAngle: number) {
        const angle = facing.angleTo(target)
        const { y, w } = twist.copy(model.quaternion).invert().multiply(facing.rotateTowards(target, maxAngle))

        animated.copy(chest.quaternion)
        // Scout and Assault use local Z as the vertical axis.
        chest.quaternion.set(0, 0, y, w).multiply(animated)
        applied = true
        return maxAngle > 0 ? Math.min(1, angle / maxAngle) : 0
      },
      track(point: Vector3) {
        const { x, y, z } = chest.worldToLocal(local.copy(point))

        chest.rotateX(-MathUtils.clamp(Math.atan2(z, Math.hypot(x, y)), -.8, .8))
      }
    }
  }
  throw new Error('Missing turret joint')
}
