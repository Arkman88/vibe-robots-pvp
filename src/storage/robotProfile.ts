export const PLAYER_MODEL = 'Argus'
export type RobotProfile = { model: typeof PLAYER_MODEL, name: string }
export const NAME_LIMIT = 20
const KEY = 'vibe-robots-pvp.robot.v1'

const parseName = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const name = value.trim()

    if (name.length <= NAME_LIMIT && /[\p{L}\p{N}]/u.test(name) && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(name)) {
      return name
    }
  }
}

export const parseProfile = (saved: unknown): RobotProfile | undefined => {
  if (saved && typeof saved === 'object' && 'model' in saved && 'name' in saved) {
    const { model } = saved
    const name = parseName(saved.name)

    if (name && (model === PLAYER_MODEL || model === 'Scout' || model === 'Assault')) {
      return { model: PLAYER_MODEL, name }
    }
  }
}

export const robotStorage = {
  parseName,
  snapshot() {
    try {
      const raw = localStorage.getItem(KEY)
      const saved: unknown = raw && JSON.parse(raw)
      const profile = parseProfile(saved)
      const pending = Boolean(saved && typeof saved === 'object' && 'pending' in saved && saved.pending === true)

      return { profile, pending }
    } catch {
      return undefined
    }
  },
  read(): RobotProfile | undefined {
    return robotStorage.snapshot()?.profile
  },
  previousName() {
    try {
      const raw = localStorage.getItem('vibe-robots-pvp.pilot.v1')
      const saved: unknown = raw && JSON.parse(raw)

      if (saved && typeof saved === 'object' && 'name' in saved) {
        return parseName(saved.name)
      }
    } catch {
      return undefined
    }
  },
  save({ model, name }: RobotProfile, pending = true) {
    const valid = parseName(name)

    if (valid) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ model, name: valid, pending }))
        return true
      } catch {
        return false
      }
    }
    return false
  }
}
