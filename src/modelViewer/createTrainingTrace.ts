import { type Box3, type Intersection, type Object3D, Raycaster, Vector3 } from 'three'

import { AIM_METERS } from '../robots/argus/weapons/primaryWeapons'

type Target = { box: Box3, health: number }

export const createTrainingTrace = (scenery: Object3D) => {
  const cast = new Raycaster()
  const intersections: Intersection[] = []
  const point = new Vector3()
  const destination = new Vector3()
  const side = new Vector3()
  const vertical = new Vector3()
  const aimFrom = (muzzle: Vector3, aim: Vector3, spread: number) => {
    point.subVectors(aim, muzzle).normalize()
    if (spread > 0) {
      const angle = Math.random() * Math.PI * 2
      const radius = spread * Math.sqrt(Math.random())

      side.set(point.z, 0, -point.x).normalize()
      vertical.crossVectors(point, side)
      point.addScaledVector(side, radius * Math.cos(angle)).addScaledVector(vertical, radius * Math.sin(angle)).normalize()
    }
    cast.set(muzzle, point)
  }

  const coverAt = (limit: number) => {
    intersections.length = 0
    cast.far = limit
    cast.intersectObject(scenery, true, intersections)
    return intersections[0]
  }

  const coverAtBody = (body: Vector3, muzzle: Vector3, reach: number) => {
    const { ray } = cast

    ray.origin.copy(body)
    ray.direction.subVectors(muzzle, body).normalize()
    return coverAt(reach)
  }

  const trace = <T extends Target>(targets: readonly T[], limit: number, focus = false) => {
    const { ray } = cast
    let distance = limit
    let target: T | undefined

    for (const item of targets) {
      if (item.health > 0 && ray.intersectBox(item.box, point)) {
        const meters = ray.origin.distanceTo(point)

        if (meters < distance) {
          distance = meters
          target = item
        }
      }
    }
    if (target || focus === false) {
      const wall = coverAt(distance)

      if (wall) {
        distance = wall.distance
        target = undefined
      }
    }
    ray.at(distance, destination)
    return target
  }

  return {
    destination,
    focus<T extends Target>(targets: readonly T[], eye: Vector3, direction: Vector3, body: Vector3) {
      let target: T | undefined

      cast.set(eye, direction)
      target = trace(targets, AIM_METERS + eye.distanceTo(body), true)

      if (target && body.distanceToSquared(destination) <= AIM_METERS ** 2) {
        return target
      }
    },
    visible(from: Vector3, to: Vector3) {
      return coverAtBody(from, to, from.distanceTo(to)) === undefined
    },
    direct<T extends Target>(targets: readonly T[], body: Vector3, muzzle: Vector3, aim: Vector3, range: number = AIM_METERS, spread = 0) {
      const cover = coverAtBody(body, muzzle, body.distanceTo(muzzle))

      if (cover) {
        destination.copy(cover.point)
      } else {
        aimFrom(muzzle, aim, spread)
        return trace(targets, range)
      }
    },
    shoot<T extends Target>(targets: readonly T[], eye: Vector3, direction: Vector3, body: Vector3, muzzle: Vector3, range: number = AIM_METERS, spread = 0) {
      const reach = body.distanceTo(muzzle)
      const cover = reach > 0 ? coverAtBody(body, muzzle, reach) : undefined

      if (cover) {
        destination.copy(cover.point)
      } else {
        cast.set(eye, direction)
        trace(targets, AIM_METERS + eye.distanceTo(body))
        aimFrom(muzzle, destination, spread)
        return trace(targets, spread > 0 ? range : Math.min(range, muzzle.distanceTo(destination) + .001))
      }
    }
  }
}
