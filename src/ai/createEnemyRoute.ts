import { Vector3 } from 'three'

import { type createAshfallBounds } from '../maps/ashfall/createAshfallBounds'
import { ENEMY_MAX_HP } from '../combat/createDuel'

const REPLAN_SECONDS = .35
const COVER_HP = ENEMY_MAX_HP * .3
const RETREAT_SECONDS = 6
const HIDE_SECONDS = 2
const RETURN_SECONDS = 8
const FLANK_METERS = 3

export const createEnemyRoute = (id: number, { routes, clearPath }: ReturnType<typeof createAshfallBounds>, orbitMeters = 8) => {
  const flank = new Vector3()
  const side = [0, -1, 1][id] ?? 0
  let waypoint: Vector3 | undefined
  let replan = 0
  let retreat = 0
  let recovery = 0
  let hiding = false

  return (position: Vector3, player: Vector3, hp: number, visible: boolean, delta: number) => {
    const distance = Math.hypot(player.x - position.x, player.z - position.z)

    recovery -= delta
    replan -= delta
    if (hp <= COVER_HP && recovery <= 0 && retreat <= 0 && visible) {
      retreat = RETREAT_SECONDS
      replan = 0
    }
    if (retreat > 0) {
      retreat -= delta
      if (visible === false && hiding === false) {
        hiding = true
        retreat = HIDE_SECONDS
      }
      if (retreat <= 0 || (hiding && visible)) {
        retreat = 0
        recovery = RETURN_SECONDS
        hiding = false
        replan = 0
      } else if (hiding) {
        return position
      }
    }
    if (retreat <= 0 && routes.walkable(position, player)) {
      replan = 0
      if (side !== 0 && distance > orbitMeters + 1 && distance < 16) {
        const scale = side * FLANK_METERS / distance

        flank.set(player.x + (player.z - position.z) * scale, 0, player.z - (player.x - position.x) * scale)
        if (routes.walkable(position, flank)) {
          return flank
        }
      }
      return player
    }
    if (replan <= 0 || (waypoint && Math.hypot(position.x - waypoint.x, position.z - waypoint.z) < .05)) {
      waypoint = routes.next(position, player, retreat > 0 ? clearPath : undefined)
      replan = REPLAN_SECONDS
      if (retreat > 0 && waypoint === undefined) {
        retreat = 0
        recovery = RETURN_SECONDS
        waypoint = routes.next(position, player)
      }
    }
    return waypoint ?? player
  }
}
