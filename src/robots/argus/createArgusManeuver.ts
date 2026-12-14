import { MathUtils, type Object3D, Vector3 } from 'three'

const SLIDE_SECONDS = .5
const PREP_SECONDS = .14
const FLIGHT_SECONDS = .8
const LANDING_SECONDS = .2
const HEIGHT_METERS = 1.5
const TOUCHDOWN = PREP_SECONDS + FLIGHT_SECONDS
const JUMP_SECONDS = TOUCHDOWN + LANDING_SECONDS
const DISTANCE_METERS = 5
export const DASH_SECONDS = 4
export const SLIDE_PEAK_MPS = 1.5 * DISTANCE_METERS / SLIDE_SECONDS

export const createArgusManeuver = (model: Object3D, dashSeconds = DASH_SECONDS) => {
  const axis = new Vector3()
  const bone = (name: string) => {
    const joint = model.getObjectByName(name)

    if (joint) {
      return joint
    }
    throw new Error(`Missing Argus bone: ${name}`)
  }
  const pelvis = bone('Pelvis')
  const alternate = model.getObjectByName('Ankle_L') !== undefined
  const createLeg = (side: string) => {
    const hip = bone('Hip' + side)
    const knee = bone('Knee' + side)
    const foot = bone((alternate ? 'Ankle' : 'Foot') + side)

    return { hip, knee, foot, thigh: hip.quaternion.clone(), shin: knee.quaternion.clone(), ankle: foot.quaternion.clone() }
  }
  const legs = [createLeg(alternate ? '_L' : 'L'), createLeg(alternate ? '_R' : 'R')] as const
  const [{ knee, foot }] = legs
  let action: 'slide' | 'jump' | undefined
  let elapsed = 0
  let lift = 0
  let cooldown = 0
  let height = 0
  let applied = false
  let tookOff = false
  let landed = false

  const restore = () => {
    if (applied) {
      pelvis.position.y = height
      for (const { hip, knee, foot, thigh, shin, ankle } of legs) {
        hip.quaternion.copy(thigh)
        knee.quaternion.copy(shin)
        foot.quaternion.copy(ankle)
      }
      applied = false
    }
  }

  return {
    restore,
    get tookOff() {
      return tookOff
    },
    get landed() {
      return landed
    },
    get jumpThrust() {
      const time = elapsed - PREP_SECONDS

      return action === 'jump' && time > 0 ? 1 - MathUtils.smoothstep(time, .04, .24) : 0
    },
    get dashTime() {
      return cooldown
    },
    get sliding() {
      return action === 'slide'
    },
    get active() {
      return action !== undefined
    },
    cancelSlide() {
      if (action === 'slide') {
        action = undefined
      }
    },
    jump() {
      if (action === undefined) {
        lift = 0
        elapsed = 0
        action = 'jump'
      }
    },
    slide(direction: Vector3, yaw: number, dashFactor = 1) {
      if (action === undefined && cooldown <= 0) {
        action = 'slide'
        axis.copy(direction)
        if (axis.lengthSq() === 0) {
          axis.set(-Math.sin(yaw), 0, -Math.cos(yaw))
        }
        axis.multiplyScalar(dashFactor)
        elapsed = 0
        cooldown = dashSeconds
        return true
      }
      return false
    },
    advance(delta: number, displacement: Vector3) {
      tookOff = false
      landed = false
      cooldown = cooldown > delta + 1e-10 ? cooldown - delta : 0
      if (action === 'slide') {
        const before = MathUtils.smoothstep(elapsed, 0, SLIDE_SECONDS)

        elapsed = Math.min(SLIDE_SECONDS, elapsed + delta)
        displacement.copy(axis).multiplyScalar(DISTANCE_METERS * (MathUtils.smoothstep(elapsed, 0, SLIDE_SECONDS) - before))
        if (elapsed + 1e-10 >= SLIDE_SECONDS) {
          action = undefined
        }
      } else if (action === 'jump') {
        const time = elapsed + delta
        const phase = MathUtils.clamp((time - PREP_SECONDS) / FLIGHT_SECONDS, 0, 1)

        const nextLift = 4 * HEIGHT_METERS * phase * (1 - phase)

        tookOff = elapsed < PREP_SECONDS && time >= PREP_SECONDS
        landed = elapsed < TOUCHDOWN && time >= TOUCHDOWN
        elapsed = time
        displacement.y = nextLift - lift
        lift = nextLift
        if (elapsed + 1e-10 >= JUMP_SECONDS) {
          action = undefined
        }
      }
    },
    pose() {
      const phase = MathUtils.clamp((elapsed - PREP_SECONDS) / FLIGHT_SECONDS, 0, 1)
      const tuck = Math.sin(Math.PI * phase)
      const weight = action === 'slide'
        ? MathUtils.smoothstep(elapsed, 0, .15) * (1 - MathUtils.smoothstep(elapsed, SLIDE_SECONDS - .2, SLIDE_SECONDS))
        : .8 * Math.sin(Math.PI * Math.min(elapsed / PREP_SECONDS, 1))
          + .75 * tuck
          + .9 * Math.sin(Math.PI * Math.max(0, elapsed - TOUCHDOWN) / LANDING_SECONDS)
      const thighAngle = -.48 * weight
      const shinAngle = .42 * weight
      // Compensate for the vertical change of both segments to keep the soles grounded.
      const drop = knee.position.y * (Math.cos(thighAngle) - 1) - knee.position.z * Math.sin(thighAngle)
        + foot.position.y * (Math.cos(shinAngle) - 1) - foot.position.z * Math.sin(shinAngle)

      height = pelvis.position.y
      pelvis.position.y -= action === 'jump' ? drop * (1 - tuck) : drop
      for (const { hip, knee, foot, thigh, shin, ankle } of legs) {
        thigh.copy(hip.quaternion)
        shin.copy(knee.quaternion)
        ankle.copy(foot.quaternion)
        hip.rotateX(thighAngle)
        knee.rotateX(shinAngle - thighAngle)
        foot.rotateX(-shinAngle)
      }
      applied = true
    }
  }
}
