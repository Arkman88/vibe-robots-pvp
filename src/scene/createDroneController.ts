import {
  type AnimationClip, AnimationMixer, type Object3D, type PerspectiveCamera, type Scene,
  LoopOnce, Mesh, MeshBasicMaterial, RingGeometry, Vector3
} from 'three'

import { type TouchAction, type TouchInput } from './createTouchInput'
import { type createArgusEffects } from './createArgusEffects'
import { createHitReaction } from './createHitReaction'
import { createArgusRecoil } from './createArgusRecoil'
import { createArgusManeuver } from './createArgusManeuver'
import { createArgusMotionEffects } from './createArgusMotionEffects'
import { createArgusMovement } from './createArgusMovement'
import { createArgusAim } from './createArgusAim'

const TURN_RADIANS_PER_SECOND = 2.5 * Math.PI
const DURATIONS = { Quick: 0.55, Heavy: 1.1, Pulse: 1.35, Dash: 0.35 }
type Move = keyof typeof DURATIONS
const KEYS: Record<string, Move> = {
  KeyQ: 'Pulse', ShiftLeft: 'Dash', ShiftRight: 'Dash', Space: 'Dash'
}

export type Robot = 'Repair Drone' | 'Argus'

type ControllerOptions = {
  touch?: TouchInput
  effects?: ReturnType<typeof createArgusEffects>
  scene: Scene
  robot: Robot
  drone: Object3D
  animations: AnimationClip[]
  camera: PerspectiveCamera
  canvas: HTMLCanvasElement
  steps: HTMLAudioElement
  onStep: (rate: number) => void
  onWalk: (walking: boolean) => void
  onContact: (attack: Exclude<Move, 'Dash'>) => void
  onActionSound: (action: Move | 'Jump' | 'Landing' | null) => void
}

