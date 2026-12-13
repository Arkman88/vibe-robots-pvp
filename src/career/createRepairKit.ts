import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Scene, type Vector3 } from 'three'

import { type Duel } from '../combat/createDuel'
import { GROUND_Y } from '../maps/ashfall/ashfallLayout'
import { DUEL_MISSION } from './duelMission'

export const createRepairKit = (scene: Scene, duel: Duel) => {
  const { x, z, radius, hp } = DUEL_MISSION.kit
  const kit = new Group()
  const box = new BoxGeometry()
  const green = new MeshStandardMaterial({ color: 0x198c54, emissive: 0x063d1a })
  const white = new MeshBasicMaterial({ color: 0xd7ffea })
  const body = new Mesh(box, green)
  const upright = new Mesh(box, white)
  const bar = new Mesh(box, white)

  body.scale.set(1.1, .85, .85)
  body.castShadow = true
  upright.scale.set(.16, .59, .88)
  bar.scale.set(.59, .16, .88)
  kit.position.set(x, GROUND_Y + .6, z)
  kit.add(body, upright, bar)
  kit.visible = false
  scene.add(kit)

  return {
    reset(enabled: boolean) {
      kit.position.set(x, GROUND_Y + .6, z)
      kit.visible = enabled
      kit.rotation.y = Math.PI / 2
    },
    update({ x, z }: Vector3, delta: number) {
      if (kit.visible && duel.active) {
        const dx = x - kit.position.x
        const dz = z - kit.position.z

        kit.rotation.y += delta
        if (dx * dx + dz * dz <= radius * radius && duel.heal(hp)) {
          kit.visible = false
          return true
        }
      }
      return false
    },
    dispose() {
      kit.removeFromParent()
      box.dispose()
      green.dispose()
      white.dispose()
    }
  }
}
