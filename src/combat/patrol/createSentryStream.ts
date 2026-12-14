import {
  AnimationMixer, BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, type PerspectiveCamera,
  type Scene, SkinnedMesh, Vector3
} from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { createImpactParticles } from '../../effects/createImpactParticles'
import { type createAshfallBounds } from '../../maps/ashfall/createAshfallBounds'
import { type Sentry } from './createCanyonBattle'
import { createGuardianField } from './createGuardianField'
import { SHIELD_ENERGY } from './createGuardianShield'
import { createPatrolEmitter } from './createPatrolEmitter'
import { hammerPhase } from './hammerPhase'
import { type PatrolRole } from './canyonSquads'

// Hammer's forefeet land on frame 28 of the 30 fps Stomp clip.
const STOMP_CONTACT_SECONDS = 28 / 30
const STOMP_RECOVERY_SECONDS = .18

type Options = {
  scene: Scene
  camera: PerspectiveCamera
  labels: HTMLElement
  bounds: ReturnType<typeof createAshfallBounds>
  groups: readonly { alert: boolean }[]
  targets: Sentry[]
}

export const createSentryStream = ({ scene, camera, labels, bounds, groups, targets }: Options) => {
  const loader = new GLTFLoader()
  const assets = new Map<PatrolRole, { asset?: GLTF, failed: boolean }>()
  const geometry = new BoxGeometry()
  const point = new Vector3()
  const end = new Vector3()
  const debris = createImpactParticles(scene, 80)
  const up = new Vector3(0, 1, 0)
  const release = ({ scene }: GLTF) => {
    scene.traverse(part => {
      if (part instanceof Mesh) {
        part.geometry.dispose()
        for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
          material.dispose()
        }
      }
      if (part instanceof SkinnedMesh) {
        part.skeleton.dispose()
      }
    })
  }
  const load = (role: PatrolRole) => {
    const slot: { asset?: GLTF, failed: boolean } = { failed: false }

    const request = (path: string, fallback?: string) => {
      void loader.loadAsync(path).then(asset => {
        if (assets.get(role) === slot) {
          slot.asset = asset
        } else {
          release(asset)
        }
      }).catch(() => {
        if (fallback && assets.get(role) === slot) {
          request(fallback)
        } else {
          slot.failed = true
        }
      })
    }

    assets.set(role, slot)
    request('/assets/' + role + '/lod1.glb', role === 'hammer' ? '/assets/hammer/hammer.glb' : undefined)
  }
  const attach = (unit: Sentry, { scene: root, animations }: GLTF) => {
    const model = clone(root)
    const updateField = unit.shield && createGuardianField(model, unit.shield)
    const emitter = createPatrolEmitter(model, unit.role)
    const mixer = new AnimationMixer(model)
    const clips = new Map(animations.map(clip => [clip.name, mixer.clipAction(clip)]))
    const beam = new Mesh(geometry, new MeshBasicMaterial())
    const tag = labels.ownerDocument.createElement('span')
    const armor = new Set<MeshStandardMaterial>()
    let previousMove = unit.hammer?.move
    let glow = 0
    let playing = clips.get('Idle')
    let last = ''
    let elapsed = 0

    if (unit.hammer) {
      model.traverse(part => {
        if (part instanceof Mesh && part.material instanceof MeshStandardMaterial &&
            part.material.emissive.getHex() === 0) {
          const material = part.material.clone()

          material.emissive.setHex(0xff1304)
          material.emissiveIntensity = 0
          part.material = material
          armor.add(material)
        }
      })
    }
    playing?.play()
    unit.ready = true
    beam.visible = false
    scene.add(model, beam)
    labels.append(tag)
    return {
      update(delta: number, player: Vector3) {
        const { position, charge, flash, repairTarget, aim, walkScale, yaw, hp, stats, shield, hammer } = unit
        const repairing = repairTarget >= 0
        const stomp = hammer?.stomping
        const recovering = hammer?.move === 'repeat' && hammer.windup - charge < STOMP_RECOVERY_SECONDS
        const dash = hammer?.move === 'dash'
        const action = !dash && (charge > 0 || flash > 0) ? stomp ? 'Stomp' : 'Attack'
          : walkScale > 0 ? 'Walk' : 'Idle'
        const next = clips.get(action)
        const distance = player.distanceToSquared(position)

        if (hammer) {
          glow += delta * 9
          for (const material of armor) {
            material.emissiveIntensity = hammerPhase(hp) === 3 ? .48 + .18 * Math.sin(glow) : 0
          }
          if (!recovering) {
            if (next && stomp && charge > 0 && (previousMove !== hammer.move || playing !== next)) {
              const delay = hammer.move === 'repeat' ? STOMP_RECOVERY_SECONDS : 0

              next.reset()
              next.timeScale = STOMP_CONTACT_SECONDS / (hammer.windup - delay)
            }
            previousMove = hammer.move
          }
        }
        if (next && playing !== next) {
          playing?.fadeOut(.12)
          next.reset().fadeIn(.12).play()
          playing = next
        }
        if (next && action === 'Walk') {
          next.timeScale = walkScale
        }
        model.position.copy(position)
        model.rotation.y = yaw
        model.visible = hp > 0 && distance <= 48 ** 2
        if (model.visible) {
          elapsed += delta
          if (shield || distance < 24 ** 2 || elapsed >= .1) {
            mixer.update(elapsed)
            elapsed = 0
            updateField?.()
          }
        }
        beam.visible = model.visible && !stomp && (charge > 0 || flash > 0)
        if (beam.visible) {
          const width = dash ? .22 : charge > 0 ? .032 : .14

          if (dash) {
            point.copy(position)
            point.y += unit.size.y * .62
          } else {
            emitter(point, flash > 0)
          }
          end.copy(aim)
          end.y += 1.45
          beam.position.lerpVectors(point, end, .5)
          beam.scale.set(width, width, point.distanceTo(end))
          beam.lookAt(end)
          beam.material.color.setHex(dash ? 0xffb720 : repairing ? 0x4affbe : charge > 0 ? 0xff6338 : 0xffdb86)
        }
        point.copy(position)
        point.y += unit.size.y + .4
        point.project(camera)
        tag.hidden = !model.visible || Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1 ||
          !bounds.clearPath(player, position)
        if (!tag.hidden) {
          const warning = charge > 0 ? repairing ? 'Ремонт' : hammer?.warning ?? 'Уходи!' : ''
          const energy = shield?.active ? ' · Щит ' + shield.energy + '/' + SHIELD_ENERGY : ''
          const text = unit.deployed
            ? stats.name + ' ' + hp + energy + ' ' + warning
            : stats.name + ' · Защищён до захвата всех точек'

          tag.style.left = (point.x + 1) * 50 + '%'
          tag.style.top = (1 - point.y) * 50 + '%'
          if (last !== text) {
            if (shield) {
              tag.classList.toggle('shield-active', shield.active)
              tag.style.setProperty('--energy', shield.energy / SHIELD_ENERGY * 100 + '%')
            }
            tag.textContent = text
            tag.style.setProperty('--hp', hp / stats.hp * 100 + '%')
            last = text
          }
        }
      },
      dispose() {
        unit.shield?.lower()
        unit.ready = false
        unit.hitbox.makeEmpty()
        tag.remove()
        mixer.stopAllAction()
        mixer.uncacheRoot(model)
        model.removeFromParent()
        model.traverse(part => {
          if (part instanceof SkinnedMesh) {
            part.skeleton.dispose()
          }
        })
        for (const material of armor) {
          material.dispose()
        }
        beam.removeFromParent()
        beam.material.dispose()
      }
    }
  }
  const live = new Map<Sentry, ReturnType<typeof attach>>()
  const needed = new Set<PatrolRole>()

  return {
    update(player: Vector3, delta: number) {
      let error = ''

      debris.update(delta)
      camera.updateMatrixWorld()
      needed.clear()
      for (const unit of targets) {
        const { role, home, hp } = unit
        const instance = live.get(unit)
        const near = Math.abs(home.z - player.z) < (instance ? 61 : 52)

        if (hp > 0 && (near || groups[unit.group]?.alert)) {
          const slot = assets.get(role)

          needed.add(role)
          if (instance) {
            instance.update(delta, player)
          } else if (slot?.asset) {
            const actor = attach(unit, slot.asset)

            live.set(unit, actor)
            actor.update(0, player)
          } else if (slot?.failed) {
            error = 'Не удалось загрузить модель · ' + unit.stats.name
          } else if (!slot) {
            load(role)
          }
        } else if (instance) {
          if (hp === 0) {
            point.copy(unit.position)
            point.y += 1
            debris.explode(point, up, true)
          }
          instance.dispose()
          live.delete(unit)
          unit.hammer?.reset()
          unit.position.copy(home)
          unit.charge = 0
          unit.replan = 0
        }
      }
      for (const [role, slot] of assets) {
        if (!needed.has(role)) {
          if (slot.asset) {
            release(slot.asset)
          }
          assets.delete(role)
        }
      }
      return error
    },
    dispose() {
      for (const actor of live.values()) {
        actor.dispose()
      }
      for (const { asset } of assets.values()) {
        if (asset) {
          release(asset)
        }
      }
      assets.clear()
      live.clear()
      debris.dispose()
      geometry.dispose()
    }
  }
}