export const createDroneController = ({
  touch, effects, scene, robot, drone, animations, camera, canvas, steps, onStep, onWalk, onContact, onActionSound
}: ControllerOptions) => {
  const isArgus = robot === 'Argus'
  const maneuver = isArgus ? createArgusManeuver(drone) : undefined
  const motion = isArgus ? createArgusMotionEffects(scene, drone) : undefined
  const movement = isArgus ? createArgusMovement() : undefined
  const argusAim = isArgus ? createArgusAim(drone) : undefined
  const mixer = new AnimationMixer(drone)
  const hitReaction = createHitReaction(mixer, animations)
  const clips = new Map(animations.map(clip => [clip.name, mixer.clipAction(clip)]))
  const requireClip = (name: string) => {
    const action = clips.get(name)

    if (action) {
      return action
    }
    throw new Error(`Missing ${name} for ${robot}`)
  }
  const idle = requireClip('Idle')
  const walk = requireClip('Walk')
  const recoil = isArgus
    ? mixer.clipAction(createArgusRecoil(requireClip('Attack').getClip(), idle.getClip())).setLoop(LoopOnce, 1)
    : undefined
  const metersPerCycle = isArgus ? 1.588 : .54
  const walkSpeed = metersPerCycle / walk.getClip().duration
  const keys = new Set<string>()
  const direction = new Vector3()
  const targetRotation = drone.quaternion.clone()
  const legRotation = drone.quaternion.clone()
  const displacement = new Vector3()
  const ring = new Mesh(new RingGeometry(.9, 1, 64), new MeshBasicMaterial({
    color: 0xbaff50, transparent: true, depthWrite: false
  }))
  let sliding = false
  let stridePhase = 0
  let current = idle
  let move: Move | undefined
  let time = 0
  let paused = false

  const transition = (next: typeof idle) => {
    if (current !== next) {
      current.fadeOut(.09)
      next.reset().fadeIn(.09).play()
      current = next
      onWalk(next === walk)
    }
  }

  const readMovement = () => {
    const x = (touch?.x ?? 0) + Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = (touch?.forward ?? 0) + Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const yaw = camera.rotation.y

    direction.set(x * Math.cos(yaw) - forward * Math.sin(yaw), 0,
      -x * Math.sin(yaw) - forward * Math.cos(yaw)).clampLength(0, 1)
  }

  const start = (command: Move) => {
    const action = clips.get(command)

    if (action && paused === false && move === undefined) {
      readMovement()
      if (command === 'Dash' && direction.lengthSq() === 0) {
        drone.getWorldDirection(direction)
      }
      move = command
      time = 0
      action.setLoop(LoopOnce, 1).setDuration(DURATIONS[command])
      action.clampWhenFinished = true
      transition(action)
      if (command === 'Quick' || command === 'Heavy' || command === 'Pulse') {
        onActionSound(command)
      }
    }
  }

  const action = (name: TouchAction, pressed: boolean) => {
    if (paused === false) {
      if (name === 'fire') {
        if (pressed) {
          if (effects?.burst()) {
            recoil?.reset().play()
          }
        } else if (effects?.firing) {
          effects.endBurst()
        }
      } else if (pressed) {
        if (name === 'rocket') {
          effects?.launch()
        } else if (name === 'reload') {
          effects?.reload()
        } else if (name === 'jump') {
          maneuver?.jump()
        } else if (name === 'dash' && maneuver && movement) {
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
    const command = KEYS[code]

    if (repeat === false && paused === false && (code !== 'Space' || !(target instanceof HTMLButtonElement))) {
      keys.add(code)
      if (code === 'KeyR') {
        action('reload', true)
      } else if (code === 'Space') {
        action('jump', true)
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        action('dash', true)
      }
      if (command && robot === 'Repair Drone') {
        start(command)
      }
    }
  }
  const up = ({ code }: KeyboardEvent) => keys.delete(code)
  const clear = () => {
    keys.clear()
    movement?.reset()
    effects?.silence()
  }
  const interrupt = () => {
    clear()
    if (maneuver?.sliding) {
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
        if (effects) {
          action(button === 0 ? 'fire' : 'rocket', true)
        } else {
          start(button === 0 ? 'Quick' : 'Heavy')
        }
      } else if (button === 0) {
        void canvas.requestPointerLock?.()
      }
    }
  }
  const menu = (event: Event) => event.preventDefault()

  idle.play()
  ring.rotation.x = -Math.PI / 2
  ring.visible = false
  drone.add(ring)
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', interrupt)
  document.addEventListener('pointerlockchange', interrupt)
  canvas.addEventListener('mousedown', pointer)
  window.addEventListener('mouseup', releaseButton)
  canvas.addEventListener('contextmenu', menu)

  return {
    action,
    reactToHit() {
      if (hitReaction && hitReaction.isRunning() === false) {
        hitReaction.reset().play()
      }
    },
    get dashTime() {
      return maneuver?.dashTime ?? 0
    },
    get cameraOffset() {
      return motion?.cameraOffset ?? 0
    },
    turnTowardsAim(point: Vector3, delta: number) {
      const { position, up, quaternion } = drone
      const locked = touch !== undefined || document.pointerLockElement === canvas
      const maxAngle = TURN_RADIANS_PER_SECOND * delta
      const moving = displacement.x !== 0 || displacement.z !== 0
      const walking = moving && sliding === false && maneuver?.active === false
      let stepped = false

      if (movement && argusAim) {
        const cadence = delta > 0 ? displacement.length() / (metersPerCycle * delta) : 0
        const previousPhase = stridePhase
        const advance = cadence * delta

        argusAim.restore()
        maneuver?.restore()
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
        if (maneuver?.active) {
          maneuver.pose()
        }
      }
      if (locked) {
        targetRotation.setFromAxisAngle(up, Math.atan2(point.x - position.x, point.z - position.z))
      } else if (direction.lengthSq() > 0) {
        targetRotation.setFromAxisAngle(up, Math.atan2(direction.x, direction.z))
      }
      if (argusAim) {
        let turnSpeed = 0

        if (moving) {
          legRotation.setFromAxisAngle(up, Math.atan2(displacement.x, displacement.z))
          quaternion.rotateTowards(legRotation, sliding ? delta * Math.PI * 10 : maxAngle)
        }
        turnSpeed = argusAim.turnChest(locked ? targetRotation : quaternion, maxAngle)

        if (locked) {
          argusAim.track(point)
        }
        if (motion && maneuver) {
          motion.update(delta, displacement, maneuver, sliding, walking, stridePhase, stepped)
        }
        return turnSpeed
      }
      quaternion.rotateTowards(targetRotation, maxAngle)
      return 0
    },
    update(delta: number, stopped: boolean) {
      let distance = 0

      if (stopped && drone.visible === false && motion) {
        motion.clear()
      }
      if (stopped && paused === false) {
        clear()
      }
      paused = stopped
      displacement.set(0, 0, 0)
      if (paused === false) {
        effects?.update(delta)
        if (effects?.firing && recoil && recoil.isRunning() === false) {
          recoil.reset().play()
        }
        if (move && time >= DURATIONS[move]) {
          move = undefined
          ring.visible = false
        }
        if (move === undefined) {
          readMovement()
        }
        if (movement && maneuver) {
          sliding = maneuver.sliding
          if (sliding === false) {
            movement.advance(direction, delta, displacement)
          }
          maneuver.advance(delta, displacement)
          if (maneuver.tookOff) {
            onActionSound('Jump')
          } else if (maneuver.landed) {
            onActionSound('Landing')
          }
        } else if (move) {
          const duration = DURATIONS[move]
          const before = time / duration

          time = Math.min(time + delta, duration)
          const progress = time / duration

          if ((move === 'Quick' || move === 'Heavy' || move === 'Pulse') && before < .5 && progress >= .5) {
            onContact(move)
          }
          if (move === 'Dash') {
            distance = 1.8 * (Math.cos(Math.PI * before) - Math.cos(Math.PI * progress))
          } else if (move === 'Heavy') {
            const spin = (progress * 48 - 12) / 25

            ring.visible = spin > 0 && spin < 1
            ring.position.set(0, 1.48, 0)
            ring.scale.setScalar(3.6)
            ring.material.opacity = .55 * Math.sin(Math.PI * spin)
          } else if (move === 'Quick' || move === 'Pulse') {
            const wave = (progress - 21 / 48) * 3

            ring.visible = wave >= 0 && wave < 1
            ring.position.set(move === 'Quick' ? 1.1 : 0, .025, move === 'Pulse' ? 0 : 2.43)
            ring.scale.setScalar(.15 + Math.max(0, wave) * (move === 'Pulse' ? 5 : 1))
            ring.material.opacity = 1 - wave
          }
        } else {
          if (direction.lengthSq() > 0) {
            transition(walk)
            distance = delta * walkSpeed
            if (steps.paused === false) {
              walk.time = steps.currentTime % walk.getClip().duration
            }
          } else {
            transition(idle)
          }
        }
        if (robot === 'Repair Drone') {
          displacement.copy(direction).multiplyScalar(distance)
          mixer.update(delta)
        }
        drone.position.add(displacement)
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
      motion?.dispose()
      canvas.removeEventListener('contextmenu', menu)
      ring.removeFromParent()
      ring.geometry.dispose()
      ring.material.dispose()
      argusAim?.restore()
      maneuver?.restore()
      mixer.stopAllAction()
      mixer.uncacheRoot(drone)
    }
  }
}
