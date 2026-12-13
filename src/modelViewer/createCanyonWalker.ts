import { Mesh, type PerspectiveCamera, type Scene, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { createPatrolSession, type PatrolOptions } from '../combat/patrol/createPatrolSession'
import { GROUND_Y } from '../maps/ashfall/ashfallLayout'
import { createAshfallBounds } from '../maps/ashfall/createAshfallBounds'
import { APPROACH, LANDMARKS } from '../maps/canyon/canyonLayout'
import { createPlayerController } from '../player/createPlayerController'
import { type TouchInput } from '../player/createTouchInput'
import { ROBOT_ASSETS } from '../robots/robotCatalog'

type WalkOptions = {
  canvas: HTMLCanvasElement
  camera: PerspectiveCamera
  scene: Scene
  touch: TouchInput
  patrol?: PatrolOptions
}

export const createCanyonWalker = async ({ canvas, camera, scene, touch, patrol }: WalkOptions) => {
  const asset = await new GLTFLoader().loadAsync(ROBOT_ASSETS.Argus.model)
  const { animations } = asset
  const model = asset.scene
  const { position } = model
  const bounds = createAshfallBounds('canyon')
  const sensor = model.getObjectByName('Sensor')
  const session = patrol && sensor ? createPatrolSession({ ...patrol, bounds, camera, scene, sensor }) : undefined
  const aim = new Vector3()
  const direction = new Vector3()
  let controller: ReturnType<typeof createPlayerController> | undefined
  const stop = () => {
    controller?.dispose()
    controller = undefined
    touch.reset()
    model.removeFromParent()
  }

  return {
    stop,
    position,
    start(z: number, restart = false) {
      const checkpoint = session && !restart ? session.battle.checkpoint : APPROACH.find(point => point.z === z)
      const x = checkpoint?.x ?? [0, -5, 5, -10, 10, -16, 16, -21, 21].find(lane =>
        LANDMARKS.every(block => Math.abs(lane - block.x) > block.width / 2 + 2.25 ||
          Math.abs(z - block.z) > block.depth / 2 + 2.25))

      const spawnZ = checkpoint?.z ?? z

      stop()
      session?.battle.respawn(restart)

      position.set(x ?? 0, GROUND_Y + bounds.elevation(spawnZ), spawnZ)
      model.rotation.set(0, 0, 0)
      scene.add(model)
      controller = createPlayerController({
        canvas, camera, scene, model, animations, touch, pointerLock: Boolean(session), effects: session?.equip(),
        onStep() {}, onActionSound() {}
      })
      canvas.focus({ preventScroll: true })
    },
    action(name: 'dash' | 'jump' | 'fire' | 'rocket' | 'reload', pressed = true) {
      controller?.action(name, pressed)
      canvas.focus({ preventScroll: true })
    },
    move(delta: number) {
      if (controller) {
        const step = controller.update(delta, session?.battle.over ?? false)

        session?.battle.separate(position, step)
        bounds.constrain(position, step)
      }
    },
    follow(target: Vector3, delta: number) {
      bounds.shortenView(target, camera.position)
      camera.position.y = Math.max(camera.position.y, bounds.elevation(camera.position.z) + .35)
      camera.getWorldDirection(direction)
      bounds.projectAim(camera.position, direction, aim)
      controller?.turnTowardsAim(aim, delta)
      session?.update(position, delta)
    },
    dispose() {
      stop()
      session?.dispose()
      model.traverse(part => {
        if (part instanceof Mesh) {
          part.geometry.dispose()
          for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
            material.dispose()
          }
        }
        if (part instanceof SkinnedMesh) {
          part.skeleton.dispose()
        }
      })
    }
  }
}
