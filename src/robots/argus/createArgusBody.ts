import { Box3, Vector3 } from 'three'

const BODY_SIZE = new Vector3(1.85, 3.2, 1.5)

export const createArgusBody = () => {
  const center = new Vector3()
  const hitbox = new Box3()

  return {
    center,
    hitbox,
    sync(position: Vector3) {
      center.copy(position)
      center.y += BODY_SIZE.y / 2
      hitbox.setFromCenterAndSize(center, BODY_SIZE)
    }
  }
}
