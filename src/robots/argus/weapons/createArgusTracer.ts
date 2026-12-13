import { IcosahedronGeometry, Mesh, MeshBasicMaterial, type Object3D, type Scene, Vector3 } from 'three'

import { ROBOT_ASSETS, type Robot } from '../../robotCatalog'
import { ARGUS_MUZZLE, type Primary } from './primaryWeapons'
import { createPulseShell } from './createPulseShell'

const LIFETIME = .075

export const createArgusTracer = (scene: Scene, sensor: Object3D, hostile: boolean, robot: Robot = 'Argus', weapon: Primary = 'Bullet') => {
  const shots = robot === 'Argus' ? [] : ROBOT_ASSETS[robot].shots.map(({ node, offset }) => ({
    mount: sensor.parent?.getObjectByName(node) ?? sensor, offset: new Vector3(...offset)
  }))
  let index = 0
  const arms = sensor.parent?.getObjectByName('Arms') ?? sensor
  const pulse = weapon === 'Pulse' ? createPulseShell(arms) : undefined
  const width = pulse ? .085 : .024
  const geometry = new IcosahedronGeometry(1)
  const material = new MeshBasicMaterial({ color: hostile ? 0xff7145 : pulse ? 0x75f7ff : 0xdaff77, toneMapped: false })
  const streak = new Mesh(geometry, material)
  const flash = new Mesh(geometry, material)
  const origin = new Vector3()
  const line = new Vector3()
  let remaining = 0

  const clear = () => {
    remaining = 0
    streak.visible = false
    flash.visible = false
  }

  clear()
  scene.add(streak, flash)

  return {
    clear,
    fire(destination: Vector3) {
      const shot = shots[index]

      if (shot) {
        shot.mount.localToWorld(origin.copy(shot.offset))
        index = (index + 1) % shots.length
      } else if (pulse) {
        pulse.shell.localToWorld(origin.set(0, 0, .26))
      } else {
        arms.localToWorld(origin.set(...ARGUS_MUZZLE))
      }
      line.subVectors(destination, origin)
      remaining = LIFETIME
      flash.position.copy(origin)
      flash.lookAt(destination)
      flash.scale.set(.15, .15, .34)
      flash.visible = true
      streak.position.copy(origin).addScaledVector(line, .25)
      streak.lookAt(destination)
      streak.scale.set(width, width, line.length() * .25)
      streak.visible = true
    },
    update(delta: number) {
      if (remaining > 0) {
        remaining -= delta
        if (remaining > 0) {
          const fraction = remaining / LIFETIME

          flash.visible = fraction > .55
          streak.position.copy(origin).addScaledVector(line, 1 - .75 * fraction)
          streak.scale.z = line.length() * .25 * fraction
        } else {
          clear()
        }
      }
    },
    dispose() {
      pulse?.dispose()
      streak.removeFromParent()
      flash.removeFromParent()
      geometry.dispose()
      material.dispose()
    }
  }
}
