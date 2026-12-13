import { Vector3 } from 'three'

import { ENEMY_MAX_HP, MAX_HP, type Health } from './createDuel'

export const createCombatFeedback = (count = 1) => {
  const numbers = Array.from({ length: 12 }, () => ({ amount: 0, life: 0, id: 0, anchored: false, position: new Vector3() }))
  const enemyHp = Array.from({ length: count }, () => ENEMY_MAX_HP)
  const incoming = new Float32Array(count)
  let index = 0
  let showing = false
  let playerHp = MAX_HP
  let recoil = 0
  let hit = 0

  const recordHit = (id: number, amount: number, position?: Vector3, height = 0) => {
    const entry = numbers[index]

    if (entry && amount > 0) {
      showing = true
      entry.id = id
      entry.amount = amount
      entry.life = 1
      entry.anchored = Boolean(position)
      if (position) {
        entry.position.copy(position)
        entry.position.y += height
      }
      index = (index + 1) % numbers.length
      hit = 1
    }
  }

  return {
    numbers, recordHit,
    get showing() {
      return showing
    },
    get recoil() {
      return recoil
    },
    get hit() {
      return hit
    },
    incoming,
    shot(rocket: boolean, pulse = false) {
      recoil = Math.min(.019, recoil + (rocket ? .015 : pulse ? .012 : .006))
    },
    record({ player, enemies }: Health, id: number) {
      const enemy = enemies[id] ?? 0
      const previous = enemyHp[id] ?? ENEMY_MAX_HP

      recordHit(id, previous - enemy)
      if (player < playerHp) {
        incoming[id] = 1
      }
      playerHp = player
      enemyHp[id] = enemy
    },
    update(delta: number) {
      recoil *= Math.exp(-16 * delta)
      hit = Math.max(0, hit - delta / .17)
      for (let id = 0; id < count; id++) {
        incoming[id] = Math.max(0, (incoming[id] ?? 0) - delta / .65)
      }
      if (showing) {
        showing = false
        for (const entry of numbers) {
          entry.life = Math.max(0, entry.life - delta / .72)
          showing ||= entry.life > 0
        }
      }
    },
    reset(saved?: Health, maximum = MAX_HP) {
      recoil = 0
      hit = 0
      incoming.fill(0)
      index = 0
      showing = false
      playerHp = saved?.player ?? maximum
      for (let id = 0; id < count; id++) {
        enemyHp[id] = saved?.enemies[id] ?? ENEMY_MAX_HP
      }
      for (const entry of numbers) {
        entry.life = 0
      }
    }
  }
}
