import { Box3, MathUtils, Ray, Vector3 } from 'three'

import { ROBOT_ASSETS } from '../../robots/robotCatalog'
import { CANYON_ROCKS } from '../canyon/canyonRocks'
import { canyonHeight } from '../canyon/canyonHeight'
import { BANK, LANDMARKS } from '../canyon/canyonLayout'
import { OUTER_EXTENT, OUTSKIRTS } from './outskirts'
import { HALF_EXTENT } from './ashfallLayout'
import { createAshfallRoutes } from './createAshfallRoutes'

const SLOPES = [-8, 64, 96, 160, 192].map((start, index, starts) => {
  const end = starts[index + 1] ?? 268
  const slope = (canyonHeight(end) - canyonHeight(start)) / (end - start)

  return { start, end, slope, intercept: canyonHeight(start) - start * slope }
})
const AIM_RANGE = 60
const ARENA_RADIUS = 2.25

export const createAshfallBounds = (campaign: boolean | 'canyon' = false) => {
  const canyon = campaign === 'canyon'
  const rocks = canyon ? CANYON_ROCKS : []
  const radius = canyon ? ROBOT_ASSETS.Argus.body.x / 2 : ARENA_RADIUS
  const limit = canyon ? 268 : (campaign ? OUTER_EXTENT : HALF_EXTENT) - radius
  const blocks: Box3[] = []
  const ray = new Ray()
  const hit = new Vector3()
  const previous = new Vector3()
  const obstacle = (x: number, z: number, width: number, depth: number, height: number) => {
    blocks.push(new Box3(
      new Vector3(x - width / 2, 0, z - depth / 2),
      new Vector3(x + width / 2, height, z + depth / 2)
    ))
  }

  if (canyon) {
    obstacle(-BANK - 1, 130, 2, 280, 22)
    obstacle(BANK + 1, 130, 2, 280, 22)
    obstacle(0, -8, BANK * 2, 2, 16)
    obstacle(0, 268, BANK * 2, 2, 16)
    for (const { kind, x, z, width, depth, height } of LANDMARKS) {
      if (kind !== 'rock') {
        obstacle(x, z, width, depth, height + canyonHeight(z))
      }
    }
  } else {
    // Blender's Y axis maps to negative Z in glTF.
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        obstacle(side * 16.5, end * 16.5, 19, 19, 23)
      }
      for (const z of [-11, 16]) {
        obstacle(side * 5.45, z, 2.1, 4.4, 1.7)
      }
      for (const z of [8, -17]) {
        obstacle(side * 5.4, z, 2.45, .68, 1)
      }
    }

    if (campaign) {
      for (const { x, z, width, depth, height } of OUTSKIRTS) {
        obstacle(x, z, width, depth, height)
      }
    }
  }

  return {
    elevation: canyon ? canyonHeight : () => 0,
    routes: createAshfallRoutes(blocks, radius, limit, rocks),
    constrain(position: Vector3, displacement: Vector3) {
      previous.subVectors(position, displacement)
      position.clampScalar(-limit, limit)
      for (const rock of rocks) {
        rock.constrain(position, radius)
      }
      for (const { min, max } of blocks) {
        if (position.x > min.x - radius && position.x < max.x + radius &&
            position.z > min.z - radius && position.z < max.z + radius) {
          if (previous.x <= min.x - radius || previous.x >= max.x + radius) {
            position.x = MathUtils.clamp(previous.x, min.x - radius, max.x + radius)
          } else {
            position.z = MathUtils.clamp(previous.z, min.z - radius, max.z + radius)
          }
        }
      }
      if (canyon) {
        position.y += canyonHeight(position.z) - canyonHeight(previous.z)
      }
      displacement.subVectors(position, previous)
    },
    clearPath(from: Vector3, to: Vector3) {
      const lengthSquared = from.distanceToSquared(to)
      let clear = true

      ray.origin.copy(from)
      ray.origin.y += 1.5
      ray.direction.subVectors(to, from).normalize()
      for (const block of blocks) {
        if (ray.intersectBox(block, hit) && ray.origin.distanceToSquared(hit) < lengthSquared) {
          clear = false
          break
        }
      }
      if (clear) {
        for (const rock of rocks) {
          if (rock.distance(ray) ** 2 < lengthSquared) {
            clear = false
            break
          }
        }
      }
      return clear
    },
    projectAim(eye: Vector3, direction: Vector3, point: Vector3) {
      let distance = AIM_RANGE

      ray.set(eye, direction)
      if (canyon) {
        for (const { start, end, slope, intercept } of SLOPES) {
          const t = (slope * eye.z + intercept - eye.y) / (direction.y - slope * direction.z)
          const z = eye.z + t * direction.z

          if (t >= 0 && t < distance && z >= start && z <= end) {
            distance = t
          }
        }
      } else if (direction.y < 0) {
        distance = Math.min(distance, -eye.y / direction.y)
      }
      for (const block of blocks) {
        if (ray.intersectBox(block, hit)) {
          distance = Math.min(distance, eye.distanceTo(hit))
        }
      }
      for (const rock of rocks) {
        distance = Math.min(distance, rock.distance(ray))
      }
      ray.at(distance, point)
    },
    shortenView(target: Vector3, eye: Vector3) {
      let distance = eye.distanceTo(target)

      ray.origin.copy(target)
      ray.direction.subVectors(eye, target).normalize()
      for (const block of blocks) {
        if (ray.intersectBox(block, hit)) {
          distance = Math.min(distance, target.distanceTo(hit) - .25)
        }
      }
      for (const rock of rocks) {
        distance = Math.min(distance, rock.distance(ray) - .25)
      }
      ray.at(Math.max(0, distance), eye)
    }
  }
}
