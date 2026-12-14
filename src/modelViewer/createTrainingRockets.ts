import { type Object3D, type PerspectiveCamera, type Scene } from 'three'

import { createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { type ArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { type createTrainingFire } from './createTrainingFire'

export const createTrainingRockets = (
  scene: Scene, district: Object3D, aim: PerspectiveCamera, ammo: ArgusAmmo,
  { pilot, targets, playing, feedback, rocketHit, audio }: ReturnType<typeof createTrainingFire>
) => {
  const model = pilot.robot.scene
  const sensor = model.getObjectByName('Sensor') ?? model.getObjectByName('Chest') ?? model

  return createArgusEffects({
    scene, district, aim, sensor, ammo,
    duel: {
      enemyHp: id => targets[id]?.health ?? 0,
      get over() {
        return playing() === false
      }
    },
    targets: targets.map(({ box }, id) => ({ hitbox: box, id })),
    damage: (_, id) => rocketHit(id),
    onShot: feedback.shot,
    play: track => audio?.play(track),
    audible: () => Boolean(audio?.volume)
  })
}
