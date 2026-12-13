export const canEquipModule = (ids: readonly string[], slot: number, id: string) =>
  id === '' || ids.every((item, index) => index === slot || item !== id)
