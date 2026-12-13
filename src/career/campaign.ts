import { DUEL_MISSION } from './duelMission'

export const MISSIONS = ['01', '02', '03'] as const
export type Mission = typeof MISSIONS[number]

export const CAMPAIGN = {
  '01': {
    title: DUEL_MISSION.title, cleared: 'duelCleared', count: 1,
    story: 'Гарнизон Эшфолла заглушил связь. Штурмовик перекрыл путь к передатчику.',
    objective: 'Уничтожь Штурмовика и открой проход.',
    mastery: 'Сохрани минимум 70% HP.', unlocks: DUEL_MISSION.unlocks
  },
  '02': {
    title: 'Блиц', cleared: 'blitzCleared', count: 1,
    story: 'В эфире зашифрованный приказ. Перехвати его, чтобы найти командира гарнизона.',
    objective: 'Уничтожь первого Разведчика, удерживай кольцо у передатчика 3 с и отбей контратаку.',
    mastery: 'Не потеряй HP во второй волне.', unlocks: ['Конденсатор']
  },
  '03': {
    title: 'Комендант', cleared: 'bossCleared', count: 3,
    story: 'Приказ отдал Комендант. Он вышел на красном Argus с двумя Разведчиками. Они питают его щит.',
    objective: 'Уничтожь обоих Разведчиков, затем победи Коменданта, чтобы освободить Эшфолл.',
    mastery: 'Победи без аптечки.', unlocks: []
  }
} as const
