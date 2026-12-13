import {
  Color, ConeGeometry, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial,
  type Object3D, type Scene, Vector3
} from 'three'

import { type createArgusManeuver, SLIDE_PEAK_MPS } from './createArgusManeuver'
import { createImpactParticles } from '../../effects/createImpactParticles'

const TRAIL_SPACING = .35
const SHAKE_SECONDS = .32

export const createArgusMotionEffects = (scene: Scene, model: Object3D) => {
  const chest = model.getObjectByName('Chest')
  const left = model.getObjectByName('FootL') ?? model.getObjectByName('Ankle_L')
  const right = model.getObjectByName('FootR') ?? model.getObjectByName('Ankle_R')

  if (chest && left && right) {
    const particles = createImpactParticles(scene, 160)
    const geometry = new ConeGeometry(.16, 1, 8, 3).translate(0, .5, 0)
    const material = new MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    const colors = []
    const core = new Color(0xf4ffcf)
    const flame = new Color(0x6eff18)
    const tint = new Color()
    const vertices = geometry.getAttribute('position')
    const jets = [new Mesh(geometry, material), new Mesh(geometry, material)]
    const point = new Vector3()
    const trail = new Vector3()
    let spacing = 0
    let shake = 0
    let bob = 0
    let offset = 0
    let clock = 0

    for (let i = 0; i < vertices.count; i++) {
      tint.copy(core).lerp(flame, Math.min(1, vertices.getY(i) * 1.6))
      colors.push(tint.r, tint.g, tint.b)
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    for (const [index, jet] of jets.entries()) {
      jet.position.set(index === 0 ? -.42 : .42, .35, -.49)
      jet.visible = false
      chest.add(jet)
    }

    return {
      get cameraOffset() {
        return offset
      },
      update(delta: number, displacement: Vector3, { jumpThrust, landed }: ReturnType<typeof createArgusManeuver>,
        sliding: boolean, walking: boolean, phase: number, stepped: boolean) {
        const distance = Math.hypot(displacement.x, displacement.z)
        const thrust = sliding && delta > 0 ? Math.min(1, distance / (delta * SLIDE_PEAK_MPS)) : jumpThrust
        const ground = model.position.y + .04
        const target = walking ? -.032 * Math.cos(phase * 4 * Math.PI) : 0

        clock += delta
        for (const jet of jets) {
          jet.visible = thrust > 0
          if (jet.visible) {
            const length = thrust * (1.42 + .14 * Math.sin(clock * 94))

            jet.rotation.x = sliding ? -1.86 : -2.98
            jet.scale.set(Math.sqrt(thrust), length, Math.sqrt(thrust))
          }
        }
        if (stepped) {
          const foot = phase < .5 ? left : right

          foot.getWorldPosition(point)
          point.y = ground
          particles.scatter(point, 5, 0, 1.1)
        }
        if (sliding && distance > 0) {
          while (spacing < distance) {
            trail.copy(model.position).addScaledVector(displacement, spacing / distance - 1)
            trail.y = ground
            particles.scatter(trail, 5, 0, 2.4)
            spacing += TRAIL_SPACING
          }
          spacing -= distance
        } else {
          spacing = 0
        }
        if (landed) {
          point.copy(model.position).setY(ground)
          particles.scatter(point, 36, 18, 4.2)
          shake = SHAKE_SECONDS
        }
        shake = Math.max(0, shake - delta)
        bob = MathUtils.damp(bob, target, 24, delta)
        offset = bob - .14 * (shake / SHAKE_SECONDS) ** 2 * Math.sin((SHAKE_SECONDS - shake) * 48)
        particles.update(delta)
      },
      clear() {
        particles.clear()
        offset = 0
      },
      dispose() {
        for (const jet of jets) {
          jet.removeFromParent()
        }
        geometry.dispose()
        material.dispose()
        particles.dispose()
      }
    }
  }
  throw new Error('Argus motion requires chest and foot bones')
}
