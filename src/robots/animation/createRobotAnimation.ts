import { type AnimationClip, AnimationMixer, LoopOnce, type Object3D } from 'three'

import { createHitReaction } from './createHitReaction'
import { createRobotRecoil } from './createRobotRecoil'
import { ROBOT_ASSETS, type Robot } from '../robotCatalog'

type AnimationOptions = {
  model: Object3D
  animations: AnimationClip[]
  robot: Robot
  fadeSeconds: number
  onWalk?: (walking: boolean) => void
}

export const createRobotAnimation = ({ model, animations, robot, fadeSeconds, onWalk }: AnimationOptions) => {
  const mixer = new AnimationMixer(model)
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
  const recoil = mixer.clipAction(createRobotRecoil(requireClip('Attack').getClip(), idle.getClip(),
    robot === 'Argus' ? undefined : ROBOT_ASSETS[robot].recoilTracks)).setLoop(LoopOnce, 1)
  const { metersPerCycle } = ROBOT_ASSETS[robot]
  const walkSpeed = metersPerCycle / walk.getClip().duration
  let current = idle

  idle.play()
  return {
    mixer, idle, walk, recoil, metersPerCycle, walkSpeed,
    transition(next: typeof idle) {
      if (current !== next) {
        current.fadeOut(fadeSeconds)
        next.reset().fadeIn(fadeSeconds).play()
        current = next
        onWalk?.(next === walk)
      }
    },
    reactToHit() {
      if (hitReaction && hitReaction.isRunning() === false) {
        hitReaction.reset().play()
      }
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
    }
  }
}
