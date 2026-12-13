import { Object3D } from 'three'

import { ROCKETS } from '../robots/argus/weapons/createArgusAmmo'
import { setRocketSocket } from '../robots/argus/weapons/setRocketSocket'
import { createPreviewSalvo } from './createPreviewSalvo'

export const createArgusSalvo = (scene: Object3D) => {
  const sensor = scene.getObjectByName('Sensor')

  if (sensor) {
    const sockets = Array.from({ length: ROCKETS }, (_, index) => {
      const socket = new Object3D()

      setRocketSocket(socket.position, index)
      // The shared salvo follows the local -Y axis of each round.
      socket.rotation.x = -Math.PI / 2
      return socket
    })
    const salvo = createPreviewSalvo(scene, sockets)

    sensor.add(...sockets)
    return {
      rocket: salvo.rocket,
      reset: salvo.reset,
      update: salvo.update,
      get ready() {
        return salvo.ready
      },
      dispose() {
        sensor.remove(...sockets)
        salvo.dispose()
      }
    }
  }
  throw new Error('У Argus отсутствует узел Sensor')
}
