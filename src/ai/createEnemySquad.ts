import { Mesh, MeshBasicMaterial, SphereGeometry, type PerspectiveCamera, type Vector3 } from 'three'

import { FACTORY } from '../maps/ashfall/outskirts'
import { type Mission } from '../career/campaign'
import { type createDamageVisuals } from '../effects/createDamageVisuals'
import { createEnemy, type EnemyOptions } from './createEnemy'

type Entry = Pick<EnemyOptions, 'model' | 'animations' | 'robot' | 'lod' | 'wreck'>

type SquadOptions = Omit<EnemyOptions, 'id' | keyof Entry> & {
  mission?: Mission
  damage: ReturnType<typeof createDamageVisuals>
  roster: readonly Entry[]
}

export const createEnemySquad = ({ damage, roster, duel, mission, ...options }: SquadOptions) => {
  const members = roster.slice(0, duel.enemyCount).map((entry, id) =>
    createEnemy({ ...options, ...entry, duel, id }))
  const alerted = members.map(() => mission === undefined)
  const boxes = members.map(({ hitbox }) => hitbox)
  const previous = members.map(({ hp }) => hp)
  const shield = duel.bossFight ? new Mesh(new SphereGeometry(2.1, 16, 12),
    new MeshBasicMaterial({ color: 0x56daff, transparent: true, opacity: .24, depthWrite: false })) : undefined

  if (mission === '02') {
    members[0]?.restore(0, 29, Math.PI)
  } else if (mission === '03') {
    members[0]?.restore(38, 0, -Math.PI / 2)
    members[1]?.restore(38, -15, Math.PI)
    members[2]?.restore(38, 15, 0)
  }

  if (shield && members[0]) {
    shield.position.y = members[0].height / 2
    members[0].model.add(shield)
  }

  return {
    members,
    replaceScout(x: number) {
      const [entry] = roster
      const [first] = members

      if (entry && first) {
        const enemy = createEnemy({ ...options, ...entry, duel, id: 0 })

        first.dispose()
        alerted[0] = true
        enemy.restore(x, FACTORY.z, -Math.sign(x) * Math.PI / 2)
        members[0] = enemy
        boxes[0] = enemy.hitbox
        previous[0] = enemy.hp
      }
    },
    updateLod(camera: PerspectiveCamera) {
      for (const enemy of members) {
        if (enemy.hp > 0) {
          enemy.updateLod?.(camera)
        }
      }
    },
    separate(position: Vector3, displacement: Vector3, minimum: number) {
      for (const enemy of members) {
        if (enemy.hp > 0) {
          enemy.separate(position, displacement, minimum)
        }
      }
    },
    update(player: Vector3, delta: number) {
      if (shield) {
        shield.visible = duel.shielded
      }
      for (const enemy of members) {
        const { hp, id, model } = enemy

        if (hp > 0 && duel.active) {
          const { position } = model
          const nearby = position.distanceToSquared(player) <= 15 ** 2

          if (previous[id] !== hp) {
            alerted[id] = true
            enemy.reactToHit()
            previous[id] = hp
          }
          if (alerted[id] || (nearby && options.bounds.clearPath(position, player))) {
            alerted[id] = true
            enemy.update(player, delta, boxes)
          } else {
            enemy.idle(delta)
          }
        } else if (hp === 0 && model.visible) {
          damage.destroy(model, enemy.wreck.clone())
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
      if (shield) {
        shield.removeFromParent()
        shield.geometry.dispose()
        shield.material.dispose()
      }
      for (const enemy of members) {
        enemy.dispose()
      }
    }
  }
}
