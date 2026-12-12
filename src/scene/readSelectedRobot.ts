import { type Robot } from './createDroneController'

export const ROBOT_KEY = 'vibe-robots-pvp.robot'

export const AVAILABLE_ROBOTS: readonly Robot[] = ['Argus']

export const readSelectedRobot = (): Robot => {
  try {
    const saved = localStorage.getItem(ROBOT_KEY)

    return AVAILABLE_ROBOTS.find(name => name === saved) ?? 'Argus'
  } catch {
    return 'Argus'
  }
}
