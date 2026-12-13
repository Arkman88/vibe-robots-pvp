import { AnimationClip, AnimationUtils } from 'three'

export const createRobotRecoil = (attack: AnimationClip, idle: AnimationClip, names?: readonly string[]) => {
  const tracks = attack.tracks.filter(({ name }) => names ? names.includes(name) : name.startsWith('Arms.')).map(track => track.clone())
  const recoil = new AnimationClip('RobotRecoil', attack.duration, tracks)

  return AnimationUtils.makeClipAdditive(recoil, 0, idle)
}
