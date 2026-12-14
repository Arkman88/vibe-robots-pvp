import { type Arena } from './arenas'

export const arenaHeight = ({ deck }: Arena, x: number, z: number) => {
  const lateral = Math.abs(x)
  const forward = Math.abs(z)

  if (deck) {
    const { half, halfLane, height, run, steps } = deck

    if (Math.max(lateral, forward) <= half) {
      return height
    }
    if (lateral <= halfLane) {
      return Math.max(0, Math.ceil((half + run - forward) * steps / run)) * height / steps
    }
    if (forward <= halfLane) {
      return Math.max(0, (half + run - lateral) * height / run)
    }
  }
  return 0
}
