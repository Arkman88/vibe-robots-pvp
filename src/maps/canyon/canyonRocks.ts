import { type Ray, type Vector3 } from 'three'

import { canyonHeight } from './canyonHeight'
import { LANDMARKS } from './canyonLayout'

// The same convex base drives the visible lower faces, motion, sight and navigation.
export const CANYON_ROCKS = LANDMARKS.filter(({ kind }) => kind === 'rock').map(({ x, z, width, depth, height }) => {
  const top = canyonHeight(z) + height
  const vertices = Array.from({ length: 8 }, (_, i) => {
    const angle = i * Math.PI / 4 + Math.sin(z + i) * .11

    return { x: x + Math.cos(angle) * width / 2, z: z + Math.sin(angle) * depth / 2 }
  })
  const faces = vertices.map((a, i) => {
    const b = vertices[(i + 1) % vertices.length] ?? a
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const nx = (b.z - a.z) / length
    const nz = (a.x - b.x) / length

    return { a, b, nx, nz, offset: nx * a.x + nz * a.z }
  })

  return {
    x, z, width, depth, height, faces,
    constrain(position: Vector3, radius: number) {
      let nearest = Infinity
      let normalX = 0
      let normalZ = 0

      if (Math.abs(position.x - x) <= width / 2 + radius * 2 && Math.abs(position.z - z) <= depth / 2 + radius * 2) {
        for (const { nx, nz, offset } of faces) {
          const penetration = offset + radius - nx * position.x - nz * position.z

          if (penetration < nearest) {
            nearest = penetration
            normalX = nx
            normalZ = nz
          }
        }
        if (nearest > 0) {
          position.x += normalX * nearest
          position.z += normalZ * nearest
        }
      }
    },
    // Clip the ray against each half-space of the rock prism.
    distance({ origin, direction }: Ray, radius = 0) {
      let enter = 0
      let exit = Infinity

      if (direction.y !== 0) {
        const t = (top - origin.y) / direction.y

        if (direction.y > 0) {
          exit = t
        } else {
          enter = Math.max(0, t)
        }
      } else if (origin.y > top) {
        exit = -1
      }
      for (const { nx, nz, offset } of faces) {
        const gap = offset + radius - nx * origin.x - nz * origin.z
        const speed = nx * direction.x + nz * direction.z

        if (speed < 0) {
          enter = Math.max(enter, gap / speed)
        } else if (speed > 0) {
          exit = Math.min(exit, gap / speed)
        } else if (gap < 0) {
          exit = -1
        }
        if (enter > exit) {
          break
        }
      }
      return enter <= exit ? enter : Infinity
    }
  }
})

export type CanyonRock = typeof CANYON_ROCKS[number]
