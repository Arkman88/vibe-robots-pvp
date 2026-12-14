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
  const volley = robot.trialVolley()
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
      primaryShot() {
        const shot = kit.weapon ? undefined : volley?.primary()

        this.locate(shot?.index)
        shot?.action.reset().play()
        return shot
      },
      secondaryOrigin(recoil = true) {
        const shot = volley?.secondary()
        const socket = sockets[shot?.index ?? 0]

        if (recoil) {
          shot?.action.reset().play()
        }
        if (socket?.mount) {
          socket.mount.localToWorld(muzzle.copy(socket.offset))
        } else {
          muzzle.copy(body)
        }
        return muzzle
      },
      hit(attacker: ReturnType<typeof createBattleKit>, rocket = false, damage?: number, factor = 1) {
        const amount = rocket ? damage ?? ROCKET_DAMAGE : attacker.weapon?.damage ?? damage ?? attacker.primary.damage

        if (state.hit(amount, factor, rocket ? 0 : attacker.weapon?.penetration)) {
          robot.destroy()
          return true
        }
        return false
      },
      locate(socketIndex = index) {
        const socket = sockets[socketIndex]
        const slot = kit.selected - 2
        const mount = mounts[slot]
        const { weapon } = kit

        robot.fire(weapon?.id)
        if (mount) {
          if (robot.muzzle(slot, muzzle, weapon?.sequence ?? 0) === undefined) {
            mount.localToWorld(muzzle.set(0, 1, .8))
          }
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
