import { MODULES } from '../combat/pvp/balance'
import { previewModules } from '../modelViewer/previewModules'

type ModuleId = typeof previewModules[number][0]
type Description = { category: string, kind: string, effect: string }

const DETAILS = {
  Vulcan: {
    category: 'Атакующие', kind: 'Пулемёт',
    effect: `До ${MODULES.Vulcan.range} м · ${MODULES.Vulcan.damage} HP × ${MODULES.Vulcan.shotsPerSecond}/с. Перегрев через ${MODULES.Vulcan.duration} с. Короткая очередь остывает быстрее.`
  },
  Hornet: {
    category: 'Атакующие', kind: 'Ракетная установка',
    effect: `До ${MODULES.Hornet.range} м · ${MODULES.Hornet.rockets} самонаводящихся ракет по ${MODULES.Hornet.damage} HP. Рывок сбрасывает наведение.`
  },
  Prism: {
    category: 'Атакующие', kind: 'Лазер',
    effect: `До ${MODULES.Prism.range} м · луч на ${MODULES.Prism.duration} с. Урон растёт с ${MODULES.Prism.initialDps} до ${MODULES.Prism.finalDps} HP/с и сбрасывается при потере цели.`
  },
  Thunder: {
    category: 'Атакующие', kind: 'Плазменная пушка',
    effect: `До ${MODULES.Thunder.range} м · ${MODULES.Thunder.damage} HP в центре взрыва. Урон падает до нуля на радиусе ${MODULES.Thunder.radius} м.`
  },
  Needle: {
    category: 'Атакующие', kind: 'Рельсотрон',
    effect: `До ${MODULES.Needle.range} м · ${MODULES.Needle.damage} HP после зарядки ${MODULES.Needle.charge} с. Игнорирует ${MODULES.Needle.penetration * 100}% защиты Бастиона.`
  },
  Storm: {
    category: 'Атакующие', kind: 'Цепная молния',
    effect: `До ${MODULES.Storm.range} м · ${MODULES.Storm.damage} HP и до ${MODULES.Storm.jumps} скачков по ${MODULES.Storm.jumpDamage} HP в радиусе ${MODULES.Storm.radius} м. Замедление на ${MODULES.Storm.slow * 100}% на ${MODULES.Storm.duration} с.`
  },
  Satellite: {
    category: 'Автономные', kind: 'Автотурель',
    effect: `По ближайшей видимой цели до ${MODULES.Satellite.range} м. Каждые ${MODULES.Satellite.interval} с очередь из ${MODULES.Satellite.shots} выстрелов по ${MODULES.Satellite.damage} HP.`
  },
  Wasp: {
    category: 'Автономные', kind: 'Дроны',
    effect: `Поиск до ${MODULES.Wasp.range} м · ${MODULES.Wasp.drones} дрона по ${MODULES.Wasp.hp} HP. Каждый наносит ${MODULES.Wasp.dps} HP/с до ${MODULES.Wasp.duration} с. Откат после возврата или потери обоих.`
  },
  Dome: {
    category: 'Защитные', kind: 'Щит',
    effect: `Поглощает до ${MODULES.Dome.shield} HP за ${MODULES.Dome.duration} с со всех сторон.`
  },
  Bastion: {
    category: 'Защитные', kind: 'Броня',
    effect: `Урон по корпусу −${MODULES.Bastion.reduction * 100}%, скорость ходьбы −${MODULES.Bastion.slow * 100}%.`
  },
  Regenerator: {
    category: 'Защитные', kind: 'Ремонт',
    effect: `Восстанавливает ${MODULES.Regenerator.hpPerSecond} HP/с после ${MODULES.Regenerator.delay} с без урона.`
  },
  Boost: {
    category: 'Мобильность', kind: 'Ускоритель',
    effect: `Скорость ходьбы и дальность рывка +${MODULES.Boost.bonus * 100}% на ${MODULES.Boost.duration} с.`
  },
  Phantom: {
    category: 'Мобильность', kind: 'Маскировка',
    effect: `Маскировка на ${MODULES.Phantom.duration} с. Атака снимает её, автономные навесы в это время молчат.`
  },
  Capacitor: {
    category: 'Вспомогательные', kind: 'Энергосистема',
    effect: `Время восстановления рывка и активных навесов −${MODULES.Capacitor.reduction * 100}%.`
  },
  Radar: {
    category: 'Вспомогательные', kind: 'Разведка',
    effect: `Каждые ${MODULES.Radar.interval} с на ${MODULES.Radar.duration} с раскрывает врагов в радиусе ${MODULES.Radar.range} м, включая скрытых за укрытиями и замаскированных.`
  }
} satisfies Record<ModuleId, Description>

const modules = previewModules.map(([id, name]) => ({ id, name, ...DETAILS[id] }))

export const pvpModuleCatalog = Array.from(new Set(modules.map(item => item.category)), category => ({
  category,
  items: modules.filter(item => item.category === category)
}))
