import { type Object3D, type PerspectiveCamera, type Scene, Vector3 } from 'three'

import { createFlights } from '../combat/pvp/createFlights'
import { createOnlineRockets } from './createOnlineRockets'
import { createTrainingTrace } from './createTrainingTrace'
import { createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { type ArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { type createTrainingFire } from './createTrainingFire'

export const createTrainingRockets = (
  scene: Scene, district: Object3D, aim: PerspectiveCamera, ammo: ArgusAmmo,
  { pilot, targets, playing, feedback, rocketHit, audio }: ReturnType<typeof createTrainingFire>
) => {
  const model = pilot.robot.scene
  const sensor = model.getObjectByName('Sensor') ?? model.getObjectByName('Chest') ?? model

  if (pilot.robot.style !== 'argus') {
    const { style } = pilot.robot
    const trace = createTrainingTrace(district)
    const direction = new Vector3()
    const destination = new Vector3()
    const visuals = createOnlineRockets(scene, audio, () => pilot.secondaryOrigin())
    const enemies = targets.map((target, index) => ({
      id: String(index), team: 2, box: target.box,
      get health() {
        return target.health
      }
    }))
    const flights = createFlights(enemies, trace.visible, ({ id }, amount) => rocketHit(Number(id), amount))

    return {
      launch() {
        if (playing() && ammo.launch(pilot.kit.primary.secondary.cooldown)) {
          const origin = pilot.secondaryOrigin(false)

          aim.getWorldDirection(direction)
          trace.shoot(targets, aim.position, direction, pilot.body, origin)
          destination.copy(trace.destination)
          trace.direct([], pilot.body, origin, destination)
          flights.launch('pilot', 1, style, origin, trace.destination)
          visuals.update(0, flights.currentRockets(), aim.position)
          feedback.shot(true)
        }
      },
      updateProjectiles(delta: number) {
        flights.advance(delta)
        visuals.update(delta, flights.currentRockets(), aim.position)
      },
      dispose: visuals.dispose
    }
  }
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
