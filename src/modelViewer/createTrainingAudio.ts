import { createTurnSound } from '../audio/createTurnSound'
import { argusSoundUrl } from '../audio/argusSoundUrl'
import { HULL_WEAPONS } from '../combat/pvp/hullWeapons'
import { type RackStyle } from './previewModules'
import { type Settings } from '../storage/createGameStorage'
import { type createModuleGun } from '../combat/pvp/createModuleGun'

type ModuleId = ReturnType<typeof createModuleGun>['id']

type ModuleChannel = {
  tracks: Map<ModuleId, HTMLAudioElement>
  loop?: HTMLAudioElement
  time: number
}

const SPECTRE_PULSES = 11

export const createTrainingAudio = (settings: Settings, styles: readonly RackStyle[], playerRate?: number) => {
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
    pulse: new Audio('/assets/pvp-modules/Needle.ogg'), plasma: new Audio('/assets/titan/shot.ogg'),
    impact: track('missile-impact'), launch: track('missile-launch'),
    guard: new Audio('/assets/titan/guard.ogg'), hit: track('armor-hit'), reload: track('machine-gun-reload'), jump: track('jump'),
    dash: track('dash'), landing: track('landing'), step: track('steps')
  }
  const footsteps = Array.from({ length: styles.length - 1 }, () => track('steps'))
  const modules = styles.map<ModuleChannel>(() => ({ tracks: new Map(), time: 0 }))
  const guns = styles.map((style, index) => {
    const rate = index === 0 && playerRate ? playerRate : HULL_WEAPONS[style].rate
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
  effects.pulse.preservesPitch = false
  effects.pulse.playbackRate = 1.7
  effects.plasma.preservesPitch = false
  effects.plasma.playbackRate = .55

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
    burst(id: number, distance: number, moduleId?: ModuleId) {
      const channel = modules[id]
      const gun = guns[id]
      const gain = .6 / (1 + (distance / 8) ** 2)

      if (channel && channel.loop && (moduleId === undefined || channel.tracks.get(moduleId) !== channel.loop)) {
        channel.loop.pause()
        channel.loop = undefined
      }
      if (channel && moduleId && volume > 0) {
        const { tracks } = channel
        let track = tracks.get(moduleId)

        if (gun && gun.time > 0) {
          gun.audio.pause()
          gun.time = 0
        }
        if (track === undefined) {
          track = new Audio('/assets/pvp-modules/' + moduleId + '.ogg')
          track.loop = moduleId !== 'Needle'
          tracks.set(moduleId, track)
        }
        level(track, gain)
        if (channel.loop !== track) {
          track.currentTime = 0
          play(track)
        }
        if (track.loop) {
          channel.loop = track
          channel.time = .14
        }
      } else if (gun && volume > 0) {
        level(gun.audio, gain)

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
      for (const channel of modules) {
        if (channel.loop) {
          channel.time -= delta
          if (channel.time <= 0) {
            channel.loop.pause()
            channel.loop = undefined
          }
        }
      }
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
      for (const { tracks } of modules) {
        for (const track of tracks.values()) {
          track.pause()
        }
      }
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
