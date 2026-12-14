import { type Vector3 } from 'three'
import { type createPvpInput } from '../modelViewer/createPvpInput'
import { type Command, type Connection } from './rooms'

export const sendBattleInput = (
  { writable, send }: Connection, { actions, gun, takeSlot, dashHeld }: ReturnType<typeof createPvpInput>,
  { x, z }: Vector3, yaw: number, aim: Vector3
) => {
  if (writable) {
    const command: Command & { type: 'input' } = {
      type: 'input', x, z, yaw, aim: aim.toArray(), slot: takeSlot(), fire: gun.takeTrigger(),
      rocket: actions.delete('rocket'), jump: actions.delete('jump'), dash: actions.delete('dash'), dashHeld
    }

    send(command)
  }
}
