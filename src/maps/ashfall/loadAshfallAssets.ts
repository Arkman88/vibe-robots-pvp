import { Mesh, SkinnedMesh } from 'three'
import { type GLTF, type GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { AVAILABLE_ROBOTS, ROBOT_ASSETS, type Robot } from '../../robots/robotCatalog'

export const loadAshfallAssets = async (loader: GLTFLoader) => {
  const robots = new Map<Robot, { model: GLTF, wreck: GLTF['scene'] }>()
  const assets = new Set<GLTF>()
  const required = new Set<Robot>(AVAILABLE_ROBOTS)
  let disposed = false
  const disposeAssets = () => {
    disposed = true
    for (const { scene } of assets) {
      scene.traverse(part => {
        if (part instanceof Mesh) {
          part.geometry.dispose()
          if (Array.isArray(part.material)) {
            for (const material of part.material) {
              material.dispose()
            }
          } else {
            part.material.dispose()
          }
        }
        if (part instanceof SkinnedMesh) {
          part.skeleton.dispose()
        }
      })
    }
    assets.clear()
  }
  const load = async (path: string) => {
    const asset = await loader.loadAsync(path)

    assets.add(asset)
    if (disposed) {
      disposeAssets()
    }
    return asset
  }
  const loadRobot = async (name: Robot) => {
    const paths = ROBOT_ASSETS[name]
    const [model, wreck] = await Promise.all([load(paths.model), load(paths.wreck)])

    for (const { scene } of [model, wreck]) {
      scene.traverse(part => {
        part.castShadow = true
      })
    }
    robots.set(name, { model, wreck: wreck.scene })
  }
  const getRobot = (name: Robot) => {
    const robot = robots.get(name)

    if (robot) {
      return robot
    }
    throw new Error(`Missing robot assets for ${name}`)
  }

  // The enemy squad uses Argus regardless of the playable roster.
  required.add('Argus')
  try {
    const [{ scene: district }] = await Promise.all([
      load('/assets/ashfall/district.glb'),
      ...Array.from(required, loadRobot)
    ])

    return { district, getRobot, disposeAssets }
  } catch (error) {
    disposeAssets()
    throw error
  }
}
