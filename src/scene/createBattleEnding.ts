const HOLD_SECONDS = 1.5
const FADE_SECONDS = 3.5
const DURATION = HOLD_SECONDS + FADE_SECONDS

export const createBattleEnding = (canvas: HTMLCanvasElement, onComplete: () => void) => {
  let elapsed = 0

  return {
    get active() {
      return elapsed < DURATION
    },
    update(delta: number) {
      if (elapsed < DURATION) {
        const next = elapsed + delta
        const time = next + 1e-9 >= DURATION ? DURATION : next
        const progress = Math.max(0, (time - HOLD_SECONDS) / FADE_SECONDS)

        elapsed = time
        canvas.style.opacity = String(1 - progress * progress * (3 - 2 * progress))
        if (elapsed === DURATION) {
          onComplete()
        }
      }
    },
    reset() {
      canvas.style.opacity = ''
    }
  }
}
