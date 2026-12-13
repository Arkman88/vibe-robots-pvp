import { Matrix4, type Object3D } from 'three'

import { type createGuardianShield } from './createGuardianShield'

export const createGuardianField = (model: Object3D, shield: ReturnType<typeof createGuardianShield>) => {
  const barrier = model.getObjectByName('Barrier')
  const deployed = new Matrix4()

  if (barrier?.parent) {
    const { parent } = barrier

    // Keep the bind-pose field aligned with the collision plane while the chest animates.
    barrier.updateWorldMatrix(true, false)
    deployed.copy(model.matrixWorld).invert().multiply(barrier.matrixWorld)
    return () => {
      if (shield.active) {
        parent.updateWorldMatrix(true, false)
        barrier.matrix.copy(parent.matrixWorld).invert().multiply(model.matrixWorld).multiply(deployed)
        barrier.matrix.decompose(barrier.position, barrier.quaternion, barrier.scale)
      } else {
        barrier.scale.setScalar(0)
      }
    }
  }
  throw new Error('Missing Guardian Barrier')
}
