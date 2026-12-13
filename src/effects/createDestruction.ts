import { AnimationMixer, LoopOnce, type Object3D } from 'three'

export const createDestruction = (wreck: Object3D, animations = wreck.animations) => {
  const clip = animations.find(({ name }) => name === 'Destroy')

  if (clip) {
    const mixer = new AnimationMixer(wreck)
    const action = mixer.clipAction(clip).setLoop(LoopOnce, 1)

    action.clampWhenFinished = true
    action.play()
    return {
      duration: clip.duration,
      restart() {
        action.reset().play()
        mixer.update(0)
      },
      update(delta: number) {
        if (action.isRunning()) {
          mixer.update(delta)
        }
      },
      dispose() {
        mixer.stopAllAction()
        mixer.uncacheRoot(wreck)
      }
    }
  }
}
