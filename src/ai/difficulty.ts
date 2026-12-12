export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const
export type Difficulty = typeof DIFFICULTIES[number]
export type Battle = { count: number, difficulty: Difficulty }
export const DEFAULT_DIFFICULTY: Difficulty = 'normal'

export const AI_PROFILES = {
  easy: { reactionSeconds: .28, burstInterval: 2.3, rocketInterval: 5 },
  normal: { reactionSeconds: .12, burstInterval: 1.6, rocketInterval: 3 },
  hard: { reactionSeconds: .07, burstInterval: 1.15, rocketInterval: 2.2 }
} as const
