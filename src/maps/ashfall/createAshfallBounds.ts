import { Box3, MathUtils, Ray, Vector3 } from 'three'

import { HALF_EXTENT } from './ashfallLayout'
import { createAshfallRoutes } from './createAshfallRoutes'

const AIM_RANGE = 60
const RADIUS = 2.25
const LIMIT = HALF_EXTENT - RADIUS

export const createAshfallBounds = () => {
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

  return {
    routes: createAshfallRoutes(blocks, RADIUS, LIMIT),
    constrain(position: Vector3, displacement: Vector3) {
      previous.subVectors(position, displacement)
      position.clampScalar(-LIMIT, LIMIT)
      for (const { min, max } of blocks) {
        if (position.x > min.x - RADIUS && position.x < max.x + RADIUS &&
            position.z > min.z - RADIUS && position.z < max.z + RADIUS) {
          if (previous.x <= min.x - RADIUS || previous.x >= max.x + RADIUS) {
            position.x = MathUtils.clamp(previous.x, min.x - RADIUS, max.x + RADIUS)
          } else {
            position.z = MathUtils.clamp(previous.z, min.z - RADIUS, max.z + RADIUS)
          }
        }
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
      return clear
    },
    projectAim(eye: Vector3, direction: Vector3, point: Vector3) {
      let distance = AIM_RANGE

      ray.set(eye, direction)
      if (direction.y < 0) {
        distance = Math.min(distance, -eye.y / direction.y)
      }
      for (const block of blocks) {
        if (ray.intersectBox(block, hit)) {
          distance = Math.min(distance, eye.distanceTo(hit))
        }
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
      ray.at(distance, eye)
    }
  }
}
