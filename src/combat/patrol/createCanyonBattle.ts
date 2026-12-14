import { Box3, Vector3 } from 'three'

import { DEFAULT_DIFFICULTY, type Difficulty } from '../../ai/difficulty'
import { type Attack, MAX_HP } from '../createDuel'
import { GROUND_Y } from '../../maps/ashfall/ashfallLayout'
import { type createAshfallBounds } from '../../maps/ashfall/createAshfallBounds'
import { canyonHeight } from '../../maps/canyon/canyonHeight'
import { APPROACH, MEDIC } from '../../maps/canyon/canyonLayout'
import { canyonDamage } from './canyonDamage'
import { createGuardianShield } from './createGuardianShield'
import { createHammerCombat } from './createHammerCombat'
import { CANYON_SQUADS, ROLES } from './canyonSquads'

type Bounds = ReturnType<typeof createAshfallBounds>
const location = (x: number, z: number) => new Vector3(x, GROUND_Y + canyonHeight(z), z)
const POINTS = [APPROACH[0], APPROACH[1], APPROACH[2]] as const
const BARRIER_OFFSET = 9
const PLAYER_RADIUS = 1
const PATROL_PACE = .25
const GUARDS = [1, 3, 4]

export type BattleOptions = {
  difficulty?: Difficulty
  maxHp?: number
  absorb?: (damage: number) => number
  recordHit?: (id: number, amount: number, position: Vector3, height: number) => void
}

