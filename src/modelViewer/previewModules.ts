export const previewModules = [
  ['Vulcan', 'Вулкан'], ['Hornet', 'Шершень'], ['Prism', 'Призма'], ['Thunder', 'Гром'],
  ['Needle', 'Игла'], ['Storm', 'Буря'], ['Satellite', 'Спутник'], ['Wasp', 'Оса'],
  ['Dome', 'Купол'], ['Regenerator', 'Регенератор'], ['Boost', 'Форсаж'], ['Phantom', 'Призрак'],
  ['Bastion', 'Бастион'], ['Capacitor', 'Конденсатор'], ['Radar', 'Радар']
] as const

export const previewSlots = [
  ['Mount_L', 'Слева'], ['Mount_Core', 'Центр'], ['Mount_R', 'Справа']
] as const

export const rackStyles = {
  argus: { scale: 1, shell: 0xe0e3df, status: 0xbaff49, center: 1.01, side: .29 },
  spectre: { scale: .85, shell: 0x485970, status: 0x00efe9, center: .64, side: .04 },
  titan: { scale: 1.15, shell: 0x808353, status: 0xff9506, center: .61, side: .15 }
}

export type RackStyle = keyof typeof rackStyles
