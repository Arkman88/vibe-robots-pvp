import {
  DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, type Object3D, type PerspectiveCamera,
  RingGeometry, type Scene, type Vector3
} from 'three'

import { type createAshfallBounds } from '../../maps/ashfall/createAshfallBounds'
import { canyonHeight } from '../../maps/canyon/canyonHeight'
import { BANK, MEDIC } from '../../maps/canyon/canyonLayout'
import { createArgusAmmo } from '../../robots/argus/weapons/createArgusAmmo'
import { createArgusEffects } from '../../robots/argus/weapons/createArgusEffects'
import { ROLES } from './canyonSquads'
import { type BattleOptions, createCanyonBattle } from './createCanyonBattle'
import { createSentryStream } from './createSentryStream'

export type PatrolOptions = {
  terrain: Object3D
  labels: HTMLElement
  report: (message: string, hp: number, boss: number | undefined, over: boolean) => void
}
type SessionOptions = PatrolOptions & {
  scene: Scene
  camera: PerspectiveCamera
  bounds: ReturnType<typeof createAshfallBounds>
  campaign?: BattleOptions & { ammo: ReturnType<typeof createArgusAmmo> }
  sensor: Object3D
}

export const createPatrolSession = ({ scene, camera, bounds, terrain, labels, report, sensor, campaign }: SessionOptions) => {
  const battle = createCanyonBattle(bounds, campaign)
  const { targets, boss } = battle
  const stream = createSentryStream({ scene, camera, bounds, labels, targets })
  const ammo = campaign?.ammo ?? createArgusAmmo()
  const ring = new Mesh(new RingGeometry(2.8, 3, 40), new MeshBasicMaterial({ color: 0x56ffdc, side: DoubleSide }))
  const medic = new Mesh(ring.geometry, new MeshBasicMaterial({ color: 0x8fff60, side: DoubleSide }))
  const barrier = new Mesh(
    new PlaneGeometry(BANK * 2, 9),
    new MeshBasicMaterial({ color: 0xff7036, transparent: true, opacity: .32, depthWrite: false, side: DoubleSide })
  )
  let refresh = 0

  ring.rotation.x = -Math.PI / 2
  medic.position.set(MEDIC.x, canyonHeight(MEDIC.z) + .06, MEDIC.z)
  medic.rotation.x = -Math.PI / 2 + Math.atan(4 / 32)
  barrier.visible = false
  scene.add(ring, medic, barrier)
  return {
    battle,
    equip() {
      return createArgusEffects({
        scene, sensor, district: terrain, duel: battle, ammo, aim: camera, targets,
        damage: battle.hitEnemy, audible: () => true,
        play: track => { void track.play().catch(() => {}) }
      })
    },
    update(position: Vector3, delta: number) {
      const error = stream.update(position, delta)
      const refill = battle.update(position, delta)
      const { objective, barrierZ, guards, progress, supplied, hp, over, victory } = battle
      const { rounds, gunTime, rockets } = ammo.getSnapshot()

      if (refill) {
        ammo.reset(undefined, ammo.weapon)
      } else if (rounds === 0 && gunTime === 0) {
        ammo.reload()
      }
      barrier.visible = barrierZ !== undefined && barrierZ - position.z <= 48
      if (barrierZ !== undefined && barrier.position.z !== barrierZ) {
        barrier.position.set(0, canyonHeight(barrierZ) + 4, barrierZ)
      }
      ring.visible = Boolean(objective) && !over
      if (objective) {
        ring.scale.setScalar(1)
        ring.position.set(objective.x, canyonHeight(objective.z) + .08, objective.z)
        ring.material.color.setHex(guards?.members.some(unit => unit.hp > 0) ? 0xffaf43 : 0x56ffdc)
      } else if (boss && !over && boss.charge > 0 && boss.hammer?.stomping) {
        ring.visible = true
        ring.position.copy(boss.position)
        ring.position.y += .1
        ring.scale.setScalar(ROLES.hammer.stompRadius / 3)
        ring.material.color.setHex(boss.hammer.move === 'repeat' ? 0xff163f : 0xff7622)
      }
      medic.visible = !supplied && !over
      refresh -= delta
      if (refresh <= 0 || over) {
        const remaining = guards?.members.filter(unit => unit.hp > 0).length ?? 0
        const goal = objective ?? boss?.position
        const distance = goal ? Math.round(Math.hypot(goal.x - position.x, goal.z - position.z)) : 0
        const bearing = goal ? camera.rotation.y - Math.atan2(position.x - goal.x, position.z - goal.z) : 0
        const direction = '↑↗→↘↓↙←↖'[(Math.round(bearing * 4 / Math.PI) % 8 + 8) % 8] + ' '
        const bossHint = boss && boss.charge > 0 ? boss.hammer?.warning : 'Победи Молота'
        const task = !objective ? bossHint : remaining ? 'Охрана ' + remaining :
          progress > 0 ? 'Захват ' + Math.ceil(3 - progress) + ' с' : 'Войди в кольцо'
        const supply = position.z > 155 && position.z < 191 && !supplied ? ' · Ремонт в зелёном кольце' : ''
        const warning = battle.groups.find(group => group.alert && group.members.some(unit => unit.hp > 0))
        const alert = warning ? ' · Тревога — ' + warning.name : ''
        const ammoText = gunTime ? 'Перезарядка ' + gunTime : 'Патроны ' + rounds
        const locked = objective && position.z > objective.z + 3
        const message = (locked ? 'Проход закрыт · Захвати точку ' : '') + direction + guards?.name + ' · ' + distance + ' м · ' + task + supply + alert

        refresh = .12
        report(over ? victory ? 'Цитадель освобождена' : 'Аргус уничтожен' :
          error || (campaign ? message : message + ' · ' + ammoText + ' · Ракеты ' + rockets),
        hp, boss?.deployed && boss.ready && !over ? boss.hp : undefined, over)
      }
    },
    dispose() {
      stream.dispose()
      barrier.removeFromParent()
      barrier.geometry.dispose()
      barrier.material.dispose()
      ring.removeFromParent()
      medic.removeFromParent()
      ring.geometry.dispose()
      ring.material.dispose()
      medic.material.dispose()
    }
  }
}
