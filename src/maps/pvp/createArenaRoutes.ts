import { Box3, Ray, Vector3 } from 'three'

import { arenaHeight } from './arenaHeight'
import { type Arena } from './arenas'
import { ARENA_MARGIN, createArenaBounds } from './createArenaBounds'

type Node = { point: Vector3, links: Node[], next?: Node }
const SPACING = 2

export const createArenaRoutes = (arena: Arena) => {
  const { radius, halfDepth } = arena
  const constrain = createArenaBounds(arena)
  const walls = arena.blocks.map(({ x, z, width, depth, angle }) => ({
    center: new Vector3(x, 0, z), angle,
    box: new Box3(new Vector3(-width / 2, -1, -depth / 2), new Vector3(width / 2, 1, depth / 2))
      .expandByScalar(ARENA_MARGIN)
  }))
  const ray = new Ray()
  const up = new Vector3(0, 1, 0)
  const nodes: Node[] = []
  const grid = new Map<number, Node>()
  const width = radius * 2 + 1
  const offsets = [SPACING, SPACING * width]
  const queue: Node[] = []
  const position = new Vector3()
  const step = new Vector3()
  let goal: Node | undefined

  const clear = (from: Vector3, to: Vector3) => {
    const distance = step.subVectors(to, from).setY(0).length()
    let open = true

    for (const { center, angle, box } of walls) {
      ray.origin.subVectors(from, center).setY(0).applyAxisAngle(up, -angle)
      ray.direction.copy(step).normalize().applyAxisAngle(up, -angle)
      if (ray.intersectBox(box, position) && ray.origin.distanceTo(position) <= distance) {
        open = false
        break
      }
    }
    if (open) {
      position.copy(to)
      position.y = from.y
      constrain(position, step)
    }
    return open && position.distanceToSquared(to) < .000001
  }

  const closest = (from: Vector3) => {
    let nearest: Node | undefined
    let best = Infinity

    for (const node of nodes) {
      const distance = from.distanceToSquared(node.point)

      if (distance < best && distance <= 36 && clear(from, node.point)) {
        nearest = node
        best = distance
      }
    }
    return nearest
  }

  for (let z = -halfDepth + 2; z < halfDepth; z += SPACING) {
    for (let x = -radius + 2; x < radius; x += SPACING) {
      const key = z * width + x
      const point = new Vector3(x, arenaHeight(arena, x, z), z)
      const node: Node = { point, links: [] }

      grid.set(key, node)
      for (const offset of offsets) {
        const other = grid.get(key - offset)

        if (other && clear(point, other.point) && clear(other.point, point)) {
          node.links.push(other)
          other.links.push(node)
        }
      }
    }
  }
  for (const node of grid.values()) {
    if (node.links.length > 0) {
      nodes.push(node)
    }
  }
  grid.clear()

  return {
    clear,
    track(player: Vector3) {
      const root = closest(player)

      if (root && root !== goal) {
        goal = root
        for (const node of nodes) {
          node.next = undefined
        }
        root.next = root
        queue.length = 0
        queue.push(root)
        // One reverse search serves every pursuer until the player changes cells.
        for (const node of queue) {
          for (const neighbor of node.links) {
            if (neighbor.next === undefined) {
              neighbor.next = node
              queue.push(neighbor)
            }
          }
        }
      }
    },
    next(from: Vector3, player: Vector3) {
      if (clear(from, player)) {
        return player
      }
      let node = closest(from)

      while (node?.next && node !== node.next && from.distanceToSquared(node.next.point) <= 100 && clear(from, node.next.point)) {
        node = node.next
      }
      return node?.point ?? player
    }
  }
}
