import {
  AdditiveBlending, CylinderGeometry, Mesh, MeshBasicMaterial, type Object3D,
  type Scene, SphereGeometry, Vector3
} from 'three'

import { type CombatModules } from '../combat/createCombatModules'
import { type Duel } from '../combat/createDuel'

export const createModuleEffects = (scene: Scene, player: Object3D, emitter: Object3D | undefined, modules: CombatModules, duel: Pick<Duel, 'hitEnemy' | 'enemyHp'>) => {
  const shield = new Mesh(new SphereGeometry(2.1, 16, 12), new MeshBasicMaterial({
    color: 0x59eeff, transparent: true, opacity: .22, wireframe: true, depthWrite: false, blending: AdditiveBlending
  }))
  const beam = new Mesh(new CylinderGeometry(.042, .042, 1, 8).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffb344, toneMapped: false }))
  const origin = new Vector3()
  const end = new Vector3()
  let remaining = 0
  const clear = () => {
    shield.visible = false
    beam.visible = false
    remaining = 0
  }

  clear()
  scene.add(shield, beam)
  return {
    clear,
    primaryHit(id: number, point: Vector3) {
      if (emitter && duel.enemyHp(id) > 0 && modules.primaryHit()) {
        end.copy(point)
        remaining = .15
        duel.hitEnemy('Satellite', id)
      }
    },
    update(delta: number) {
      shield.visible = modules.getSnapshot().barrier > 0
      if (shield.visible) {
        shield.position.copy(player.position)
        shield.position.y += 1.55
        shield.rotation.y += delta * .4
      }
      beam.visible = remaining > 0
      if (beam.visible && emitter) {
        emitter.getWorldPosition(origin)
        beam.position.lerpVectors(origin, end, .5)
        beam.lookAt(end)
        beam.scale.z = origin.distanceTo(end)
        remaining -= delta
      }
    },
    dispose() {
      scene.remove(shield, beam)
      shield.geometry.dispose()
      shield.material.dispose()
      beam.geometry.dispose()
      beam.material.dispose()
    }
  }
}
