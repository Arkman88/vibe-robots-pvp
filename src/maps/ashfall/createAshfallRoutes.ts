import { type Box3, Ray, Vector3 } from 'three'

import { type CanyonRock } from '../canyon/canyonRocks'

type Waypoint = {
  point: Vector3
  edges: Map<Waypoint, number>
  distance: number
  first: Vector3
  visited: boolean
}

type Sight = (from: Vector3, to: Vector3) => boolean

export const createAshfallRoutes = (blocks: Box3[], radius: number, limit: number, rocks: readonly CanyonRock[]) => {
  const walls = blocks.map(block => block.clone().expandByScalar(radius - .001))
  const nodes: Waypoint[] = []
  const ray = new Ray()
  const hit = new Vector3()
  const walkable = (from: Vector3, to: Vector3) => {
    const length = ray.direction.subVectors(to, from).setY(0).length()

    if (Math.max(Math.abs(to.x), Math.abs(to.z)) > limit) {
      return false
    }
    ray.origin.copy(from).setY(0)
    ray.direction.normalize()
    for (const wall of walls) {
      if (ray.intersectBox(wall, hit) && ray.origin.distanceTo(hit) < length) {
        return false
      }
    }
    for (const rock of rocks) {
      if (rock.distance(ray, radius - .001) < length) {
        return false
      }
    }
    return true
  }

  const addPoint = (x: number, z: number) => {
    const point = new Vector3(x, 0, z)

    if (Math.max(Math.abs(x), Math.abs(z)) <= limit && walls.every(wall => wall.containsPoint(point) === false)) {
      const node: Waypoint = { point, first: point, edges: new Map(), distance: Infinity, visited: false }

      for (const other of nodes) {
        if (walkable(point, other.point)) {
          const distance = point.distanceTo(other.point)

          node.edges.set(other, distance)
          other.edges.set(node, distance)
        }
      }
      nodes.push(node)
    }
  }

  // Long streets have no interior corners to mark cover around the junction.
  for (const side of [-1, 1]) {
    addPoint(side * limit, 0)
    addPoint(0, side * limit)
  }

  for (const { x, z, width, depth } of rocks) {
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        addPoint(x + side * (width / 2 + radius), z + end * (depth / 2 + radius))
      }
    }
  }

  // Leave clearance at corners, including where two expanded obstacles overlap.
  for (const { min, max } of blocks) {
    for (const x of [min.x - radius - .1, max.x + radius + .1]) {
      for (const z of [min.z - radius - .1, max.z + radius + .1]) {
        addPoint(x, z)
      }
    }
  }

  return {
    walkable,
    // Dijkstra from the robot to the player or the nearest corner outside their sight.
    next(from: Vector3, player: Vector3, canSee?: Sight) {
      let best = Infinity
      let result: Vector3 | undefined

      for (const node of nodes) {
        node.visited = false
        node.first = node.point
        node.distance = walkable(from, node.point) ? Math.hypot(from.x - node.point.x, from.z - node.point.z) : Infinity
      }
      for (let remaining = nodes.length; remaining > 0; remaining--) {
        let current: Waypoint | undefined

        for (const node of nodes) {
          if (node.visited === false && node.distance < (current?.distance ?? best)) {
            current = node
          }
        }
        if (current === undefined) {
          break
        }
        const { point, distance, first, edges } = current

        current.visited = true
        if (canSee) {
          if (canSee(player, point) === false) {
            return first
          }
        } else if (walkable(point, player)) {
          const total = distance + Math.hypot(player.x - point.x, player.z - point.z)

          if (total < best) {
            best = total
            result = first
          }
        }
        for (const [neighbor, cost] of edges) {
          if (distance + cost < neighbor.distance) {
            neighbor.distance = distance + cost
            neighbor.first = first
          }
        }
      }
      return result
    }
  }
}
