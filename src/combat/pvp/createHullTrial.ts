import { HULL_WEAPONS } from './hullWeapons'

export const createHullTrial = (style: keyof typeof HULL_WEAPONS) => {
  const weapon = HULL_WEAPONS[style]
  let shots = 0
  let hits = 0
  let damage = 0

  return {
    weapon,
    shot(hit: boolean) {
      shots++
      hits += Number(hit)
    },
    record(amount: number) {
      damage += amount
    },
    summary() {
      return 'Урон ' + damage + ' · ЛКМ ' + hits + '/' + shots
    }
  }
}
