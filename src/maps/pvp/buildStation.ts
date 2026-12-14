import { type Arena, type Block } from './arenas'
import { type Builder } from './createArenaScenery'

const FRAME = 0x263d53
const SNOW = 0xedf7fa
const ORANGE = 0xf05722

export const buildStation = ({ origin, part }: Builder, blocks: Block[], {
  half, height, run, halfLane, steps
}: NonNullable<Arena['deck']>) => {
  const rise = height / steps
  const tread = run / steps
  const lane = halfLane * 2
  const slope = Math.atan2(height, run)

  part(0x779aaa, 0, -4, 0, 460, 4, 460)
  for (let i = 0; i < 48; i++) {
    const angle = i * Math.PI / 24
    const distance = 80 + 14 * Math.sin(i * 12)
    const peak = 10 + 7 * Math.cos(i * 4)

    origin(distance * Math.sin(angle), distance * Math.cos(angle), angle)
    part(0x7395aa, 0, -3, 0, 30, peak * 3, 26, 'ice')
    part(SNOW, 0, peak * .66, 0, 16, peak * 1.7, 14, 'ice')
  }
  for (const [index, { x, z, angle, width, depth, height }] of blocks.entries()) {
    const sector = Math.floor(index / 2)
    const accent = [ORANGE, 0x147e96, 0xe6a627, 0x98454f, 0x386993][sector] ?? ORANGE

    origin(x, z, angle)
    part(FRAME, 0, height / 2, 0, width, height, depth)
    part(SNOW, 0, height, 0, width + .35, .4, depth + .35)
    part(accent, 0, height - 1, 0, width + .1, .7, depth + .1)
    for (const side of [-1, 1]) {
      const face = side * (depth / 2 + .06)

      for (let panel = -width / 2 + 1.5; panel < width / 2 - .5; panel += 3) {
        part(0xaec3d0, panel, 1.5, face, 2.85, 2.45, .16)
        if (height > 5) {
          part(0x57bbcf, panel, 4, face, 2.65, 1.25, .12)
          part(FRAME, panel, 4, face + side * .08, .12, 1.3, .12)
        }
      }
      part(0x728999, side * width * .3, height + .6, 0, 1.6, 1.4, 1.6, 'round')
      part(FRAME, side * width * .3, height + 1.3, 0, 1.25, .12, 1.25, 'round')
    }
    if (height > 5) {
      origin(x - 4.6 * Math.cos(angle), z + 4.6 * Math.sin(angle), angle)
      part(FRAME, 0, height + 3, 0, .22, 6, .22)
      part(ORANGE, 0, height + 6, 0, .4, .6, .4)
      part(SNOW, 0, height + 3, 0, 2, 2, .45, 'round', 1.15)
    } else if (sector === 0 || sector === 3) {
      part(FRAME, 0, height + 1.5, 0, 3.2, 3, 3.2, 'round')
      part(SNOW, 0, height + 3, 0, 5.6, 5.6, 5.6, 'dome')
      part(accent, 0, height + 2.9, 0, 5.7, .32, 5.7, 'round')
    } else if (sector === 2) {
      for (const side of [-1, 1]) {
        part(FRAME, 0, height + 2, side * 1.55, 2, 4, 2, 'round')
        part(accent, 0, height + 3.6, side * 1.55, 2.1, .5, 2.1, 'round')
        part(SNOW, 0, height + 4, side * 1.55, 2.2, .28, 2.2, 'round')
      }
    } else {
      part(FRAME, 0, height + 1.2, 0, .4, 2.4, .4)
      part(0x172d48, 0, height + 2.5, 0, 6.5, .2, 4.8, 'box', .32)
      for (let i = -3; i <= 3; i++) {
        part(0x689baf, i * .85, height + 2.62 + i * .85 * Math.tan(.32), 0, .05, .05, 4.8, 'box', .32)
      }
    }
  }
  origin(0, 0)
  for (const side of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const top = (i + 1) * rise
      const z = side * (half + run - (i + .5) * tread)

      part(0x577084, 0, top / 2, z, lane, top, tread)
      part(i % 4 === 0 ? ORANGE : SNOW, 0, top - .04, z + side * (tread / 2 - .05), lane, .1, .12)
    }
    for (const edge of [-1, 1]) {
      const x = edge * (halfLane - .18)

      for (let i = 0; i <= 6; i++) {
        part(FRAME, x, height * i / 6 + .55, side * (half + run - i * run / 6), .14, 1.1, .14)
      }
      part(ORANGE, x, height / 2 + 1.1, side * (half + run / 2), Math.hypot(run, height), .15, .15,
        'box', side * slope, Math.PI / 2)
    }
    for (const edge of [-1, 0, 1]) {
      const surface = edge === 0

      part(surface ? 0x425a6b : ORANGE, side * (half + run / 2), height / 2 - (surface ? .16 : .04),
        edge * (halfLane - .3), Math.hypot(run, height), .3, surface ? lane : .32, 'box', -side * slope)
    }
    for (let i = 0; i < 12; i++) {
      const top = height * (i + .5) / 12

      part(FRAME, side * (half + run - (i + .5) * run / 12), top / 2 - .34, 0, run / 12, top, lane - .2)
    }
    for (const edge of [-1, 1]) {
      part(ORANGE, side * 7.5, height - .5, edge * half, 4.9, .55, .18)
      part(ORANGE, edge * half, height - .5, side * 7.5, .18, .55, 4.9)
    }
  }
}
