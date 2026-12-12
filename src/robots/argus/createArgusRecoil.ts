import { AnimationClip, AnimationUtils } from 'three'

export const createArgusRecoil = (attack: AnimationClip, idle: AnimationClip) => {
  const tracks = attack.tracks.filter(track => track.name.startsWith('Arms.')).map(track => track.clone())
  const recoil = new AnimationClip('ArgusRecoil', attack.duration, tracks)

  return AnimationUtils.makeClipAdditive(recoil, 0, idle)
}
