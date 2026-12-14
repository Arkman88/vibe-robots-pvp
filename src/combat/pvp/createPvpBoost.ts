import { MODULES } from './balance'
import { type getPvpStats } from './getPvpStats'

export const createPvpBoost = ({ boostSlot, cooldownFactor }: ReturnType<typeof getPvpStats>) => {
  const { duration, cooldown, bonus } = MODULES.Boost
  const recovery = cooldown * cooldownFactor
  let remaining = 0

  return {
    activate(slot: number) {
      if (boostSlot > 0 && slot === boostSlot && remaining === 0) {
        remaining = duration + recovery
      }
    },
    get seconds() {
      return Math.ceil(remaining > recovery ? remaining - recovery : remaining)
    },
    get dashFactor() {
      return remaining > recovery ? 1 + bonus : 1
    },
    get active() {
      return remaining > recovery
    },
    advance(delta: number) {
      const boosted = Math.min(delta, Math.max(0, remaining - recovery))
      const next = remaining - delta

      remaining = next < 1e-9 ? 0 : Math.abs(next - recovery) < 1e-9 ? recovery : next
      return delta > 0 ? 1 + bonus * boosted / delta : 1
    }
  }
}
