import { Vector3 } from 'three'

import { type SupplyKind } from '../../combat/pvp/createBattleKit'
import { arenaHeight } from './arenaHeight'
import { type Arena } from './arenas'

export const SUPPLY_RADIUS = 2
const RESPAWN_SECONDS = 15

export const createSupplyPoints = (arena: Arena) => {
  const points: { kind: SupplyKind, position: Vector3, remaining: number }[] = []
  const add = (kind: SupplyKind, x: number, z: number) => {
    points.push({ kind, position: new Vector3(x, arenaHeight(arena, x, z), z), remaining: 0 })
  }

  if (arena.deck) {
    for (const { launch } of arena.starts) {
      const angle = launch.angle + .22

      add('support', 47 * Math.sin(angle), 47 * Math.cos(angle))
      add('weapon', 28 * Math.sin(launch.angle), 28 * Math.cos(launch.angle))
    }
    add('weapon', 0, 0)
    add('support', 7, 7)
  } else {
    for (const side of [-1, 1]) {
      add('weapon', -40, 39 * side)
      add('support', 40, 39 * side)
      add('support', -23, 19 * side)
      add('weapon', 23, 19 * side)
      add('weapon', 0, 14 * side)
      add('support', 10 * side, 0)
    }
  }

  return {
    points,
    advance(delta: number) {
      for (const point of points) {
        point.remaining = point.remaining > delta + 1e-9 ? point.remaining - delta : 0
      }
    },
    collect(at: Vector3, receive: (kind: SupplyKind) => boolean) {
      for (const point of points) {
        if (point.remaining === 0 && at.distanceToSquared(point.position) <= SUPPLY_RADIUS ** 2 && receive(point.kind)) {
          point.remaining = RESPAWN_SECONDS
          return true
        }
      }
      return false
    }
  }
}
