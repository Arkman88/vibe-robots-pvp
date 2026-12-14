import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { type Arena } from '../../src/maps/pvp/arenas'
import { arenaHeight } from '../../src/maps/pvp/arenaHeight'

export const createCover = (arena: Arena) => {
  const { blocks, deck } = arena
  const group = new Group()
  const geometry = new BoxGeometry()
  const material = new MeshBasicMaterial()
  const add = (x: number, z: number, width: number, depth: number, height: number, angle = 0, base = 0) => {
    const mesh = new Mesh(geometry, material)

    mesh.scale.set(width, height, depth)
    mesh.position.set(x, base + height / 2, z)
    mesh.rotation.y = angle
    group.add(mesh)
  }

  add(0, 0, arena.radius * 2, arena.halfDepth * 2, 1, 0, -1)
  for (const { x, z, width, depth, height, angle } of blocks) {
    add(x, z, width, depth, height, angle)
  }
  if (deck) {
    const { half, height, run, halfLane, steps } = deck
    const stride = run / steps

    add(0, 0, half * 2, half * 2, height)
    for (let i = 0; i < steps; i++) {
      for (const sign of [-1, 1]) {
        const d = sign * (half + stride * (i + .5))

        add(d, 0, stride, halfLane * 2, arenaHeight(arena, d, 0))
        add(0, d, halfLane * 2, stride, arenaHeight(arena, 0, d))
      }
    }
  }
  group.updateMatrixWorld()
  return group
}
