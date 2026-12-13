export type RobotProfile = { model: 'Argus', name: string }
export const NAME_LIMIT = 20
const KEY = 'vibe-robots-pvp.robot.v1'

const parseName = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const name = value.trim()

    if (name.length <= NAME_LIMIT && /[\p{L}\p{N}]/u.test(name) && !/[\p{Cc}\p{Cf}]/u.test(name)) {
      return name
    }
  }
}

export const robotStorage = {
  parseName,
  read(): RobotProfile | undefined {
    try {
      const raw = localStorage.getItem(KEY)
      const saved: unknown = raw && JSON.parse(raw)

      if (saved && typeof saved === 'object' && 'model' in saved && saved.model === 'Argus' && 'name' in saved) {
        const name = parseName(saved.name)

        if (name) {
          return { model: 'Argus', name }
        }
      }
    } catch {
      return undefined
    }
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
  save({ model, name }: RobotProfile) {
    const valid = parseName(name)

    if (valid) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ model, name: valid }))
        return true
      } catch {
        return false
      }
    }
    return false
  }
}
