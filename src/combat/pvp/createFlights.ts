import { type Box3, Ray, Vector3 } from 'three'
import { type Style } from '../../network/rooms'
import { HULL_WEAPONS } from './hullWeapons'

type Target = { box: Box3, health: number, team: number, id: string }
type Shot = { id: number, owner: string, team: number, style: Style, ray: Ray, remaining: number, delay: number }

export const createFlights = <T extends Target>(
  players: T[], visible: (from: Vector3, to: Vector3) => boolean, damage: (player: T, amount: number) => void
) => {
  const shots: Shot[] = []
  const point = new Vector3()
  const impact = new Vector3()
  let sequence = 0
  const resolve = ({ style, team, ray }: Shot, hit?: T) => {
    const { secondary } = HULL_WEAPONS[style]

    if (hit && hit.team !== team) {
      damage(hit, secondary.damage)
    }
    if (style === 'titan') {
      const { radius, splash } = HULL_WEAPONS.titan.secondary

      // Start the visibility check just outside the surface hit by the plasma.
      impact.copy(ray.origin).addScaledVector(ray.direction, -.02)
      for (const player of players) {
        if (player !== hit && player.team !== team && player.health > 0) {
          const distance = player.box.distanceToPoint(impact)

          if (distance < radius && visible(impact, player.box.getCenter(point))) {
            damage(player, splash * (1 - distance / radius))
          }
        }
      }
    }
  }

  return {
    launch(owner: string, team: number, style: Style, origin: Vector3, obstacle: Vector3) {
      const { count, gap } = HULL_WEAPONS[style].secondary
      const remaining = origin.distanceTo(obstacle)

      for (let i = 0; i < count; i++) {
        const ray = new Ray(origin.clone(), new Vector3().subVectors(obstacle, origin).normalize())

        shots.push({ id: ++sequence, owner, team, style, ray, remaining, delay: gap * i })
      }
    },
    advance(delta: number) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const shot = shots[i]

        if (shot) {
          const { owner, ray, style, delay } = shot
          const travel = Math.max(0, delta - delay) * HULL_WEAPONS[style].secondary.speed
          let distance = Math.min(travel, shot.remaining)
          let hit: T | undefined

          shot.delay = delay > delta + 1e-9 ? delay - delta : 0
          if (travel > 0) {
            for (const player of players) {
              if (player.id !== owner && player.health > 0 && ray.intersectBox(player.box, point)) {
                const reach = point.distanceTo(ray.origin)

                if (reach < distance) {
                  distance = reach
                  hit = player
                }
              }
            }
            ray.origin.addScaledVector(ray.direction, distance)
            shot.remaining -= distance
            if (hit || shot.remaining <= 0) {
              resolve(shot, hit)
              shots.splice(i, 1)
            }
          }
        }
      }
    },
    snapshot() {
      return shots.filter(shot => shot.delay === 0).map(({ id, owner, style, ray: { origin, direction } }) =>
        ({ id, owner, style, position: origin.toArray(), direction: direction.toArray() }))
    }
  }
}
