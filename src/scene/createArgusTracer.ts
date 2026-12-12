import { IcosahedronGeometry, Mesh, MeshBasicMaterial, type Object3D, type Scene, Vector3 } from 'three'

const LIFETIME = .075

export const createArgusTracer = (scene: Scene, sensor: Object3D, hostile: boolean) => {
  const arms = sensor.parent?.getObjectByName('Arms') ?? sensor
  const geometry = new IcosahedronGeometry(1)
  const material = new MeshBasicMaterial({ color: hostile ? 0xff7145 : 0xdaff77, toneMapped: false })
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
      arms.localToWorld(origin.set(-.354, -.2, 2.36))
      line.subVectors(destination, origin)
      remaining = LIFETIME
      flash.position.copy(origin)
      flash.lookAt(destination)
      flash.scale.set(.15, .15, .34)
      flash.visible = true
      streak.position.copy(origin).addScaledVector(line, .25)
      streak.lookAt(destination)
      streak.scale.set(.024, .024, line.length() * .25)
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
      streak.removeFromParent()
      flash.removeFromParent()
      geometry.dispose()
      material.dispose()
    }
  }
}
