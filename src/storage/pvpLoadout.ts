import { canEquipModule } from '../modelViewer/canEquipModule'
import { previewModules, previewSlots, type RackStyle } from '../modelViewer/previewModules'

const KEY = 'vibe-robots-pvp.loadout.v1'
const DEFAULT_MODULES = ['Vulcan', 'Dome', 'Hornet'] as const
const EMPTY = {
  active: 'argus',
  argus: DEFAULT_MODULES,
  spectre: DEFAULT_MODULES,
  titan: DEFAULT_MODULES
} as const

export type PvpLoadout = { active: RackStyle } & Record<RackStyle, readonly string[]>

const readSlots = (ids: unknown): readonly string[] => {
  if (Array.isArray(ids) && ids.length === previewSlots.length && ids.every((id, index) =>
    (id === '' || previewModules.some(([code]) => code === id)) && canEquipModule(ids, index, id)
  )) {
    return ids
  }
  return DEFAULT_MODULES
}

export const pvpLoadout = {
  read(): PvpLoadout {
    try {
      const raw = localStorage.getItem(KEY)
      const saved: unknown = raw && JSON.parse(raw)

      if (saved && typeof saved === 'object' && 'active' in saved) {
        const { active } = saved

        return {
          active: active === 'spectre' || active === 'titan' ? active : 'argus',
          argus: readSlots('argus' in saved && saved.argus),
          spectre: readSlots('spectre' in saved && saved.spectre),
          titan: readSlots('titan' in saved && saved.titan)
        }
      }
    } catch {
      return EMPTY
    }
    return EMPTY
  },
  save(loadout: PvpLoadout) {
    try {
      localStorage.setItem(KEY, JSON.stringify(loadout))
      return true
    } catch {
      return false
    }
  }
}
