import { PRIMARY_WEAPONS, ROCKET_DAMAGE, ROCKET_SPEED } from '../../robots/argus/weapons/primaryWeapons'

const { Bullet } = PRIMARY_WEAPONS

export const HULL_WEAPONS = {
  argus: {
    name: Bullet.name, damage: Bullet.damage, rate: 1 / Bullet.interval, ability: 'Рывок',
    secondary: { name: 'Ракеты', damage: ROCKET_DAMAGE, speed: ROCKET_SPEED, count: 1, gap: 0, cooldown: 0 }
  },
  spectre: {
    name: 'Спаренные автоматы', damage: 3, rate: 15, ability: 'Скольжение',
    secondary: { name: 'Тройной импульс', damage: 10, speed: 60, count: 3, gap: .1, cooldown: .45 }
  },
  titan: {
    name: 'Тяжёлая пушка', damage: 7, rate: 5, ability: 'Укрепление',
    secondary: { name: 'Плазма', damage: 48, speed: 18, count: 1, gap: 0, cooldown: 1.2, radius: 5, splash: 32 }
  }
} as const
