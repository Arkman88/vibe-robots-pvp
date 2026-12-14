export const HULLS = {
  argus: { hp: 1000, walkMps: 3.5, dashMeters: 5, dashSeconds: 4 },
  spectre: { hp: 800, walkMps: 4.2, dashMeters: 6, dashSeconds: 3.5 },
  titan: { hp: 1250, walkMps: 2.8, dashMeters: 4, dashSeconds: 5 }
} as const

export const MODULES = {
  Vulcan: { mode: 'active', range: 30, damage: 3, shotsPerSecond: 10, duration: 4, cooldown: 3 },
  Hornet: { mode: 'active', range: 55, damage: 20, rockets: 6, cooldown: 8 },
  Prism: { mode: 'active', range: 35, initialDps: 20, finalDps: 60, duration: 3, cooldown: 5 },
  Thunder: { mode: 'active', range: 40, damage: 100, radius: 4, cooldown: 6 },
  Needle: { mode: 'active', range: 75, damage: 130, charge: 1, penetration: .5, cooldown: 7 },
  Storm: { mode: 'active', range: 20, damage: 70, jumps: 2, jumpDamage: 35, radius: 8, slow: .2, duration: 1, cooldown: 6 },
  Satellite: { mode: 'auto', range: 20, shots: 3, damage: 6, interval: 2 },
  Wasp: { mode: 'auto', range: 30, drones: 2, hp: 40, dps: 8, duration: 6, cooldown: 9 },
  Dome: { mode: 'active', shield: 180, duration: 3, cooldown: 12 },
  Bastion: { mode: 'passive', reduction: .15, slow: .1 },
  Regenerator: { mode: 'passive', hpPerSecond: 15, delay: 5 },
  Boost: { mode: 'active', bonus: .3, duration: 4, cooldown: 10 },
  Phantom: { mode: 'active', duration: 4, cooldown: 12 },
  Capacitor: { mode: 'passive', reduction: .15 },
  Radar: { mode: 'auto', range: 35, duration: 2, interval: 8 }
} as const
