import { type Box3, Ray, type Intersection, type Object3D, type PerspectiveCamera, Raycaster, type Scene, Vector3 } from 'three'

import { createAssaultBeam } from '../../createAssaultBeam'
import { ROBOT_ASSETS, type Robot } from '../../robotCatalog'
import { argusSoundUrl } from '../../../audio/argusSoundUrl'
import { type Attack, type Duel } from '../../../combat/createDuel'
import { type ArgusAmmo, ROCKETS } from './createArgusAmmo'
import { PRIMARY_WEAPONS } from './primaryWeapons'
import { createArgusTracer } from './createArgusTracer'
import { setRocketSocket } from './setRocketSocket'
import { createArgusRocket } from './createArgusRocket'
import { createImpactParticles } from '../../../effects/createImpactParticles'

const HALF_VOLUME_METERS = 8
const RELOAD_VOLUME = .5
const ARMOR_HIT_VOLUME = .5
const IMPACT_VOLUME = .7
const FLIGHT_SPEED = 32
const TRAIL_SPACING = .32

type Shield = {
  intersect: (ray: Ray, point: Vector3) => boolean
  absorb: (attack: Attack, contact: Vector3) => void
}

type EffectsOptions = {
  duel: Pick<Duel, 'enemyHp' | 'over'> & Partial<Pick<Duel, 'start'>>
  targets: readonly { id: number, hitbox: Box3, shield?: Shield, incomingRocket?: (seconds: number) => void }[]
  ammo: ArgusAmmo
  scene: Scene
  robot?: Robot
  sensor: Object3D
  district: Object3D
  onPrimaryHit?: (id: number, point: Vector3) => void
  onShot?: (rocket: boolean) => void
  listener?: Vector3
  aim: PerspectiveCamera | Vector3
  damage: Duel['hitPlayer']
  play: (track: HTMLAudioElement) => void
  effectsVolume?: () => number
  audible: () => boolean
}

