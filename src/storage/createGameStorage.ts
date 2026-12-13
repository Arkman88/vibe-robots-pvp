import { DEFAULT_DIFFICULTY, DIFFICULTIES, type Difficulty } from '../ai/difficulty'
import { HALF_EXTENT } from '../maps/ashfall/ashfallLayout'
import { MAGAZINE, RELOAD_SECONDS, REFILL_SECONDS, ROCKETS, type ArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { ENEMY_MAX_HP, MAX_HP, type Health } from '../combat/createDuel'

const SAVE_KEY = 'vibe-robots-pvp.ashfall.v1'
const SETTINGS_KEY = 'vibe-robots-pvp.settings.v1'

type Pose = { x: number, z: number, yaw: number }
export type Settings = {
  difficulty: Difficulty
  sound: boolean
  sensitivity: number
  touchSensitivity: number
  musicVolume: number
  effectsVolume: number
}
export type SaveGame = {
  matchId?: string
  difficulty?: Difficulty
  health: Health
  player: Pose
  enemies: Pose[]
  ammo: ReturnType<ArgusAmmo['getSnapshot']>
  yaw: number
  pitch: number
  distance: number
}

const validPose = (pose: Pose) => pose && Number.isFinite(pose.yaw) &&
  Number.isFinite(pose.x) && Math.abs(pose.x) <= HALF_EXTENT && Number.isFinite(pose.z) && Math.abs(pose.z) <= HALF_EXTENT

const validHp = (hp: number) => Number.isInteger(hp) && hp >= 0 && hp <= MAX_HP

export const createGameStorage = (capacity: number) => {
  const read = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null')
    } catch {
      return null
    }
  }
  const write = (key: string, value: SaveGame | Settings | null) => {
    try {
      if (value) {
        localStorage.setItem(key, JSON.stringify(value))
      } else {
        localStorage.removeItem(key)
      }
      return true
    } catch {
      return false
    }
  }

  return {
    settings(): Settings {
      const settings = read(SETTINGS_KEY)
      const { difficulty, musicVolume, effectsVolume, touchSensitivity } = settings ?? {}

      if (typeof settings?.sound === 'boolean' && Number.isFinite(settings.sensitivity) &&
          settings.sensitivity >= .5 && settings.sensitivity <= 2) {
        return {
          difficulty: DIFFICULTIES.includes(difficulty) ? difficulty : DEFAULT_DIFFICULTY,
          sound: settings.sound,
          sensitivity: settings.sensitivity,
          touchSensitivity: Number.isFinite(touchSensitivity) && touchSensitivity >= .5 && touchSensitivity <= 2
            ? touchSensitivity : 1,
          musicVolume: Number.isFinite(musicVolume) && musicVolume >= 0 && musicVolume <= 1 ? musicVolume : .5,
          effectsVolume: Number.isFinite(effectsVolume) && effectsVolume >= 0 && effectsVolume <= 1 ? effectsVolume : 1
        }
      }
      return { difficulty: DEFAULT_DIFFICULTY, sound: true, sensitivity: 1, touchSensitivity: 1, musicVolume: .5, effectsVolume: 1 }
    },
    saveSettings: (settings: Settings) => write(SETTINGS_KEY, settings),
    save: (game: SaveGame | null) => write(SAVE_KEY, game),
    load(): SaveGame | null {
      const game: SaveGame | null = read(SAVE_KEY)

      if (game?.health && game.ammo && validPose(game.player)) {
        const { health, enemies, difficulty, ammo: { rounds, rockets, gunTime, rocketTime }, yaw, pitch, distance } = game

        if ((difficulty === undefined || DIFFICULTIES.includes(difficulty)) &&
            validHp(health.player) && health.player > 0 && Array.isArray(health.enemies) &&
            health.enemies.length > 0 && health.enemies.length <= capacity && health.enemies.every(validHp) && health.enemies.some(hp => hp > 0) &&
            Array.isArray(enemies) && enemies.length === health.enemies.length && enemies.every(validPose) &&
            Number.isInteger(rounds) && rounds >= 0 && rounds <= MAGAZINE &&
            Number.isInteger(rockets) && rockets >= 0 && rockets <= ROCKETS &&
            Number.isFinite(gunTime) && gunTime >= 0 && gunTime <= RELOAD_SECONDS &&
            Number.isFinite(rocketTime) && rocketTime >= 0 && rocketTime <= REFILL_SECONDS &&
            (rockets === 0) === (rocketTime > 0) && Number.isFinite(yaw) &&
            Number.isFinite(pitch) && pitch >= -.25 && pitch <= 1.18 &&
            Number.isFinite(distance) && distance >= 5 && distance <= 14) {
          // Older saves allowed enemies up to the player's maximum.
          health.enemies = health.enemies.map(hp => Math.min(hp, ENEMY_MAX_HP))
          return game
        }
      }
      return null
    }
  }
}
