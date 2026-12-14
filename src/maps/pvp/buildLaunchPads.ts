import { type Landing } from './arenas'
import { type Builder } from './createArenaScenery'

export const buildLaunchPads = ({ origin, part }: Builder, starts: Landing[]) => {
  for (const { launch: { x, y, z, angle } } of starts) {
    origin(x, z, angle)
    part(0x253846, 0, y - .18, 0, 7, .36, 5)
    part(0x263c48, 0, y + 2.1, -2.35, 7, 4.2, .3)
    part(0x5a7886, 0, y + 2, -2.16, 6, 3.6, .12)
    part(0x44efaa, 0, y + 3.85, -2.06, 5.8, .15, .1)
    part(0x44efaa, 0, y - .04, 2.48, 6.4, .13, .14)
    for (const side of [-1, 1]) {
      part(0x344e5b, side * 3.3, y + 2.1, 0, .4, 4.2, 5)
      part(0x44efaa, side * 3.3, y + 4.22, 0, .42, .12, 5)
      part(0xfdb93b, side * 3.3, y + 2.1, 2.51, .42, 4.2, .1)
      for (const line of [-1, 0, 1]) {
        part(0x85eac5, side * .76, y + .015, line * 1.1, 1.68, .03, .23, 'box', 0, side * .45)
      }
    }
  }
}
