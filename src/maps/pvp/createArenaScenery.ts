import {
  BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  Object3D, OctahedronGeometry, SphereGeometry
} from 'three'

import { type Arena } from './arenas'
import { buildLaunchPads } from './buildLaunchPads'
import { createHelipad } from './createHelipad'
import { buildTerminal } from './buildTerminal'
import { createGroundTexture } from './createGroundTexture'
import { buildStation } from './buildStation'

type Shape = 'box' | 'round' | 'ice' | 'dome'
export type Builder = {
  origin: (x: number, z: number, yaw?: number) => void
  part: (color: number, x: number, y: number, z: number, width: number, height: number,
    depth: number, shape?: Shape, tilt?: number, yaw?: number) => void
}

export const createArenaScenery = (arena: Arena) => {
  const { radius, halfDepth, deck, starts } = arena
  const helipad = deck && createHelipad(deck)
  const group = new Group()
  const material = new MeshStandardMaterial({ roughness: .76 })
  const map = createGroundTexture(Boolean(deck))
  const ground = new Mesh(
    deck ? new CylinderGeometry(radius, radius, 2, 96) : new BoxGeometry(radius * 2, 2, halfDepth * 2),
    new MeshStandardMaterial({ color: deck ? 0xc7dce5 : 0x666b70, map, roughness: .92 })
  )
  const base = new Matrix4()
  const local = new Object3D()
  const tint = new Color()
  const batches = new Map<Shape, { matrix: Matrix4, color: number }[]>()
  const origin: Builder['origin'] = (x, z, yaw = 0) => {
    base.makeRotationY(yaw).setPosition(x, 0, z)
  }
  const part: Builder['part'] = (color, x, y, z, width, height, depth, shape = 'box', tilt = 0, yaw = 0) => {
    const list = batches.get(shape) ?? []

    local.position.set(x, y, z)
    local.scale.set(width, height, depth)
    local.rotation.set(0, yaw, tilt, 'YXZ')
    local.updateMatrix()
    list.push({ matrix: local.matrix.clone().premultiply(base), color })
    batches.set(shape, list)
  }

  ground.position.y = -1
  ground.receiveShadow = true
  group.add(ground)
  if (helipad) {
    group.add(helipad.mesh)
  }
  if (deck) {
    buildStation({ part, origin }, arena.blocks, deck)
  } else {
    buildTerminal({ part, origin }, arena.blocks, radius, halfDepth)
  }
  buildLaunchPads({ origin, part }, starts)
  for (const [kind, list] of batches) {
    const geometry = kind === 'round' ? new CylinderGeometry(.5, .5, 1, 64) :
      kind === 'ice' ? new OctahedronGeometry(.5) : kind === 'dome' ? new SphereGeometry(.5, 24, 16) : new BoxGeometry()
    const mesh = new InstancedMesh(geometry, material, list.length)

    list.forEach(({ matrix, color }, index) => {
      mesh.setMatrixAt(index, matrix)
      mesh.setColorAt(index, tint.setHex(color))
    })
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }

  return {
    group,
    dispose() {
      for (const mesh of group.children) {
        if (mesh instanceof InstancedMesh) {
          mesh.geometry.dispose()
          mesh.dispose()
        }
      }
      helipad?.dispose()
      ground.geometry.dispose()
      ground.material.dispose()
      map.dispose()
      material.dispose()
    }
  }
}
