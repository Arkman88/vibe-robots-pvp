import { type Object3D, Vector3 } from 'three'

import { createArgusRocket } from '../robots/argus/weapons/createArgusRocket'

const FLIGHT_SECONDS = .32
const RELOAD_SECONDS = 1.2

export const createPreviewSalvo = (scene: Object3D, rounds: Object3D[]) => {
  const rocket = createArgusRocket()
  const axis = new Vector3(0, 0, 1)
  const direction = new Vector3()
  const start = new Vector3()
  let fired = 0
  let age = Infinity

  const reset = () => {
    for (const round of rounds) {
      round.scale.setScalar(1)
    }
    fired = 0
    age = Infinity
    rocket.visible = false
  }

  rocket.visible = false
  rocket.scale.setScalar(.66)

  return {
    rocket,
    reset,
    get ready() {
      return fired < rounds.length
    },
    update(delta: number, launch: boolean, flash: Object3D) {
      const round = rounds[fired]

      if (round && launch) {
        round.getWorldPosition(start)
        scene.worldToLocal(start)
        round.localToWorld(direction.set(0, -1, 0))
        scene.worldToLocal(direction)
        direction.sub(start).normalize()
        rocket.quaternion.setFromUnitVectors(axis, direction)
        flash.quaternion.copy(rocket.quaternion)
        fired++
        age = 0
      }
      // The GLB mixer writes the rest scale on every frame.
      for (let index = 0; index < fired; index++) {
        rounds[index]?.scale.setScalar(0)
      }
      flash.visible = age < .075
      rocket.visible = age < FLIGHT_SECONDS
      if (rocket.visible) {
        const source = rounds[fired - 1]

        if (source && flash.visible) {
          source.getWorldPosition(flash.position)
          scene.worldToLocal(flash.position)
        }
        rocket.position.copy(start).addScaledVector(direction, .38 + age * 18)
      }
      age += delta
      if (fired === rounds.length && age >= RELOAD_SECONDS) {
        reset()
      }
    },
    dispose() {
      reset()
      rocket.removeFromParent()
      rocket.geometry.dispose()
      rocket.material.dispose()
    }
  }
}
