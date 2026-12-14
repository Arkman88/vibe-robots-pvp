import { type Vector3 } from 'three'

import { type Arena } from './arenas'
import { arenaHeight } from './arenaHeight'

export const ARENA_MARGIN = 1.6

export const createArenaBounds = (arena: Arena) => {
  const { radius, halfDepth, blocks, deck } = arena
  const walls = blocks.map(({ x, z, angle, width, depth }) => ({
    x, z, cosine: Math.cos(angle), sine: Math.sin(angle), halfX: width / 2 + ARENA_MARGIN, halfZ: depth / 2 + ARENA_MARGIN
  }))
  const open = (x: number, z: number, y: number) => {
    const inside = deck ? Math.hypot(x, z) <= radius - ARENA_MARGIN :
      Math.abs(x) <= radius - ARENA_MARGIN && Math.abs(z) <= halfDepth - ARENA_MARGIN

    return inside && Math.abs(arenaHeight(arena, x, z) - y) <= .51 &&
      walls.every(wall => Math.abs((x - wall.x) * wall.cosine - (z - wall.z) * wall.sine) >= wall.halfX ||
        Math.abs((x - wall.x) * wall.sine + (z - wall.z) * wall.cosine) >= wall.halfZ)
  }

  return (position: Vector3, step: Vector3) => {
    const startX = position.x - step.x
    const startZ = position.z - step.z
    const ground = arenaHeight(arena, startX, startZ)
    const count = Math.max(1, Math.ceil(Math.hypot(step.x, step.z) / .4))
    let x = startX
    let z = startZ
    let lift = 0

    for (let i = 0; i < count; i++) {
      const nextX = x + step.x / count
      const nextZ = z + step.z / count

      if (open(nextX, z, arenaHeight(arena, x, z))) {
        x = nextX
      }
      if (open(x, nextZ, arenaHeight(arena, x, z))) {
        z = nextZ
      }
    }
    lift = arenaHeight(arena, x, z) - ground
    step.set(x - startX, step.y + lift, z - startZ)
    position.set(x, position.y + lift, z)
  }
}
