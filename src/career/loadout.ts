import { type Primary } from '../robots/argus/weapons/primaryWeapons'

import { type ModuleId } from './modules'

export const TALENTS = [
  { id: 'dash', name: 'Разгон', effect: 'Откат рывка −10%' },
  { id: 'health', name: 'Запас', effect: 'Прочность +10%' },
  { id: 'timer', name: 'Таймер', effect: 'Откат модуля −10%' }
] as const

export type Talent = typeof TALENTS[number]['id']
export type Loadout = { weapon: Primary, talents: readonly Talent[], modules?: readonly ModuleId[] }
export const BASIC_LOADOUT: Loadout = { weapon: 'Bullet', talents: [] }
