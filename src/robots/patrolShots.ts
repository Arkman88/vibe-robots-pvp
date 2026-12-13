import { ROBOT_ASSETS } from './robotCatalog'

export const PATROL_SHOTS = {
  scout: ROBOT_ASSETS.Scout.shots,
  assault: ROBOT_ASSETS.Assault.shots,
  support: [
    { node: 'Pod_L', offset: [0, -1.049, 0] },
    { node: 'Pod_R', offset: [0, -1.049, 0] }
  ],
  sniper: [{ node: 'Front', offset: [0, -3.72, 0] }],
  hammer: [{ node: 'Front', offset: [0, -2.7, 0] }],
  guardian: [{ node: 'Barrier', offset: [0, 0, 0] }]
} as const
