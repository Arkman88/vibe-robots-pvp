import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

export const createGroundTexture = (snow: boolean) => {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const map = new DataTexture(pixels, size, size)
  let seed = 71

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4
      const u = x * Math.PI * 2 / size
      const v = y * Math.PI * 2 / size
      const grain = Math.sin(u * 3 + Math.sin(v * 7)) + Math.cos(v * 5 + Math.cos(u * 4))
      const ripple = Math.sin(v * 19 + 3 * Math.sin(u * 2) + grain)
      const stain = Math.max(0, Math.sin(u + v) + Math.cos(u * 2 - v * 3) + grain * .3 - 1)
      let tone = 0

      seed = Math.imul(seed, 1664525) + 1013904223
      tone = snow ? 230 + 6 * grain + 5 * ripple + (seed >>> 28) :
        207 + 9 * grain - 45 * stain + (seed >>> 27)
      pixels.fill(Math.min(255, tone), index, index + 3)
      pixels[index + 3] = 255
    }
  }
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(6, 6)
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}
