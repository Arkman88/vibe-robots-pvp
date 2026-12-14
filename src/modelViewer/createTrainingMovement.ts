import { type Scene, Vector3 } from 'three'

import { createHullAbility } from '../combat/pvp/createHullAbility'
import { HULLS } from '../combat/pvp/balance'
import { type Arena } from '../maps/pvp/arenas'
import { createArenaBounds } from '../maps/pvp/createArenaBounds'
import { createArgusManeuver } from '../robots/argus/createArgusManeuver'
import { createArgusMotionEffects } from '../robots/argus/createArgusMotionEffects'
import { createArgusMovement } from '../robots/argus/createArgusMovement'
import { type createTrainingAudio } from './createTrainingAudio'
import { type TrainingRobot } from './createTrainingFighter'
import { createAbilityEffects } from './createAbilityEffects'
import { type createPvpInput } from './createPvpInput'

export const createTrainingMovement = (
  scene: Scene, arena: Arena, player: TrainingRobot, input: ReturnType<typeof createPvpInput>,
  { playEffect }: ReturnType<typeof createTrainingAudio>
) => {
  const { actions, keys, touch } = input
  const { style, scene: model, metersPerCycle } = player
  const { position } = model
  const { walkMps } = HULLS[style]
  const constrain = createArenaBounds(arena)
  const movement = createArgusMovement(walkMps)
  const maneuver = style === 'argus' ? createArgusManeuver(model, 0) : undefined
  const motion = maneuver && createArgusMotionEffects(scene, model)
  const ability = createHullAbility(style)
  const effects = style === 'argus' ? undefined : createAbilityEffects(scene, player, ability)
  const direction = new Vector3()
  let phase = 0

  return {
    ability,
    get cooldown() {
      return ability.charges === 0 ? ability.cooldown : 0
    },
    update(delta: number, step: Vector3, yaw: number, speed: number, menu: boolean, dashFactor = 1) {
      const pressed = actions.delete('dash')

      maneuver?.restore()
      direction.set((touch?.x ?? 0) + Number(keys.has('KeyD')) - Number(keys.has('KeyA')), 0,
        Number(keys.has('KeyS')) - Number(keys.has('KeyW')) - (touch?.forward ?? 0)).normalize().applyAxisAngle(model.up, yaw)
      if (actions.delete('jump')) {
        maneuver?.jump()
      }
      if (ability.control(direction, yaw, pressed && maneuver?.active !== true, input.dashHeld)) {
        maneuver?.slide(direction, yaw, dashFactor)
        playEffect(ability.guarding ? 'guard' : 'dash')
        movement.reset()
      }
      if (menu) {
        movement.reset()
      }
      const sliding = maneuver?.sliding ?? ability.sliding

      if (sliding === false) {
        movement.advance(direction, delta, step, speed / walkMps * ability.mobility)
      }
      ability.advance(delta, step, dashFactor)
      maneuver?.advance(delta, step)
      position.add(step)
      constrain(position, step)
      movement.resolve(step)
      model.rotation.y = yaw + Math.PI
      const distance = maneuver?.active || sliding ? 0 : Math.hypot(step.x, step.z)
      const next = phase + distance / metersPerCycle
      const stepped = Math.floor(next * 2) !== Math.floor(phase * 2)

      phase = next % 1
      player.update(delta, distance)
      effects?.update(delta, step, sliding)
      if (stepped) {
        playEffect('step', delta > 0 ? distance / (delta * metersPerCycle) : 1)
      }
      if (maneuver) {
        if (maneuver.active) {
          maneuver.pose()
        }
        if (maneuver.tookOff) {
          playEffect('jump')
        }
        if (maneuver.landed) {
          playEffect('landing')
        }
        motion?.update(delta, step, maneuver, sliding, distance > 0, phase, stepped)
      }
    },
    dispose() {
      effects?.dispose()
      motion?.dispose()
    }
  }
}
