import { AnimationClip, AnimationUtils, LoopOnce, type AnimationMixer } from 'three'

const patterns = {
  spectre: {
    order: [0, 1, 2, 1, 2, 1, 2],
    sequence: ['pulse', 'rapid', 'rapid']
  },
  titan: {
    order: [1, 0, 0, 0],
    sequence: ['orb', 'plasma']
  }
} as const

const styles = {
  pulse: { color: 0x47ffff, radius: .065, length: 1.65, size: .31, delay: .62, weight: 1, duration: .28 },
  rapid: { color: 0xffdd87, radius: .018, length: .42, size: .1, delay: .11, weight: .24, duration: .09 },
  orb: { color: 0xffb32e, radius: .13, length: .21, size: .24, delay: .24, weight: .52, duration: .18 },
  plasma: { color: 0xff6024, radius: .19, length: .78, size: .46, delay: .86, weight: 1.35, duration: .42 }
}

export type Volley = keyof typeof patterns

export const createVolley = (
  pattern: Volley,
  mixer: AnimationMixer,
  attack: AnimationClip,
  idle: AnimationClip,
  recoilTracks: readonly string[]
) => {
  const { order, sequence } = patterns[pattern]
  const actions = sequence.map((style, index) => {
    const track = attack.tracks.find(({ name }) => name === recoilTracks[index])
    const { weight, duration } = styles[style]

    if (track) {
      const clip = new AnimationClip(track.name, attack.duration, [track.clone()])
      const action = mixer.clipAction(AnimationUtils.makeClipAdditive(clip, 0, idle))

      return action.setLoop(LoopOnce, 1).setDuration(duration).setEffectiveWeight(weight)
    }
    throw new Error('Нет дорожки отдачи ' + recoilTracks[index])
  })
  const barrels = sequence.map((style, index) => {
    const action = actions[index]

    if (action) {
      return { index, action, ...styles[style] }
    }
    throw new Error('Неизвестная точка выстрела ' + index)
  })
  const steps = order.map(index => barrels[index])
  let cursor = 0
  let barrel = 0

  return {
    primary() {
      const shot = barrels[pattern === 'spectre' ? barrel + 1 : 0]

      if (pattern === 'spectre') {
        barrel = 1 - barrel
      }
      return shot
    },
    secondary() {
      return barrels[pattern === 'spectre' ? 0 : 1]
    },
    next() {
      const step = steps[cursor]

      cursor = (cursor + 1) % steps.length
      return step
    },
    reset() {
      cursor = 0
      barrel = 0
      for (const action of actions) {
        action.stop()
      }
    }
  }
}
