import { type Mission } from '../career/campaign'
import { MODULES } from '../career/modules'
import { createCombatModules } from './createCombatModules'
import { PRIMARY_WEAPONS, ROCKET_DAMAGE } from '../robots/argus/weapons/primaryWeapons'

export const MAX_HP = 1000
export const ENEMY_MAX_HP = 500
const DAMAGE = { Bullet: PRIMARY_WEAPONS.Bullet.damage, Pulse: PRIMARY_WEAPONS.Pulse.damage, Rocket: ROCKET_DAMAGE, Laser: 32, Satellite: MODULES.Satellite.damage }

export type Health = { waiting?: boolean, player: number, enemies: readonly number[] }
export type Attack = keyof typeof DAMAGE

export const createDuel = (publish: (health: Health, id: number) => void, count = 1, modules = createCombatModules()) => {
  const enemies = Array.from({ length: count }, () => ENEMY_MAX_HP)
  let maximum = MAX_HP
  let player = maximum
  let alive = count
  let started = false
  let pending: Mission | undefined
  let boss = false

  return {
    get bossFight() {
      return boss
    },
    get shielded() {
      return boss && alive > 1
    },
    get enemyCount() {
      return enemies.length
    },
    get defeated() {
      return player === 0
    },
    get victory() {
      return alive === 0 && pending === undefined
    },
    get playerHp() {
      return player
    },
    enemyHp(id: number) {
      return enemies[id] ?? 0
    },
    get over() {
      return player === 0 || (alive === 0 && pending === undefined)
    },
    get active() {
      return started && player > 0 && alive > 0
    },
    get waiting() {
      return pending !== undefined && alive === 0
    },
    nextWave() {
      if (pending && alive === 0 && player > 0) {
        pending = undefined
        enemies[0] = ENEMY_MAX_HP
        alive = 1
        publish({ player, enemies: enemies.slice() }, 0)
      }
    },
    start() {
      started = true
    },
    heal(amount: number) {
      if (started && player > 0 && player < maximum && alive > 0 && amount > 0) {
        player = Math.min(maximum, player + amount)
        publish({ player, enemies: enemies.slice() }, 0)
        return true
      }
      return false
    },
    hitEnemy(attack: Attack, id: number) {
      const hp = enemies[id]

      const shielded = boss && id === 0 && alive > 1

      if (hp !== undefined && hp > 0 && player > 0 && !shielded) {
        const damage = DAMAGE[attack]

        started = true
        enemies[id] = Math.max(0, hp - damage)
        if (hp <= damage) {
          alive--
        }
        const health: Health = { player, enemies: enemies.slice() }

        if (pending !== undefined && alive === 0) {
          health.waiting = true
        }
        publish(health, id)
      }
    },
    hitPlayer(attack: Attack, id: number) {
      if (started && player > 0 && (enemies[id] ?? 0) > 0) {
        player = Math.max(0, player - modules.absorb(DAMAGE[attack]))
        publish({ player, enemies: enemies.slice() }, id)
      }
    },
    reset(saved?: Health, size = saved?.enemies.length ?? enemies.length, maxHp = MAX_HP, mission?: Mission) {
      boss = mission === '03'
      pending = mission === '02' ? mission : undefined
      modules.reset()
      maximum = maxHp
      enemies.length = size
      player = saved?.player ?? maximum
      alive = 0
      for (let id = 0; id < size; id++) {
        const hp = Math.min(saved?.enemies[id] ?? ENEMY_MAX_HP, ENEMY_MAX_HP)

        enemies[id] = hp
        if (hp > 0) {
          alive++
        }
      }
      started = false
      publish({ player, enemies: enemies.slice() }, 0)
    }
  }
}

export type Duel = ReturnType<typeof createDuel>
