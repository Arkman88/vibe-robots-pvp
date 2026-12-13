import { type Object3D } from 'three'

import { MISSIONS, type Mission } from '../../career/campaign'
import { MODULE_IDS, MODULES, type ModuleId } from '../../career/modules'

type Equipment = { frame: Object3D } & Record<ModuleId, Object3D>

export const createModuleRack = (robot: Object3D, equipment?: Equipment) => {
  const chest = robot.getObjectByName('Chest')
  const frame = equipment?.frame ?? robot.getObjectByName('ModuleRack')

  if (chest && frame) {
    const mounts = MODULE_IDS.map(id => {
      const socket = frame.getObjectByName(MODULES[id].mount)
      const model = equipment?.[id] ?? frame.getObjectByName('Module_' + id)

      if (socket && model) {
        if (equipment) {
          model.name = 'Module_' + id
          socket.add(model)
        }
        return { id, model }
      }
      throw new Error('Missing Argus mount ' + id)
    })
    const emblems = MISSIONS.map(id => ({ id, mesh: frame.getObjectByName('Badge_' + id) }))
    const emitter = frame.getObjectByName('SatelliteEmitter')

    frame.name = 'ModuleRack'
    return {
      emitter,
      dispose() {
        frame.removeFromParent()
        for (const { model } of mounts) {
          model.removeFromParent()
        }
      },
      detach() {
        frame.removeFromParent()
      },
      show(modules: readonly ModuleId[], visible = true, badges: readonly Mission[] = []) {
        if (frame.parent !== chest) {
          chest.add(frame)
        }
        frame.visible = visible
        for (const { mesh, id } of emblems) {
          if (mesh) {
            mesh.visible = badges.includes(id)
          }
        }
        for (const { id, model } of mounts) {
          model.visible = modules.includes(id)
        }
      }
    }
  }
  throw new Error('Missing Argus rack or Chest')
}
