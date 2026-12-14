export const PRIMARY_WEAPONS = {
  Bullet: { name: 'Пулемёт', damage: 4, magazine: 50, interval: .1, automatic: true },
  Pulse: { name: 'Импульсник', damage: 34, magazine: 6, interval: .8, automatic: false }
} as const

export type Primary = keyof typeof PRIMARY_WEAPONS
export const TRAIL_SPACING = .32
export const ROCKET_SPEED = 32
export const ROCKET_DAMAGE = 22
export const AIM_METERS = 80
export const ARGUS_MUZZLE = [-.354, -.2, 2.36] as const
