import { type Object3D } from 'three'
import { type GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const loadArgusRack = async (robot: Object3D, loader: Pick<GLTFLoader, 'loadAsync'>) => {
  const chest = robot.getObjectByName('Chest')

  if (chest) {
    const { scene } = await loader.loadAsync('/assets/argus-modules/Rack.glb')

    scene.traverse(part => {
      if (part.name.startsWith('Badge_')) {
        part.visible = false
      }
    })
    chest.add(scene)
  } else {
    throw new Error('У Argus отсутствует узел Chest')
  }
}
