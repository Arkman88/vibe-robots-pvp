import { type HULLS } from '../combat/pvp/balance'
import { type createBattleKit } from '../combat/pvp/createBattleKit'
import { type ArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'

export const TEAMS: Record<number, string> = { 1: 'Красная', 2: 'Синяя' }
export const MODES = { duel: 'Дуэль', solo: 'Каждый за себя', teams: 'Командный' }
export const DIFFICULTIES = ['Лёгкая', 'Средняя', 'Сложная']
export const ROOM_PATH = '/pvp-ws'
export type Style = keyof typeof HULLS
export type Rules = {
  name: string
  map: number
  mode: keyof typeof MODES
  capacity: number
  bots: number
  difficulty: number
  access: 'open' | 'code' | 'password'
  late: boolean
}
export type Listing = Rules & { code: string, humans: number, running: boolean }
export type Member = { id: string, name: string, style: Style, bot: boolean, team: number, seat: number, offline?: boolean, ready?: boolean }
export type Room = Listing & { owner: string, members: Member[], winner: string }
export type Command = {
  x: number, z: number, yaw: number, aim: number[], fire: boolean, rocket: boolean, dash: boolean, dashHeld: boolean, jump: boolean, slot: number
}
export type Fighter = {
  sliding: boolean, jumping: boolean
  id: string, x: number, y: number, z: number, yaw: number, hp: number, shots: number, end: number[],
  effect: string, power: number, beam: boolean, equipment: readonly string[], guarding: boolean
}
export type Frame = {
  rockets: { id: number, owner: string, style: Style, position: number[], direction: number[] }[]
  fighters: Fighter[], supplies: number[], ammo: ReturnType<ArgusAmmo['getSnapshot']>,
  slots: ReturnType<ReturnType<typeof createBattleKit>['snapshot']>, selected: number,
  guardSeconds: number, charges?: number, energy?: number, repairSeconds: number, boostSeconds: number, boosting: boolean, cooldown: number
}
export type Message = { token?: string, expired?: boolean, id?: string, list?: Listing[], room?: Room | null, error?: string, frame?: Frame, pong?: number }
export type Connection = { readonly writable: boolean, id: string, frame?: Frame, room?: Room, send: (data: object) => void }