export const createCanyonBattle = (bounds: Bounds, { maxHp = MAX_HP, difficulty = DEFAULT_DIFFICULTY, absorb, recordHit }: BattleOptions = {}) => {
  const damageScale = { easy: .75, normal: 1, hard: 1.2 }[difficulty]
  let nextId = 0
  const groups = CANYON_SQUADS.map(({ name, members }, group) => ({
    group, name, alert: false, members: members.map(([role, x, z, patrolX]) => {
      const id = nextId++
      const stats = ROLES[role]
      const size = role === 'hammer' ? new Vector3(4.5, 4.8, 4.5)
        : role === 'guardian' ? new Vector3(3.5, 3.7, 2.5) : new Vector3(2.25, 3, 2.1)

      return {
        hammer: role === 'hammer' ? createHammerCombat(bounds) : undefined,
        id, group, role, stats, deployed: role !== 'hammer', hp: Number(stats.hp), ready: false, hitbox: new Box3(), size,
        home: location(x, z), position: location(x, z), patrol: location(patrolX ?? x, z),
        outbound: true, yaw: Math.PI, walkScale: 0, cooldown: 1, charge: 0, flash: 0,
        shield: role === 'guardian' ? createGuardianShield(id, recordHit) : undefined,
        repairTarget: -1, aim: new Vector3(), waypoint: new Vector3(), replan: 0
      }
    })
  }))
  const targets = groups.flatMap(({ members }) => members)
  const boss = targets.find(({ role }) => role === 'hammer')
  const step = new Vector3()
  const offset = new Vector3()
  const center = new Vector3()
  const retreat = new Vector3()
  const cover = new Vector3()
  let hp = maxHp
  const takeDamage = (base: number, scale = damageScale) => {
    const amount = Math.round(base * scale)

    if (amount > 0) {
      hp = Math.max(0, hp - (absorb?.(amount) ?? amount))
    }
  }
  let stage = 0
  let capture = 0
  let supplied = false
  let refill = false
  const alertGroup = (squad: typeof groups[number]) => {
    if (squad.alert === false) {
      squad.alert = true
      for (const unit of squad.members) {
        unit.replan = 0
      }
    }
  }
  const barrierZ = () => {
    const point = POINTS[stage]

    return point && point.z + BARRIER_OFFSET
  }
  const finished = () => stage === POINTS.length && boss?.hp === 0
  const resetPosition = (unit: typeof targets[number]) => {
    unit.hammer?.reset()
    unit.position.copy(unit.home)
    unit.hitbox.makeEmpty()
    unit.charge = 0
    unit.flash = 0
    unit.cooldown = 1 + unit.id % 3 * .3
    unit.replan = 0
    unit.outbound = true
    unit.walkScale = 0
    unit.repairTarget = -1
    unit.yaw = Math.PI
  }
  const firingRange = ({ role, stats }: typeof targets[number], covered: boolean) =>
    covered && role === 'scout' ? 18 : stats.reach
  const advance = (unit: typeof targets[number], destination: Vector3, delta: number, pace = 1) => {
    const { position, waypoint, stats } = unit

    unit.replan -= delta
    if (unit.replan <= 0) {
      const next = bounds.routes.walkable(position, destination) ? destination : bounds.routes.next(position, destination)

      waypoint.copy(next ?? position)
      unit.replan = .35
    }
    step.subVectors(waypoint, position).setY(0).clampLength(0, stats.speed * pace * delta)
    for (const other of targets) {
      if (other !== unit && other.hp > 0 && other.ready) {
        const distance = offset.subVectors(position, other.position).setY(0).length()

        if (distance > 0 && distance < 2.4) {
          step.addScaledVector(offset, (2.4 - distance) * delta * 3 / distance)
        }
      }
    }
    position.add(step)
    bounds.constrain(position, step)
    unit.walkScale = step.lengthSq() > .000001 ? pace : 0
    if (unit.walkScale > 0) {
      unit.yaw = Math.atan2(step.x, step.z)
    }
  }

  targets.forEach(resetPosition)

  return {
    targets, groups, boss,
    get over() { return hp <= 0 || finished() },
    get victory() { return finished() },
    get hp() { return hp },
    get supplied() { return supplied },
    get objective() { return POINTS[stage] },
    get barrierZ() { return barrierZ() },
    get checkpoint() { return POINTS[stage - 1] },
    get progress() { return capture },
    get guards() { return groups[GUARDS[stage] ?? 5] },
    enemyHp(id: number) { return targets[id]?.hp ?? 0 },
    separate(position: Vector3, displacement: Vector3) {
      const wall = barrierZ()

      for (const unit of targets) {
        if (unit.hp > 0 && unit.deployed && unit.ready) {
          const gap = offset.subVectors(position, unit.position).setY(0).length()
          const minimum = PLAYER_RADIUS + unit.size.x / 2

          if (gap > 0 && gap < minimum) {
            offset.multiplyScalar((minimum - gap) / gap)
            position.add(offset)
            displacement.add(offset)
          }
        }
      }
      if (wall !== undefined && position.z > wall - PLAYER_RADIUS) {
        displacement.z += wall - PLAYER_RADIUS - position.z
        position.z = wall - PLAYER_RADIUS
      }
    },
    hitEnemy(attack: Attack, id: number) {
      const unit = targets[id]
      const squad = unit && groups[unit.group]

      if (unit && squad && unit.deployed && unit.ready && unit.hp > 0 && hp > 0 && finished() === false) {
        const amount = Math.min(unit.hp, canyonDamage(attack))

        alertGroup(squad)
        unit.hp -= amount
        recordHit?.(id, amount, unit.position, unit.size.y)
        if (unit.hp === 0) {
          unit.shield?.lower()
          unit.hitbox.makeEmpty()
        }
      }
    },
    respawn(restart: boolean) {
      hp = maxHp
      capture = 0
      refill = true
      if (restart) {
        stage = 0
        supplied = false
      }
      for (const squad of groups) {
        squad.alert = false
        for (const unit of squad.members) {
          if (restart) {
            unit.hp = unit.stats.hp
            unit.deployed = unit.role !== 'hammer'
          }
          unit.shield?.lower(restart)
          resetPosition(unit)
        }
      }
    },
    update(player: Vector3, delta: number) {
      const point = POINTS[stage]
      const guards = groups[GUARDS[stage] ?? 5]

      if (hp > 0 && !finished()) {
        for (const squad of groups) {
          const { members } = squad
          const near = members.some(unit => unit.home.distanceToSquared(player) < 36 ** 2)

          if (!near) {
            if (squad.alert) {
              squad.alert = false
              for (const unit of members) {
                unit.charge = 0
                unit.replan = 0
              }
            }
          } else if (!squad.alert) {
            const detected = members.some(unit => unit.deployed && unit.ready && unit.hp > 0 &&
              (unit.hammer || (unit.position.distanceToSquared(player) <= (unit.role === 'sniper' ? 27 : 15) ** 2 &&
                bounds.clearPath(unit.position, player))))

            if (detected) {
              alertGroup(squad)
            }
          }
          const guardian = members.find(unit => unit.role === 'guardian' && unit.ready && unit.hp > 0)

          for (const unit of members) {
            const { position, role, stats, home, patrol } = unit

            if (unit.deployed && unit.ready && unit.hp > 0) {
              const distance = position.distanceTo(player)
              const fighting = squad.alert && home.distanceToSquared(player) <= 38 ** 2
              const visible = fighting && bounds.clearPath(position, player)
              const reach = role === 'sniper' ? 20 : stats.reach * .8

              unit.walkScale = 0
              unit.flash = Math.max(0, unit.flash - delta)
              if (fighting && unit.hammer) {
                takeDamage(unit.hammer.update(unit, player, visible, delta))
                if (unit.hammer.chasing) {
                  advance(unit, player, delta)
                }
              } else if (fighting) {
                unit.cooldown -= delta
                if (unit.charge > 0) {
                  // Ordinary attacks track the start of a sidestep, then commit to a dodgeable line.
                  if (unit.charge > .35 && visible && unit.repairTarget < 0 && role !== 'sniper') {
                    unit.aim.copy(player)
                  }
                  unit.charge = Math.max(0, unit.charge - delta)
                  if (unit.charge === 0) {
                    const hit = player.distanceToSquared(unit.aim) < 1.6 ** 2

                    unit.flash = .18
                    if (unit.repairTarget >= 0) {
                      const ally = targets[unit.repairTarget]

                      if (ally && ally.hp > 0 && bounds.clearPath(position, ally.position)) {
                        ally.hp = Math.min(ally.stats.hp, ally.hp + 26)
                      }
                    } else if (visible && hit) {
                      if ('maxHpFraction' in stats) {
                        takeDamage(maxHp * stats.maxHpFraction, 1)
                      } else {
                        takeDamage(stats.damage)
                      }
                    }
                  }
                } else {
                  const covered = guardian?.shield?.active === true

                  if (covered && guardian !== unit) {
                    const side = guardian.home.x - home.x
                    const depth = home.z - guardian.home.z
                    const { yaw } = guardian

                    cover.copy(guardian.position)
                    cover.x += side * Math.cos(yaw) - depth * Math.sin(yaw)
                    cover.z -= side * Math.sin(yaw) + depth * Math.cos(yaw)
                    if (position.distanceToSquared(cover) > .09) {
                      advance(unit, cover, delta)
                    }
                  } else if (role === 'sniper' && visible && distance < 13) {
                    retreat.subVectors(position, player).setY(0).setLength(5).add(position)
                    if (bounds.routes.walkable(position, retreat)) {
                      advance(unit, retreat, delta)
                    }
                  } else if (!visible || distance > reach) {
                    advance(unit, player, delta)
                  }
                  unit.yaw = Math.atan2(player.x - position.x, player.z - position.z)
                  if (unit.cooldown <= 0) {
                    const ally = role === 'support' && members.find(other => other !== unit && other.hp > 0 &&
                      other.hp < other.stats.hp && other.position.distanceToSquared(position) < 16 ** 2 && bounds.clearPath(position, other.position))

                    if (ally || (visible && distance <= firingRange(unit, covered))) {
                      let delay = 0

                      unit.repairTarget = ally ? ally.id : -1
                      unit.aim.copy(ally ? ally.position : player)
                      unit.charge = role === 'sniper' ? 1.1 : .55
                      // Leave room to dodge when several sentries have a clear shot.
                      for (const other of members) {
                        if (other !== unit && other.ready && other.hp > 0 &&
                            other.position.distanceToSquared(player) <= firingRange(other, covered) ** 2 &&
                            bounds.clearPath(other.position, player)) {
                          delay += .65
                        }
                      }
                      unit.cooldown = stats.interval + delay
                    }
                  }
                }
              } else {
                const returning = position.distanceToSquared(home) > 16 ** 2 || !near
                const destination = returning || !unit.outbound ? home : patrol

                unit.hammer?.reset()
                unit.cooldown = 1 + unit.id % 3 * .3
                unit.charge = 0
                if (position.distanceToSquared(destination) > .04) {
                  advance(unit, destination, delta, returning || home.equals(patrol) ? 1 : PATROL_PACE)
                } else if (!home.equals(patrol)) {
                  unit.outbound = !unit.outbound
                  unit.replan = 0
                }
              }
              if (unit.shield) {
                if (fighting && unit.shield.energy > 0) {
                  unit.yaw = Math.atan2(player.x - position.x, player.z - position.z)
                  unit.shield.raise(position, unit.yaw)
                } else {
                  unit.shield.lower()
                }
              }
              center.copy(position)
              center.y += unit.size.y / 2
              unit.hitbox.setFromCenterAndSize(center, unit.size)
            }
          }
        }
        if (hp > 0 && point && guards) {
          const inside = Math.hypot(player.x - point.x, player.z - point.z) <= 3

          capture = inside && guards.members.every(unit => unit.hp === 0) ? capture + delta : 0
          if (capture >= 3 - 1e-9) {
            capture = 0
            stage++
            if (stage === POINTS.length && boss) {
              boss.deployed = true
            }
            hp = Math.min(maxHp, hp + 220)
            refill = true
          }
        }
        if (hp > 0 && !supplied && Math.hypot(player.x - MEDIC.x, player.z - MEDIC.z) < 3) {
          hp = maxHp
          supplied = true
          refill = true
        }
      }
      const resupply = refill

      refill = false
      return resupply
    }
  }
}

export type CanyonBattle = ReturnType<typeof createCanyonBattle>
export type Sentry = CanyonBattle['targets'][number]
