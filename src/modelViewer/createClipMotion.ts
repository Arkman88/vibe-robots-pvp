import { type AnimationClip, type AnimationMixer } from 'three'

import { type Mode } from './createPreviewMotion'

const clips = {
  'Ракетный залп': 'Salvo',
  'Огненное дыхание': 'Breath',
  'Бомбы из труб': 'Bombs',
  'Ходьба': 'Walk',
  'Удары руками': 'Attack',
  'Установка мины': 'PlaceMine',
  'Рывок': 'Dash',
  'Удары клинками': 'Attack',
  'Луч из груди': 'ChestBeam',
  'Энергетический щит': 'Shield',
  'Удар щитом': 'Attack',
  'Попадание': 'Hit',
  'Ожидание': 'Idle'
}

type Phase = keyof typeof clips

export const clipModes = {
  forge: ['Авто', 'Ходьба', 'Ракетный залп', 'Огненное дыхание', 'Бомбы из труб', 'Попадание', 'Ожидание'],
  engineer: ['Авто', 'Ходьба', 'Удары руками', 'Установка мины', 'Попадание', 'Ожидание'],
  guardian: ['Авто', 'Ходьба', 'Энергетический щит', 'Удар щитом', 'Попадание', 'Ожидание'],
  interceptor: ['Авто', 'Ходьба', 'Рывок', 'Удары клинками', 'Луч из груди', 'Попадание', 'Ожидание']
} as const

type Routine = keyof typeof clipModes

const sequences: Record<Routine, readonly Phase[]> = {
  forge: ['Ходьба', 'Ракетный залп', 'Огненное дыхание', 'Бомбы из труб', 'Попадание', 'Ожидание'],
  engineer: ['Ходьба', 'Удары руками', 'Установка мины', 'Попадание', 'Ожидание'],
  guardian: ['Ходьба', 'Энергетический щит', 'Удар щитом', 'Попадание', 'Ожидание'],
  interceptor: ['Ходьба', 'Рывок', 'Удары клинками', 'Рывок', 'Удары клинками', 'Луч из груди', 'Попадание', 'Ожидание']
}

const DASH_METERS = 4.5

// Integral of the boost curve, so distance stays constant across frame rates.
const dashProgress = (t: number) => t - Math.sin(2 * Math.PI * t) / (2 * Math.PI)

export const createClipMotion = (
  mixer: AnimationMixer, clip: (name: string) => AnimationClip, metersPerCycle: number, routine: Routine
) => {
  const steps = sequences[routine].map(phase => {
    const action = mixer.clipAction(clip(clips[phase]))
    const duration = action.getClip().duration

    return { phase, action, duration }
  })
  const first = steps[0]
  const last = steps.at(-1)

  if (first && last) {
    const speed = metersPerCycle / first.duration
    let index = 0
    let current = first
    let mode: Mode = 'Авто'
    let elapsed = 0

    first.duration *= routine === 'forge' ? 1 : routine === 'guardian' ? 2 : 3
    last.duration = 10 - steps.reduce((total, step) => step === last ? total : total + step.duration, 0)
    first.action.play()
    return {
      get phase() {
        return current.phase
      },
      update(delta: number, selected: Mode) {
        let next = index
        let distance = 0

        if (selected !== mode) {
          mode = selected
          elapsed = 0
          next = selected === 'Авто' ? 0 : steps.findIndex(({ phase }) => phase === selected)
        } else if (mode === 'Авто' && elapsed >= current.duration) {
          elapsed -= current.duration
          next = (index + 1) % steps.length
        }
        if (next !== index) {
          const step = steps[next]

          if (step) {
            const animatedEffects = routine !== 'engineer' || current.phase === 'Установка мины' || step.phase === 'Установка мины'

            if (animatedEffects) {
              current.action.stop()
              step.action.reset().play()
            } else {
              current.action.fadeOut(.1)
              step.action.reset().fadeIn(.1).play()
            }
            current = step
            index = next
          }
        }
        if (current.phase === 'Рывок') {
          const { action, duration } = current
          const start = action.time / duration

          distance = DASH_METERS * (dashProgress(start + delta / duration) - dashProgress(start))
        } else if (current === first) {
          distance = speed * delta
        }
        mixer.update(delta)
        elapsed += delta
        return distance
      },
      dispose() {
        mixer.stopAllAction()
        mixer.uncacheRoot(mixer.getRoot())
      }
    }
  }
  throw new Error('Нет действий для показа')
}
