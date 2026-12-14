import { type Object3D, type Vector3 } from 'three'
import { type GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { canEquipModule } from './canEquipModule'
import { createMountedModule } from './createMountedModule'
import { previewSlots, type RackStyle } from './previewModules'

export const createPreviewRack = (robot: Object3D, style: RackStyle, loader: Pick<GLTFLoader, 'loadAsync'>, group: Object3D) => {
  const slots = previewSlots.map(([name]) => {
    const socket = robot.getObjectByName(name)
    let installed: ReturnType<typeof createMountedModule> | undefined
    let selected = ''
    let request = 0

    return {
      muzzle(target: Vector3, index: number) {
        return installed?.muzzle?.(target, index)
      },
      async select(id: string) {
        if (socket && selected !== id) {
          const ticket = ++request

          selected = id
          installed?.dispose()
          installed = undefined
          if (id) {
            try {
              const asset = await loader.loadAsync('/assets/pvp-modules/' + id + '.glb')
              const module = createMountedModule(asset, socket, style, group, id)

              if (ticket === request) {
                installed = module
              } else {
                module.dispose()
              }
            } catch (error) {
              if (ticket === request) {
                selected = ''
                throw error
              }
            }
          }
        }
      },
      update(delta: number, working: boolean | string, destructionTime?: number) {
        installed?.update(delta, working === true || working === selected, destructionTime, working === true)
      },
      dispose() {
        request++
        installed?.dispose()
      }
    }
  })

  return {
    muzzle(slot: number, target: Vector3, index: number) {
      return slots[slot]?.muzzle(target, index)
    },
    async select(ids: readonly string[]) {
      if (ids.every((id, index) => canEquipModule(ids, index, id))) {
        await Promise.all(slots.map((slot, index) => slot.select(ids[index] ?? '')))
      } else {
        throw new Error('Модуль уже установлен в другом слоте')
      }
    },
    update(delta: number, working: boolean | string, destructionTime?: number) {
      for (const slot of slots) {
        slot.update(delta, working, destructionTime)
      }
    },
    dispose() {
      for (const slot of slots) {
        slot.dispose()
      }
    }
  }
}
