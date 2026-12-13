import { Vector3 } from 'three'

export const ROBOT_ASSETS = {
  Argus: {
    model: '/assets/nvidra-argus/argus.glb',
    wreck: '/assets/nvidra-argus/wreck.glb',
    metersPerCycle: 1.588,
    body: new Vector3(1.85, 3.2, 1.5),
    name: 'Argus',
    hasRockets: true
  },
  Scout: {
    model: '/assets/scout/scout.glb',
    lod: '/assets/scout/lod1.glb',
    wreck: '/assets/scout/wreck.glb',
    metersPerCycle: 1.08,
    body: new Vector3(1.7, 2.495, 1.5),
    name: 'Разведчик',
    hasRockets: false,
    shots: [
      { node: 'Front', offset: [-.171, -1.86, 0] },
      { node: 'Front', offset: [.171, -1.86, 0] }
    ],
    recoilTracks: ['Front.position', 'Chest.quaternion']
  },
  Assault: {
    model: '/assets/assault/assault.glb',
    lod: '/assets/assault/lod1.glb',
    wreck: '/assets/assault/wreck.glb',
    metersPerCycle: 1.304,
    body: new Vector3(2, 2.98, 1.6),
    name: 'Штурмовик',
    beam: { node: 'Beam', offset: [0, -.832, 0], seconds: .46 },
    hasRockets: false,
    shots: [{ node: 'Front', offset: [0, -1.675, 0] }],
    recoilTracks: [
      'Front.position', 'Front.quaternion', 'Beam.quaternion',
      'Arm_L.quaternion', 'Arm_R.quaternion', 'Chest.quaternion'
    ]
  }
} as const

export type Robot = keyof typeof ROBOT_ASSETS
