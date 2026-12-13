import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D } from 'three'

import { ARGUS_MUZZLE } from './primaryWeapons'

export const createPulseShell = (arms: Object3D) => {
  const shell = new Group()
  const geometry = new BoxGeometry()
  const plating = new MeshStandardMaterial({ color: 0x263346, metalness: .6, roughness: .35 })
  const light = new MeshBasicMaterial({ color: 0x75f7ff, toneMapped: false })
  const base = new Mesh(geometry, plating)
  const emitter = new Mesh(geometry, light)

  shell.name = 'PulseShell'
  shell.position.set(...ARGUS_MUZZLE)
  base.scale.set(.42, .4, 1.04)
  base.position.z = -.29
  emitter.scale.set(.28, .24, .04)
  emitter.position.z = .235
  shell.add(base, emitter)
  for (let i = 0; i < 3; i++) {
    const ring = new Mesh(geometry, light)

    ring.scale.set(.44, .42, .045)
    ring.position.z = .12 - i * .19
    shell.add(ring)
  }
  arms.add(shell)
  return {
    shell,
    dispose() {
      shell.removeFromParent()
      geometry.dispose()
      plating.dispose()
      light.dispose()
    }
  }
}
