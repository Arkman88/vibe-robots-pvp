import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createCombatFeedback } from '../combat/createCombatFeedback'
import { HULLS } from '../combat/pvp/balance'
import { SHOTS } from '../combat/pvp/createModuleGun'
import { createSupplyPoints } from '../maps/pvp/createSupplyPoints'
import { sendBattleInput } from '../network/sendBattleInput'
import { TEAMS, type Connection, type Fighter, type Member } from '../network/rooms'
import { createArgusTracer } from '../robots/argus/weapons/createArgusTracer'
import { createCombatHud } from '../ui/createCombatHud'
import { type TrainingOptions } from './createArenaTraining'
import { createOnlineMotion } from './createOnlineMotion'
import { createOnlineRockets } from './createOnlineRockets'
import { createSupplyMarkers } from './createSupplyMarkers'
import { createTrainingFighter, type TrainingRobot } from './createTrainingFighter'
import { createTrainingTrace } from './createTrainingTrace'
import { loadArenaRobot } from './loadArenaRobot'

export const createOnlineBattle = ({
  arena, camera, scene, scenery, audio, root, input, report, start, failed
}: TrainingOptions, network: Connection) => {
  const { keys, gun, touch } = input
  const { ammo } = gun
  const loader = new GLTFLoader()
  const feedback = createCombatFeedback(10)
  const supplies = createSupplyPoints(arena)
  const markers = createSupplyMarkers(scene, supplies)
  const trace = createTrainingTrace(scenery)
  const step = new Vector3()
  const direction = new Vector3()
  const point = new Vector3()
  const end = new Vector3()
  const pending = new Set<string>()
  const views = new Map<string, ReturnType<typeof createView>>()
  const rockets = createOnlineRockets(scene, audio, owner => views.get(owner)?.secondaryOrigin())
  const targets: ReturnType<typeof createView>[] = []
  const hud = createCombatHud(root, camera, feedback, {
    range: 80, clearPath: (from, to) => trace.visible(point.copy(from).addScaledVector(camera.up, 2),
      end.copy(to).addScaledVector(camera.up, 2))
  }, Boolean(touch))
  let disposed = false
  let started = false
  let damageEvent = 0
  let missingVisual = false
  let sendIn = 0
  let reportIn = 0
  const createView = (robot: TrainingRobot, { id, seat, team, name, style }: Member) => {
    const fighter = createTrainingFighter(robot)
    const { body, box, muzzle } = fighter
    const { position } = robot.scene
    const local = id === network.id
    const tracer = createArgusTracer(scene, robot.scene, local === false)
    const maxHp = HULLS[style].hp
    const channel = local ? 0 : seat + 1
    let hp: number = maxHp
    let shots = -1
    let slots = 0
    let first = true
    const motion = createOnlineMotion(scene, robot, audio, channel)

    return {
      secondaryOrigin: fighter.secondaryOrigin,
      id: seat, team, style, body, box, model: robot.scene, maxHp, height: 4,
      teamColor: network.room?.mode === 'teams' ? String(team) : '',
      name: network.room?.mode === 'teams' ? TEAMS[team] + ' · ' + name : name,
      get health() {
        return hp
      },
      get hp() {
        return hp
      },
      update(delta: number, state: Fighter) {
        const { yaw, equipment, effect, power } = state
        const displacement = motion.update(delta, state, camera.position)

        if (local) {
          step.copy(displacement)
          if (started === false) {
            start(position)
            started = true
          }
        }
        robot.scene.rotation.y = local ? camera.rotation.y + Math.PI : yaw
        fighter.sync()
        tracer.update(delta)
        if (equipment.length !== slots) {
          slots = equipment.length
          void robot.equip(equipment).catch(() => {
            missingVisual = true
          })
        }
        if (local && state.hp < hp) {
          damageEvent++
          audio.playEffect('hit')
        }
        if (state.hp === 0 && hp > 0) {
          robot.destroy()
        }
        hp = state.hp
        if (state.beam === false) {
          tracer.stopBeam()
        }
        if ((shots !== state.shots || state.beam) && first === false && hp > 0) {
          const moduleId = effect === 'Vulcan' || effect === 'Prism' || effect === 'Needle' ? effect : undefined
          const distanceToPlayer = views.get(network.id)?.body.distanceTo(body) ?? 0

          const shot = moduleId ? undefined : fighter.primaryShot()

          if (moduleId) {
            robot.fire(moduleId)
            muzzle.copy(body)
            robot.muzzle(equipment.indexOf(moduleId), muzzle, state.shots - 1)
          }
          tracer.fire(end.fromArray(state.end), muzzle, moduleId ? SHOTS[moduleId] : shot, moduleId, power)
          if (shots !== state.shots) {
            audio.burst(channel, distanceToPlayer, moduleId)
            if (local) {
              feedback.shot(false)
            }
          }
        }
        shots = state.shots
        first = false
      },
      dispose() {
        motion.dispose()
        tracer.dispose()
        robot.dispose()
      }
    }
  }
  const load = (member: Member) => {
    const { id, style } = member

    pending.add(id)
    void loadArenaRobot(loader, scene, undefined, style, [], true).then(robot => {
      if (disposed === false && network.room?.members.some(item => item.id === id)) {
        views.set(id, createView(robot, member))
        scene.add(robot.scene)
      } else {
        robot.dispose()
      }
      pending.delete(id)
    }).catch(() => {
      if (disposed === false) {
        failed()
      }
    })
  }

  return {
    update(delta: number) {
      const { room, frame } = network

      if (room && frame) {
        const self = frame.fighters.find(item => item.id === network.id)
        const pilot = views.get(network.id)

        audio.update(delta)
        feedback.update(delta)
        targets.length = 0
        for (const member of room.members) {
          if (views.has(member.id) === false && pending.has(member.id) === false) {
            load(member)
          }
        }
        for (const [id, view] of views) {
          const state = frame.fighters.find(item => item.id === id)

          if (state) {
            view.update(delta, state)
            if (id !== network.id) {
              targets.push(view)
            }
          } else if (room.members.every(member => member.id !== id)) {
            view.dispose()
            views.delete(id)
            hud.reset()
          }
        }
        for (const [i, supply] of supplies.points.entries()) {
          supply.remaining = frame.supplies[i] ?? 0
        }
        markers.update(delta)
        rockets.update(delta, frame.rockets, camera.position)
        if (pilot && self && started) {
          reportIn -= delta
          if (reportIn <= 0) {
            const { slots, selected, repairSeconds, boostSeconds, boosting } = frame
            const enemies = targets.filter(view => view.team !== pilot.team).map(view => view.hp)

            reportIn = .1
            ammo.reset(frame.ammo)
            report({ energy: frame.energy, slots, selected, repairSeconds, boostSeconds, boosting, ammo, damageEvent, enemies, hp: self.hp,
              maxHp: pilot.maxHp, missingVisual, remaining: enemies.filter(hp => hp > 0).length,
              charges: frame.charges, chargeSeconds: frame.cooldown, guardSeconds: frame.guardSeconds,
              summary: room.mode === 'teams' ? TEAMS[pilot.team] + ' команда' : undefined })
          }
          return step
        }
      }
    },
    fire(delta: number) {
      const pilot = views.get(network.id)

      sendIn -= delta
      if (pilot && pilot.hp > 0 && sendIn <= 0) {
        sendIn += 1 / 30
        camera.getWorldDirection(direction)
        trace.shoot(targets, camera.position, direction, pilot.body, pilot.body)
        direction.set((touch?.x ?? 0) + Number(keys.has('KeyD')) - Number(keys.has('KeyA')), 0,
          Number(keys.has('KeyS')) - Number(keys.has('KeyW')) - (touch?.forward ?? 0))
          .clampLength(0, 1).applyAxisAngle(camera.up, camera.rotation.y)
        sendBattleInput(network, input, direction, camera.rotation.y + Math.PI, trace.destination)
      }
      if (pilot) {
        hud.update(pilot.model.position, targets, step.lengthSq() > .00001, network.frame?.charges === 0 ? network.frame.cooldown : 0)
      }
    },
    dispose() {
      disposed = true
      for (const view of views.values()) {
        view.dispose()
      }
      rockets.dispose()
      markers.dispose()
      hud.dispose()
    }
  }
}
