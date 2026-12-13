export const ENERGY = 6
export const MODULES = {
  Capacitor: { name: 'Конденсатор', mount: 'Mount_Core', slot: 'Центр спины', cost: 2, extraSeconds: 4 },
  Dome: { name: 'Купол', mount: 'Mount_L', slot: 'Левое плечо', cost: 3, cooldown: 18, barrier: 200, duration: 4 },
  Satellite: { name: 'Спутник', mount: 'Mount_R', slot: 'Правое плечо', cost: 4, cooldown: 2, damage: 24 }
} as const

export type ModuleId = keyof typeof MODULES
export const MODULE_IDS = ['Dome', 'Satellite', 'Capacitor'] as const
