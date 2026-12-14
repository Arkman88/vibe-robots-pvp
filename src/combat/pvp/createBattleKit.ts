import { HULL_WEAPONS } from './hullWeapons'
import { HULLS } from './balance'
import { createModuleGun } from './createModuleGun'
import { createPvpBoost } from './createPvpBoost'
import { getPvpStats } from './getPvpStats'

export const DROPS = {
  weapon: ['Vulcan', 'Prism', 'Needle'],
  support: ['Bastion', 'Regenerator', 'Boost']
} as const
export type SupplyKind = keyof typeof DROPS
type Drop = typeof DROPS[SupplyKind][number]

export const createBattleKit = (style: keyof typeof HULLS) => {
  const slots: Drop[] = []
  const stats = getPvpStats(style, slots)
  const guns = new Map<number, ReturnType<typeof createModuleGun>>()
  let boost = createPvpBoost(stats)
  let selected = 1
  let version = 0

  return {
    stats, primary: HULL_WEAPONS[style],
    get selected() {
      return selected
    },
    get weapon() {
      return guns.get(selected)
    },
    get version() {
      return version
    },
    snapshot() {
      return slots.map((id, index) => ({ id, ammo: guns.get(index + 2)?.snapshot() }))
    },
    select(slot: number) {
      if (slot === 1 || guns.has(slot)) {
        selected = slot
      } else if (slots[slot - 2] === 'Boost') {
        boost.activate(slot - 1)
      }
    },
    choose(distance: number) {
      selected = 1
      for (const [slot, gun] of guns) {
        if (gun.ready && distance <= gun.range) {
          selected = slot
          break
        }
      }
    },
    updateWeapons(delta: number, pressed: boolean) {
      let fired = false

      for (const [slot, gun] of guns) {
        const before = gun.version

        if (gun.update(delta, pressed && selected === slot)) {
          fired = true
        }
        if (gun.version !== before) {
          version++
        }
      }
      return fired
    },
    get slots(): readonly Drop[] {
      return slots
    },
    get boost() {
      return boost
    },
    get full() {
      return slots.length === 3
    },
    collect(kind: SupplyKind, random = Math.random) {
      if (this.full === false) {
        const choices = DROPS[kind].filter(id => slots.includes(id) === false)
        const id = choices[Math.floor(random() * choices.length)]

        if (id) {
          slots.push(id)
          Object.assign(stats, getPvpStats(style, slots))
          if (id === 'Vulcan' || id === 'Prism' || id === 'Needle') {
            guns.set(slots.length + 1, createModuleGun(id))
          }
          if (id === 'Boost') {
            boost = createPvpBoost(stats)
          }
          return id
        }
      }
    }
  }
}
