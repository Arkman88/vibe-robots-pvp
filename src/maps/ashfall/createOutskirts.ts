import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three'

import { OUTER_EXTENT, OUTSKIRTS } from './outskirts'

export const createOutskirts = () => {
  const geometry = new BoxGeometry()
  const material = new MeshStandardMaterial({ roughness: .94 })
  const mesh = new InstancedMesh(geometry, material, OUTSKIRTS.length + 1)
  const matrix = new Matrix4()
  const size = OUTER_EXTENT * 2

  mesh.setMatrixAt(0, matrix.makeScale(size, 1, size).setPosition(0, -.51, 0))
  mesh.setColorAt(0, new Color(0x514c48))
  OUTSKIRTS.forEach(({ x, z, width, depth, height, color }, index) => {
    mesh.setMatrixAt(index + 1, matrix.makeScale(width, height, depth).setPosition(x, height / 2, z))
    mesh.setColorAt(index + 1, new Color(color))
  })
  mesh.castShadow = true
  mesh.receiveShadow = true
  return {
    mesh,
    dispose() {
      mesh.removeFromParent()
      mesh.dispose()
      geometry.dispose()
      material.dispose()
    }
  }
}
