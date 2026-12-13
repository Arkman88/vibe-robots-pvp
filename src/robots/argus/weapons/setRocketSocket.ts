import { type Vector3 } from 'three'

export const setRocketSocket = (position: Vector3, socket: number) => {
  const column = socket % 3 - 1

  position.set(column * .276, .155 + Math.floor(socket / 3) * .253, .68)
}
