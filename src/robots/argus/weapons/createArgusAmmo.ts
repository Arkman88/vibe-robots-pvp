import { type Primary, PRIMARY_WEAPONS } from './primaryWeapons'

export const MAGAZINE = PRIMARY_WEAPONS.Bullet.magazine
export const ROCKETS = 6
export const RELOAD_SECONDS = 2
export const REFILL_SECONDS = 5

export const createArgusAmmo = () => {
  const listeners = new Set<() => void>()
  let weapon: Primary = 'Bullet'
  let cooldown = 0
  let rounds: number = MAGAZINE
  let rockets = ROCKETS
  let reload = 0
  let refill = 0
  let snapshot = { rounds, rockets, gunTime: 0, rocketTime: 0 }

  const publish = () => {
    const gunTime = reload > 0 ? Math.ceil(reload * 10 - 1e-9) / 10 : 0
    const rocketTime = refill > 0 ? Math.ceil(refill * 10 - 1e-9) / 10 : 0

    if (rounds !== snapshot.rounds || rockets !== snapshot.rockets ||
        gunTime !== snapshot.gunTime || rocketTime !== snapshot.rocketTime) {
      snapshot = { rounds, rockets, gunTime, rocketTime }
      for (const notify of listeners) {
        notify()
      }
    }
  }

  return {
    get weapon() {
      return weapon
    },
    reset(saved?: typeof snapshot, primary: Primary = 'Bullet') {
      weapon = primary
      cooldown = 0
      rounds = saved?.rounds ?? PRIMARY_WEAPONS[weapon].magazine
      rockets = saved?.rockets ?? ROCKETS
      reload = saved?.gunTime ?? 0
      refill = saved?.rocketTime ?? 0
      publish()
    },
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    getSnapshot: () => snapshot,
    fire() {
      if (rounds > 0 && reload === 0 && cooldown === 0) {
        if (PRIMARY_WEAPONS[weapon].automatic === false) {
          cooldown = PRIMARY_WEAPONS[weapon].interval
        }
        rounds--
        publish()
        return true
      }
      return false
    },
    reload() {
      if (rounds < PRIMARY_WEAPONS[weapon].magazine && reload === 0) {
        reload = RELOAD_SECONDS
        publish()
        return true
      }
      return false
    },
    launch() {
      if (rockets > 0) {
        rockets--
        if (rockets === 0) {
          refill = REFILL_SECONDS
        }
        publish()
        return true
      }
      return false
    },
    update(delta: number) {
      if (cooldown > 0) {
        cooldown = cooldown > delta + 1e-9 ? cooldown - delta : 0
      }
      if (reload > 0 || refill > 0) {
        if (reload > 0) {
          reload -= delta
          if (reload < 1e-8) {
            reload = 0
            rounds = PRIMARY_WEAPONS[weapon].magazine
          }
        }
        if (refill > 0) {
          refill -= delta
          if (refill < 1e-8) {
            refill = 0
            rockets = ROCKETS
          }
        }
        publish()
      }
    }
  }
}

export type ArgusAmmo = ReturnType<typeof createArgusAmmo>
