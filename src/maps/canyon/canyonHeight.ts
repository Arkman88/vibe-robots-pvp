export const canyonHeight = (z: number) =>
  Math.min(32, Math.max(0, z - 64)) * 5 / 32 - Math.min(32, Math.max(0, z - 160)) * 4 / 32
