import { Box3, Vector3 } from 'three'

import { ROBOT_ASSETS, type Robot } from './robotCatalog'

export const createRobotBody = (robot: Robot) => {
  const { body } = ROBOT_ASSETS[robot]
  const center = new Vector3()
  const hitbox = new Box3()

  return {
    center,
    hitbox,
    sync(position: Vector3) {
      center.copy(position)
      center.y += body.y / 2
      hitbox.setFromCenterAndSize(center, body)
    }
  }
}
