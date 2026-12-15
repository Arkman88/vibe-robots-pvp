import { AnimationMixer, BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three'
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { mergePaintedParts } from './mergePaintedParts'
import { createModuleEffects } from './createModuleEffects'
import { rackStyles, type RackStyle } from './previewModules'

export const createMountedModule = (
  asset: GLTF, socket: Object3D, style: RackStyle, group: Object3D, id: string
) => {
  const { scene, animations } = asset
  const { scale, shell, status, center, side } = rackStyles[style]
  const height = socket.name === 'Mount_Core' ? center : side
  const frame = new Group()
  const post = new Mesh(new BoxGeometry(.25, height, .24), new MeshStandardMaterial({
    color: 0x293340, metalness: .5, roughness: .4
  }))
  const effects = createModuleEffects(id, scene, group)
  const mixer = new AnimationMixer(scene)
  const idle = animations.find(({ name }) => name === 'Idle')
  const active = animations.find(({ name }) => name === 'Active')
  const origin = new Vector3()
  const direction = socket.name === 'Mount_Core' ? 0 : socket.name === 'Mount_L' ? 1 : -1
  let current = ''
  let detached = false

  post.position.y = height / 2
  frame.add(post, scene)
  if (height > .25) {
    const sleeve = new Mesh(new BoxGeometry(.312, height * .64, .305), new MeshStandardMaterial({
      color: shell, metalness: .3, roughness: .45
    }))

    sleeve.position.y = height * .4
    frame.add(sleeve)
  }
  scene.position.y = height
  scene.scale.setScalar(scale)
  scene.traverse(part => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
      const { material } = part

      if (material.name === 'Shell') {
        material.color.setHex(shell)
      }
      if (material.name === 'Status') {
        material.color.setHex(status)
        material.emissive.setHex(status)
      }
    }
  })
  mergePaintedParts(asset)
  socket.add(frame)
  return {
    muzzle: effects?.muzzle,
    update(delta: number, working: boolean, destructionTime?: number, preview = true) {
      const clip = working ? active : idle

      if (destructionTime !== undefined) {
        const t = Math.min(1, destructionTime / .88)

        effects?.reset()
        if (detached === false) {
          scene.getWorldPosition(origin)
          group.worldToLocal(origin)
          group.add(scene)
          detached = true
        }
        scene.position.set(
          origin.x + direction * 1.56 * t,
          origin.y * (1 - t * t) + 2.7 * t * (1 - t),
          origin.z - (direction === 0 ? 2.15 : 1.18) * t
        )
        scene.rotation.set(Math.PI * 2 * t, direction * 2.5 * t, 0)
      } else {
        if (detached) {
          frame.add(scene)
          scene.position.set(0, height, 0)
          scene.rotation.set(0, 0, 0)
          detached = false
        }
        if (clip && clip.name !== current) {
          mixer.stopAllAction()
          mixer.clipAction(clip).play()
          current = clip.name
        }
        mixer.update(delta)
        if (working && preview) {
          effects?.update(delta)
        } else {
          effects?.reset()
        }
      }
    },
    dispose() {
      effects?.dispose()
      mixer.stopAllAction()
      mixer.uncacheRoot(scene)
      frame.add(scene)
      frame.removeFromParent()
      frame.traverse(part => {
        if (part instanceof Mesh) {
          part.geometry.dispose()
          part.material.dispose()
        }
      })
    }
  }
}
