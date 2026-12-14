import { type Object3D, type PerspectiveCamera, type Scene, Vector3 } from 'three'

import { createCombatFeedback } from '../combat/createCombatFeedback'
import { type createTrainingAudio } from './createTrainingAudio'
import { type createHullAbility } from '../combat/pvp/createHullAbility'
import { type createHullTrial } from '../combat/pvp/createHullTrial'
import { type createBattleKit } from '../combat/pvp/createBattleKit'
import { type createTrainingGun } from '../combat/pvp/createTrainingGun'
import { createImpactParticles } from '../effects/createImpactParticles'
import { createArgusTracer } from '../robots/argus/weapons/createArgusTracer'
import { createTrainingTrace } from './createTrainingTrace'
import { createTrainingFighter, type TrainingRobot } from './createTrainingFighter'

export type TrainingHud = {
  summary?: string
  ability?: string
  damageEvent: number
  enemies: number[]
  ammo: ReturnType<typeof createTrainingGun>['ammo']
  slots: ReturnType<ReturnType<typeof createBattleKit>['snapshot']>
  selected: number
  boostSeconds: number
  boosting: boolean
  missingVisual: boolean
  hp: number
  maxHp: number
  remaining: number
}
type Options = {
  ability?: ReturnType<typeof createHullAbility>
  trial?: ReturnType<typeof createHullTrial>
  audio?: ReturnType<typeof createTrainingAudio>
  scene: Scene
  scenery: Object3D
  gun: ReturnType<typeof createTrainingGun>
  camera: PerspectiveCamera
  player: TrainingRobot
  opponents: TrainingRobot[]
  report: (hud: TrainingHud) => void
}

export const createTrainingFire = ({
  ability, trial, audio, scene, scenery, camera, gun, player, opponents, report
}: Options) => {
  const { ammo } = gun
  const trace = createTrainingTrace(scenery)
  const particles = createImpactParticles(scene)
  const tracer = createArgusTracer(scene, player.scene, false)
  const volley = trial && player.trialVolley()
  const pilot = createTrainingFighter(player)
  const { kit } = pilot
  const targets = opponents.map(createTrainingFighter)
  const direction = new Vector3()
  const feedback = createCombatFeedback(targets.length)
  let sample = 0
  let pending = false
  let cooling = false
  let damageEvent = 0
  let reloading = false
  let remaining = targets.length
  let publishedHp = 0
  let publishedMissing = false
  let publishedSlots = 0
  let version = 0
  let selected = 1
  let boostSeconds = 0
  let boosting = false
  const playing = () => remaining > 0 && pilot.health > 0
  const publish = () => {
    const { health, missingVisual, kit: { slots } } = pilot
    const status = ability && ability.active > 0 ? '· действует ' + ability.active.toFixed(1) + ' с' :
      ability && ability.cooldown > 0 ? '· откат ' + ability.cooldown.toFixed(1) + ' с' : '· готово'

    pending = false
    publishedHp = health
    publishedMissing = missingVisual
    publishedSlots = slots.length
    version = kit.version
    selected = kit.selected
    boostSeconds = kit.boost.seconds
    boosting = kit.boost.active
    report({ ammo, summary: trial?.summary(), ability: ability && status,
      damageEvent, enemies: targets.map(enemy => enemy.health), hp: health, maxHp: pilot.stats.hp, remaining, selected, boostSeconds, boosting, slots: kit.snapshot(), missingVisual })
  }
  const aim = (index?: number) => {
    pilot.locate(index)
    camera.getWorldDirection(direction)
    return trace.shoot(targets, camera.position, direction, pilot.body, pilot.muzzle, kit.weapon?.range)
  }
  const damage = (hit: typeof pilot, rocket: boolean) => {
    const id = targets.indexOf(hit)
    const previous = hit.health
    const destroyed = hit.hit(kit, rocket, trial?.weapon.damage)

    trial?.record(previous - hit.health)
    pending = Boolean(trial)
    feedback.recordHit(id, previous - hit.health, hit.body, hit.box.max.y - hit.body.y + .45)
    if (destroyed) {
      remaining--
    }
    return destroyed
  }
  const shoot = () => {
    const shot = volley?.next()
    const hit = aim(shot?.index)

    shot?.action.reset().play()
    tracer.fire(trace.destination, pilot.muzzle, kit.weapon?.effect ?? shot)
    trial?.shot(Boolean(hit))
    pending = Boolean(trial)
    feedback.shot(false)
    audio?.burst(0, 0)
    if (hit) {
      const destroyed = damage(hit, false)

      audio?.playEffect('hit')
      particles.explode(trace.destination, camera.up, destroyed)
      if (destroyed) {
        publish()
      }
    }
  }
  const unsubscribe = ammo.subscribe(() => {
    const { gunTime } = ammo.getSnapshot()

    if (gunTime > 0 && reloading === false) {
      audio?.playEffect('reload')
    }
    reloading = gunTime > 0
  })

  publish()

  return {
    pilot, targets, playing, feedback, audio, trial,
    rocketHit(id: number) {
      const hit = targets[id]

      if (playing() && hit && hit.health > 0) {
        if (damage(hit, true)) {
          publish()
        }
      }
    },
    hitPlayer(point: Vector3, attacker: ReturnType<typeof createBattleKit>, id = 0) {
      if (playing()) {
        const destroyed = pilot.hit(attacker, false, undefined, ability?.damageFactor)

        damageEvent++
        feedback.incoming[id] = 1
        audio?.playEffect('hit')
        particles.explode(point, camera.up, destroyed)
        if (destroyed) {
          gun.cancel()
        }
        publish()
      }
    },
    update(delta: number) {
      feedback.update(delta)
      audio?.update(delta)
      tracer.update(delta)
      particles.update(delta)
      if (playing() && gun.update(delta, kit)) {
        shoot()
      }
      if ((trial || ability) && playing()) {
        const charging = (ability?.cooldown ?? 0) > 0

        sample -= delta

        if (cooling !== charging || (sample <= 0 && (pending || charging))) {
          cooling = charging
          sample = .1
          publish()
        }
      }
      if (kit.version !== version || kit.selected !== selected || kit.boost.seconds !== boostSeconds ||
          kit.boost.active !== boosting || pilot.health !== publishedHp || kit.slots.length !== publishedSlots ||
          pilot.missingVisual !== publishedMissing) {
        publish()
      }
    },
    dispose() {
      volley?.reset()
      unsubscribe()
      particles.dispose()
      tracer.dispose()
    }
  }
}
