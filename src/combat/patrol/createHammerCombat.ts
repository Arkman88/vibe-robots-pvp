import { Vector3 } from 'three'

import { type createAshfallBounds } from '../../maps/ashfall/createAshfallBounds'
import { canyonHeight } from '../../maps/canyon/canyonHeight'
import { ROLES } from './canyonSquads'
import { hammerPhase } from './hammerPhase'

type HammerActor = {
  position: Vector3
  aim: Vector3
  yaw: number
  hp: number
  cooldown: number
  charge: number
  flash: number
  walkScale: number
  replan: number
}
type Move = 'shot' | 'dash' | 'stomp' | 'repeat'
const { damage, interval, reach, stompRadius, stompDamage } = ROLES.hammer

export const createHammerCombat = (bounds: ReturnType<typeof createAshfallBounds>) => {
  const step = new Vector3()
  const destination = new Vector3()
  let move: Move = 'shot'
  let dashCooldown = 0
  let rushing = false
  let chasing = false
  let double = false
  let windup = 0
  const prepare = (actor: HammerActor, kind: Move, seconds: number) => {
    move = kind
    windup = seconds
    actor.charge = seconds
    actor.flash = 0
  }

  return {
    get move() { return move },
    get stomping() { return move === 'stomp' || move === 'repeat' },
    get warning() {
      if (move === 'dash') {
        return 'Рывок · в сторону!'
      }
      if (move === 'repeat') {
        return 'Второй удар · прыгай!'
      }
      return move === 'stomp' ? 'Прыгай!' : 'Уходи!'
    },
    get chasing() { return chasing },
    get rushing() { return rushing },
    get windup() { return windup },
    reset() {
      move = 'shot'
      dashCooldown = 0
      rushing = false
      chasing = false
      double = false
    },
    update(actor: HammerActor, player: Vector3, visible: boolean, delta: number) {
      const { position, aim, hp } = actor
      const phase = hammerPhase(hp)
      const rage = phase === 3
      const distance = position.distanceTo(player)
      let dealt = 0

      chasing = false
      dashCooldown -= delta
      actor.cooldown -= delta
      if (rushing) {
        const travel = (rage ? 23 : 18) * delta

        step.subVectors(destination, position).setY(0).clampLength(0, travel)
        position.add(step)
        bounds.constrain(position, step)
        actor.walkScale = 2
        if (position.distanceToSquared(destination) < .04 || step.lengthSq() < travel * travel * .25) {
          rushing = false
          actor.replan = 0
          actor.cooldown = 0
        }
      } else if (actor.charge > 0) {
        actor.charge = Math.max(0, actor.charge - delta)
        if (actor.charge < 1e-9) {
          actor.charge = 0
          actor.flash = .18
          if (move === 'dash') {
            rushing = true
          } else if (move === 'shot') {
            if (visible && player.distanceToSquared(aim) < 1.6 ** 2) {
              dealt = damage
            }
          } else {
            if (visible && distance < stompRadius && player.y - canyonHeight(player.z) < .8) {
              dealt = stompDamage
            }
            if (move === 'stomp' && double) {
              prepare(actor, 'repeat', rage ? 1.2 : 1.4)
              actor.cooldown = actor.charge + (rage ? .55 : .9)
            }
          }
        }
      } else {
        actor.yaw = Math.atan2(player.x - position.x, player.z - position.z)
        chasing = !visible || distance > 4.5
        if (visible && actor.cooldown <= 0 && distance <= reach) {
          const close = distance < stompRadius
          const dash = phase >= 2 && dashCooldown <= 0 && distance >= 8 && bounds.routes.walkable(position, player)

          chasing = false
          aim.copy(player)
          actor.cooldown = rage ? 1.3 : interval
          if (dash) {
            step.subVectors(player, position).setY(0).clampLength(0, Math.min(12, distance - 3.8))
            destination.copy(position).add(step)
            destination.y = canyonHeight(destination.z) + position.y - canyonHeight(position.z)
            dashCooldown = rage ? 4 : 6
            prepare(actor, 'dash', rage ? .5 : .75)
          } else if (close) {
            double = phase >= 2
            prepare(actor, 'stomp', rage ? .85 : 1.1)
          } else {
            prepare(actor, 'shot', rage ? .48 : .55)
          }
        }
      }
      return dealt
    }
  }
}
