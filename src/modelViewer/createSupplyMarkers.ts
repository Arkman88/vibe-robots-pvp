import { BoxGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, type Scene } from 'three'

import { type createSupplyPoints, SUPPLY_RADIUS } from '../maps/pvp/createSupplyPoints'

export const createSupplyMarkers = (scene: Scene, { points }: ReturnType<typeof createSupplyPoints>) => {
  const ring = new RingGeometry(SUPPLY_RADIUS - .2, SUPPLY_RADIUS, 32)
  const diamond = new OctahedronGeometry(.8)
  const bar = new BoxGeometry(.38, 1.6, .38)
  const weapon = new MeshBasicMaterial({ color: 0xff4834, toneMapped: false })
  const support = new MeshBasicMaterial({ color: 0x34e4ff, toneMapped: false })
  const markers = points.map(point => {
    const group = new Group()
    const icon = new Group()
    const base = new Mesh(ring, point.kind === 'weapon' ? weapon : support)

    base.rotation.x = -Math.PI / 2
    if (point.kind === 'weapon') {
      icon.add(new Mesh(diamond, weapon))
    } else {
      const horizontal = new Mesh(bar, support)

      horizontal.rotation.z = Math.PI / 2
      icon.add(new Mesh(bar, support), horizontal)
    }
    group.position.copy(point.position)
    group.position.y += .08
    group.add(base, icon)
    scene.add(group)
    return { point, group, icon }
  })
  let elapsed = 0

  return {
    update(delta: number) {
      elapsed += delta
      for (const { point, group, icon } of markers) {
        group.visible = point.remaining === 0
        icon.position.y = 2 + .25 * Math.sin(elapsed * 3)
        icon.rotation.y = elapsed
      }
    },
    dispose() {
      for (const { group } of markers) {
        group.removeFromParent()
      }
      ring.dispose()
      diamond.dispose()
      bar.dispose()
      weapon.dispose()
      support.dispose()
    }
  }
}
