import {
  BoxGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, SRGBColorSpace
} from 'three'

import { type Arena } from './arenas'

export const createHelipad = ({ half, height }: NonNullable<Arena['deck']>) => {
  const size = 512
  const pixels = new Uint8Array(size * size * 4)
  const map = new DataTexture(pixels, size, size)
  const mesh = new Mesh(
    new BoxGeometry(half * 2, height, half * 2),
    new MeshStandardMaterial({ map, roughness: .86 })
  )

  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = Math.abs((column + .5) / size * 2 - 1) * half
      const z = Math.abs((row + .5) / size * 2 - 1) * half
      const radius = Math.hypot(x, z)
      const letter = (Math.abs(x - 2) < .425 && z < 3) || (x < 2 && z < .425)
      const painted = letter || (radius > 6.15 && radius < 6.5)
      const color = painted ? 0xf4f3da : radius <= 6.15 ? 0x263d53 : 0x658398
      const offset = (row * size + column) * 4

      pixels[offset] = color >> 16
      pixels[offset + 1] = color >> 8
      pixels[offset + 2] = color
      pixels[offset + 3] = 255
    }
  }
  map.colorSpace = SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  mesh.position.y = height / 2
  mesh.receiveShadow = true
  mesh.castShadow = true
  mesh.geometry.clearGroups()
  // Only the upward face carries the landing markings.
  for (const face of [0, 1, 3, 4, 5]) {
    for (let corner = 0; corner < 4; corner++) {
      mesh.geometry.attributes.uv?.setXY(face * 4 + corner, 0, 0)
    }
  }

  return {
    mesh,
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
      map.dispose()
    }
  }
}
