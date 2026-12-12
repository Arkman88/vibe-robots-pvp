export const ROBOTS = ['Repair Drone', 'Argus'] as const
export type Robot = typeof ROBOTS[number]

export const AVAILABLE_ROBOTS: readonly Robot[] = ['Argus']
export const METERS_PER_CYCLE: Record<Robot, number> = {
  Argus: 1.588,
  'Repair Drone': .54
}
