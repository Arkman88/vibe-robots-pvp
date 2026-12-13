import { type Object3D, Vector3 } from 'three'

import { PATROL_SHOTS } from '../../robots/patrolShots'
import { type PatrolRole } from './canyonSquads'

export const createPatrolEmitter = (model: Object3D, role: PatrolRole) => {
  const mounts = PATROL_SHOTS[role].map(({ node, offset }) => {
    const bone = model.getObjectByName(node)

    if (bone) {
      return { bone, local: new Vector3(...offset) }
    }
    throw new Error('Missing ' + role + ' emitter ' + node)
  })
  let index = 0
  let fired = false

  return (point: Vector3, flash: boolean) => {
    const next = fired && flash === false ? (index + 1) % mounts.length : index
    const mount = mounts[next]

    index = next
    fired = flash

    if (mount) {
      mount.bone.localToWorld(point.copy(mount.local))
    }
  }
}
