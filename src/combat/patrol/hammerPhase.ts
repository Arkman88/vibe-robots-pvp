import { ROLES } from './canyonSquads'

export const hammerPhase = (hp: number) =>
  hp < ROLES.hammer.hp * .3 ? 3 : hp <= ROLES.hammer.hp * .65 ? 2 : 1
