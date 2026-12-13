import { DoubleSide, Mesh, MeshLambertMaterial, type Object3D } from 'three'

import { SECTION } from './canyonLayout'
import { buildCanyonSection } from './buildCanyonSection'

export const createCanyonStream = (parent: Object3D) => {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const loaded = new Map<number, Mesh>()
  let center = Infinity
  const release = (id: number, mesh: Mesh) => {
    mesh.removeFromParent()
    mesh.geometry.dispose()
    loaded.delete(id)
  }
  const clear = () => {
    loaded.forEach((mesh, id) => release(id, mesh))
    center = Infinity
  }

  return {
    clear,
    update(z: number) {
      const next = Math.floor(z / SECTION)
      const crossed = z < center * SECTION - 3 || z >= (center + 1) * SECTION + 3

      // Two sections on each side cover fog range plus maximum camera offset.
      if (crossed && next !== center) {
        center = next
        for (const [id, mesh] of loaded) {
          if (Math.abs(id - center) > 2) {
            release(id, mesh)
          }
        }
        for (let id = Math.max(-1, center - 2); id <= Math.min(8, center + 2); id++) {
          if (loaded.has(id) === false) {
            const mesh = new Mesh(buildCanyonSection(id), material)

            mesh.receiveShadow = true
            loaded.set(id, mesh)
            parent.add(mesh)
          }
        }
      }
    },
    dispose() {
      clear()
      material.dispose()
    }
  }
}
