import { createTurnSound } from '../audio/createTurnSound'
import { argusSoundUrl } from '../audio/argusSoundUrl'
import { PRIMARY_WEAPONS } from '../robots/argus/weapons/primaryWeapons'
import { type RackStyle } from './previewModules'
import { type Settings } from '../storage/createGameStorage'

const BASE_RATE = 1 / PRIMARY_WEAPONS.Bullet.interval
const SPECTRE_PULSES = 11

export const createTrainingAudio = (settings: Settings, styles: readonly RackStyle[], playerRate = BASE_RATE) => {
  const levels = new Map<HTMLAudioElement, number>()
  let volume = 0
  const configure = ({ sound, effectsVolume }: Settings) => {
    volume = sound ? effectsVolume : 0
    if (volume === 0) {
      turn.stop()
    }
    for (const [audio, gain] of levels) {
      audio.volume = gain * volume
    }
  }
  const level = (audio: HTMLAudioElement, gain: number) => {
    levels.set(audio, gain)
    audio.volume = gain * volume
  }
  const track = (name: string) => new Audio(argusSoundUrl(name))
  const effects = {
    guard: new Audio('/assets/titan/guard.ogg'), hit: track('armor-hit'), reload: track('machine-gun-reload'), jump: track('jump'),
    dash: track('dash'), landing: track('landing'), step: track('steps')
  }
  const footsteps = Array.from({ length: styles.length - 1 }, () => track('steps'))
  const guns = styles.map((style, index) => {
    const rate = index === 0 ? playerRate : BASE_RATE
    const audio = style === 'argus' ? track('machine-gun') :
      new Audio(style === 'spectre' ? '/assets/spectre/burst.ogg' : '/assets/titan/shot.ogg')
    const alternate = style === 'titan' ? new Audio('/assets/titan/shot.ogg') : undefined

    audio.loop = style !== 'titan'
    if (style === 'spectre') {
      audio.preservesPitch = false
      audio.playbackRate = rate / SPECTRE_PULSES
    }
    return { audio, alternate, time: 0, hold: 1 / rate + .04 }
  })
  const play = (audio: HTMLAudioElement) => {
    if (volume > 0) {
      void audio.play().catch(() => {})
    }
  }

  const step = (audio: HTMLAudioElement, cadence: number, distance: number) => {
    if (volume > 0) {
      level(audio, .5 / (1 + (distance / 8) ** 2))
      audio.playbackRate = Math.min(4, Math.max(1, cadence))
      audio.currentTime = .5
      play(audio)
    }
  }
  const motor = track('torso-turn')
  const turn = createTurnSound(motor, play)

  motor.loop = true
  configure(settings)
  effects.hit.playbackRate = 2

  return {
    configure,
    stopTurn: turn.stop,
    turn(angle: number, delta: number) {
      if (volume > 0 && delta > 0) {
        turn.update(Math.abs(angle) / (delta * Math.PI * 2.5), delta, volume)
      }
    },
    get volume() {
      return volume
    },
    play(audio: HTMLAudioElement) {
      level(audio, audio.volume)
      play(audio)
    },
    playEffect(name: keyof typeof effects, cadence = 1) {
      const audio = effects[name]

      if (name === 'step') {
        step(audio, cadence, 0)
      } else {
        level(audio, .5)
        audio.currentTime = 0
        play(audio)
      }
    },
    botStep(index: number, cadence: number, distance: number) {
      const audio = footsteps[index]

      if (audio && distance < 32) {
        step(audio, cadence, distance)
      }
    },
    burst(id: number, distance: number) {
      const gun = guns[id]

      if (gun && volume > 0) {
        level(gun.audio, .6 / (1 + (distance / 8) ** 2))
        if (gun.alternate) {
          const { audio, alternate } = gun

          audio.currentTime = 0
          play(audio)
          gun.audio = alternate
          gun.alternate = audio
        } else {
          if (gun.time === 0) {
            gun.audio.currentTime = 0
            play(gun.audio)
          }
          gun.time = gun.hold
        }
      }
    },
    update(delta: number) {
      for (const gun of guns) {
        if (gun.time > 0) {
          gun.time = Math.max(0, gun.time - delta)
          if (gun.time === 0) {
            gun.audio.pause()
          }
        }
      }
    },
    dispose() {
      turn.stop()
      levels.clear()
      for (const audio of footsteps) {
        audio.pause()
      }
      for (const audio of Object.values(effects)) {
        audio.pause()
      }
      for (const { audio, alternate } of guns) {
        audio.pause()
        alternate?.pause()
      }
    }
  }
}
