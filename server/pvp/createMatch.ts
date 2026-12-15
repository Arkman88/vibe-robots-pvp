import { Vector3 } from 'three'
import { HULLS } from '../../src/combat/pvp/balance'
import { type Arena } from '../../src/maps/pvp/arenas'
import { createArenaBounds } from '../../src/maps/pvp/createArenaBounds'
import { createArenaRoutes } from '../../src/maps/pvp/createArenaRoutes'
import { createSupplyPoints } from '../../src/maps/pvp/createSupplyPoints'
import { createTrainingTrace } from '../../src/modelViewer/createTrainingTrace'
import { type Frame, type Member } from '../../src/network/rooms'
import { createFlights } from '../../src/combat/pvp/createFlights'
import { createCover } from './createCover'
import { createParticipant, type Participant } from './createParticipant'

export const TICK = 1 / 30
const covers = new Map<Arena, ReturnType<typeof createCover>>()

export const createMatch = (arena: Arena, members: Member[], difficulty: number, teamBases = false) => {
  const cover = covers.get(arena) ?? createCover(arena)
  const trace = createTrainingTrace(cover)
  const constrain = createArenaBounds(arena)
  const routes = members.some(({ bot }) => bot) ? createArenaRoutes(arena) : undefined
  const supplies = createSupplyPoints(arena)
  const players: Participant[] = []
  const add = (member: Member) => {
    let slot = 0

    if (teamBases) {
      while (players.some(player => player.team === member.team && player.baseSlot === slot)) {
        slot++
      }
    }
    players.push(createParticipant(arena, member, teamBases ? slot : undefined))
  }
  const flights = createFlights(players, trace.visible, (target, amount) => {
    target.state.hit(amount, target.ability.damageFactor)
  })
  const direction = new Vector3()
  const step = new Vector3()
  const blockers: Participant[] = []
  const sceneryOnly: Participant[] = []
  const launch = new Vector3()
  let tick = 0
  const plan = (player: Participant) => {
    const { position, body, goal, aim, control, team } = player
    let closest: Participant | undefined
    let distance = Infinity

    for (const other of players) {
      const meters = position.distanceTo(other.position)

      if (other.team !== team && other.health > 0 && meters < distance) {
        closest = other
        distance = meters
      }
    }
    control.fire = false
    if (closest && routes) {
      const visible = distance < 24 + difficulty * 6 && trace.visible(body, closest.body)

      routes.track(closest.position)
      goal.copy(visible && distance < 12 ? position : routes.next(position, closest.position))
      aim.copy(closest.body)
      control.yaw = Math.atan2(aim.x - body.x, aim.z - body.z)
      control.fire = visible
    }
  }
  const move = (player: Participant) => {
    const { position, control, kit, bot, style, ability, slide } = player
    const { dashMeters } = HULLS[style]

    player.elapsed += TICK
    if (bot) {
      if (tick % 9 === 0) {
        plan(player)
      }
      direction.subVectors(player.goal, position).setY(0)
      control.fire = control.fire && tick % 48 < 12 + difficulty * 9
    } else {
      if (player.elapsed > .35) {
        control.x = 0
        control.z = 0
        control.dashHeld = false
        control.fire = false
      }
      direction.set(control.x, 0, control.z)
    }
    direction.clampLength(0, 1)
    kit.select(control.slot)
    control.slot = 0
    const pressed = control.dash && player.dash === 0 && player.jump === 0
    const activated = ability.control(direction, control.yaw - Math.PI, pressed, control.dashHeld)

    if (activated && style === 'argus') {
      player.dash = .5
      slide.copy(direction).normalize()
      if (slide.lengthSq() === 0) {
        slide.set(Math.sin(control.yaw), 0, Math.cos(control.yaw))
      }
      slide.multiplyScalar(kit.boost.dashFactor)
    }
    control.dash = false
    if (control.jump && style === 'argus' && player.jump <= 0 && player.dash === 0) {
      player.jump = .8
    }
    control.jump = false
    const speedFactor = kit.boost.advance(TICK)

    step.copy(direction).multiplyScalar(kit.stats.walkMps * TICK * speedFactor * ability.mobility)
    ability.advance(TICK, step, speedFactor)
    if (player.dash > 0) {
      step.copy(slide).multiplyScalar(dashMeters * Math.min(TICK, player.dash) / .5)
      player.dash = player.dash <= TICK + 1e-9 ? 0 : player.dash - TICK
    }
    if (player.jump > 0) {
      const next = Math.max(0, player.jump - TICK)

      step.y = 1.5 * (Math.sin(Math.PI * next / .8) - Math.sin(Math.PI * player.jump / .8))
      player.jump = next
    }
    position.add(step)
    constrain(position, step)
    player.sync()
    if (kit.full === false) {
      supplies.collect(position, player.collect)
    }
    if (kit.slots.includes('Regenerator')) {
      player.state.heal(TICK)
    }
  }
  const shoot = (player: Participant, fired: boolean) => {
    const { body, aim, kit, team } = player
    const { weapon } = kit

    blockers.length = 0
    for (const other of players) {
      if (other !== player) {
        blockers.push(other)
      }
    }
    const hit = trace.direct(blockers, body, body, aim, weapon?.range, weapon?.spread)

    weapon?.contact(hit, fired)
    if (fired) {
      player.shots++
    }
    player.effect = weapon?.id ?? ''
    player.power = weapon?.power ?? 0
    player.end.copy(trace.destination)
    if (fired && hit && hit.team !== team) {
      hit.state.hit(weapon?.damage ?? kit.primary.damage, hit.ability.damageFactor, weapon?.penetration)
    }
  }

  covers.set(arena, cover)
  members.forEach(add)
  return {
    players,
    add,
    remove(id: string) {
      const index = players.findIndex(player => player.id === id)

      if (index >= 0) {
        players.splice(index, 1)
      }
    },
    update() {
      flights.advance(TICK)
      supplies.advance(TICK)
      for (const player of players) {
        if (player.health > 0) {
          move(player)
        }
      }
      for (const player of players) {
        const { gun, control, kit } = player

        if (player.health > 0) {
          if (control.fire) {
            gun.press()
          } else {
            gun.cancel()
          }
          const fired = gun.update(TICK, kit)

          if (fired || kit.weapon?.beam) {
            shoot(player, fired)
          }
          if (control.rocket && gun.ammo.launch(kit.primary.secondary.cooldown)) {
            launch.copy(player.body)
            launch.y = player.box.max.y - .25
            trace.direct(sceneryOnly, player.body, launch, player.aim)
            flights.launch(player.id, player.team, player.style, launch, trace.destination)
          }
          control.rocket = false
        }
      }
      tick++
      const alive = players.find(player => player.health > 0)

      if (alive && players.every(player => player.health === 0 || player.team === alive.team)) {
        return alive.team
      }
      if (alive === undefined) {
        return 0
      }
    },
    snapshot() {
      const fighters = players.map(({ id, position: { x, y, z }, control: { yaw }, health, shots, end, effect, power, kit, ability, dash, jump }) =>
        ({ id, x, y, z, yaw, hp: health, sliding: dash > 0 || ability.sliding, jumping: jump > 0, shots, end: end.toArray(), effect, power, beam: kit.weapon?.beam ?? false, equipment: kit.slots, guarding: ability.guarding }))
      const rockets = flights.currentRockets()
      const remaining = supplies.points.map(point => point.remaining)

      return ({ kit, gun, ability, state }: Participant): Frame => ({
        fighters, rockets, supplies: remaining, ammo: gun.ammo.getSnapshot(), slots: kit.snapshot(), selected: kit.selected,
        guardSeconds: ability.active, charges: ability.charges, energy: ability.energy,
        repairSeconds: state.repairSeconds, boostSeconds: kit.boost.seconds, boosting: kit.boost.active, cooldown: ability.cooldown
      })
    }
  }
}
