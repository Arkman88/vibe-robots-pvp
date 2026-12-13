import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, type Scene, type Vector3 } from 'three'

import { GROUND_Y, SPAWNS } from '../maps/ashfall/ashfallLayout'
import { MODULES, type ModuleId } from './modules'

export const BOOST = { seconds: 10, percent: 25, radius: 1.5 }
export const createBlitz = (scene: Scene, announce: (text: string) => void) => {
  const pickup = new Group()
  const geometry = new BoxGeometry()
  const amber = new MeshBasicMaterial({ color: 0xffa213 })
  const dark = new MeshBasicMaterial({ color: 0x32200b })
  const radius = 3
  const ring = new Mesh(new RingGeometry(radius - .18, radius, 48),
    new MeshBasicMaterial({ color: 0x60ffde, side: DoubleSide }))
  const body = new Mesh(geometry, amber)
  let duration = BOOST.seconds
  let boost = 0
  let delay = 0
  let capture = 0
  let second = false
  let clean = true
  let last = ''
  const updateHint = (x: number) => {
    const wave = delay > 0 ? 'Выход ' + (x >= 0 ? 'на западе' : 'на востоке') + ' через ' + Math.ceil(delay) + ' с'
      : second ? 'Волна 2/2' : 'Волна 1/2'
    const hint = wave + (boost > 0 ? ' · Ускорение ' + Math.ceil(boost) + ' с' : '')

    if (last !== hint) {
      last = hint
      announce(hint)
    }
  }

  ring.rotation.x = -Math.PI / 2
  ring.visible = false
  ring.position.set(0, GROUND_Y + .04, 8)
  scene.add(ring)
  pickup.position.set(0, GROUND_Y + .7, 8)
  body.scale.set(.95, 1, .72)
  pickup.add(body)
  for (const side of [-1, 1]) {
    for (const y of [-.18, .18]) {
      const stripe = new Mesh(geometry, dark)

      stripe.scale.set(.43, .11, .74)
      stripe.position.set(side * .16, y, 0)
      stripe.rotation.z = -side * .58
      pickup.add(stripe)
    }
  }
  pickup.visible = false
  scene.add(pickup)

  return {
    get walkFactor() {
      return boost > 0 ? 1 + BOOST.percent / 100 : 1
    },
    get mastered() {
      return second && clean
    },
    reset(enabled: boolean, modules: readonly ModuleId[]) {
      duration = BOOST.seconds + (modules.includes('Capacitor') ? MODULES.Capacitor.extraSeconds : 0)
      pickup.visible = enabled
      ring.visible = false
      capture = 0
      boost = 0
      delay = 0
      second = false
      clean = true
      last = enabled ? 'Волна 1/2' : ''
      announce(last)
    },
    update({ x, z }: Vector3, delta: number, waiting: boolean, damaged: boolean) {
      const previousBoost = Math.ceil(boost)
      const dx = x - pickup.position.x
      const dz = z - pickup.position.z

      if (second && damaged) {
        clean = false
      }
      boost = boost > delta + 1e-9 ? boost - delta : 0
      if (pickup.visible) {
        pickup.rotation.y += delta
        if (dx * dx + dz * dz <= BOOST.radius ** 2) {
          pickup.visible = false
          boost = duration
        }
      }
      if (waiting && capture < 3) {
        const inside = dx * dx + dz * dz <= radius * radius
        const hint = inside ? 'Перехват · ' + Math.ceil(3 - capture) + ' с' : 'Войди в бирюзовое кольцо на центральной улице'

        ring.visible = true
        capture = inside ? capture + delta : 0
        if (last !== hint) {
          last = hint
          announce(hint)
        }
        if (capture >= 3 - 1e-9) {
          capture = 3
          ring.visible = false
          delay = 2
          updateHint(x)
        }
      } else if (waiting) {
        delay = Math.max(0, delay - delta)
        if (delay < 1e-9) {
          delay = 0
          second = true
          updateHint(x)
          return x >= 0 ? SPAWNS[1].x : SPAWNS[2].x
        }
      }
      if (delay > 0 || (!waiting && previousBoost !== Math.ceil(boost))) {
        updateHint(x)
      }
    },
    dispose() {
      ring.removeFromParent()
      ring.geometry.dispose()
      ring.material.dispose()
      pickup.removeFromParent()
      geometry.dispose()
      amber.dispose()
      dark.dispose()
    }
  }
}
