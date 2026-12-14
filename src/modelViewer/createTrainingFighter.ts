import { Vector3 } from 'three'

import { createTrainingTarget } from '../combat/pvp/createTrainingTarget'
import { createBattleKit, type SupplyKind } from '../combat/pvp/createBattleKit'
import { ROCKET_DAMAGE } from '../robots/argus/weapons/primaryWeapons'
import { type loadArenaRobot } from './loadArenaRobot'
import { previewSlots } from './previewModules'
import { previewModels } from './previewModels'

export type TrainingRobot = Awaited<ReturnType<typeof loadArenaRobot>>

export const createTrainingFighter = (robot: TrainingRobot) => {
  const { bounds, scene, style } = robot
  const kit = createBattleKit(style)
  const { stats } = kit
  const state = createTrainingTarget(stats)
  const model = previewModels.find(({ rack }) => rack === style)
  const sockets = model && 'shots' in model ? model.shots.map(({ node, offset }) => ({
    mount: scene.getObjectByName(node), offset: new Vector3(...offset)
  })) : []
  const mounts = previewSlots.map(([name]) => scene.getObjectByName(name))
  const body = new Vector3()
  const muzzle = new Vector3()
  let index = 0
  let missingVisual = false

  if (bounds) {
    const box = bounds.clone()
    const sync = () => {
      scene.updateWorldMatrix(true, false)
      box.copy(bounds).applyMatrix4(scene.matrixWorld)
      box.getCenter(body)
    }

    sync()
    return {
      box, body, muzzle, robot, stats, sync, kit, state,
      get missingVisual() {
        return missingVisual
      },
      collect(kind: SupplyKind) {
        const id = kit.collect(kind)

        if (id) {
          void robot.equip(kit.slots).catch(() => {
            missingVisual = true
          })
          return true
        }
        return false
      },
      advance(delta: number) {
        if (kit.slots.includes('Regenerator')) {
          state.heal(delta)
        }
      },
      name: model?.name.replace(' · PvP', ''),
      get health() {
        return state.health
      },
      hit(attacker: ReturnType<typeof createBattleKit>, rocket = false, damage?: number, factor = 1) {
        const amount = rocket ? ROCKET_DAMAGE : attacker.weapon?.damage ?? damage

        if (state.hit(amount, factor)) {
          robot.destroy()
          return true
        }
        return false
      },
      locate(socketIndex = index) {
        const socket = sockets[socketIndex]
        const mount = mounts[kit.selected - 2]

        robot.fire(kit.weapon?.id)
        if (mount) {
          mount.localToWorld(muzzle.set(0, 1, .8))
        } else if (socket?.mount) {
          socket.mount.localToWorld(muzzle.copy(socket.offset))
          index = (index + 1) % sockets.length
        } else {
          muzzle.copy(body)
        }
      }
    }
  }
  throw new Error('Нет габаритов корпуса ' + style)
}
