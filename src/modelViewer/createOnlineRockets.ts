import { IcosahedronGeometry, Mesh, MeshBasicMaterial, type Scene, Vector3 } from 'three'
import { type Frame } from '../network/rooms'
import { TRAIL_SPACING } from '../robots/argus/weapons/primaryWeapons'
import { createArgusRocket } from '../robots/argus/weapons/createArgusRocket'
import { createImpactParticles } from '../effects/createImpactParticles'
import { type createTrainingAudio } from './createTrainingAudio'

export const createOnlineRockets = (
  scene: Scene, audio?: ReturnType<typeof createTrainingAudio>, muzzle?: (owner: string) => Vector3 | undefined
) => {
  const core = new IcosahedronGeometry(1, 1)
  const templates = {
    argus: createArgusRocket(),
    spectre: new Mesh(core, new MeshBasicMaterial({ color: 0x50faff, toneMapped: false })),
    titan: new Mesh(core, new MeshBasicMaterial({ color: 0xff7421, toneMapped: false }))
  }
  const active = new Map<number, { model: Mesh, spacing: number }>()
  const point = new Vector3()
  const trail = new Vector3()
  const axis = new Vector3()
  const particles = createImpactParticles(scene)

  templates.spectre.scale.set(.11, .11, .85)
  templates.titan.scale.setScalar(.42)
  return {
    update(delta: number, rockets: Frame['rockets'], listener: Vector3) {
      const amount = 1 - Math.exp(-delta * 36)

      particles.update(delta)
      for (const [id, { model }] of active) {
        if (rockets.every(shot => shot.id !== id)) {
          active.delete(id)
          model.removeFromParent()
          particles.explode(model.position, model.up, model.material === templates.titan.material)
          if (listener.distanceToSquared(model.position) < 625) {
            audio?.playEffect('impact')
          }
        }
      }
      for (const { id, owner, style, position, direction } of rockets) {
        let shot = active.get(id)

        if (shot === undefined) {
          const model = templates[style].clone()
          const source = style === 'argus' ? undefined : muzzle?.(owner)

          shot = { model, spacing: 0 }
          active.set(id, shot)
          scene.add(model)
          model.position.fromArray(position)
          point.fromArray(direction).add(model.position)
          if (source && source.distanceToSquared(model.position) < 16) {
            model.position.copy(source)
          }
          model.lookAt(point)
          if (listener.distanceToSquared(model.position) < 625) {
            audio?.playEffect(style === 'spectre' ? 'pulse' : style === 'titan' ? 'plasma' : 'launch')
          }
        }
        const distance = point.fromArray(position).distanceTo(shot.model.position) * amount

        if (style === 'argus') {
          axis.fromArray(direction)
          while (shot.spacing < distance) {
            trail.copy(shot.model.position).addScaledVector(axis, shot.spacing - .65)
            particles.trail(trail)
            shot.spacing += TRAIL_SPACING
          }
          shot.spacing -= distance
        }
        shot.model.position.lerp(point, amount)
      }
    },
    dispose() {
      for (const { model } of active.values()) {
        model.removeFromParent()
      }
      particles.dispose()
      core.dispose()
      templates.argus.geometry.dispose()
      for (const { material } of Object.values(templates)) {
        material.dispose()
      }
    }
  }
}
