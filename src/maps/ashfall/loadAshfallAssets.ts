import { Mesh, SkinnedMesh } from 'three'
import { type GLTF, type GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { ROBOT_ASSETS } from '../../robots/robotCatalog'

export const loadAshfallAssets = async (loader: GLTFLoader) => {
  const assets = new Set<GLTF>()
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

  const loadEnemy = async (robot: 'Assault' | 'Scout') => {
    const paths = ROBOT_ASSETS[robot]
    const [model, lod, wreck] = await Promise.all([load(paths.model), load(paths.lod), load(paths.wreck)])

    wreck.scene.animations = wreck.animations
    return { robot, model: model.scene, animations: model.animations, lod: lod.scene, wreck: wreck.scene }
  }

  try {
    const [{ scene: district }, model, wreck, assault, scout, rack, dome, satellite, capacitor] = await Promise.all([
      load('/assets/ashfall/district.glb'),
      load(ROBOT_ASSETS.Argus.model),
      load(ROBOT_ASSETS.Argus.wreck),
      loadEnemy('Assault'),
      loadEnemy('Scout'),
      load('/assets/argus-modules/Rack.glb'),
      load('/assets/argus-modules/Dome.glb'),
      load('/assets/argus-modules/Satellite.glb'),
      load('/assets/argus-modules/Capacitor.glb')
    ])

    for (const { scene } of assets) {
      if (scene !== district) {
        scene.traverse(part => {
          part.castShadow = true
        })
      }
    }
    wreck.scene.animations = wreck.animations
    const roster = [assault, scout, {
      robot: 'Argus', model: model.scene, animations: model.animations, wreck: wreck.scene
    }] as const

    const equipment = { frame: rack.scene, Dome: dome.scene, Satellite: satellite.scene, Capacitor: capacitor.scene }

    return { district, equipment, argus: { model, wreck: wreck.scene }, roster, disposeAssets }
  } catch (error) {
    disposeAssets()
    throw error
  }
}
