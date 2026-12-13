import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { createDestruction } from '../effects/createDestruction'
import { createPreviewMotion, type Mode } from './createPreviewMotion'
import { type PreviewModel } from './previewModels'

export type PreviewMode = Mode | 'Уничтожение'

const HOLD_SECONDS = 1

export const createPreviewPlayback = (asset: GLTF, model: PreviewModel, debris?: GLTF) => {
  const { scene } = asset
  const { scene: wreck, animations } = debris ?? {}
  const motion = createPreviewMotion(asset, model)
  const destruction = wreck && animations && createDestruction(wreck, animations)
  let elapsed = 0

  if (wreck) {
    wreck.position.copy(scene.position)
    wreck.visible = false
  }

  return {
    get destructionTime() {
      return wreck?.visible ? elapsed : undefined
    },
    get phase() {
      return wreck?.visible ? 'Уничтожение' : motion.phase
    },
    update(delta: number, mode: PreviewMode) {
      if (mode === 'Уничтожение' && wreck && destruction) {
        const cycle = destruction.duration + HOLD_SECONDS

        elapsed = scene.visible ? delta : elapsed + delta
        if (scene.visible || elapsed + 1e-9 >= cycle) {
          elapsed = Math.max(0, elapsed - Math.floor((elapsed + 1e-9) / cycle) * cycle)
          destruction.restart()
          destruction.update(elapsed)
        } else {
          destruction.update(delta)
        }
        scene.visible = false
        wreck.visible = true
        return 0
      }
      scene.visible = true
      if (wreck) {
        wreck.visible = false
      }
      return motion.update(delta, mode === 'Уничтожение' ? 'Ожидание' : mode)
    },
    dispose() {
      destruction?.dispose()
      motion.dispose()
    }
  }
}
