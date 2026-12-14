import { Box3, Vector3 } from 'three'
import { createBattleKit, type SupplyKind } from '../../src/combat/pvp/createBattleKit'
import { createHullAbility } from '../../src/combat/pvp/createHullAbility'
import { createTrainingGun } from '../../src/combat/pvp/createTrainingGun'
import { createTrainingTarget } from '../../src/combat/pvp/createTrainingTarget'
import { type Arena } from '../../src/maps/pvp/arenas'
import { type Command, type Member } from '../../src/network/rooms'

export const createParticipant = ({ starts, deck }: Arena, { id, team, seat, bot, style }: Member, baseSlot?: number) => {
  const landing = starts[seat % starts.length]
  const kit = createBattleKit(style)
  const state = createTrainingTarget(kit.stats)
  const gun = createTrainingGun()
  const ability = createHullAbility(style)
  const position = new Vector3()
  const body = new Vector3()
  const box = new Box3()
  const size = new Vector3(2.6, 3.8, 2.6)
  const control: Omit<Command, 'aim'> = { x: 0, z: 0, yaw: 0, fire: false, rocket: false, dash: false, dashHeld: false, jump: false, slot: 0 }
  const sync = () => {
    body.copy(position)
    body.y += size.y / 2
    box.setFromCenterAndSize(body, size)
  }

  if (baseSlot !== undefined) {
    const side = team === 1 ? -1 : 1
    const lateral = Math.ceil(baseSlot / 2) * (baseSlot % 2 === 0 ? 4.5 : -4.5)
    const distance = (deck ? 28 : 33) + (baseSlot === 0 ? 3 : 0)

    position.set(side * lateral, 0, side * distance)
    control.yaw = team === 1 ? 0 : Math.PI
    sync()
  } else if (landing) {
    const { x, z, launch } = landing
    const offset = seat >= starts.length ? 4 : 0

    position.set(x + offset * Math.cos(launch.angle), 0, z - offset * Math.sin(launch.angle))
    control.yaw = Math.atan2(-position.x, -position.z)
    sync()
  }
  return {
    id, team, baseSlot, bot, style, kit, state, gun, ability, position, body, box, control, sync,
    goal: new Vector3(), aim: new Vector3(), slide: new Vector3(), end: new Vector3(),
    elapsed: 0, jump: 0, dash: 0, shots: 0, effect: '', power: 0,
    get health() {
      return state.health
    },
    collect(kind: SupplyKind) {
      return Boolean(kit.collect(kind))
    },
    input({ x, z, yaw, aim, fire, rocket, dash, dashHeld, jump, slot }: Record<string, unknown>) {

      if (typeof x === 'number' && Math.abs(x) <= 1 && typeof z === 'number' && Math.abs(z) <= 1 &&
          typeof yaw === 'number' && Number.isFinite(yaw) && Array.isArray(aim) && aim.length === 3 &&
          aim.every(value => typeof value === 'number' && Math.abs(value) < 250)) {
        this.elapsed = 0
        control.x = x
        control.z = z
        control.yaw = yaw
        this.aim.fromArray(aim)
        control.fire = fire === true
        control.rocket ||= rocket === true
        control.dash ||= dash === true
        control.dashHeld = dashHeld === true
        control.jump ||= jump === true
        if (typeof slot === 'number' && Number.isInteger(slot) && slot >= 1 && slot <= 4) {
          control.slot = slot
        }
      }
    }
  }
}
export type Participant = ReturnType<typeof createParticipant>
