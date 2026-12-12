import { Box3, type Object3D, type Scene, Vector3 } from 'three'

import { createArgusAmmo } from './createArgusAmmo'
import { createArgusEffects } from './createArgusEffects'
import { type Duel } from './createDuel'

export const BODY_SIZE = new Vector3(1.85, 3.2, 1.5)
const BURST_SECONDS = .5
const BURST_INTERVAL_SECONDS = 1.6
const ROCKET_INTERVAL_SECONDS = 3
const ENGAGE_METERS = 15

export type EnemyFireOptions = {
  id: number
  scene: Scene
  district: Object3D
  duel: Duel
  play: (track: HTMLAudioElement) => void
  effectsVolume?: () => number
  audible: () => boolean
}

export const createEnemyFire = ({ id, scene, district, duel, play, effectsVolume, audible }: EnemyFireOptions, sensor: Object3D) => {
  const ammo = createArgusAmmo()
  const hitbox = new Box3()
  const center = new Vector3()
  const aim = new Vector3()
  const effects = createArgusEffects({
    scene, district, duel, play, effectsVolume, audible, sensor, ammo, targets: [{ id, hitbox }], aim,
    damage: duel.hitPlayer, listener: center
  })
  let burstDelay = 1.5 + id
  let rocketDelay = 2.4 + id
  let remaining = 0

  return {
    effects,
    update(player: Vector3, distance: number, visible: boolean, delta: number) {
      const engaged = visible && distance <= ENGAGE_METERS
      let state: ReturnType<typeof ammo.getSnapshot>

      center.copy(player)
      center.y += BODY_SIZE.y / 2
      hitbox.setFromCenterAndSize(center, BODY_SIZE)
      burstDelay -= delta
      rocketDelay -= delta
      remaining -= delta
      if (effects.firing && (remaining <= 1e-9 || engaged === false)) {
        effects.endBurst()
      }
      effects.update(delta)
      state = ammo.getSnapshot()

      if (duel.active && state.rounds === 0 && state.gunTime === 0) {
        effects.reload()
      }
      if (duel.active && engaged && effects.firing === false) {
        // Hold the aim point through each burst so the player can dodge.
        aim.copy(center)
        if (rocketDelay <= 1e-9 && state.rockets > 0) {
          effects.launch()
          rocketDelay = ROCKET_INTERVAL_SECONDS
        } else if (burstDelay <= 1e-9 && effects.burst()) {
          remaining = BURST_SECONDS
          burstDelay = BURST_INTERVAL_SECONDS
          return true
        }
      }
      return false
    }
  }
}
