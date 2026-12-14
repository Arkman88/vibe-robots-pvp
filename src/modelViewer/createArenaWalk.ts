import { Box3, Mesh, type Object3D, type PerspectiveCamera, Ray, type Scene, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { type OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { THIRD_PERSON } from '../player/thirdPersonCamera'
import { createArenaDrop } from '../maps/pvp/createArenaDrop'
import { type Arena, type Landing } from '../maps/pvp/arenas'
import { arenaHeight } from '../maps/pvp/arenaHeight'
import { createArenaBounds } from '../maps/pvp/createArenaBounds'
import { createPlayerController } from '../player/createPlayerController'
import { createArgusManeuver } from '../robots/argus/createArgusManeuver'
import { ROBOT_ASSETS } from '../robots/robotCatalog'

import { createOnlineBattle } from './createOnlineBattle'
import { createArenaTraining, type Training } from './createArenaTraining'

type Options = {
  scenery: Object3D
  training?: Training
  arena: Arena
  landing: Landing
  camera: PerspectiveCamera
  canvas: HTMLCanvasElement
  scene: Scene
  controls: OrbitControls
  failed: () => void
}

export const createArenaWalk = ({ arena, landing, camera, canvas, scene, controls, failed, training, scenery }: Options) => {
  const constrain = createArenaBounds(arena)
  const obstacles = arena.blocks.map(({ x, z, width, depth, height, angle }) => ({
    center: new Vector3(x, 0, z), angle,
    box: new Box3(new Vector3(-width / 2, 0, -depth / 2), new Vector3(width / 2, height, depth / 2))
  }))
  const { launch } = landing
  const previous = new Vector3()
  const offset = new Vector3(-Math.sin(launch.angle), 1.55, -Math.cos(launch.angle)).multiplyScalar(7)
  const hit = new Vector3()
  const ray = new Ray()
  const aim = new Vector3()
  const unclipped = new Vector3()
  const desired = new Vector3()
  const { target } = controls
  let disposed = false
  let release = () => {}
  let advance = (_delta: number) => {}

  const clipView = () => {
    let distance = camera.position.distanceTo(target)

    for (const { center, angle, box } of obstacles) {
      ray.origin.subVectors(target, center).applyAxisAngle(camera.up, -angle)
      ray.direction.copy(desired).applyAxisAngle(camera.up, -angle)
      if (ray.intersectBox(box, hit)) {
        distance = Math.min(distance, Math.max(1, hit.distanceTo(ray.origin) - .35))
      }
    }
    if (arena.deck) {
      for (let d = .5; d < distance; d += .35) {
        hit.copy(target).addScaledVector(desired, d)
        if (hit.y < arenaHeight(arena, hit.x, hit.z) + .35) {
          distance = Math.max(.5, d - .35)
        }
      }
    }
    camera.position.copy(target).addScaledVector(desired, distance)
  }

  const start = (position: Vector3) => {
    controls.enabled = false
    target.copy(position)
    target.y += training ? THIRD_PERSON.pivotHeight : 2
    camera.position.copy(target).add(offset)
    controls.update()
  }
  const follow = (step: Vector3) => {
    target.add(step)
    camera.position.add(step)
    controls.update()
    unclipped.copy(camera.position)
    desired.subVectors(camera.position, target)
    desired.normalize()
    clipView()
  }

  if (training) {
    const { input } = training
    const { network } = training
    const room = network?.room
    const team = room?.mode === 'teams' && room.capacity === 10 ?
      room.members.find(member => member.id === network?.id)?.team : undefined
    const facing = team ? (team === 1 ? Math.PI : 0) :
      network ? Math.atan2(landing.x, landing.z) : launch.angle + Math.PI
    const options = { ...training, arena, scene, camera, scenery, start, failed }
    const session = training.network ? createOnlineBattle(options, training.network) : createArenaTraining(options)

    controls.enabled = false
    release = session.dispose
    advance = delta => {
      let step: Vector3 | undefined

      input.updateLook()
      camera.rotation.set(-input.pitch, facing + input.yaw, 0, 'YXZ')
      step = session.update(delta)
      if (step) {
        target.add(step)
        camera.position.set(THIRD_PERSON.shoulderOffset, THIRD_PERSON.lift, input.distance).applyQuaternion(camera.quaternion).add(target)
        camera.position.y = Math.max(.35, camera.position.y)
        desired.subVectors(camera.position, target).normalize()
        clipView()
        camera.updateMatrixWorld()
        session.fire(delta)
      }
    }
  } else {
    new GLTFLoader().load(ROBOT_ASSETS.Argus.model, asset => {
      const { animations } = asset
      const model = asset.scene
      const { position } = model
      const free = () => {
        model.removeFromParent()
        model.traverse(node => {
          if (node instanceof Mesh) {
            node.geometry.dispose()
            for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
              material.dispose()
            }
          }
          if (node instanceof SkinnedMesh) {
            node.skeleton.dispose()
          }
        })
      }

      if (disposed) {
        free()
      } else {
        const drop = createArenaDrop(landing, position)
        const pose = createArgusManeuver(model)
        const motion = new Vector3()
        const controller = createPlayerController({
          model, animations, scene, camera, canvas, pointerLock: false, onStep() {}, onActionSound() {}
        })
        let ready = false

        pose.jump()
        model.rotation.y = launch.angle
        scene.add(model)
        start(position)
        release = () => {
          pose.restore()
          controller.dispose()
          free()
        }
        advance = delta => {
          const step = controller.update(delta, ready === false)

          if (ready) {
            constrain(position, step)
          } else {
            previous.copy(position)
            pose.restore()
            pose.advance(delta * .55, motion)
            if (pose.active) {
              pose.pose()
            }
            ready = drop(delta) && pose.active === false
            controls.enabled = ready
            step.subVectors(position, previous)
          }
          follow(step)
          camera.getWorldDirection(aim).multiplyScalar(40).add(target)
          if (ready) {
            controller.turnTowardsAim(aim, delta)
          }
        }
      }
    }, undefined, () => {
      if (disposed === false) {
        failed()
      }
    })
  }

  return {
    update(delta: number) {
      advance(delta)
    },
    restoreView() {
      if (training === undefined && desired.lengthSq() > 0) {
        camera.position.copy(unclipped)
      }
    },
    dispose() {
      disposed = true
      release()
    }
  }
}
