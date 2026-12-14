import { previewModules } from '../modelViewer/previewModules'

type ModuleId = typeof previewModules[number][0]
type Description = { category: string, kind: string, effect: string }

const DETAILS = {
  Vulcan: {
    category: 'Атакующие', kind: 'Пулемёт',
    effect: 'Ведёт плотный огонь на ближней и средней дистанции. Длинные очереди перегревают стволы.'
  },
  Hornet: {
    category: 'Атакующие', kind: 'Ракетная установка',
    effect: 'Выпускает шесть самонаводящихся ракет на средней и дальней дистанции. Рывок помогает уйти от залпа.'
  },
  Prism: {
    category: 'Атакующие', kind: 'Лазер',
    effect: 'Бьёт непрерывным лучом на средней дистанции. Чем дольше луч на цели, тем выше урон.'
  },
  Thunder: {
    category: 'Атакующие', kind: 'Плазменная пушка',
    effect: 'Медленный плазменный заряд наносит урон по площади. Подходит для средних дистанций.'
  },
  Needle: {
    category: 'Атакующие', kind: 'Рельсотрон',
    effect: 'После зарядки делает один дальний выстрел, который частично игнорирует броню.'
  },
  Storm: {
    category: 'Атакующие', kind: 'Цепная молния',
    effect: 'Разряд перескакивает между ближайшими противниками и ненадолго замедляет их.'
  },
  Satellite: {
    category: 'Автономные', kind: 'Автотурель',
    effect: 'Выбирает ближайшего противника и стреляет короткими очередями на средней дистанции.'
  },
  Wasp: {
    category: 'Автономные', kind: 'Дроны',
    effect: 'Два дрона преследуют цель, атакуют и возвращаются. Противник может сбить их в полёте.'
  },
  Dome: {
    category: 'Защитные', kind: 'Щит',
    effect: 'На короткое время создаёт вокруг робота барьер, поглощающий урон со всех сторон.'
  },
  Bastion: {
    category: 'Защитные', kind: 'Броня',
    effect: 'Постоянно снижает входящий урон, но немного замедляет робота.'
  },
  Regenerator: {
    category: 'Защитные', kind: 'Ремонт',
    effect: 'Постепенно восстанавливает здоровье после паузы без входящего урона.'
  },
  Boost: {
    category: 'Мобильность', kind: 'Ускоритель',
    effect: 'Временно повышает скорость движения и увеличивает дальность рывка.'
  },
  Phantom: {
    category: 'Мобильность', kind: 'Маскировка',
    effect: 'На несколько секунд делает робота почти невидимым. Атака снимает маскировку.'
  },
  Capacitor: {
    category: 'Вспомогательные', kind: 'Энергосистема',
    effect: 'Сокращает время восстановления рывка и перезарядки остальных навесов.'
  },
  Radar: {
    category: 'Вспомогательные', kind: 'Разведка',
    effect: 'Периодически обнаруживает противников за укрытиями и раскрывает замаскированных роботов.'
  }
} satisfies Record<ModuleId, Description>

const modules = previewModules.map(([id, name]) => ({ id, name, ...DETAILS[id] }))

export const pvpModuleCatalog = Array.from(new Set(modules.map(item => item.category)), category => ({
  category,
  items: modules.filter(item => item.category === category)
}))
