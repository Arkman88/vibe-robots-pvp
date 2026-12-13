import { AdditiveBlending, CylinderGeometry, Mesh, MeshBasicMaterial, type Object3D, type Scene, Vector3 } from 'three'

import { ROBOT_ASSETS } from './robotCatalog'

export const createAssaultBeam = (scene: Scene, sensor: Object3D) => {
  const { node, offset, seconds } = ROBOT_ASSETS.Assault.beam
  const emitter = sensor.parent?.getObjectByName(node)
  const origin = new Vector3()
  const end = new Vector3()
  const geometry = new CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2)
  const core = new Mesh(geometry, new MeshBasicMaterial({ color: 0xa5f6ff, toneMapped: false }))
  const glow = new Mesh(geometry, new MeshBasicMaterial({
    color: 0x168aff, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false
  }))
  let remaining = 0

  const start = () => {
    if (emitter) {
      return emitter.localToWorld(origin.set(...offset))
    }
    throw new Error('Missing Assault beam emitter')
  }
  const draw = () => {
    const point = start()
    const fraction = remaining / seconds
    const radius = .025 + .028 * fraction

    core.position.lerpVectors(point, end, .5)
    core.lookAt(end)
    core.scale.set(radius, radius, point.distanceTo(end))
    glow.material.opacity = .55 * fraction
  }
  const clear = () => {
    remaining = 0
    core.visible = false
  }

  clear()
  glow.scale.set(2.6, 2.6, 1)
  core.add(glow)
  scene.add(core)
  return {
    start, clear,
    fire(destination: Vector3) {
      end.copy(destination)
      remaining = seconds
      core.visible = true
      draw()
    },
    update(delta: number) {
      if (remaining > 0) {
        remaining -= delta
        if (remaining > 0) {
          draw()
        } else {
          clear()
        }
      }
    },
    dispose() {
      core.removeFromParent()
      core.material.dispose()
      glow.material.dispose()
      geometry.dispose()
    }
  }
}
