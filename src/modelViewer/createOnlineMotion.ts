import { type Scene, Vector3 } from 'three'
import { type Fighter } from '../network/rooms'
import { createArgusManeuver } from '../robots/argus/createArgusManeuver'
import { createArgusMotionEffects } from '../robots/argus/createArgusMotionEffects'
import { createAbilityEffects } from './createAbilityEffects'
import { type createTrainingAudio } from './createTrainingAudio'
import { type TrainingRobot } from './createTrainingFighter'

export const createOnlineMotion = (
  scene: Scene, robot: TrainingRobot, audio: ReturnType<typeof createTrainingAudio>, channel: number
) => {
  const { style, metersPerCycle } = robot
  const { position } = robot.scene
  const local = channel === 0
  const maneuver = style === 'argus' ? createArgusManeuver(robot.scene, 0) : undefined
  const thrust = maneuver && createArgusMotionEffects(scene, robot.scene)
  const ability = { guarding: false }
  const effects = maneuver ? undefined : createAbilityEffects(scene, robot, ability)
  const displacement = new Vector3()
  const animation = new Vector3()
  let phase = 0
  let wasSliding = false
  let wasJumping = false
  let started = false

  return {
    update(delta: number, { x, y, z, hp, yaw, guarding, sliding, jumping }: Fighter, listener: Vector3) {
      const amount = 1 - Math.exp(-delta * (local ? 35 : 18))
      const travel = started && hp > 0 && sliding === false && jumping === false ?
        Math.hypot(x - position.x, z - position.z) * amount : 0
      const next = phase + travel / metersPerCycle
      const stepped = Math.floor(next * 2) !== Math.floor(phase * 2)

      maneuver?.restore()
      if (started) {
        displacement.set(x, y, z).sub(position).multiplyScalar(amount)
        position.add(displacement)
      } else {
        position.set(x, y, z)
        started = true
      }
      if (sliding && wasSliding === false) {
        maneuver?.slide(displacement, yaw - Math.PI)
        if (local) {
          audio.playEffect('dash')
        }
      }
      if (jumping && wasJumping === false) {
        maneuver?.jump()
        if (local) {
          audio.playEffect('jump')
        }
      }
      if (local && guarding && ability.guarding === false) {
        audio.playEffect('guard')
      }
      if (local && wasJumping && jumping === false) {
        audio.playEffect('landing')
      }
      if (stepped && delta > 0) {
        const cadence = travel / (delta * metersPerCycle)

        if (local) {
          audio.playEffect('step', cadence)
        } else {
          audio.botStep(channel - 1, cadence, listener.distanceTo(position))
        }
      }
      phase = next % 1
      wasSliding = sliding
      wasJumping = jumping
      ability.guarding = guarding
      robot.update(delta, travel)
      effects?.update(delta, displacement, sliding)
      if (maneuver) {
        // Only the pose is local. The server already applied the displacement.
        maneuver.advance(delta, animation)
        if (maneuver.active && hp > 0) {
          maneuver.pose()
        }
        thrust?.update(delta, displacement, maneuver, sliding, travel > 0, phase, stepped)
      }
      return displacement
    },
    dispose() {
      effects?.dispose()
      thrust?.dispose()
    }
  }
}
