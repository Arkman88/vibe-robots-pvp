import { MathUtils } from 'three'

const MAX_VOLUME = .32
const MIN_SPEED = .015

export const createTurnSound = (track: HTMLAudioElement, play: (audio: HTMLAudioElement) => void) => {
  let level = 0
  let playing = false

  const stop = () => {
    track.pause()
    playing = false
    level = 0
  }

  track.preservesPitch = false

  return {
    stop,
    update(speed: number, delta: number, volume = 1) {
      const target = speed > MIN_SPEED ? Math.sqrt(Math.min(speed, 1)) : 0

      level = MathUtils.damp(level, target, target > level ? 30 : 18, delta)
      if (level > .01) {
        track.volume = MAX_VOLUME * level * volume
        track.playbackRate = .78 + .52 * level
        if (playing === false) {
          playing = true
          play(track)
        }
      } else if (playing) {
        stop()
      }
    }
  }
}
