export const OUTER_EXTENT = 50
export const FACTORY = { x: 0, z: 37 }

export const OUTSKIRTS = [
  { x: -45, z: 0, width: 5, depth: 17, height: 6, color: 0x395766 },
  { x: 45, z: 0, width: 5, depth: 17, height: 9, color: 0x633d38 },
  { x: 0, z: 45, width: 17, depth: 5, height: 7, color: 0x835235 }
]

for (const side of [-1, 1]) {
  OUTSKIRTS.push(
    { x: side * 6, z: 45, width: 2, depth: 2, height: 17, color: 0x493833 },
    { x: side * 31, z: side * 5.2, width: 4, depth: 5, height: 3.8, color: 0x596269 },
    { x: side * 6, z: 32, width: 4, depth: 3, height: 3.5, color: 0x985328 },
    { x: side * 46, z: 0, width: 8, depth: 4, height: 13, color: 0x454950 },
    { x: side * 50.5, z: 0, width: 1, depth: 100, height: 2, color: 0x635951 },
    { x: 0, z: side * 50.5, width: 100, depth: 1, height: 2, color: 0x635951 }
  )
  for (const end of [-1, 1]) {
    OUTSKIRTS.push(
      { x: side * 32, z: end * 21, width: 4, depth: 6, height: 4, color: 0x54575a },
      { x: side * 19, z: end * 32, width: 7, depth: 3, height: 3, color: 0x785039 }
    )
    for (let layer = 0; layer < 4; layer++) {
      const size = 14 - layer * 4
      const center = 50 - size / 2

      OUTSKIRTS.push({
        x: side * center, z: end * center, width: size, depth: size,
        height: 1.8 + layer * 2.4, color: [0x67534a, 0x846b56, 0x594941, 0x493e3b][layer] ?? 0x493e3b
      })
    }
  }
}
