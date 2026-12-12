import { AnimationClip, type AnimationMixer, AnimationUtils, LoopOnce } from 'three'

export const createHitReaction = (mixer: AnimationMixer, clips: AnimationClip[]) => {
  const hit = clips.find(({ name }) => name === 'Hit')
  const idle = clips.find(({ name }) => name === 'Idle')

  if (hit && idle) {
    const tracks = hit.tracks.filter(({ name }) => name === 'Chest.quaternion').map(track => track.clone())
    const clip = new AnimationClip('ChestHit', hit.duration, tracks)

    AnimationUtils.makeClipAdditive(clip, 0, idle)
    return mixer.clipAction(clip).setLoop(LoopOnce, 1).setEffectiveWeight(.55)
  }
}
