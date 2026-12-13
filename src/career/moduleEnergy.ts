import { MODULES, type ModuleId } from './modules'

export const moduleEnergy = (modules: readonly ModuleId[]) =>
  modules.reduce((sum, id) => sum + MODULES[id].cost, 0)