export const createArgusEffects = ({ duel, targets, ammo, scene, sensor, robot = 'Argus', district, aim, damage, play, effectsVolume, audible, listener, onShot, onPrimaryHit }: EffectsOptions) => {
  const camera = aim instanceof Vector3 ? undefined : aim
  const { weapon } = ammo
  const { automatic, interval } = PRIMARY_WEAPONS[weapon]
  const gun = new Audio(argusSoundUrl(automatic ? 'machine-gun' : 'missile-launch'))
  const launch = new Audio(argusSoundUrl('missile-launch'))
  const impact = new Audio(argusSoundUrl('missile-impact'))
  const reloadSound = new Audio(argusSoundUrl('machine-gun-reload'))
  const armorHit = new Audio(argusSoundUrl('armor-hit'))
  const tracks = [gun, launch, impact, reloadSound, armorHit]
  const source = new Vector3()
  const impactPosition = new Vector3()
  const tracer = createArgusTracer(scene, sensor, camera === undefined, robot, weapon)
  const beam = camera === undefined && robot === 'Assault' ? createAssaultBeam(scene, sensor) : undefined
  const rocket = camera || ROBOT_ASSETS[robot].hasRockets ? createArgusRocket() : undefined
  const particles = createImpactParticles(scene)
  const raycaster = new Raycaster()
  const intersections: Intersection[] = []
  const contact = new Vector3()
  const candidate = new Vector3()
  const flight = new Ray()
  const bulletPoint = new Vector3()
  const bulletNormal = new Vector3()
  const trailPoint = new Vector3()
  const shots = rocket ? Array.from({ length: ROCKETS }, () => {
    const mesh = rocket.clone()

    mesh.visible = false
    scene.add(mesh)
    return {
      mesh, destination: new Vector3(), normal: new Vector3(),
      direction: new Vector3(), hit: false, trailDistance: 0
    }
  }) : []
  let socket = 0
  let burstTime = 0
  let firing = false
  let held = false

  const closestTarget = (ray: Ray, limit: number) => {
    let nearest = limit
    let closest: typeof targets[number] | Shield | undefined

    for (const target of targets) {
      if (duel.enemyHp(target.id) > 0) {
        const { shield, hitbox } = target
        const blocked = shield?.intersect(ray, candidate)

        if (blocked || ray.intersectBox(hitbox, candidate)) {
          const distance = ray.origin.distanceTo(candidate)

          if (distance < nearest) {
            nearest = distance
            closest = blocked ? shield : target
            contact.copy(candidate)
          }
        }
      }
    }
    return closest
  }

  const sceneryHit = () => {
    intersections.length = 0
    raycaster.intersectObject(district, true, intersections)
    return intersections[0]
  }

  const trace = (destination: Vector3, normal: Vector3, launchPoint?: Vector3, attack: 'Bullet' | 'Pulse' | 'Laser' = weapon) => {
    const { ray } = raycaster

    if (aim instanceof Vector3) {
      if (launchPoint) {
        ray.origin.copy(launchPoint)
      } else if (attack === 'Laser' && beam) {
        ray.origin.copy(beam.start())
      } else {
        sensor.getWorldPosition(ray.origin)
      }
      ray.direction.subVectors(aim, ray.origin).normalize()
    } else {
      ray.origin.copy(aim.position)
      aim.getWorldDirection(ray.direction)
    }
    let hit = sceneryHit()

    // AI rockets already point at the target. Keep flying to the scenery if the player dodges.
    const target = (camera || launchPoint === undefined) && duel.over === false
      ? closestTarget(ray, hit?.distance ?? raycaster.far)
      : undefined

    if (target !== undefined) {
      destination.copy(contact)
      normal.copy(ray.direction).negate()
      if (launchPoint === undefined) {
        if ('absorb' in target) {
          target.absorb(attack, contact)
        } else {
          damage(attack, target.id)
          if (attack === weapon) {
            onPrimaryHit?.(target.id, contact)
          }
        }
        trigger(armorHit)
        return true
      }
      if ('id' in target) {
        target.incomingRocket?.(launchPoint.distanceTo(destination) / FLIGHT_SPEED)
      }
      // Contact sets the launch direction. Only scenery or maximum range ends a missed shot.
      ray.origin.copy(launchPoint)
      ray.direction.subVectors(destination, launchPoint).normalize()
      hit = sceneryHit()
    }
    if (hit?.face) {
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
      if (normal.dot(ray.direction) > 0) {
        normal.negate()
      }
      destination.copy(hit.point).addScaledVector(normal, .035)
      return true
    }
    ray.at(raycaster.far, destination)
    return false
  }

  const adjustVolume = (track: HTMLAudioElement) => {
    const base = track === armorHit ? ARMOR_HIT_VOLUME
      : track === reloadSound ? RELOAD_VOLUME
      : track === impact ? IMPACT_VOLUME : 1
    let distanceSquared = 0

    if (track === armorHit) {
      if (camera) {
        distanceSquared = sensor.getWorldPosition(source).distanceToSquared(contact)
      }
    } else if (listener) {
      distanceSquared = listener.distanceToSquared(track === impact ? impactPosition : source)
    }
    const volume = base * (effectsVolume?.() ?? 1) / (1 + distanceSquared / (HALF_VOLUME_METERS ** 2))

    if (track === armorHit || Math.abs(track.volume - volume) > .001) {
      track.volume = volume
    }
  }

  const trigger = (track: HTMLAudioElement, point?: Vector3) => {
    if (audible()) {
      if (point) {
        impactPosition.copy(point)
      }
      adjustVolume(track)
      track.currentTime = 0
      play(track)
    }
  }

  const endBurst = () => {
    held = false
    firing = false
    if (automatic) {
      gun.pause()
    }
  }

  const bullet = () => {
    if (ammo.fire()) {
      if (trace(bulletPoint, bulletNormal)) {
        particles.explode(bulletPoint, bulletNormal, false)
      }
      tracer.fire(bulletPoint)
      onShot?.(false)
      if (firing === false) {
        burstTime = 0
        trigger(gun)
      }
      firing = automatic
      if (ammo.getSnapshot().rounds === 0) {
        firing = false
        if (automatic) {
          gun.pause()
        }
        trigger(reloadSound)
      }
      return true
    }
    return false
  }

  const pauseAudio = () => {
    for (const track of tracks) {
      track.pause()
    }
  }

  const silence = () => {
    held = false
    firing = false
    pauseAudio()
  }

  const updateProjectiles = (delta: number) => {
    for (const shot of shots) {
      const { mesh, destination, direction, normal, hit } = shot

      if (mesh.visible) {
        const remaining = mesh.position.distanceTo(destination)
        const travel = Math.min(remaining, FLIGHT_SPEED * delta)
        const direct = duel.over ? undefined : closestTarget(flight.set(mesh.position, direction), travel + .001)

        while (shot.trailDistance < travel) {
          trailPoint.copy(mesh.position).addScaledVector(direction, shot.trailDistance - .65)
          particles.trail(trailPoint)
          shot.trailDistance += TRAIL_SPACING
        }
        shot.trailDistance -= travel
        mesh.position.addScaledVector(direction, travel)
        if (direct !== undefined) {
          mesh.visible = false
          normal.copy(direction).negate()
          particles.explode(contact, normal, true)
          trigger(impact, contact)
          if ('absorb' in direct) {
            direct.absorb('Rocket', contact)
          } else {
            damage('Rocket', direct.id)
          }
          trigger(armorHit)
        } else if (travel >= remaining) {
          mesh.visible = false
          if (hit) {
            particles.explode(destination, normal, true)
            trigger(impact, destination)
          }
        }
      }
    }
    particles.update(delta)
  }

  district.updateWorldMatrix(true, true)
  raycaster.far = camera?.far ?? 80
  gun.loop = automatic
  if (weapon === 'Pulse') {
    gun.playbackRate = 1.65
  }
  reloadSound.volume = RELOAD_VOLUME
  impact.volume = IMPACT_VOLUME
  armorHit.playbackRate = 2

  return {
    silence,
    pauseAudio,
    clear() {
      silence()
      tracer.clear()
      beam?.clear()
      particles.clear()
      for (const { mesh } of shots) {
        mesh.visible = false
      }
    },
    get firing() {
      return firing
    },
    laser() {
      if (beam) {
        if (trace(bulletPoint, bulletNormal, undefined, 'Laser')) {
          particles.explode(bulletPoint, bulletNormal, false)
        }
        beam.fire(bulletPoint)
      }
    },
    burst() {
      held = automatic && camera !== undefined
      return bullet()
    },
    updateProjectiles, endBurst,
    launch() {
      const shot = shots.find(({ mesh }) => mesh.visible === false)

      if (shot && ammo.launch()) {
        const { mesh, destination } = shot

        duel.start?.()
        shot.trailDistance = 0
        setRocketSocket(mesh.position, socket)
        sensor.localToWorld(mesh.position)
        shot.hit = trace(destination, shot.normal, mesh.position)
        mesh.lookAt(destination)
        shot.direction.subVectors(destination, mesh.position).normalize()
        mesh.visible = true
        socket = (socket + 1) % shots.length
        trigger(launch)
        onShot?.(true)
      }
    },
    update(delta: number) {
      if (listener) {
        sensor.getWorldPosition(source)
        for (const track of tracks) {
          if (track !== armorHit && track.paused === false) {
            adjustVolume(track)
          }
        }
      }
      tracer.update(delta)
      beam?.update(delta)
      ammo.update(delta)
      if (firing) {
        burstTime += delta
        if (burstTime + 1e-9 >= interval) {
          burstTime -= interval
          if (bullet() === false) {
            endBurst()
          }
        }
      } else if (held && ammo.getSnapshot().gunTime === 0) {
        bullet()
      }
      updateProjectiles(delta)
    },
    dispose() {
      silence()
      tracer.dispose()
      beam?.dispose()
      particles.dispose()
      for (const { mesh } of shots) {
        mesh.removeFromParent()
      }
      rocket?.material.dispose()
      rocket?.geometry.dispose()
    }
  }
}
