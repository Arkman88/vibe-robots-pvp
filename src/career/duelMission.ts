export const DUEL_MISSION = {
  id: '01',
  title: 'Дуэль',
  robot: 'Argus',
  arena: 'Ashfall',
  count: 1,
  firstXp: 100,
  repeatXp: 25,
  unlocks: ['Купол', 'Спутник'],
  kit: { x: -12, z: 0, radius: 1.5, hp: 180 }
} as const

export const XP_LIMIT = 600
export const XP_PER_LEVEL = 100
