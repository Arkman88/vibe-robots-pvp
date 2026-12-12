import { type Object3D, type Vector3 } from 'three'

import { type createDamageVisuals } from '../effects/createDamageVisuals'
import { createEnemyArgus, type EnemyOptions } from './createEnemyArgus'
import { SPAWNS } from '../maps/ashfall/ashfallLayout'
import { type DRONE_ATTACKS } from '../combat/createDuel'

type SquadOptions = Omit<EnemyOptions, 'id'> & {
  damage: ReturnType<typeof createDamageVisuals>
  wreck: Object3D
}

export const createEnemySquad = ({ damage, wreck, duel, ...options }: SquadOptions) => {
  const members = SPAWNS.slice(0, duel.enemyCount).map((_, id) => createEnemyArgus({ ...options, duel, id }))
  const boxes = members.map(({ hitbox }) => hitbox)
  const previous = members.map(({ hp }) => hp)

  return {
    members,
    separate(position: Vector3, displacement: Vector3, minimum: number) {
      for (const enemy of members) {
        if (enemy.hp > 0) {
          enemy.separate(position, displacement, minimum)
        }
      }
    },
    strike(player: Object3D, action: keyof typeof DRONE_ATTACKS) {
      for (const enemy of members) {
        if (enemy.hp > 0) {
          enemy.strike(player, action)
        }
      }
    },
    update(player: Vector3, delta: number) {
      for (const enemy of members) {
        const { hp, id, model } = enemy

        if (hp > 0 && duel.active) {
          if (previous[id] !== hp) {
            enemy.reactToHit()
            previous[id] = hp
          }
          enemy.update(player, delta, boxes)
        } else if (hp === 0 && model.visible) {
          damage.destroy(model, wreck.clone())
          enemy.destroy()
        }
      }
    },
    silence() {
      for (const enemy of members) {
        enemy.silence()
      }
    },
    dispose() {
      for (const enemy of members) {
        enemy.dispose()
      }
    }
  }
}
