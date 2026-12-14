import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { pvpLoadout } = await import('../src/storage/pvpLoadout.ts')

const { pvpModuleCatalog } = await import('../src/ui/pvpModuleCatalog.ts')
const { previewModules } = await import('../src/modelViewer/previewModules.ts')

hooks.deregister()

test('Каталог арены содержит все доступные навесы по одному разу с описанием', () => {
  const entries = pvpModuleCatalog.flatMap(({ items }) => items)
  const ids = entries.map(({ id }) => id)

  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual(ids.sort(), previewModules.map(([id]) => id).sort())
  for (const { kind, effect } of entries) {
    assert.ok(kind.trim() && effect.trim())
  }
})

test('У каждого навеса есть отдельный статичный рендер WebP', () => {
  const images = new Set()

  for (const [id] of previewModules) {
    const path = new URL('../public/assets/pvp-modules/previews/' + id + '.webp', import.meta.url)
    const file = readFileSync(path)

    assert.equal(file.toString('ascii', 8, 12), 'WEBP', id)
    images.add(file.toString('base64'))
  }
  assert.equal(images.size, previewModules.length)
})

test('Ангар PvP сохраняет активного робота и три независимые комплектации', () => {
  const data = new Map()
  const loadout = {
    active: 'spectre',
    argus: ['Radar', '', ''],
    spectre: ['Prism', 'Phantom', 'Storm'],
    titan: ['', 'Dome', 'Thunder']
  }

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => data.get(key),
      setItem: (key, value) => data.set(key, value)
    }
  })
  assert.equal(pvpLoadout.save(loadout), true)
  assert.deepEqual(pvpLoadout.read(), loadout)
  assert.deepEqual([...data.keys()], ['vibe-robots-pvp.loadout.v1'])
})

test('Ангар восстанавливает только повреждённые комплектации', () => {
  const saved = { active: 'spectre', argus: ['Dome', 'Dome', ''], spectre: ['', 'Radar', ''], titan: ['', 'Unknown', ''] }

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => JSON.stringify(saved) }
  })
  const restored = pvpLoadout.read()

  assert.deepEqual(restored.spectre, saved.spectre)
  assert.equal(restored.active, saved.active)
  assert.deepEqual(restored.argus, ['Vulcan', 'Dome', 'Hornet'])
  assert.deepEqual(restored.titan, restored.argus)
})

test('Блокировка хранилища не мешает открыть ангар и возвращает ошибку записи', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('blocked')
    }
  })

  assert.equal(pvpLoadout.read().active, 'argus')
  assert.equal(pvpLoadout.save(pvpLoadout.read()), false)
})
