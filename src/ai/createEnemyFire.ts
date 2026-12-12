import { type Object3D, type Scene, Vector3 } from 'three'

import { AI_PROFILES, DEFAULT_DIFFICULTY, type Difficulty } from './difficulty'
import { createArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { type Duel } from '../combat/createDuel'
import { createArgusBody } from '../robots/argus/createArgusBody'

const BURST_SECONDS = .5
const ENGAGE_METERS = 15

export type EnemyFireOptions = {
  difficulty?: Difficulty
  id: number
  scene: Scene
  district: Object3D
  duel: Duel
  play: (track: HTMLAudioElement) => void
  effectsVolume?: () => number
  audible: () => boolean
}

export const createEnemyFire = ({ difficulty = DEFAULT_DIFFICULTY, id, scene, district, duel, play, effectsVolume, audible }: EnemyFireOptions, sensor: Object3D) => {
  const { burstInterval, rocketInterval } = AI_PROFILES[difficulty]
  const ammo = createArgusAmmo()
  const { hitbox, center, sync } = createArgusBody()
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

      sync(player)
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
          rocketDelay = rocketInterval
        } else if (burstDelay <= 1e-9 && effects.burst()) {
          remaining = BURST_SECONDS
          burstDelay = burstInterval
          return true
        }
      }
      return false
    }
  }
}
