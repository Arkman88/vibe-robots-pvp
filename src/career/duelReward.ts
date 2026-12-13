import { DUEL_MISSION, XP_LIMIT } from './duelMission'

export const duelReward = (xp: number, cleared: boolean) =>
  Math.min(XP_LIMIT - xp, cleared ? DUEL_MISSION.repeatXp : DUEL_MISSION.firstXp)
