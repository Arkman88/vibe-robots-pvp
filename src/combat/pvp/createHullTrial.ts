import { PRIMARY_WEAPONS } from '../../robots/argus/weapons/primaryWeapons'
import { HULLS } from './balance'

const { Bullet } = PRIMARY_WEAPONS

export const TRIAL_WEAPONS = {
  argus: { damage: Bullet.damage, rate: 1 / Bullet.interval, ability: 'Рывок' },
  spectre: { damage: 3, rate: 15, ability: 'Скольжение' },
  titan: { damage: 7, rate: 5, ability: 'Укрепление' }
} as const

export const createHullTrial = (style: keyof typeof HULLS) => {
  const weapon = TRIAL_WEAPONS[style]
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
