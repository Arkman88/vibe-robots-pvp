import { BufferGeometry, Color, Float32BufferAttribute } from 'three'

import { CANYON_ROCKS } from './canyonRocks'
import { BANK, LANDMARKS, SECTION } from './canyonLayout'
import { canyonHeight } from './canyonHeight'

type Point = [number, number, number]
const STEEL = 0x394851
const RUST = 0xad512f
const PAINT = 0xf0b957
const CHALK = 0xb4b1a1
// A survey point every 16 m keeps the road between the outcrops and tank farms.
const CENTERS = [0, 0, 0, -6, -6, -6, 5, 6, 3, 4, 6, 8, 1, -6, -4, 0, 0, -1, 0, 0, 0]
const road = (z: number) => {
  const station = (z + SECTION) / 16
  const index = Math.floor(station)
  const t = station - index
  const from = CENTERS[index] ?? 0
  const to = CENTERS[index + 1] ?? from

  return from + (to - from) * t * t * (3 - 2 * t)
}
const noise = (seed: number) => Math.sin(seed * 7.13) * Math.cos(seed * 1.73)

export const buildCanyonSection = (id: number) => {
  const start = id * SECTION
  const geometry = new BufferGeometry()
  const positions: number[] = []
  const colors: number[] = []
  const tint = new Color()
  // Bake soft contact shading into shared road and shoulder vertices once per section.
  const shadeAt = new Map<Point, number>()
  const groundShade = (point: Point) => {
    const [x, , z] = point
    let value = 1

    for (const landmark of LANDMARKS) {
      const dx = x - landmark.x
      const dz = z - landmark.z

      if (Math.abs(dz) < 20 && Math.abs(dx) < 12) {
        const t = Math.max(0, Math.min(landmark.height / 2, -(dx * .3 + dz) / 1.09))
        const distance = Math.hypot((dx + t * .3) / landmark.width, (dz + t) / landmark.depth)

        value = Math.min(value, .54 + Math.max(0, distance - .33) * 1.2)
      }
    }
    shadeAt.set(point, value)
  }
  const face = (a: Point, b: Point, c: Point, d: Point, color: number, light = 1) => {
    tint.setHex(color).multiplyScalar(light)
    positions.push(...a, ...b, ...c)
    if (c !== d) {
      positions.push(...a, ...c, ...d)
    }
    if (shadeAt.has(a)) {
      for (const point of [a, b, c, a, c, d]) {
        const shade = shadeAt.get(point) ?? 1

        colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
      }
    } else {
      for (let vertex = 0; vertex < (c === d ? 3 : 6); vertex++) {
        colors.push(tint.r, tint.g, tint.b)
      }
    }
  }
  const column = (x: number, z: number, bottom: number, top: number, radius: number,
    upper: number, color: number, sides = 12, rough = false) => {
    const point = (index: number, y: number, r: number): Point => {
      const angle = index % sides * Math.PI * 2 / sides
      const scale = rough ? 1 + noise(index % sides + z) * .18 : 1

      return [x + Math.cos(angle) * r * scale, y, z + Math.sin(angle) * r * scale]
    }

    for (let i = 0; i < sides; i++) {
      const a = point(i, top, upper)
      const b = point(i + 1, top, upper)

      face(point(i, bottom, radius), a, b, point(i + 1, bottom, radius), color, .9 + .12 * noise(i))
      face(a, [x, top, z], b, b, color)
    }
  }
  const pipe = (x1: number, x2: number, y: number, z: number, radius: number, color: number) => {
    const point = (x: number, index: number): Point =>
      [x, y + radius * Math.cos(index * Math.PI / 4), z + radius * Math.sin(index * Math.PI / 4)]

    for (let i = 0; i < 8; i++) {
      face(point(x1, i), point(x1, i + 1), point(x2, i + 1), point(x2, i), color)
    }
  }
  const crossSection = (z: number, side: number): Point[] => {
    const y = canyonHeight(z)
    const x = road(z)
    const n = noise(z + side)
    const bend = Math.sin(z * .17 + side) * 1.5
    const ledge = y + 5 + n + bend
    const crown = y + 14 + bend * 2 + 2 * n
    const wall = side * (29 + bend + n)
    const row: Point[] = [
      [x, y, z], [x + side * .09, y, z], [x + side * 1.55, y, z],
      [x + side * 2.18, y, z], [x + side * 4, y, z], [x + side * 4.16, y, z],
      [x + side * (5.5 + .4 * n), y, z], [x + side * (8 + n), y, z],
      [side * (18 + n), y, z], [side * BANK, y, z],
      [side * (BANK + .65 + .2 * n), y + 1.55 + .25 * n, z], [wall, ledge, z],
      [wall - .45 * side, ledge + .4, z], [wall + .6 * side, ledge + 1.1, z],
      [wall + 1.4 * side, crown - 2, z], [wall + side, crown - 1.6, z],
      [wall + 2.5 * side, crown, z], [side * 36, crown + .55, z],
      [side * 40, crown + 7 + 6 * noise(z / 3 + side), z]
    ]

    for (const point of row) {
      if (point[1] === y) {
        groundShade(point)
      }
    }
    return row
  }
  const palette = [
    0xe8b570, 0x4a4547, 0x393940, 0x51484a, 0xe6ad65, 0x786158, 0xc68c5c, 0xb17450, 0x925039,
    0xa45638, 0x773931, 0x572f30, 0xe09360, 0xb95438, 0x733431, 0xcf7146, 0xffb66b, 0x9e4533
  ] as const
  const scrub = (x: number, z: number, size: number) => {
    const y = canyonHeight(z) - .04

    for (let blade = 0; blade < 8; blade++) {
      const angle = blade * 2.4 + x
      const dx = Math.cos(angle) * size
      const dz = Math.sin(angle) * size
      const tip: Point = [x + dx * .68, y + size * (.56 + .36 * noise(blade + z)), z + dz * .68]

      face([x + dz * .11, y, z - dx * .11], [x - dz * .11, y, z + dx * .11],
        tip, tip, blade % 3 === 0 ? 0xc9a652 : 0x617451, 1 + .3 * noise(blade))
    }
  }

  // World coordinates keep the strata and road shoulders continuous across seams.
  for (const side of [-1, 1]) {
    let row = crossSection(start, side)

    for (let z = start; z < start + SECTION; z += 4) {
      const next = crossSection(z + 4, side)
      const y = canyonHeight(z)
      const radius = .45 + Math.abs(noise(z + side)) * 1.4
      const seed = noise(z * .64 + side)
      const shoulder = road(z + 2) + side * (7.6 + seed * 1.4)

      palette.forEach((color, i) => {
        const a = row[i]
        const b = row[i + 1]
        const c = next[i + 1]
        const d = next[i]

        if (a && b && c && d) {
          const shade = i < 6 ? .96 + .04 * noise(z) : .92 + .15 * noise(z + i)

          face(a, b, c, d, i === 0 && z % 8 === 0 ? palette[1] : color, shade)
        }
      })
      column(side * (BANK + radius * .88), z + 2, y - 1, y + radius, radius, radius * .5, 0x87583e, 6, true)
      if (seed > -.32) {
        scrub(shoulder, z + 2, .46 + Math.abs(seed) * .8)
        scrub(shoulder + side * .87, z + 1.45, .42)
      }
      if (seed < .12) {
        const x = road(z + 1) + side * (6.3 + seed)
        const ground = canyonHeight(z + 1)
        const tip: Point = [x + side * .67, ground + .1, z + 1.3]

        column(x, z + 1, ground - .2, ground + .14, .38, .19, 0x88604b, 5, true)
        face([tip[0] - .16, ground - .06, z + 1.15], [tip[0] + .16, ground - .06, z + 1.15],
          tip, tip, 0xd39669)
      }
      if ((z + side * 4) % 20 === 0) {
        const x = side * (BANK + 4.3 + seed * .4)
        const top = y + 10 + 5 * seed

        column(x, z, y - 1, top, 3.6, 2.1, 0x974530, 7, true)
        column(x, z, top, top + .55, 2.18, 2.32, 0x612f2b, 7, true)
        column(x, z, top + .55, top + 2, 2.36, 1.91, 0xe38c58, 7, true)
      }
      if (z % 16 === 0) {
        const x = road(z) + side * 5.2

        column(x, z, y, y + .8, .11, .09, STEEL, 5)
        column(x, z, y + .8, y + 1, .12, .12, PAINT, 5)
      }
      row = next
    }
  }
  for (const { x, z, height, faces } of CANYON_ROCKS) {
    if (Math.floor(z / SECTION) === id) {
      const y = canyonHeight(z)
      const top = y + height
      const inset = (px: number, pz: number, level: number, scale: number): Point =>
        [x + (px - x) * scale, level, z + (pz - z) * scale]

      for (const { a, b } of faces) {
        const lowerA = inset(a.x, a.z, y + 1.6, 1)
        const lowerB = inset(b.x, b.z, y + 1.6, 1)
        const middleA = inset(a.x, a.z, y + height * .62, .84)
        const middleB = inset(b.x, b.z, y + height * .62, .84)
        const capA = inset(a.x, a.z, top, .52 + noise(a.x) * .1)
        const capB = inset(b.x, b.z, top, .52 + noise(b.x) * .1)

        face([a.x, y - 2, a.z], lowerA, lowerB, [b.x, y - 2, b.z], 0x704336)
        face(lowerA, middleA, middleB, lowerB, 0x924c38)
        face(middleA, capA, capB, middleB, 0xb4714b)
        face(capA, [x, top, z], capB, capB, 0xe38c58)
      }
    }
  }
  for (const { x, z, width, height, kind } of LANDMARKS) {
    if (kind !== 'rock' && Math.floor(z / SECTION) === id) {
      const y = canyonHeight(z)
      const r = width / 2
      const top = y + height

      if (kind === 'tank') {
        const front = z - r - .12

        column(x, z, y - 1, top, r, r, 0x627579)
        for (const h of [.1, .6, .9]) {
          column(x, z, y + h * height, y + h * height + .28, r + .08, r + .08, h === .6 ? PAINT : STEEL)
        }
        for (const offset of [-.48, .48]) {
          const rail = x + offset

          face([rail, y, front], [rail + .09, y, front], [rail + .09, top, front], [rail, top, front], PAINT)
        }
        for (let i = 1; i <= height; i++) {
          const h = y + i

          face([x - .48, h, front], [x + .48, h, front], [x + .48, h + .1, front], [x - .48, h + .1, front], STEEL)
        }
        column(x, z, top, top + 1.3, r, .65, CHALK)
        column(x, z, top + 1.3, top + 2, .7, .7, RUST)
      } else {
        column(x, z, y, top - 2, r, r * .55, STEEL, 8)
        column(x, z, top - 2, top - 1.6, r * .6, r, RUST, 8)
        column(x, z, top - 1.6, top, r * .9, r * .9, 0x203640, 8)
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4
          const u = x + Math.cos(angle) * (r * .9 + .02)
          const v = z + Math.sin(angle) * (r * .9 + .02)
          const dx = Math.sin(angle) * .12
          const dz = Math.cos(angle) * .12

          face([u - dx, top, v + dz], [u + dx, top, v - dz],
            [u + dx, top - 1.6, v - dz], [u - dx, top - 1.6, v + dz], CHALK)
        }
        column(x, z, top, top + .35, r, r, PAINT, 8)
        for (let i = 0; i < 4; i++) {
          const u = x + i * .9
          const v = top + 4.6 - i * .18
          const a = z + Math.sin(i * 2) * .25
          const b = z + Math.sin((i + 1) * 2) * .25

          face([u, v, a], [u + .9, v - .18, b], [u + .9, v - 1.65 + .23 * i, b],
            [u, v - 1.7 + .23 * i, a], i === 1 ? CHALK : 0x008984)
        }
        column(x, z, top, top + 5, .16, .08, STEEL, 6)
        column(x, z, top + 5, top + 5.4, .24, .24, 0xff4420, 6)
      }
    }
  }
  if (id === 0 || id === 2 || id === 6) {
    const z = start + 25
    const sag = (x: number) => canyonHeight(z) + 10 + x * x * .007

    for (let x = -32; x < 32; x += 2) {
      const y = sag(x)
      const end = sag(x + 2)

      face([x, y, z], [x, y + .09, z], [x + 2, end + .09, z], [x + 2, end, z], STEEL)
      if (Math.abs(x) < 17 && x % 4 === 0) {
        const tip: Point = [x + 1.1, y - 1.45, z + .45]

        face([x, y, z], [x + 2, end, z], tip, tip, x % 8 === 0 ? 0x008984 : PAINT)
      }
    }
  }
  if (id === 3 || id === 4) {
    const z = start + 16

    for (const offset of [-1, 1]) {
      pipe(-29, 29, 13, z + offset, .77, RUST)
      for (let x = -24; x < 25; x += 8) {
        pipe(x, x + .4, 13, z + offset, .92, STEEL)
      }
    }
  }
  if (id === 6 || id === 8) {
    const z = id === 6 ? 220 : 261

    pipe(-13, 13, 9, z, 1.2, STEEL)
    for (let x = -8; x <= 8; x += 4) {
      pipe(x, x + .7, 9, z, 1.28, PAINT)
    }
  }
  if (id === -1 || id === 8) {
    const z = id === -1 ? -12 : 272

    for (let x = -24; x <= 24; x += 8) {
      column(x, z, -2, 12 + noise(x) * 4, 6, 4, 0x774637, 7, true)
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}
