import { HULLS, MODULES } from './balance'

export const getPvpStats = (style: keyof typeof HULLS, equipment: readonly string[]) => {
  const { hp, walkMps, dashMeters, dashSeconds } = HULLS[style]
  const armored = equipment.includes('Bastion')
  const cooldownFactor = equipment.includes('Capacitor') ? 1 - MODULES.Capacitor.reduction : 1

  return {
    hp, dashMeters, cooldownFactor,
    walkMps: walkMps * (armored ? 1 - MODULES.Bastion.slow : 1),
    reduction: armored ? MODULES.Bastion.reduction : 0,
    dashSeconds: dashSeconds * cooldownFactor,
    boostSlot: equipment.indexOf('Boost') + 1
  }
}
