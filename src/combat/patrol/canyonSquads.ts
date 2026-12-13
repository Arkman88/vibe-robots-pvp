export const ROLES = {
  scout: { name: 'Разведчик', hp: 310, speed: 3.9, reach: 11, damage: 230, interval: 1.3 },
  assault: { name: 'Штурмовик', hp: 440, speed: 2.7, reach: 13, damage: 320, interval: 1.4 },
  sniper: { name: 'Снайпер', hp: 260, speed: 2.3, reach: 28, maxHpFraction: .5, interval: 2.8 },
  support: { name: 'Поддержка', hp: 300, speed: 2.6, reach: 13, damage: 210, interval: 1.4 },
  guardian: { name: 'Щитовик', hp: 520, speed: 2.2, reach: 9, damage: 290, interval: 1.7 },
  hammer: { name: 'Молот', hp: 3500, speed: 2.8, reach: 16, damage: 440, interval: 1.8, stompDamage: 400, stompRadius: 6 }
} as const

export type PatrolRole = keyof typeof ROLES
type Deployment = [role: PatrolRole, x: number, z: number, patrolX?: number]

export const CANYON_SQUADS: readonly { name: string, members: Deployment[] }[] = [
  { name: 'Дозор', members: [['scout', -6, 21, -1]] },
  { name: 'Застава', members: [['scout', -9, 43, -2], ['scout', 3, 39, 10], ['assault', -5, 53]] },
  { name: 'Перевал', members: [['sniper', 5, 94], ['assault', 3, 78]] },
  { name: 'Насосная', members: [['assault', 4, 125], ['assault', -3, 136, 8], ['support', 6, 143]] },
  { name: 'Ворота', members: [['guardian', 0, 211], ['scout', -1.85, 213], ['scout', 1.85, 213]] },
  { name: 'Цитадель', members: [['hammer', 0, 250]] }
]
