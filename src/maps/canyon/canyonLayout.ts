export const SECTION = 32
export const BANK = 24
export const APPROACH = [
  { name: 'Застава', x: -6, z: 48 },
  { name: 'Насосная', x: 8, z: 144 },
  { name: 'Ворота', x: 0, z: 220 },
  { name: 'Цитадель', x: 0, z: 250 }
] as const
export const MEDIC = { x: -5, z: 182 }

export const LANDMARKS = [
  { kind: 'rock', x: 7, z: 22, width: 12, depth: 10, height: 6 },
  { kind: 'rock', x: -17, z: 33, width: 9, depth: 14, height: 9 },
  { kind: 'tower', x: 7, z: 49, width: 7, depth: 7, height: 8 },
  { kind: 'rock', x: -8, z: 68, width: 14, depth: 11, height: 7 },
  { kind: 'rock', x: 16, z: 85, width: 10, depth: 12, height: 11 },
  { kind: 'tank', x: -9, z: 107, width: 11, depth: 11, height: 12 },
  { kind: 'tank', x: -9, z: 121, width: 11, depth: 11, height: 9 },
  { kind: 'tank', x: 16, z: 120, width: 7, depth: 7, height: 5 },
  { kind: 'tower', x: -10, z: 146, width: 6, depth: 6, height: 7 },
  { kind: 'tank', x: 14, z: 157, width: 9, depth: 9, height: 10 },
  { kind: 'rock', x: 6, z: 177, width: 11, depth: 9, height: 7 },
  { kind: 'rock', x: -15, z: 201, width: 10, depth: 15, height: 12 },
  { kind: 'tower', x: -12, z: 220, width: 6, depth: 6, height: 10 },
  { kind: 'tower', x: 12, z: 220, width: 6, depth: 6, height: 10 },
  { kind: 'tank', x: 8, z: 235, width: 6, depth: 6, height: 4 },
  { kind: 'rock', x: -9, z: 243, width: 7, depth: 7, height: 5 },
  { kind: 'tower', x: -13, z: 261, width: 9, depth: 9, height: 14 },
  { kind: 'tower', x: 13, z: 261, width: 9, depth: 9, height: 14 }
] as const
