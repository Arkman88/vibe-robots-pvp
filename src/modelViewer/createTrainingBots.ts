import { type Object3D, type Scene, Vector3 } from 'three'

import { MODULES } from '../combat/pvp/balance'
import { createTrainingGun } from '../combat/pvp/createTrainingGun'
import { type Arena } from '../maps/pvp/arenas'
import { createArenaBounds } from '../maps/pvp/createArenaBounds'
import { createSupplyPoints } from '../maps/pvp/createSupplyPoints'
import { createSupplyMarkers } from './createSupplyMarkers'
import { createArenaRoutes } from '../maps/pvp/createArenaRoutes'
import { createArgusTracer } from '../robots/argus/weapons/createArgusTracer'
import { type createTrainingFire } from './createTrainingFire'
import { createTrainingTrace } from './createTrainingTrace'

const PLAN_SECONDS = .25
const ENGAGE_METERS = 28
const BURST_SECONDS = .5
const BURST_INTERVAL = 1.6
const SEPARATION_METERS = 3.6

export const createTrainingBots = (
  arena: Arena, scene: Scene, scenery: Object3D,
  { pilot, targets, playing, hitPlayer, audio, trial }: ReturnType<typeof createTrainingFire>
) => {
  const supplies = trial ? undefined : createSupplyPoints(arena)
  const markers = supplies && createSupplyMarkers(scene, supplies)
  const fighters = [pilot, ...targets]
  const routes = createArenaRoutes(arena)
  const constrain = createArenaBounds(arena)
  const trace = createTrainingTrace(scenery)
  const step = new Vector3()
  const offset = new Vector3()
  const player = pilot.robot.scene
  const bots = targets.map((fighter, index) => {
    const { robot, stats, body, muzzle } = fighter
    const { position } = robot.scene
    const gun = createTrainingGun()
    const tracer = createArgusTracer(scene, robot.scene, true)
    const aim = new Vector3()
    const waypoint = new Vector3()
    const blockers = [pilot, ...targets.filter(other => other !== fighter)]
    const preferred = 9 + index * 2
    let pursuing = false
    let visible = false
    let timer = 0
    let burst = 0
    let elapsed = index
    let phase = 0

    return {
      plan() {
        if (fighter.health > 0) {
          const sight = body.distanceTo(pilot.body) <= ENGAGE_METERS && trace.visible(body, pilot.body)
          const engaged = pursuing || sight || fighter.health < stats.hp
          const pickup = fighter.kit.full === false && engaged === false ?
            supplies?.points.find(point => point.remaining === 0 && position.distanceToSquared(point.position) < 225 &&
              routes.clear(position, point.position)) : undefined

          if (sight && visible === false) {
            timer = .6 + index * .15
          }
          pursuing = engaged
          visible = sight
          waypoint.copy(pickup?.position ?? routes.next(position, player.position))
          if (sight === false) {
            fighter.kit.boost.activate(stats.boostSlot)
          }
        }
      },
      move(delta: number) {
        if (fighter.health > 0 && playing()) {
          const distance = position.distanceTo(player.position)
          const speed = stats.walkMps * delta * fighter.kit.boost.advance(delta)
          const orbit = visible && distance < preferred + 2

          elapsed += delta
          if (orbit) {
            const side = Math.cos(elapsed * 1.3) * .7
            const approach = Math.max(-1, Math.min(1, (distance - preferred) / 2))

            offset.subVectors(player.position, position).setY(0).normalize()
            step.set(offset.x * approach - offset.z * side, 0, offset.z * approach + offset.x * side)
              .clampLength(0, 1).multiplyScalar(speed)
          } else {
            step.subVectors(waypoint, position).setY(0).clampLength(0, speed)
          }
          for (const other of blockers) {
            if (other.health > 0) {
              const spacing = offset.subVectors(position, other.robot.scene.position).setY(0).length()

              if (spacing > 0 && spacing < SEPARATION_METERS) {
                step.addScaledVector(offset, speed * (SEPARATION_METERS - spacing) / spacing)
              }
            }
          }
          step.clampLength(0, speed)
          position.add(step)
          constrain(position, step)
          if (visible) {
            robot.scene.rotation.y = Math.atan2(player.position.x - position.x, player.position.z - position.z)
          } else if (step.lengthSq() > 0) {
            robot.scene.rotation.y = Math.atan2(step.x, step.z)
          }
          const travel = Math.hypot(step.x, step.z)
          const advance = travel / robot.metersPerCycle
          const next = phase + advance

          if (delta > 0 && Math.floor(next * 2) > Math.floor(phase * 2)) {
            audio?.botStep(index, advance / delta, distance)
          }
          phase = next % 1
          robot.update(delta, travel)
          fighter.sync()
        } else {
          robot.update(delta)
        }
      },
      fire(delta: number) {
        tracer.update(delta)
        if (playing() && fighter.health > 0) {
          const { kit } = fighter

          timer -= delta
          burst -= delta
          if (visible && timer <= 1e-9) {
            kit.choose(body.distanceTo(pilot.body))
          }
          if (visible && timer <= 1e-9 && (kit.weapon || gun.ammo.getSnapshot().rounds > 0)) {
            aim.copy(pilot.body)
            timer = BURST_INTERVAL
            burst = kit.weapon?.id === 'Needle' ? MODULES.Needle.charge + delta : BURST_SECONDS
            gun.press()
          }
          if (visible === false || burst <= 1e-9) {
            gun.cancel()
          }
          const fired = gun.update(delta, kit)
          const { weapon } = kit

          if (fired || weapon?.beam) {
            const shot = fighter.primaryShot()
            const hit = trace.direct(blockers, body, muzzle, aim, weapon?.range, weapon?.spread)

            weapon?.contact(hit, fired)
            tracer.fire(trace.destination, muzzle, weapon?.effect ?? shot, weapon?.id, weapon?.power)
            if (fired) {
              if (hit === pilot) {
                hitPlayer(trace.destination, kit, index)
              }
              audio?.burst(index + 1, muzzle.distanceTo(pilot.body), weapon?.id)
            }
          } else {
            tracer.stopBeam()
          }
        }
      },
      dispose: tracer.dispose
    }
  })
  let replan = 0

  return {
    update(delta: number) {
      if (playing()) {
        supplies?.advance(delta)
        for (const fighter of fighters) {
          if (fighter.health > 0) {
            fighter.advance(delta)
            if (fighter.kit.full === false) {
              supplies?.collect(fighter.robot.scene.position, fighter.collect)
            }
          }
        }
      }
      markers?.update(delta)
      pilot.sync()
      replan -= delta
      if (playing() && replan <= 0) {
        routes.track(player.position)
        for (const bot of bots) {
          bot.plan()
        }
        replan += PLAN_SECONDS
      }
      for (const bot of bots) {
        bot.move(delta)
      }
      for (const bot of bots) {
        bot.fire(delta)
      }
    },
    dispose() {
      markers?.dispose()
      for (const bot of bots) {
        bot.dispose()
      }
    }
  }
}
