import { arenas } from '../../src/maps/pvp/arenas'
import { DIFFICULTIES, type Rules } from '../../src/network/rooms'

export const readRules = ({ name, map, mode, capacity, bots, difficulty, access, late }: Record<string, unknown>): Rules => {
  if (typeof name === 'string' && name.trim() && name.length <= 32 &&
      typeof map === 'number' && arenas[map] && (mode === 'duel' || mode === 'teams' || mode === 'solo') &&
      typeof capacity === 'number' && Number.isInteger(capacity) && capacity >= 2 && capacity <= 10 &&
      (mode !== 'duel' || capacity === 2) && (mode !== 'teams' || (capacity >= 4 && capacity % 2 === 0)) &&
      typeof bots === 'number' && Number.isInteger(bots) && bots >= 0 && bots < capacity &&
      typeof difficulty === 'number' && DIFFICULTIES[difficulty] &&
      (access === 'open' || access === 'password' || access === 'code') && typeof late === 'boolean') {
    return { name: name.trim(), map, mode, capacity, bots, difficulty, access, late }
  }
  throw new Error('Проверьте параметры комнаты')
}
