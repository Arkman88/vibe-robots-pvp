import { PATROL_SHOTS } from '../robots/patrolShots'
import { ROBOT_ASSETS } from '../robots/robotCatalog'
import { type RackStyle } from './previewModules'
import { type Volley } from './createVolley'

type PreviewSocket = {
  node: string
  offset: readonly [number, number, number]
}

type PreviewBase = {
  name: string
  model: string
  rack?: RackStyle
  wreck?: string
  metersPerCycle: number
  framing?: { centerZ: number, fov: number, view?: 'front' | 'wide' }
}

export type PreviewModel = PreviewBase & ({
  routine: 'engineer' | 'interceptor' | 'guardian' | 'forge'
} | {
  routine?: 'hammer' | 'argus'
  shots: readonly [PreviewSocket, ...PreviewSocket[]]
  volley?: Volley
  heavyPulse?: boolean
  rockets?: boolean
  beam?: PreviewSocket
  recoilTracks: readonly string[]
})

const scout: PreviewModel = ROBOT_ASSETS.Scout
const assault: PreviewModel = ROBOT_ASSETS.Assault

const support: PreviewModel = {
  name: 'Поддержка',
  model: '/assets/support/support.glb',
  wreck: '/assets/support/wreck.glb',
  metersPerCycle: 1.17,
  shots: PATROL_SHOTS.support,
  recoilTracks: ['Chest.position', 'Chest.quaternion', 'Pod_L.quaternion', 'Pod_R.quaternion']
}

const rocketeer: PreviewModel = {
  ...support,
  name: 'Ракетчик',
  model: '/assets/rocketeer/rocketeer.glb',
  wreck: '/assets/rocketeer/wreck.glb',
  rockets: true,
  shots: [
    { node: 'Round_L1', offset: [0, 0, 0] },
    { node: 'Round_R1', offset: [0, 0, 0] },
    { node: 'Round_L2', offset: [0, 0, 0] },
    { node: 'Round_R2', offset: [0, 0, 0] },
    { node: 'Round_L3', offset: [0, 0, 0] },
    { node: 'Round_R3', offset: [0, 0, 0] },
    { node: 'Round_L4', offset: [0, 0, 0] },
    { node: 'Round_R4', offset: [0, 0, 0] },
    { node: 'Round_L5', offset: [0, 0, 0] },
    { node: 'Round_R5', offset: [0, 0, 0] },
    { node: 'Round_L6', offset: [0, 0, 0] },
    { node: 'Round_R6', offset: [0, 0, 0] }
  ]
}

const sniper: PreviewModel = {
  name: 'Снайпер',
  model: '/assets/sniper/sniper.glb',
  wreck: '/assets/sniper/wreck.glb',
  metersPerCycle: 1.02,
  shots: PATROL_SHOTS.sniper,
  heavyPulse: true,
  framing: { centerZ: 1.18, fov: 48 },
  recoilTracks: ['Chest.position', 'Front.position', 'Front.quaternion']
}

const engineer: PreviewModel = {
  routine: 'engineer',
  name: 'Инженер',
  model: '/assets/engineer/engineer.glb',
  wreck: '/assets/engineer/wreck.glb',
  metersPerCycle: 1.17
}

const interceptor: PreviewModel = {
  routine: 'interceptor',
  name: 'Перехватчик',
  model: '/assets/interceptor/interceptor.glb',
  wreck: '/assets/interceptor/wreck.glb',
  metersPerCycle: 1.276,
  framing: { centerZ: .15, fov: 46 }
}

const guardian: PreviewModel = {
  routine: 'guardian',
  name: 'Щитовик',
  model: '/assets/guardian/guardian.glb',
  wreck: '/assets/guardian/wreck.glb',
  metersPerCycle: 1.17,
  framing: { centerZ: .9, fov: 53, view: 'front' }
}

const hammer: PreviewModel = {
  routine: 'hammer',
  name: 'Молот · босс',
  model: '/assets/hammer/hammer.glb',
  wreck: '/assets/hammer/wreck.glb',
  metersPerCycle: 1.46,
  shots: PATROL_SHOTS.hammer,
  heavyPulse: true,
  framing: { centerZ: .55, fov: 64 },
  recoilTracks: [
    'Chest.position', 'Front.position', 'Front.quaternion', 'Shoulder_L.quaternion', 'Shoulder_R.quaternion'
  ]
}

const forge: PreviewModel = {
  routine: 'forge',
  name: 'Кузня · босс',
  model: '/assets/forge/forge.glb',
  wreck: '/assets/forge/wreck.glb',
  metersPerCycle: 1.46,
  framing: { centerZ: 1.42, fov: 57, view: 'wide' }
}

export const previewModels: readonly PreviewModel[] = [
  {
    model: ROBOT_ASSETS.Argus.model,
    wreck: ROBOT_ASSETS.Argus.wreck,
    metersPerCycle: ROBOT_ASSETS.Argus.metersPerCycle,
    name: 'NVIDRA Argus',
    rack: 'argus',
    routine: 'argus',
    shots: [{ node: 'Arms', offset: [-.354, -.2, 2.36] }],
    recoilTracks: ['Arms.position', 'Arms.quaternion']
  },
  {
    name: 'VELKOR Spectre · PvP',
    rack: 'spectre',
    volley: 'spectre',
    wreck: '/assets/spectre/wreck.glb',
    model: '/assets/spectre/spectre.glb',
    metersPerCycle: 1.16,
    framing: { centerZ: .44, fov: 40 },
    shots: [
      { node: 'Top', offset: [0, 0, 2.12] },
      { node: 'Left', offset: [0, 0, .99] },
      { node: 'Right', offset: [0, 0, .99] }
    ],
    recoilTracks: ['Top.position', 'Left.position', 'Right.position']
  },
  {
    name: 'KROVAN Titan · PvP',
    rack: 'titan',
    volley: 'titan',
    wreck: '/assets/titan/wreck.glb',
    model: '/assets/titan/titan.glb',
    metersPerCycle: 1.42,
    framing: { centerZ: .42, fov: 45 },
    shots: [
      { node: 'Left', offset: [0, 0, 1.2] },
      { node: 'Right', offset: [0, 0, 1.61] }
    ],
    recoilTracks: ['Left.position', 'Right.position']
  },
  scout,
  { ...scout, name: 'Разведчик · LOD1', model: ROBOT_ASSETS.Scout.lod },
  assault,
  { ...assault, name: 'Штурмовик · LOD1', model: ROBOT_ASSETS.Assault.lod },
  support,
  { ...support, name: 'Поддержка · LOD1', model: '/assets/support/lod1.glb' },
  sniper,
  { ...sniper, name: 'Снайпер · LOD1', model: '/assets/sniper/lod1.glb' },
  engineer,
  { ...engineer, name: 'Инженер · LOD1', model: '/assets/engineer/lod1.glb' },
  interceptor,
  { ...interceptor, name: 'Перехватчик · LOD1', model: '/assets/interceptor/lod1.glb' },
  rocketeer,
  { ...rocketeer, name: 'Ракетчик · LOD1', model: '/assets/rocketeer/lod1.glb' },
  guardian,
  { ...guardian, name: 'Щитовик · LOD1', model: '/assets/guardian/lod1.glb' },
  hammer,
  { ...hammer, name: 'Молот · босс · LOD1', model: '/assets/hammer/lod1.glb' },
  forge,
  { ...forge, name: 'Кузня · босс · LOD1', model: '/assets/forge/lod1.glb' }
]
