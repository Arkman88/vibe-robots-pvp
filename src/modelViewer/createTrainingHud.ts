import { type Object3D, type PerspectiveCamera, Vector3 } from 'three'

import { createCombatHud } from '../ui/createCombatHud'
import { type createTrainingFire } from './createTrainingFire'
import { createTrainingTrace } from './createTrainingTrace'

export const createTrainingHud = (
  root: HTMLDivElement, camera: PerspectiveCamera, scenery: Object3D, combat: ReturnType<typeof createTrainingFire>, touch: boolean
) => {
  const { targets, pilot, feedback } = combat
  const trace = createTrainingTrace(scenery)
  const direction = new Vector3()
  const enemies = targets.map((fighter, id) => ({
    id, model: fighter.robot.scene, name: fighter.name ?? fighter.robot.style,
    maxHp: fighter.state.maxHull, maxArmor: fighter.state.maxArmor,
    height: fighter.box.max.y - fighter.robot.scene.position.y,
    get armor() {
      return fighter.state.armor
    },
    get hp() {
      return fighter.state.hull
    }
  }))
  let focused: typeof pilot | undefined
  const hud = createCombatHud(root, camera, feedback, {
    clearPath: (_, __, id) => focused === targets[id],
    range: Infinity
  }, touch)

  return {
    dispose: hud.dispose,
    update(moving: boolean, cooldown: number) {
      camera.getWorldDirection(direction)
      focused = trace.focus(targets, camera.position, direction, pilot.body)
      hud.update(pilot.robot.scene.position, enemies, moving, cooldown)
    }
  }
}
