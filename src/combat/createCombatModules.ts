import { MODULES, type ModuleId } from '../career/modules'

const { Dome, Satellite } = MODULES

export const createCombatModules = () => {
  const listeners = new Set<() => void>()
  let equipped: ModuleId | undefined
  let factor = 1
  let cooldown = 0
  let duration = 0
  let barrier = 0
  let snapshot: ModuleStatus = { equipped, remaining: 0, activeSeconds: 0, barrier }

  const publish = () => {
    const remaining = cooldown > 0 ? Math.ceil(cooldown * 10 - 1e-9) / 10 : 0
    const activeSeconds = barrier > 0 ? Math.ceil(duration * 10 - 1e-9) / 10 : 0

    if (snapshot.activeSeconds !== activeSeconds || snapshot.equipped !== equipped || snapshot.remaining !== remaining || snapshot.barrier !== barrier) {
      snapshot = { equipped, remaining, activeSeconds, barrier }
      for (const notify of listeners) {
        notify()
      }
    }
  }

  return {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    getSnapshot: () => snapshot,
    reset(module?: ModuleId, cooldownFactor = 1) {
      equipped = module
      factor = cooldownFactor
      duration = 0
      cooldown = 0
      barrier = 0
      publish()
    },
    activate() {
      if (equipped === 'Dome' && cooldown === 0) {
        cooldown = Dome.cooldown * factor
        duration = Dome.duration
        barrier = Dome.barrier
        publish()
        return true
      }
      return false
    },
    absorb(amount: number) {
      const absorbed = Math.min(amount, barrier)

      if (absorbed > 0) {
        barrier -= absorbed
        publish()
      }
      return amount - absorbed
    },
    primaryHit() {
      if (equipped === 'Satellite' && cooldown === 0) {
        cooldown = Satellite.cooldown
        publish()
        return true
      }
      return false
    },
    update(delta: number) {
      if (cooldown > 0) {
        cooldown = cooldown > delta + 1e-9 ? cooldown - delta : 0
        duration = duration > delta + 1e-9 ? duration - delta : 0
        if (duration === 0) {
          barrier = 0
        }
        publish()
      }
    }
  }
}

type ModuleStatus = { equipped: ModuleId | undefined, remaining: number, activeSeconds: number, barrier: number }
export type CombatModules = ReturnType<typeof createCombatModules>
