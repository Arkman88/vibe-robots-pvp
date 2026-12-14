import { IcosahedronGeometry, Mesh, MeshBasicMaterial, type Scene, Vector3 } from 'three'

import { type createHullAbility } from '../combat/pvp/createHullAbility'
import { createImpactParticles } from '../effects/createImpactParticles'
import { type TrainingRobot } from './createTrainingFighter'

export const createAbilityEffects = (
  scene: Scene, { style, scene: model, bounds }: TrainingRobot, ability: Pick<ReturnType<typeof createHullAbility>, 'guarding'>
) => {
  const dust = style === 'spectre' ? createImpactParticles(scene, 96) : undefined
  const shield = style === 'titan' ? new Mesh(new IcosahedronGeometry(1, 1),
    new MeshBasicMaterial({ color: 0xffb44a, wireframe: true, transparent: true, opacity: .34, depthWrite: false })) : undefined
  const point = new Vector3()
  let spacing = 0

  if (shield && bounds) {
    bounds.getCenter(shield.position)
    bounds.getSize(shield.scale).multiplyScalar(.72)
    shield.visible = false
    model.add(shield)
  }

  return {
    update(delta: number, step: Vector3, sliding: boolean) {
      if (shield) {
        shield.visible = ability.guarding
      }
      if (dust) {
        const distance = Math.hypot(step.x, step.z)

        if (sliding && distance > 0) {
          while (spacing < distance) {
            point.copy(model.position).addScaledVector(step, spacing / distance - 1)
            dust.scatter(point, 4, 0, 1.5)
            spacing += .3
          }
          spacing -= distance
        } else {
          spacing = 0
        }
        dust.update(delta)
      }
    },
    dispose() {
      dust?.dispose()
      if (shield) {
        shield.removeFromParent()
        shield.geometry.dispose()
        shield.material.dispose()
      }
    }
  }
}
