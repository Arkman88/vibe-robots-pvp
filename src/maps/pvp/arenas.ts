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

const addCargo = (x: number, z: number, angle: number, layers: number, pad = false) => {
  const height = layers * 2.9

  cargo.push({ x, z, width: 12.2, depth: 5, height, angle })
  if (pad) {
    dockStarts.push({
      x, z: Math.sign(z) * (x === 0 ? 33 : 30),
      launch: { x, z, y: height + .3, angle: z > 0 ? 0 : Math.PI }
    })
  }
}

for (const side of [-1, 1]) {
  for (const lane of [-1, 1]) {
    addCargo(lane * 33, side * 19, 0, 2, true)
    addCargo(lane * 16, side * 29.5, Math.PI / 2, 2)
    addCargo(lane * 16, side * 9.8, Math.PI / 2, lane === side ? 3 : 1)
  }
  addCargo(side * 33, 0, 0, 2)
  addCargo(0, side * 26, 0, 2, side > 0)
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
