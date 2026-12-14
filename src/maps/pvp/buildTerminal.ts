import { type Block } from './arenas'
import { type Builder } from './createArenaScenery'

const COLORS = [0xa33e29, 0x205576, 0x218178, 0xc09137, 0x703b38, 0xd4cab0] as const
const STEEL = 0x28343d
const YELLOW = 0xf8ad29

export const buildTerminal = ({ origin, part }: Builder, blocks: Block[], radius: number, halfDepth: number) => {
  part(0x205368, 0, -2.8, 0, 420, 1, 420)
  for (let i = -40; i <= 40; i += 8) {
    part(0x393e42, i, .004, 0, .05, .008, halfDepth * 2)
    part(0x393e42, 0, .005, i, radius * 2, .01, .05)
  }
  for (const side of [-1, 1]) {
    part(YELLOW, 0, .014, side * (halfDepth - 1), radius * 2, .02, .21)
    part(STEEL, 0, -.9, side * halfDepth, radius * 2, 1.6, .32)
    for (let i = -44; i <= 44; i += 4) {
      part(STEEL, i, -1, side * (halfDepth + .3), .85, 2.6, .85, 'round')
      part(YELLOW, i, .32, side * (halfDepth + .3), .95, .15, .95, 'round')
    }
  }
  for (let i = 0; i < 220; i++) {
    const x = (i % 2 ? 1 : -1) * (radius + 4 + (i * 31) % 61)
    const z = (i * 47) % 143 - 71

    part(i % 3 ? 0x357689 : 0x6396a2, x, -2.29, z, 1 + i % 6, .04, .09 + i % 4 * .07)
  }
  for (const side of [-1, 1]) {
    for (let i = -24; i <= 24; i += 4) {
      part(0xf0d999, i, .016, side * 2.8, 2.2, .02, .17)
    }
    for (let z = -36; z <= 36; z += 4) {
      for (const lane of [10, 23]) {
        part(0xf0d999, side * lane, .016, z, .17, .02, 2.2)
      }
    }
    for (const rail of [42, 45]) {
      part(STEEL, side * rail, .025, 0, .32, .05, halfDepth * 2)
      part(0xadb2af, side * rail, .06, 0, .13, .04, halfDepth * 2)
    }
    for (let z = -40; z <= 40; z += 2) {
      part(YELLOW, side * 47, .025, z, 1.4, .05, .64, 'box', 0, -.55)
    }
  }
  blocks.forEach(({ x, z, width, depth, height, angle }, index) => {
    const layers = Math.round(height / 2.9)
    const h = height / layers
    const length = width / 2

    origin(x, z, angle)
    for (let level = 0; level < layers; level++) {
      const y = (level + .5) * h

      for (const side of [-1, 1]) {
        const center = side * depth / 4
        const face = side * depth / 2
        const color = COLORS[(index * 5 + level * 3 + side + 1) % COLORS.length] ?? STEEL

        part(color, 0, y, center, width - .12, h - .1, depth / 2 - .12)
        for (let rib = -14; rib <= 14; rib++) {
          part(color, rib * .39, y, face, .17, h - .32, .14)
          if (level === layers - 1) {
            part(color, rib * .39, height - .04, center, .16, .08, 2.22)
          }
        }
        for (const end of [-1, 1]) {
          part(color, 0, y + end * (h / 2 - .1), face, width, .16, .17)
          part(STEEL, length * end, y, face, .15, h, .16)
          part(STEEL, length * end, y, center, .12, h - .1, .04)
          for (const bar of [-.88, -.29, .29, .88]) {
            part(0xb9b7ab, length * end, y, center + bar, .09, h - .23, .066)
            part(STEEL, length * end, y - .55, center + bar, .13, .09, .32)
          }
        }
        part(0xe7dfcc, 4.8, y + .63, face + side * .08, 1.54, .44, .025)
        part(STEEL, 4.7, y + .64, face + side * .1, 1, .14, .02)
      }
    }
  })
  for (const side of [-1, 1]) {
    origin(54 * side, -17 * side, side * Math.PI / 2)
    for (const end of [-1, 1]) {
      part(STEEL, end * 9, -1, 0, 5, 3, 10)
      part(YELLOW, end * 9, 12, 0, 1.6, 24, 2)
      part(YELLOW, end * 9, 22, 0, 1, 9, 1)
      part(STEEL, end * 9, 17, 3, .35, 11, .35, 'box', end * .65)
    }
    part(YELLOW, 0, 21, 0, 24, 2, 3)
    part(YELLOW, 0, 24, -4, 2.5, 1.4, 36)
    part(0xc3ced3, 0, 22, -9, 3, 3, 4)
    part(0x173642, 0, 22.4, -9, 3.12, 1.2, 4.1)
    for (const cable of [-.7, .7]) {
      part(STEEL, cable, 17, 10, .09, 14, .09)
    }
    part(YELLOW, 0, 10, 10, 5, .65, 2)
  }
}
