import { MODULES } from './balance'

export const SHOTS = {
  Vulcan: { color: 0xffb32c, size: .16, radius: .027 },
  Prism: { color: 0x23edff, size: .18, radius: .052 },
  Needle: { color: 0x288cff, size: .28, radius: .066 }
}

export const createModuleGun = (id: keyof typeof SHOTS) => {
  const { range, cooldown } = MODULES[id]
  const { Vulcan, Prism, Needle } = MODULES
  const rate = id === 'Prism' ? Prism.ticksPerSecond : Vulcan.shotsPerSecond
  const capacity = id === 'Needle' ? 1 : rate * MODULES[id].duration
  let rounds = capacity
  let reload = 0
  let delay = 0
  let charge = 0
  let chain = 0
  let locked: object | undefined
  let emitting = false
  let damage = 0
  let version = 0
  const prismDamage = () => (Prism.initialDps + (Prism.finalDps - Prism.initialDps) *
    (Math.max(1, chain) - .5) / capacity) / rate

  return {
    id, range, capacity, cooldown, effect: SHOTS[id],
    penetration: id === 'Needle' ? Needle.penetration : 0,
    get sequence() {
      return capacity - rounds - 1
    },
    get spread() {
      return id === 'Vulcan' ? Vulcan.spread * Math.max(0, 1 - (chain - 1) / Vulcan.focusShots) : 0
    },
    get beam() {
      return emitting
    },
    get power() {
      return chain / capacity
    },
    contact(target: object | undefined, fired: boolean) {
      if (id === 'Prism' && (target === undefined || target !== locked)) {
        locked = target
        chain = target && fired ? 1 : 0
        damage = prismDamage()
      }
    },
    get damage() {
      return damage
    },
    get ready() {
      return reload === 0
    },
    get version() {
      return version
    },
    snapshot() {
      return { rounds, capacity, cooldown, remaining: Math.ceil(reload * 10 - 1e-9) / 10, charge: charge / Needle.charge }
    },
    update(delta: number, pressed: boolean) {
      const available = Math.max(0, delta - reload)
      const previous = Math.ceil(reload * 10 - 1e-9)
      const before = Math.floor(charge * 10)

      if (pressed === false || reload > 0) {
        emitting = false
        chain = 0
        locked = undefined
      }
      if (reload > 0) {
        reload = reload > delta + 1e-9 ? reload - delta : 0
        if (reload === 0) {
          rounds = capacity
        }
      }
      if (delay > 0) {
        delay -= delta
      }
      if (id === 'Needle') {
        charge = pressed && reload === 0 ? charge + available : 0
      }
      if (previous !== Math.ceil(reload * 10 - 1e-9) || before !== Math.floor(charge * 10)) {
        version++
      }
      if (pressed && reload === 0 && delay <= 1e-9 && (id !== 'Needle' || charge + 1e-9 >= Needle.charge)) {
        chain++
        emitting = id === 'Prism'

        damage = id === 'Needle' ? Needle.damage : id === 'Vulcan' ? Vulcan.damage : prismDamage()
        delay += 1 / rate
        charge = 0
        rounds--
        if (rounds === 0) {
          reload = cooldown
        }
        version++
        return true
      }
      if (delay < 0) {
        delay = 0
      }
      return false
    }
  }
}
