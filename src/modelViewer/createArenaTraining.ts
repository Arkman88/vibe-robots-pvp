import { type Object3D, type PerspectiveCamera, type Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { type Connection } from '../network/rooms'
import { type createHullTrial } from '../combat/pvp/createHullTrial'
import { HULLS } from '../combat/pvp/balance'
import { type Arena } from '../maps/pvp/arenas'
import { createTrainingHud } from './createTrainingHud'
import { createTrainingMovement } from './createTrainingMovement'
import { type createTrainingAudio } from './createTrainingAudio'
import { createTrainingRockets } from './createTrainingRockets'
import { type RackStyle } from './previewModules'
import { type createPvpInput } from './createPvpInput'
import { createTrainingBots } from './createTrainingBots'
import { createTrainingFire, type TrainingHud } from './createTrainingFire'
import { loadArenaRobot } from './loadArenaRobot'

export type Training = {
  network?: Connection
  trial?: ReturnType<typeof createHullTrial>
  audio: ReturnType<typeof createTrainingAudio>
  root: HTMLDivElement
  input: ReturnType<typeof createPvpInput>
  styles: readonly [RackStyle, ...RackStyle[]]
  report: (hud: TrainingHud) => void
}
export type TrainingOptions = Training & {
  arena: Arena
  scene: Scene
  scenery: Object3D
  camera: PerspectiveCamera
  start: (position: Vector3) => void
  failed: () => void
}

export const createArenaTraining = ({
  arena, scene, camera, trial, audio, root, input, scenery, styles, report, start, failed
}: TrainingOptions) => {
  const loader = new GLTFLoader()
  const [active] = styles
  const robots: Awaited<ReturnType<typeof loadArenaRobot>>[] = []
  const step = new Vector3()
  const { gun, actions } = input
  let movement: ReturnType<typeof createTrainingMovement> | undefined
  let rockets: ReturnType<typeof createTrainingRockets> | undefined
  let hud: ReturnType<typeof createTrainingHud> | undefined
  let bots: ReturnType<typeof createTrainingBots> | undefined
  let combat: ReturnType<typeof createTrainingFire> | undefined
  let finished = false
  let previousYaw = input.yaw
  let disposed = false
  void Promise.allSettled(arena.starts.map((landing, index) => {
    const style = styles[index] ?? active

    return loadArenaRobot(loader, scene, landing, style, [], true)
  })).then(results => {
    const loaded = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
    const [player] = loaded

    if (disposed === false && player && loaded.length === results.length) {
      for (const robot of loaded) {
        robots.push(robot)
        scene.add(robot.scene)
      }
      movement = createTrainingMovement(scene, arena, player, input, audio)
      start(player.scene.position)
    } else {
      for (const robot of loaded) {
        robot.dispose()
      }
      if (disposed === false) {
        failed()
      }
    }
  })

  return {
    update(delta: number) {
      const [player] = robots

      if (player) {
        const { landed } = player
        const { position } = player.scene

        if (combat?.playing() === false) {
          step.setScalar(0)
          player.update(delta)
        } else if (landed) {
          const kit = combat?.pilot.kit

          kit?.select(input.takeSlot())
          const dashFactor = kit?.boost.dashFactor
          const speedFactor = kit?.boost.advance(delta) ?? 1
          const speed = (kit?.stats.walkMps ?? HULLS[active].walkMps) * speedFactor

          audio.turn(input.yaw - previousYaw, delta)
          movement?.update(delta, step, camera.rotation.y, speed, input.menu, active === 'spectre' ? speedFactor : dashFactor)
        } else {
          step.copy(position)
          player.update(delta)
          step.subVectors(position, step)
          if (player.landed) {
            audio.playEffect('landing')
          }
        }
        if (bots === undefined) {
          for (let i = 1; i < robots.length; i++) {
            robots[i]?.update(delta)
          }
        }
        previousYaw = input.yaw
        return step
      }
    },
    fire(delta: number) {
      const [player] = robots

      if (player?.landed) {
        if (combat === undefined) {
          combat = createTrainingFire({
            ability: movement?.ability, trial, audio, scene, camera, gun, scenery, player, opponents: robots.slice(1), report
          })
          bots = createTrainingBots(arena, scene, scenery, combat)
          rockets = createTrainingRockets(scene, scenery, camera, gun.ammo, combat)
          hud = createTrainingHud(root, camera, scenery, combat, Boolean(input.touch))
        }
        bots?.update(delta)
        combat.update(delta)
        rockets?.updateProjectiles(delta)
        if (actions.delete('rocket') && combat.playing()) {
          rockets?.launch()
        }
        hud?.update(step.lengthSq() > 0, movement?.cooldown ?? 0)
        if (combat.playing() === false && finished === false) {
          finished = true
          audio.stopTurn()
          input.finish()
        }
      }
    },
    dispose() {
      hud?.dispose()
      movement?.dispose()
      rockets?.dispose()
      bots?.dispose()
      combat?.dispose()
      disposed = true
      for (const robot of robots) {
        robot.dispose()
      }
    }
  }
}
