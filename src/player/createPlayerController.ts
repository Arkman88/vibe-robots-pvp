import {
  type AnimationClip, type Object3D, type PerspectiveCamera, type Scene,
  Vector3
} from 'three'

import { type TouchAction, type TouchInput } from './createTouchInput'
import { type createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { createRobotAnimation } from '../robots/animation/createRobotAnimation'
import { createArgusManeuver } from '../robots/argus/createArgusManeuver'
import { createArgusMotionEffects } from '../robots/argus/createArgusMotionEffects'
import { createArgusMovement } from '../robots/argus/createArgusMovement'
import { type Robot } from '../robots/robotCatalog'
import { createTurretAim } from './createTurretAim'
import { createArgusAim } from '../robots/argus/createArgusAim'

const TURN_RADIANS_PER_SECOND = 2.5 * Math.PI

type ControllerOptions = {
  robot?: Robot
  pointerLock?: boolean
  onModule?: () => void
  dashSeconds?: number
  touch?: TouchInput
  effects?: ReturnType<typeof createArgusEffects>
  scene: Scene
  model: Object3D
  animations: AnimationClip[]
  camera: PerspectiveCamera
  canvas: HTMLCanvasElement
  onStep: (rate: number) => void
  onWalk?: (walking: boolean) => void
  onActionSound: (action: 'Dash' | 'Jump' | 'Landing' | null) => void
}

export const createPlayerController = ({
  robot = 'Argus', pointerLock = true, onModule, dashSeconds, touch, effects, scene, model, animations, camera, canvas, onStep, onWalk, onActionSound
}: ControllerOptions) => {
  const maneuver = createArgusManeuver(model, dashSeconds)
  const motion = createArgusMotionEffects(scene, model)
  const movement = createArgusMovement()
  const aim = robot === 'Argus' ? createArgusAim(model) : createTurretAim(model)
  const animation = createRobotAnimation({ model, animations, robot, fadeSeconds: .09, onWalk })
  const { mixer, idle, walk, recoil, metersPerCycle, transition, reactToHit } = animation
  const keys = new Set<string>()
  const direction = new Vector3()
  const targetRotation = model.quaternion.clone()
  const legRotation = model.quaternion.clone()
  const displacement = new Vector3()
  let sliding = false
  let stridePhase = 0
  let paused = false

  const readMovement = () => {
    const x = (touch?.x ?? 0) + Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = (touch?.forward ?? 0) + Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const yaw = camera.rotation.y

    direction.set(x * Math.cos(yaw) - forward * Math.sin(yaw), 0,
      -x * Math.sin(yaw) - forward * Math.cos(yaw)).clampLength(0, 1)
  }

  const action = (name: TouchAction, pressed: boolean) => {
    if (paused === false) {
      if (name === 'fire') {
        if (pressed) {
          if (effects?.burst()) {
            recoil.reset().play()
          }
        } else if (effects?.firing) {
          effects.endBurst()
        }
      } else if (pressed) {
        if (name === 'module') {
          onModule?.()
        } else if (name === 'rocket') {
          effects?.launch()
        } else if (name === 'reload') {
          effects?.reload()
        } else if (name === 'jump') {
          maneuver.jump()
        } else if (name === 'dash') {
          readMovement()
          if (maneuver.slide(direction.normalize(), camera.rotation.y)) {
            movement.reset()
            onActionSound('Dash')
          }
        }
      }
    }
  }
  const down = ({ code, repeat, target }: KeyboardEvent) => {
    if (repeat === false && paused === false && (code !== 'Space' || !(target instanceof HTMLButtonElement))) {
      keys.add(code)
      if (code === 'KeyE') {
        action('module', true)
      } else if (code === 'KeyR') {
        action('reload', true)
      } else if (code === 'Space') {
        action('jump', true)
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        action('dash', true)
      }
    }
  }
  const up = ({ code }: KeyboardEvent) => keys.delete(code)
  const clear = () => {
    keys.clear()
    movement.reset()
    effects?.silence()
  }
  const interrupt = () => {
    clear()
    if (maneuver.sliding) {
      maneuver.cancelSlide()
      onActionSound(null)
    }
  }
  const releaseButton = ({ button }: MouseEvent) => {
    if (button === 0 && document.pointerLockElement === canvas) {
      action('fire', false)
    }
  }
  const pointer = ({ button }: MouseEvent) => {
    canvas.focus()
    if (paused === false && (button === 0 || button === 2)) {
      if (document.pointerLockElement === canvas) {
        action(button === 0 ? 'fire' : 'rocket', true)
      } else if (pointerLock && button === 0) {
        void canvas.requestPointerLock?.()
      }
    }
  }
  const menu = (event: Event) => event.preventDefault()

  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', interrupt)
  document.addEventListener('pointerlockchange', interrupt)
  canvas.addEventListener('mousedown', pointer)
  window.addEventListener('mouseup', releaseButton)
  canvas.addEventListener('contextmenu', menu)

  return {
    action,
    reactToHit,
    get dashTime() {
      return maneuver.dashTime
    },
    get cameraOffset() {
      return motion.cameraOffset
    },
    turnTowardsAim(point: Vector3, delta: number) {
      const { position, up, quaternion } = model
      const locked = touch !== undefined || document.pointerLockElement === canvas
      const maxAngle = TURN_RADIANS_PER_SECOND * delta
      const moving = displacement.x !== 0 || displacement.z !== 0
      const walking = moving && sliding === false && maneuver.active === false
      const cadence = delta > 0 ? displacement.length() / (metersPerCycle * delta) : 0
      const previousPhase = stridePhase
      const advance = cadence * delta
      let stepped = false
      let turnSpeed = 0

      aim.restore()
      maneuver.restore()
      if (sliding === false) {
        movement.resolve(displacement)
      }
      if (walking) {
        transition(walk)
        walk.time = previousPhase * walk.getClip().duration
        walk.setEffectiveTimeScale(cadence * walk.getClip().duration)
        stridePhase = (previousPhase + advance) % 1
        // Keep partial steps across taps. Each foot lands once per cycle.
        if (Math.floor((previousPhase + advance) * 2) > Math.floor(previousPhase * 2)) {
          stepped = true
          onStep(Math.min(4, Math.max(1, cadence)))
        }
      } else {
        transition(idle)
      }
      mixer.update(delta)
      if (maneuver.active && robot === 'Argus') {
        maneuver.pose()
      }
      if (locked) {
        targetRotation.setFromAxisAngle(up, Math.atan2(point.x - position.x, point.z - position.z))
      } else if (direction.lengthSq() > 0) {
        targetRotation.setFromAxisAngle(up, Math.atan2(direction.x, direction.z))
      }
      if (moving) {
        legRotation.setFromAxisAngle(up, Math.atan2(displacement.x, displacement.z))
        quaternion.rotateTowards(legRotation, sliding ? delta * Math.PI * 10 : maxAngle)
      }
      turnSpeed = aim.turnChest(locked ? targetRotation : quaternion, maxAngle)

      if (locked) {
        aim.track(point)
      }
      motion.update(delta, displacement, maneuver, sliding, walking, stridePhase, stepped)
      return turnSpeed
    },
    update(delta: number, stopped: boolean, walkFactor = 1) {
      if (stopped && model.visible === false) {
        motion.clear()
      }
      if (stopped && paused === false) {
        clear()
      }
      paused = stopped
      displacement.set(0, 0, 0)
      if (paused === false) {
        effects?.update(delta)
        if (effects?.firing && recoil.isRunning() === false) {
          recoil.reset().play()
        }
        readMovement()
        sliding = maneuver.sliding
        if (sliding === false) {
          movement.advance(direction, delta, displacement, walkFactor)
        }
        maneuver.advance(delta, displacement)
        if (maneuver.tookOff) {
          onActionSound('Jump')
        } else if (maneuver.landed) {
          onActionSound('Landing')
        }
        model.position.add(displacement)
      }
      return displacement
    },
    dispose() {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', interrupt)
      document.removeEventListener('pointerlockchange', interrupt)
      canvas.removeEventListener('mousedown', pointer)
      window.removeEventListener('mouseup', releaseButton)
      effects?.dispose()
      motion.dispose()
      canvas.removeEventListener('contextmenu', menu)
      aim.restore()
      maneuver.restore()
      animation.dispose()
    }
  }
}
