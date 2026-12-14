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
  const color = hostile ? 0xff7145 : pulse ? 0x75f7ff : 0xdaff77
  const material = new MeshBasicMaterial({ color, toneMapped: false })
  const streak = new Mesh(geometry, material)
  const flash = new Mesh(geometry, material)
  const origin = new Vector3()
  const line = new Vector3()
  let remaining = 0
  let mode = ''
  let thickness = width
  let lifetime = LIFETIME
  const segment = (start: number, end: number, radius: number) => {
    streak.position.copy(origin).addScaledVector(line, (start + end) / 2)
    streak.scale.set(radius, radius, line.length() * (end - start) / 2)
  }

  const clear = () => {
    remaining = 0
    streak.visible = false
    flash.visible = false
  }

  clear()
  scene.add(streak, flash)

  return {
    clear,
    fire(destination: Vector3, source?: Vector3, effect?: { color: number, size: number, radius: number }, kind = '', power = 0) {
      const shot = shots[index]
      const radius = effect?.radius ?? width

      if (source) {
        origin.copy(source)
      } else if (shot) {
        shot.mount.localToWorld(origin.copy(shot.offset))
        index = (index + 1) % shots.length
      } else if (pulse) {
        pulse.shell.localToWorld(origin.set(0, 0, .26))
      } else {
        arms.localToWorld(origin.set(...ARGUS_MUZZLE))
      }
      line.subVectors(destination, origin)
      mode = kind
      lifetime = kind === 'Needle' ? .22 : LIFETIME
      remaining = lifetime
      thickness = kind === 'Prism' ? radius * (.65 + power) : radius
      flash.position.copy(origin)
      flash.lookAt(destination)
      material.color.setHex(effect?.color ?? color)
      if (effect) {
        flash.scale.set(effect.size, effect.size, effect.size * 1.8)
      } else {
        flash.scale.set(.15, .15, .34)
      }
      flash.visible = true
      segment(0, kind === 'Vulcan' ? .14 : kind ? 1 : .5, thickness)
      streak.lookAt(destination)
      streak.visible = true
    },
    stopBeam() {
      if (mode === 'Prism') {
        clear()
      }
    },
    update(delta: number) {
      if (remaining > 0) {
        remaining -= delta
        if (remaining > 0) {
          const fraction = remaining / lifetime

          flash.visible = fraction > .55
          if (mode === 'Needle') {
            segment(0, 1, thickness * fraction)
          } else if (mode === 'Vulcan') {
            segment(1 - fraction, Math.min(1, 1.14 - fraction), thickness)
          } else if (mode === '') {
            segment(1 - fraction, 1 - .5 * fraction, thickness)
          }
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
