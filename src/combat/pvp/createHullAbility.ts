import { Vector3 } from 'three'

import { HULLS } from './balance'

const GUARD_SECONDS = 3
const GUARD_RECHARGE = 9
export const MAX_CHARGES = 3

export const createHullAbility = (style: keyof typeof HULLS) => {
  const { dashMeters, dashSeconds, slideSeconds } = HULLS.spectre
  const recovery = style === 'titan' ? GUARD_SECONDS + GUARD_RECHARGE : HULLS.argus.dashSeconds
  const readyAt: number[] = []
  let elapsed = 0
  const axis = new Vector3()
  let active = 0
  let cooldown = 0
  let held = false

  return {
    get cooldown() {
      return readyAt[0] === undefined ? cooldown : readyAt[0] - elapsed
    },
    get charges() {
      return style === 'spectre' ? undefined : MAX_CHARGES - readyAt.length
    },
    get energy() {
      return style === 'spectre' ? Math.floor(100 * (1 - cooldown / dashSeconds) + 1e-9) : undefined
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
      return active > 0
    },
    get sliding() {
      return held && cooldown < dashSeconds
    },
    control(direction: Vector3, yaw: number, pressed: boolean, dashHeld: boolean) {
      if (style === 'spectre') {
        const started = held === false && dashHeld && cooldown < dashSeconds

        held = dashHeld
        if (this.sliding) {
          axis.copy(direction).normalize()
          if (axis.lengthSq() === 0) {
            axis.set(-Math.sin(yaw), 0, -Math.cos(yaw))
          }
        }
        return started
      }
      if (pressed && active === 0 && readyAt.length < MAX_CHARGES) {
        readyAt.push(elapsed + recovery)
        if (style === 'titan') {
          active = GUARD_SECONDS
        }
        return true
      }
      return false
    },
    advance(delta: number, step: Vector3, dashFactor: number) {
      elapsed += delta
      while (readyAt[0] !== undefined && readyAt[0] <= elapsed + 1e-9) {
        readyAt.shift()
      }
      if (this.sliding) {
        const fraction = Math.min(delta / slideSeconds, 1 - cooldown / dashSeconds)
        const next = cooldown + fraction * dashSeconds

        step.copy(axis).multiplyScalar(dashMeters * fraction * dashFactor)
        cooldown = next >= dashSeconds - 1e-9 ? dashSeconds : next
      } else if (held === false) {
        cooldown = cooldown <= delta + 1e-9 ? 0 : cooldown - delta
      }
      active = active <= delta + 1e-9 ? 0 : active - delta
    }
  }
}
