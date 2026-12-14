import { Vector3 } from 'three'

const WALK_MPS = 3.5
const ACCELERATION_SECONDS = .35
const BRAKING_SECONDS = .25

export const createArgusMovement = (walkMps = WALK_MPS) => {
  const velocity = new Vector3()
  const change = new Vector3()
  const requested = new Vector3()
  let peakSpeed = 0

  return {
    reset() {
      velocity.setScalar(0)
      peakSpeed = 0
    },
    advance(direction: Vector3, delta: number, displacement: Vector3, walkFactor = 1) {
      const speed = velocity.length()
      const target = direction.lengthSq() > 0 ? walkMps * walkFactor : 0
      const braking = target < speed
      const rate = braking ? Math.max(speed, peakSpeed) / BRAKING_SECONDS : target / ACCELERATION_SECONDS
      const difference = change.copy(direction).multiplyScalar(target).sub(velocity).length()
      const ramp = rate > 0 ? difference / rate : 0
      const elapsed = Math.min(delta, ramp)

      // Integrate the ramp and any remaining time at constant speed separately.
      displacement.copy(velocity).multiplyScalar(delta)
      if (ramp > 0) {
        change.multiplyScalar(elapsed / ramp)
        displacement.addScaledVector(change, delta - elapsed / 2)
        if (elapsed === ramp) {
          velocity.copy(direction).multiplyScalar(target)
        } else {
          velocity.add(change)
        }
      }
      if (braking === false || elapsed === ramp) {
        peakSpeed = velocity.length()
      }
      requested.copy(displacement)
    },
    resolve({ x, z }: Vector3) {
      if (x === 0 && requested.x !== 0) {
        velocity.x = 0
      }
      if (z === 0 && requested.z !== 0) {
        velocity.z = 0
      }
    }
  }
}
