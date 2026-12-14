import { type Vector3 } from 'three'

import { type Landing } from './arenas'

export const createArenaDrop = ({ x, z, launch }: Landing, position: Vector3) => {
  const hold = .6
  const duration = 1.2
  const lift = 4.5
  let elapsed = 0

  position.set(launch.x, launch.y, launch.z)

  return (delta: number) => {
    const time = Math.min(1, Math.max(0, (elapsed + delta - hold) / duration))

    elapsed += delta
    position.set(
      launch.x + (x - launch.x) * time,
      launch.y * (1 - time) + 4 * lift * time * (1 - time),
      launch.z + (z - launch.z) * time
    )
    return time >= 1
  }
}
