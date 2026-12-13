import { DUEL_MISSION } from './duelMission'

export const MISSIONS = ['01', '02', '03'] as const
export type Mission = typeof MISSIONS[number]

export const CAMPAIGN = {
  '01': {
    title: DUEL_MISSION.title, cleared: 'duelCleared', count: 1,
    story: 'Через Красный каньон проходит линия снабжения базы. Патрули можно обойти. Выстрел по часовому поднимет тревогу в его группе.',
    objective: 'Зачисти заставу, насосную и ворота. Удерживай каждую точку 3 с. В цитадели победи Молота.',
    mastery: 'Сохрани минимум 70% HP.', unlocks: DUEL_MISSION.unlocks
  },
  '02': {
    title: 'Захват завода', cleared: 'blitzCleared', count: 1,
    story: 'Южный завод снабжает гарнизон. Захвати пульт, чтобы найти штаб.',
    objective: 'Сними охрану завода, удерживай кольцо 3 с и отбей контратаку.',
    mastery: 'Не потеряй HP во второй волне.', unlocks: ['Конденсатор']
  },
  '03': {
    title: 'Комендант', cleared: 'bossCleared', count: 3,
    story: 'На востоке два Разведчика питают щит Коменданта. Обойди штаб с флангов, чтобы выманить их по одному.',
    objective: 'Уничтожь обоих Разведчиков, затем победи Коменданта, чтобы освободить Эшфолл.',
    mastery: 'Победи без аптечки.', unlocks: []
  }
} as const
