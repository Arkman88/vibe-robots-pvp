import {
  type AnimationClip, type Box3, Mesh,
  MeshStandardMaterial, type Object3D, SkinnedMesh, Vector3
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { createArgusManeuver } from '../robots/argus/createArgusManeuver'
import { type createAshfallBounds } from '../maps/ashfall/createAshfallBounds'
import { createEnemyRoute } from './createEnemyRoute'
import { createRobotAnimation } from '../robots/animation/createRobotAnimation'
import { createRobotBody } from '../robots/createRobotBody'
import { ROBOT_ASSETS, type Robot } from '../robots/robotCatalog'
import { createEnemyLod } from './createEnemyLod'
import { ENEMY_PROFILES } from './enemyProfiles'
import { GROUND_Y, SPAWNS } from '../maps/ashfall/ashfallLayout'
import { createEnemyFire, type EnemyFireOptions } from './createEnemyFire'
import { AI_PROFILES, DEFAULT_DIFFICULTY } from './difficulty'

const NO_NEIGHBORS: readonly Box3[] = []

export type EnemyOptions = EnemyFireOptions & {
  robot: Robot
  lod?: Object3D
  wreck: Object3D
  model: Object3D
  animations: AnimationClip[]
  bounds: ReturnType<typeof createAshfallBounds>
}

export const createEnemy = ({ robot, lod, wreck, difficulty = DEFAULT_DIFFICULTY, id, scene, model, animations, bounds, duel, district, play, effectsVolume, audible }: EnemyOptions) => {
  const { reactionSeconds } = AI_PROFILES[difficulty]
  const { orbitMeters, turnSeconds, pace } = ENEMY_PROFILES[robot]
  const { body, name } = ROBOT_ASSETS[robot]
  const spawn = SPAWNS[id]
  const enemy = clone(model)
  const { position } = enemy
  const route = createEnemyRoute(id, bounds, orbitMeters)
  const updateLod = lod && createEnemyLod(enemy, lod, body.y)
  const maneuver = robot === 'Argus' ? createArgusManeuver(enemy) : undefined
  const animation = createRobotAnimation({ model: enemy, animations, robot, fadeSeconds: .1 })
  const { mixer, idle, walk, recoil, walkSpeed, reactToHit } = animation
  const materials = new Set<MeshStandardMaterial>()
  const sensor = enemy.getObjectByName('Sensor')
  const { hitbox, sync } = createRobotBody(robot)
  const offset = new Vector3()
  const step = new Vector3()
  const toward = new Vector3()
  let reaction = 0
  let strafeDirection = id % 2 === 0 ? -1 : 1
  let strafeRemaining = turnSeconds

  if (sensor === undefined || spawn === undefined) {
    throw new Error(`Missing spawn or Sensor bone for ${robot} ${id}`)
  }
  const fire = createEnemyFire({ difficulty, id, scene, district, duel, play, effectsVolume, audible }, sensor, robot)
  const { effects } = fire

  position.set(spawn.x, GROUND_Y, spawn.z)
  enemy.rotation.set(0, Math.atan2(-spawn.x, -spawn.z), 0)
  // Mid-mission Argus spawns clone the live player after the rack is mounted.
  if (robot === 'Argus') {
    enemy.getObjectByName('ModuleRack')?.removeFromParent()
  }
  enemy.traverse(part => {
    if (robot === 'Argus' && part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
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
  sync(position)

  return {
    wreck,
    updateLod,
    name: duel.bossFight && id === 0 ? 'Комендант' : name,
    height: body.y,
    incomingRocket(seconds: number) {
      if (maneuver && seconds > reactionSeconds && maneuver.active === false && reaction === 0) {
        reaction = reactionSeconds
      }
    },
    restore(x: number, z: number, yaw: number) {
      position.set(x, GROUND_Y + bounds.elevation(z), z)
      enemy.rotation.y = yaw
      sync(position)
    },
    reactToHit,
    id,
    hitbox,
    get hp() {
      return duel.enemyHp(id)
    },
    model: enemy,
    silence: effects.pauseAudio,
    clearEffects: effects.clear,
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
    idle(delta: number) {
      animation.transition(idle)
      mixer.update(delta)
    },
    update(player: Vector3, delta: number, neighbors: readonly Box3[] = NO_NEIGHBORS) {
      const distance = offset.subVectors(player, position).setY(0).length()
      const visible = bounds.clearPath(position, player)
      const travel = walkSpeed * pace * delta
      const destination = route(position, player, duel.enemyHp(id), visible, delta)
      const strafing = destination === player && visible && distance > 0 && distance <= orbitMeters + 1e-9

      let motionDelta = delta

      maneuver?.restore()
      if (maneuver && reaction > 0) {
        reaction -= delta
        if (reaction <= 1e-9) {
          if (visible && distance > 0) {
            const left = position.x * offset.z - position.z * offset.x
            const side = left > 0 ? -1 : 1

            toward.set(offset.z, 0, -offset.x).multiplyScalar(side / distance)
            if (maneuver.dashTime > 0) {
              maneuver.jump()
            } else {
              maneuver.slide(toward, 0)
            }
            motionDelta = Math.max(0, -reaction)
          }
          reaction = 0
        }
      }
      if (visible === false && destination !== position) {
        offset.subVectors(destination, position).setY(0)
      }
      enemy.rotation.y = Math.atan2(offset.x, offset.z)
      const sliding = maneuver?.sliding ?? false

      if (sliding) {
        step.set(0, 0, 0)
      } else if (strafing) {
        // Follow an arc so repeated sideways steps do not drift out of range.
        const angle = strafeDirection * travel / distance
        const inward = 1 - Math.cos(angle)
        const lateral = Math.sin(angle)

        step.set(offset.x * inward + offset.z * lateral, 0, offset.z * inward - offset.x * lateral)
      } else {
        step.subVectors(destination, position).setY(0).clampLength(0, travel)
      }
      maneuver?.advance(motionDelta, step)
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
            strafeRemaining = turnSeconds
          }
        } else {
          strafeRemaining = turnSeconds
        }
        sync(position)
      }
      const next = (maneuver === undefined || maneuver.active === false) && sliding === false && step.lengthSq() > 0 ? walk : idle

      if (next === walk && delta > 0) {
        walk.timeScale = step.length() / (walkSpeed * delta)
      }
      animation.transition(next)
      mixer.update(delta)
      if (maneuver?.active) {
        maneuver.pose()
      }
      if (fire.update(player, distance, visible, delta)) {
        recoil.reset().play()
      }
    },
    dispose() {
      animation.dispose()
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
