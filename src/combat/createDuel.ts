export const MAX_HP = 1000
export const DRONE_ATTACKS = {
  Quick: { range: 3.8, damage: 16 },
  Heavy: { range: 4.6, damage: 26 },
  Pulse: { range: 6, damage: 30 }
}
const DAMAGE = { Bullet: 4, Rocket: 22 }

export type Health = { player: number, enemies: readonly number[] }
export type ArgusAttack = keyof typeof DAMAGE

export const createDuel = (publish: (health: Health, id: number) => void, count = 1) => {
  const enemies = Array.from({ length: count }, () => MAX_HP)
  let player = MAX_HP
  let alive = count
  let started = false

  return {
    get enemyCount() {
      return enemies.length
    },
    get defeated() {
      return player === 0
    },
    get victory() {
      return alive === 0
    },
    get playerHp() {
      return player
    },
    enemyHp(id: number) {
      return enemies[id] ?? 0
    },
    get over() {
      return player === 0 || alive === 0
    },
    get active() {
      return started && player > 0 && alive > 0
    },
    start() {
      started = true
    },
    hitEnemy(attack: ArgusAttack | keyof typeof DRONE_ATTACKS, id: number) {
      const hp = enemies[id]

      if (hp !== undefined && hp > 0 && player > 0) {
        const damage = attack === 'Bullet' || attack === 'Rocket' ? DAMAGE[attack] : DRONE_ATTACKS[attack].damage

        started = true
        enemies[id] = Math.max(0, hp - damage)
        if (hp <= damage) {
          alive--
        }
        publish({ player, enemies: enemies.slice() }, id)
      }
    },
    hitPlayer(attack: ArgusAttack, id: number) {
      if (started && player > 0 && (enemies[id] ?? 0) > 0) {
        player = Math.max(0, player - DAMAGE[attack])
        publish({ player, enemies: enemies.slice() }, id)
      }
    },
    reset(saved?: Health, size = saved?.enemies.length ?? enemies.length) {
      enemies.length = size
      player = saved?.player ?? MAX_HP
      alive = 0
      for (let id = 0; id < size; id++) {
        const hp = saved?.enemies[id] ?? MAX_HP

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
