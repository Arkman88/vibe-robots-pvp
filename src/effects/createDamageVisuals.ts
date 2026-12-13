import { type Object3D, type Scene, Vector3 } from 'three'

import { createDestruction } from './createDestruction'
import { ENEMY_MAX_HP, MAX_HP } from '../combat/createDuel'
import { createImpactParticles } from './createImpactParticles'

const UP = new Vector3(0, 1, 0)

export const createDamageVisuals = (scene: Scene) => {
  const particles = createImpactParticles(scene, 144)
  const origin = new Vector3()
  const wrecks: { wreck: Object3D, motion: ReturnType<typeof createDestruction> }[] = []
  let elapsed = 0

  const emit = (model: Object3D, hp: number, height: number, maximum: number) => {
    if (hp < maximum / 2) {
      origin.set(-.4, height, -.32).applyQuaternion(model.quaternion).add(model.position)
      particles.smoke(origin, 1.6 - hp / maximum)
    }
  }

  const reset = () => {
    for (const { wreck, motion } of wrecks) {
      motion?.dispose()
      wreck.removeFromParent()
    }
    wrecks.length = 0
    elapsed = 0
    particles.clear()
  }

  return {
    reset,
    destroy(model: Object3D, wreck: Object3D) {
      wrecks.push({ wreck, motion: createDestruction(wreck) })
      wreck.position.copy(model.position)
      wreck.quaternion.copy(model.quaternion)
      model.visible = false
      scene.add(wreck)
      origin.copy(model.position)
      origin.y += .85
      particles.explode(origin, UP, true)
    },
    update(delta: number, player: Object3D, playerHp: number, height: number, enemies: readonly { model: Object3D, hp: number, height: number }[], maxHp = MAX_HP) {
      for (const { motion } of wrecks) {
        motion?.update(delta)
      }
      elapsed += delta
      if (elapsed >= .09) {
        elapsed %= .09
        emit(player, playerHp, playerHp === 0 ? .65 : height, maxHp)
        for (const { model, hp, height } of enemies) {
          emit(model, hp, hp === 0 ? .65 : height * .76, ENEMY_MAX_HP)
        }
      }
      particles.update(delta)
    },
    dispose() {
      reset()
      particles.dispose()
    }
  }
}
