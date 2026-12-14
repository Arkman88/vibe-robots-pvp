export type Block = { x: number, z: number, width: number, depth: number, height: number, angle: number }
export type Landing = { x: number, z: number, launch: { x: number, z: number, y: number, angle: number } }
export type Arena = {
  name: string
  radius: number
  halfDepth: number
  starts: Landing[]
  blocks: Block[]
  deck?: { half: number, height: number, run: number, halfLane: number, steps: number }
}

const cargo: Block[] = []
const labs: Block[] = []
const labHeight = 7
const polarStarts: Landing[] = []
const dockStarts: Landing[] = []

for (const [x, z, turned, layers] of [
  [-30, -30, 1, 2], [30, -30, 1, 2], [-40, -19, 0, 2], [40, -19, 0, 2],
  [-30, 30, 1, 2], [30, 30, 1, 2], [-40, 19, 0, 2], [40, 19, 0, 2],
  [0, 24, 0, 2], [-18, 14, 1, 3], [18, -14, 1, 3], [-18, -13, 0, 1],
  [16, 10, 0, 2], [0, -24, 0, 2], [-5, -3, 1, 2], [5, 3, 1, 1],
  [-33, 0, 0, 3], [33, 0, 0, 2], [17, 26, 0, 1], [-17, -27, 0, 2]
] as const) {
  const height = layers * 2.9
  const end = Math.sign(z)

  cargo.push({ x, z, width: 12.2, depth: 5, height, angle: turned * Math.PI / 2 })
  if (Math.abs(z) === 19 || z === 24) {
    dockStarts.push({
      x, z: end * (x === 0 ? 33 : 30),
      launch: { x, z, y: height + .3, angle: end > 0 ? 0 : Math.PI }
    })
  }
}

for (let sector = 0; sector < 5; sector++) {
  const angle = sector * Math.PI * 2 / 5
  const position = (distance: number, offset = 0) => ({
    x: distance * Math.sin(angle) + offset * Math.cos(angle),
    z: distance * Math.cos(angle) - offset * Math.sin(angle)
  })

  polarStarts.push({ ...position(48), launch: { ...position(40), y: labHeight + .45, angle } })
  labs.push(
    { ...position(40), width: 22, depth: 5, height: labHeight, angle },
    { ...position(33, 16), width: 7, depth: 7, height: 5, angle }
  )
}

export const arenas: Arena[] = [
  { name: 'Верфь', radius: 48, halfDepth: 43, starts: dockStarts, blocks: cargo },
  {
    name: 'Полярная станция', radius: 54, halfDepth: 54, starts: polarStarts, blocks: labs,
    deck: { half: 10, height: 6, run: 15, halfLane: 5, steps: 24 }
  }
]
