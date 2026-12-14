import { MathUtils, Vector3 } from 'three'

import { HULLS } from './balance'

const SLIDE_SECONDS = .3
const GUARD_SECONDS = 3
const GUARD_RECHARGE = 9

export const createHullAbility = (style: 'spectre' | 'titan') => {
  const { dashMeters, dashSeconds } = HULLS[style]
  const axis = new Vector3()
  let active = 0
  let cooldown = 0

  return {
    get cooldown() {
      return cooldown
    },
    get active() {
      return active
    },
    get mobility() {
      return this.guarding ? .5 : 1
    },
    get damageFactor() {
      return this.guarding ? .5 : 1
    },
    get guarding() {
      return style === 'titan' && active > 0
    },
    get sliding() {
      return style === 'spectre' && active > 0
    },
    activate(direction: Vector3, yaw: number) {
      if (cooldown === 0) {
        if (style === 'spectre') {
          axis.copy(direction).normalize()
          if (axis.lengthSq() === 0) {
            axis.set(-Math.sin(yaw), 0, -Math.cos(yaw))
          }
          active = SLIDE_SECONDS
          cooldown = dashSeconds
        } else {
          active = GUARD_SECONDS
          cooldown = GUARD_RECHARGE
        }
        return true
      }
      return false
    },
    advance(delta: number, step: Vector3) {
      const next = active <= delta + 1e-9 ? 0 : active - delta

      if (this.sliding) {
        const fraction = MathUtils.smoothstep(active, 0, SLIDE_SECONDS) - MathUtils.smoothstep(next, 0, SLIDE_SECONDS)

        step.copy(axis).multiplyScalar(dashMeters * fraction)
      }
      active = next
      cooldown = cooldown <= delta + 1e-9 ? 0 : cooldown - delta
    }
  }
}
