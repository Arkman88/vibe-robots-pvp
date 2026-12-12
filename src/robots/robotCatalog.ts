export const ROBOTS = ['Repair Drone', 'Argus'] as const
export type Robot = typeof ROBOTS[number]

export const AVAILABLE_ROBOTS: readonly Robot[] = ['Argus']
export const METERS_PER_CYCLE: Record<Robot, number> = {
  Argus: 1.588,
  'Repair Drone': .54
}

export const ROBOT_ASSETS = {
  Argus: {
    model: '/assets/nvidra-argus/argus.glb',
    wreck: '/assets/nvidra-argus/wreck.glb'
  },
  'Repair Drone': {
    model: '/assets/nvidra-repair-drone/controls.glb',
    wreck: '/assets/nvidra-repair-drone/wreck.glb'
  }
} as const satisfies Record<Robot, { model: string, wreck: string }>
