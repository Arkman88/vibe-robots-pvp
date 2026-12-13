import { DIFFICULTIES, type Difficulty } from '../ai/difficulty'
import { DUEL_MISSION, XP_LIMIT } from './duelMission'
import { CAMPAIGN, MISSIONS, type Mission } from './campaign'
import { duelReward } from './duelReward'
import { BASIC_LOADOUT, type Loadout } from './loadout'
import { validLoadout } from './validLoadout'

const KEY = 'vibe-robots-pvp.career.v1'

export type Performance = { seconds: number, mastered: boolean }
type Best = Partial<Record<Difficulty, number>>

type Attempt = {
  id: string
  mission: Mission
  robot: typeof DUEL_MISSION.robot
  difficulty: Difficulty
}

type CareerResult = Attempt & { victory: boolean, earned: number, first: boolean, performance?: Performance }

export type Profile = {
  argus: {
    duelCleared: boolean
    blitzCleared?: boolean
    bossCleared?: boolean
    records?: Partial<Record<Mission, Best>>
    loadout: Loadout
  }
  badges?: Mission[]
  invalidLoadout?: boolean
  version: 1
  xp: number
  active?: Attempt
  result?: CareerResult
}

const validAttempt = ({ id, mission, robot, difficulty }: Attempt) =>
  typeof id === 'string' && id.length > 0 && MISSIONS.includes(mission) &&
  robot === DUEL_MISSION.robot && DIFFICULTIES.includes(difficulty)

const read = (): Profile | undefined => {
  try {
    const raw = localStorage.getItem(KEY)

    if (raw === null) {
      return { version: 1, xp: 0, argus: { duelCleared: false, loadout: BASIC_LOADOUT } }
    }
    const profile: Profile = JSON.parse(raw)
    const { version, xp, active, result, argus } = profile

    if (version === 1 && Number.isInteger(xp) && xp >= 0 && xp <= XP_LIMIT &&
        (active === undefined || validAttempt(active)) &&
        (result === undefined || (active === undefined && validAttempt(result) &&
          typeof result.victory === 'boolean' && typeof result.first === 'boolean' &&
          Number.isInteger(result.earned) && result.earned >= 0 && result.earned <= DUEL_MISSION.firstXp))) {
      const duelCleared = argus === undefined ? xp > 0 : argus.duelCleared
      const saved = argus === undefined ? BASIC_LOADOUT : argus.loadout
      // Early P1 saves could equip Pulse after the first duel.
      const loadout = saved?.weapon === 'Pulse' ? { ...saved, weapon: BASIC_LOADOUT.weapon } : saved

      const { blitzCleared, bossCleared, records } = argus ?? {}
      const { badges } = profile
      const progress = { duelCleared, blitzCleared, bossCleared, records }
      const validRecords = records === undefined || (typeof records === 'object' &&
        Object.values(records).every(best => typeof best === 'object' &&
          Object.values(best).every(seconds => Number.isFinite(seconds) && seconds > 0)))

      if (typeof duelCleared === 'boolean' && (blitzCleared === undefined || typeof blitzCleared === 'boolean') &&
          (badges === undefined || Array.isArray(badges)) && validRecords &&
          (bossCleared === undefined || typeof bossCleared === 'boolean') &&
          (!bossCleared || blitzCleared) && (!blitzCleared || duelCleared) &&
          (active?.mission !== '02' || duelCleared) && (active?.mission !== '03' || blitzCleared)) {
        if (validLoadout(loadout, xp, duelCleared, blitzCleared)) {
          return { version, xp, active, result, badges, argus: { ...progress, loadout } }
        }
        return { version, xp, active, result, badges, argus: { ...progress, loadout: BASIC_LOADOUT }, invalidLoadout: true }
      }
    }
  } catch {
    return undefined
  }
}
const write = (profile: Profile) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

export const career = {
  read,
  equip(loadout: Loadout) {
    const profile = read()

    if (profile && validLoadout(loadout, profile.xp, profile.argus.duelCleared, profile.argus.blitzCleared)) {
      const { version, xp, result, argus } = profile

      return write({ version, xp, result, badges: profile.badges, argus: { ...argus, loadout } })
    }
    return false
  },
  start(difficulty: Difficulty, mission: Mission = '01') {
    const profile = read()
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const active = { id, difficulty, mission, robot: DUEL_MISSION.robot }

    const unlocked = mission === '01' || (mission === '02' && profile?.argus.duelCleared) ||
      (mission === '03' && profile?.argus.blitzCleared)

    if (profile && unlocked && profile.invalidLoadout === undefined &&
        write({ version: 1, xp: profile.xp, badges: profile.badges, argus: profile.argus, active })) {
      return id
    }
  },
  finish(id: string, victory: boolean, performance?: Performance) {
    const profile = read()

    if (profile?.active?.id === id) {
      const { active, xp, argus } = profile
      const { mission, difficulty } = active
      const { cleared } = CAMPAIGN[mission]
      const completed = Boolean(argus[cleared])
      const first = victory && !completed
      const earned = victory ? duelReward(xp, completed) : 0
      const result = { ...active, victory, first, earned, ...(performance && { performance }) }
      const badges = profile.badges ?? []

      if (victory) {
        argus[cleared] = true
        if (performance && performance.seconds > 0 && Number.isFinite(performance.seconds)) {
          const best = argus.records?.[mission] ?? {}

          best[difficulty] = Math.min(best[difficulty] ?? Infinity, performance.seconds)
          argus.records = { ...argus.records, [mission]: best }
          if (performance.mastered && !badges.includes(mission)) {
            badges.push(mission)
          }
        }
      }
      if (write({ version: 1, xp: xp + earned, badges, argus, result })) {
        return result
      }
    } else if (profile?.result?.id === id) {
      return profile.result
    }
  }
}
