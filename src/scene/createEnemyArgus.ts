import {
  type AnimationClip, AnimationMixer, Box3, LoopOnce, Mesh,
  MeshStandardMaterial, type Object3D, SkinnedMesh, Vector3
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { createArgusManeuver } from './createArgusManeuver'
import { type createAshfallBounds } from './createAshfallBounds'
import { DRONE_ATTACKS } from './createDuel'
import { createHitReaction } from './createHitReaction'
import { createArgusRecoil } from './createArgusRecoil'
import { BODY_SIZE, createEnemyFire, type EnemyFireOptions } from './createEnemyFire'

const REACTION_SECONDS = .12
const WALK_METERS_PER_SECOND = 1.588
const STRAFE_RANGE_METERS = 8
const STRAFE_SECONDS = 1.5
const NO_NEIGHBORS: readonly Box3[] = []

export const SPAWNS = [
  { x: -1.35, z: 12 },
  { x: -19, z: 0 },
  { x: 19, z: 0 }
]

export type EnemyOptions = EnemyFireOptions & {
  model: Object3D
  animations: AnimationClip[]
  bounds: ReturnType<typeof createAshfallBounds>
}

export const createEnemyArgus = ({ id, scene, model, animations, bounds, duel, district, play, effectsVolume, audible }: EnemyOptions) => {
  const spawn = SPAWNS[id]
  const enemy = clone(model)
  const { position } = enemy
  const maneuver = createArgusManeuver(enemy)
  const mixer = new AnimationMixer(enemy)
  const hitReaction = createHitReaction(mixer, animations)
  const clips = new Map(animations.map(clip => [clip.name, mixer.clipAction(clip)]))
  const idle = clips.get('Idle')
  const walk = clips.get('Walk')
  const attack = clips.get('Attack')
  const materials = new Set<MeshStandardMaterial>()
  const recoil = attack && idle ? mixer.clipAction(createArgusRecoil(attack.getClip(), idle.getClip())) : undefined
  const sensor = enemy.getObjectByName('Sensor')
  const hitbox = new Box3()
  const center = new Vector3()
  const offset = new Vector3()
  const step = new Vector3()
  const toward = new Vector3()
  let reaction = 0
  let strafeDirection = id % 2 === 0 ? -1 : 1
  let strafeRemaining = STRAFE_SECONDS
  let current = idle
  const syncBox = () => {
    center.copy(position)
    center.y += BODY_SIZE.y / 2
    hitbox.setFromCenterAndSize(center, BODY_SIZE)
  }

  if (sensor === undefined || spawn === undefined) {
    throw new Error(`Missing spawn or Sensor bone for Argus ${id}`)
  }
  const fire = createEnemyFire({ id, scene, district, duel, play, effectsVolume, audible }, sensor)
  const { effects } = fire

  position.set(spawn.x, .012, spawn.z)
  enemy.rotation.set(0, Math.atan2(-spawn.x, -spawn.z), 0)
  enemy.traverse(part => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
      const material = part.material.clone()

      part.material = material
      part.castShadow = true
      if (material.emissiveIntensity > 0 && material.emissive.getHex() > 0) {
        material.emissive.set(0xff1808)
        material.color.set(0xff3425)
      } else {
        material.color.multiplyScalar(.68)
        material.color.g *= .38
        material.color.b *= .42
      }
      materials.add(material)
    }
  })
  scene.add(enemy)
  syncBox()
  idle?.play()
  recoil?.setLoop(LoopOnce, 1)

  return {
    incomingRocket(seconds: number) {
      if (seconds > REACTION_SECONDS && maneuver.dashTime === 0 && reaction === 0) {
        reaction = REACTION_SECONDS
      }
    },
    restore(x: number, z: number, yaw: number) {
      position.set(x, .012, z)
      enemy.rotation.y = yaw
      syncBox()
    },
    reactToHit() {
      if (hitReaction && hitReaction.isRunning() === false) {
        hitReaction.reset().play()
      }
    },
    id,
    hitbox,
    get hp() {
      return duel.enemyHp(id)
    },
    model: enemy,
    silence: effects.pauseAudio,
    destroy() {
      enemy.visible = false
      effects.clear()
      hitbox.makeEmpty()
    },
    separate(player: Vector3, displacement: Vector3, minimum: number) {
      const distance = offset.subVectors(player, position).setY(0).length()

      if (distance < minimum && distance > 0) {
        offset.multiplyScalar((minimum - distance) / distance)
        player.add(offset)
        displacement.add(offset)
      }
    },
    strike(player: Object3D, action: keyof typeof DRONE_ATTACKS) {
      const { range } = DRONE_ATTACKS[action]
      const distance = offset.subVectors(position, player.position).length()
      const facing = player.getWorldDirection(toward).dot(offset.normalize())

      duel.start()
      if (duel.active && distance <= range && (action !== 'Quick' || facing > .35) && bounds.clearPath(position, player.position)) {
        duel.hitEnemy(action, id)
        effects.contact(center, offset.negate())
      }
    },
    update(player: Vector3, delta: number, neighbors: readonly Box3[] = NO_NEIGHBORS) {
      const distance = offset.subVectors(player, position).setY(0).length()
      const visible = bounds.clearPath(position, player)
      const travel = WALK_METERS_PER_SECOND * delta
      const strafing = visible && distance > 0 && distance <= STRAFE_RANGE_METERS + 1e-9

      let motionDelta = delta

      maneuver.restore()
      if (reaction > 0) {
        reaction -= delta
        if (reaction <= 1e-9) {
          if (visible && distance > 0) {
            const left = position.x * offset.z - position.z * offset.x
            const side = left > 0 ? -1 : 1

            toward.set(offset.z, 0, -offset.x).multiplyScalar(side / distance)
            maneuver.slide(toward, 0)
            motionDelta = Math.max(0, -reaction)
          }
          reaction = 0
        }
      }
      if (visible === false && position.lengthSq() > 4) {
        offset.copy(position).negate().setY(0)
      }
      enemy.rotation.y = Math.atan2(offset.x, offset.z)
      const sliding = maneuver.sliding

      if (sliding) {
        step.set(0, 0, 0)
      } else if (strafing) {
        // Follow an arc so repeated sideways steps do not drift out of range.
        const angle = strafeDirection * travel / distance
        const inward = 1 - Math.cos(angle)
        const lateral = Math.sin(angle)

        step.set(offset.x * inward + offset.z * lateral, 0, offset.z * inward - offset.x * lateral)
      } else {
        step.copy(offset).normalize().multiplyScalar(travel)
      }
      maneuver.advance(motionDelta, step)
      if (step.lengthSq() > 0) {
        position.add(step)
        for (const other of neighbors) {
          if (other !== hitbox && other.isEmpty() === false) {
            const gap = other.getCenter(toward).sub(position).setY(0).length()

            if (gap > 0 && gap < 2) {
              toward.multiplyScalar((gap - 2) / gap)
              position.add(toward)
              step.add(toward)
            }
          }
        }
        const intendedDistance = step.lengthSq()

        bounds.constrain(position, step)
        if (strafing && sliding === false) {
          strafeRemaining -= delta
          if (strafeRemaining <= 1e-9 || step.lengthSq() < intendedDistance * .9) {
            strafeDirection *= -1
            strafeRemaining = STRAFE_SECONDS
          }
        } else {
          strafeRemaining = STRAFE_SECONDS
        }
        syncBox()
      }
      const next = sliding === false && step.lengthSq() > 0 ? walk : idle

      if (next && next !== current) {
        current?.fadeOut(.1)
        next.reset().fadeIn(.1).play()
        current = next
      }
      mixer.update(delta)
      if (maneuver.sliding) {
        maneuver.pose()
      }
      if (fire.update(player, distance, visible, delta)) {
        recoil?.reset().play()
      }
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(enemy)
      enemy.removeFromParent()
      enemy.traverse(part => {
        if (part instanceof SkinnedMesh) {
          part.skeleton.dispose()
        }
      })
      for (const material of materials) {
        material.dispose()
      }
      effects.dispose()
    }
  }
}
