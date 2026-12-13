import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { Scene, Vector3 } from 'three'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { createCombatModules } = await import('../src/combat/createCombatModules.ts')
const { createDuel } = await import('../src/combat/createDuel.ts')
const { argusStats } = await import('../src/career/argusStats.ts')
const { career } = await import('../src/career/career.ts')
const { createRepairKit } = await import('../src/career/createRepairKit.ts')
const { createAshfallBounds } = await import('../src/maps/ashfall/createAshfallBounds.ts')

const { createBlitz } = await import('../src/career/createBlitz.ts')
hooks.deregister()

const key = 'vibe-robots-pvp.career.v1'
const mockStorage = t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  const storage = {
    getItem: name => data.get(name) ?? null,
    setItem: (name, value) => data.set(name, value)
  }

  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, 'localStorage', original)
    } else {
      delete globalThis.localStorage
    }
  })
  return { data, storage }
}

test('career rewards only completed attempts and keeps the skirmish intact', t => {
  const { data } = mockStorage(t)
  const abandoned = career.start('easy')
  const defeat = career.start('hard')

  data.set('vibe-robots-pvp.ashfall.v1', 'skirmish')
  assert.notEqual(abandoned, defeat)
  assert.equal(career.finish(abandoned, true), undefined)
  assert.equal(career.finish(defeat, false).earned, 0)
  assert.equal(career.finish(defeat, true).earned, 0)
  const first = career.start('normal')
  const report = career.finish(first, true)

  assert.deepEqual(report, { id: first, mission: '01', robot: 'Argus', difficulty: 'normal', earned: 100, first: true, victory: true })
  assert.deepEqual(career.finish(first, true), report)
  assert.equal(career.read().xp, 100)
  assert.equal(career.finish(career.start('easy'), true).earned, 25)
  assert.equal(career.read().xp, 125)
  assert.equal(data.get('vibe-robots-pvp.ashfall.v1'), 'skirmish')
  data.set(key, JSON.stringify({ version: 1, xp: 590 }))
  assert.equal(career.finish(career.start('hard'), true).earned, 10)
  assert.equal(career.finish(career.start('hard'), true).earned, 0)
  assert.equal(career.read().xp, 600)
})

test('failed career writes are retryable and unknown saves remain untouched', t => {
  const { storage, data } = mockStorage(t)
  const { setItem } = storage
  const id = career.start('normal')

  storage.setItem = () => { throw new Error('storage full') }
  assert.equal(career.finish(id, true), undefined)
  assert.equal(career.read().active.id, id)
  assert.equal(career.read().xp, 0)
  storage.setItem = setItem
  assert.equal(career.finish(id, true).earned, 100)
  assert.equal(career.read().xp, 100)
  for (const raw of ['{', '{"version":2,"xp":10}', '{"version":1,"xp":650}', '{"version":1,"xp":0,"active":{}}']) {
    data.set(key, raw)
    assert.equal(career.start('easy'), undefined)
    assert.equal(data.get(key), raw)
  }
})

for (const fps of [30, 60, 120]) {
  test('career kit heals once after damage at ' + fps + ' Hz', t => {
    const scene = new Scene()
    const duel = createDuel(() => {})
    const kit = createRepairKit(scene, duel)
    const position = new Vector3(-12, 0, 0)
    const update = () => kit.update(position, 1 / fps)
    const reset = hp => {
      duel.reset({ player: hp, enemies: [500] })
      kit.reset(true)
      duel.start()
    }

    t.after(() => kit.dispose())
    assert.ok(createAshfallBounds().routes.walkable(new Vector3(), position))
    reset(1000)
    assert.equal(update(), false)
    duel.hitPlayer('Bullet', 0)
    assert.equal(update(), true)
    assert.equal(duel.playerHp, 1000)
    duel.hitPlayer('Rocket', 0)
    assert.equal(update(), false)
    assert.equal(duel.playerHp, 978)
    reset(400)
    position.x = -10.49
    assert.equal(update(), false)
    position.x = -10.5
    assert.equal(update(), true)
    assert.equal(duel.playerHp, 580)
    reset(4)
    duel.hitPlayer('Bullet', 0)
    assert.equal(update(), false)
    assert.equal(duel.playerHp, 0)
    reset(400)
    kit.reset(false)
    assert.equal(update(), false)
    assert.equal(duel.playerHp, 400)
  })
}

test('hangar migrates the duel, enforces unlocks and restores free points without spending XP', t => {
  const { data } = mockStorage(t)
  const build = { weapon: 'Bullet', talents: ['health'] }

  assert.equal(career.equip({ weapon: 'Pulse', talents: [] }), false)
  assert.equal(career.equip({ weapon: 'Bullet', talents: ['dash'] }), false)
  data.set(key, JSON.stringify({ version: 1, xp: 100 }))
  assert.equal(career.read().argus.duelCleared, true)
  assert.equal(career.equip({ ...build, talents: ['health', 'dash'] }), false)
  assert.equal(career.equip(build), true)
  assert.deepEqual(career.read().argus.loadout, build)
  assert.equal(career.finish(career.start('hard'), false).earned, 0)
  assert.deepEqual(career.read().argus.loadout, build)
  assert.equal(career.finish(career.start('easy'), true).earned, 25)
  assert.equal(career.equip({ weapon: 'Pulse', talents: [] }), false)
  assert.equal(career.equip({ weapon: 'Bullet', talents: ['dash'] }), true)
  assert.equal(career.read().xp, 125)
  assert.equal(career.read().result.earned, 25)
})

test('duel victories never grant Pulse and legacy equipment keeps its talents', t => {
  const { data } = mockStorage(t)
  const pulse = { weapon: 'Pulse', talents: ['health'] }

  career.finish(career.start('normal'), true)
  assert.equal(career.equip(pulse), false)
  const profile = career.read()

  profile.argus.loadout = pulse
  data.set(key, JSON.stringify(profile))
  assert.deepEqual(career.read().argus.loadout, { weapon: 'Bullet', talents: ['health'] })
  assert.equal(career.finish(career.start('normal'), true).earned, 25)
  assert.equal(career.read().xp, 125)
  assert.equal(career.equip(pulse), false)
  assert.deepEqual(JSON.parse(data.get(key)).argus.loadout, { weapon: 'Bullet', talents: ['health'] })
})

test('invalid equipment requires confirmation and keeps Argus progress', t => {
  const { data } = mockStorage(t)
  const raw = JSON.stringify({ version: 1, xp: 300, argus: {
    duelCleared: true, loadout: { weapon: 'Pulse', talents: ['dash', 'dash'] }
  } })

  data.set(key, raw)
  assert.equal(career.read().invalidLoadout, true)
  assert.equal(career.start('normal'), undefined)
  assert.equal(data.get(key), raw)
  assert.equal(career.equip({ weapon: 'Bullet', talents: ['unknown'] }), false)
  assert.equal(career.equip(career.read().argus.loadout), true)
  assert.equal(career.read().xp, 300)
  assert.deepEqual(career.read().argus.loadout, { weapon: 'Bullet', talents: [] })
})

test('talents change career stats and healing, skirmish resets to base HP', () => {
  const duel = createDuel(() => {})
  const stats = argusStats({ weapon: 'Pulse', talents: ['health', 'timer', 'dash'] })

  assert.equal(stats.dashSeconds, 3.6)
  assert.equal(stats.moduleCooldownFactor, .9)
  duel.reset(undefined, 1, stats.maxHp)
  duel.start()
  assert.equal(duel.playerHp, 1100)
  duel.hitPlayer('Laser', 0)
  assert.equal(duel.heal(180), true)
  assert.equal(duel.playerHp, 1100)
  duel.reset()
  assert.equal(duel.playerHp, 1000)
})

test('career modules require victory, fit separately and reject duplicates and overspending', t => {
  mockStorage(t)
  const dome = { weapon: 'Bullet', talents: [], modules: ['Dome'] }
  const satellite = { ...dome, modules: ['Satellite'] }

  assert.equal(career.equip(dome), false)
  assert.equal(career.equip(satellite), false)
  career.finish(career.start('easy'), true)
  assert.equal(career.equip(dome), true)
  for (const modules of [['Dome', 'Dome'], ['Dome', 'Satellite'], ['other'], null]) {
    assert.equal(career.equip({ ...dome, modules }), false)
    assert.deepEqual(career.read().argus.loadout, dome)
  }
  assert.equal(career.equip(satellite), true)
  career.finish(career.start('hard'), false)
  assert.deepEqual(career.read().argus.loadout, satellite)
  assert.equal(career.equip({ ...dome, modules: [] }), true)
  assert.equal(career.read().xp, 100)
})

for (const fps of [30, 60, 120]) {
  test('Dome absorbs hits, expires, respects Timer and resets at ' + fps + ' Hz', () => {
    const modules = createCombatModules()
    const duel = createDuel(() => {}, 1, modules)
    const advance = seconds => {
      for (let i = 0; i < Math.round(seconds * fps); i++) {
        modules.update(1 / fps)
      }
    }

    duel.start()
    modules.reset('Dome')
    assert.equal(modules.activate(), true)
    for (let shot = 0; shot < 6; shot++) {
      duel.hitPlayer('Laser', 0)
    }
    assert.equal(modules.getSnapshot().barrier, 8)
    assert.equal(duel.playerHp, 1000)
    duel.hitPlayer('Rocket', 0)
    assert.equal(duel.playerHp, 986)
    advance(17.9)
    assert.equal(modules.activate(), false)
    advance(.1)
    assert.equal(modules.activate(), true)
    advance(3.9)
    assert.equal(modules.getSnapshot().activeSeconds, .1)
    assert.equal(modules.getSnapshot().barrier, 200)
    advance(.1)
    assert.equal(modules.getSnapshot().barrier, 0)
    modules.reset('Dome', .9)
    modules.activate()
    advance(16.1)
    assert.equal(modules.activate(), false)
    advance(.1)
    assert.equal(modules.activate(), true)
    duel.reset()
    duel.start()
    assert.equal(modules.activate(), false)
    duel.hitPlayer('Bullet', 0)
    assert.equal(duel.playerHp, 996)
  })
}

test('Blitz gates, badges, records and dual mounts survive repeat attempts', t => {
  const loadout = { weapon: 'Bullet', talents: [], modules: ['Capacitor', 'Satellite'] }
  const finish = (difficulty, seconds, victory = true) =>
    career.finish(career.start(difficulty, '02'), victory, { seconds, mastered: true })

  mockStorage(t)
  assert.equal(career.start('normal', '02'), undefined)
  career.finish(career.start('normal'), true, { seconds: 12, mastered: true })
  assert.equal(career.equip(loadout), false)
  assert.equal(finish('normal', 4, false).earned, 0)
  assert.equal(career.equip(loadout), false)
  const report = finish('normal', 35)

  assert.equal(report.earned, 100)
  assert.deepEqual(career.finish(report.id, true), report)
  assert.equal(career.equip(loadout), true)
  assert.equal(finish('normal', 40).earned, 25)
  finish('hard', 50)
  finish('hard', 45)
  assert.deepEqual(career.read().argus.records, { '01': { normal: 12 }, '02': { normal: 35, hard: 45 } })
  assert.deepEqual(career.read().badges, ['01', '02'])
  assert.deepEqual(career.read().argus.loadout, loadout)
})

for (const fps of [30, 60, 120]) {
  test('Blitz intermission, clean wave and one-use boost at ' + fps + ' Hz', () => {
    const scene = new Scene()
    const blitz = createBlitz(scene, () => {})
    const position = new Vector3(0, 0, 8)
    const delta = 1 / fps

    for (const x of [0, -3, 3]) {
      const capacitor = x === 0
      const frames = fps * (capacitor ? 14 : 10)
      const spawnFrame = 5 * fps

      blitz.reset(true, capacitor ? ['Satellite', 'Capacitor'] : [])
      position.x = 0
      blitz.update(position, delta, false, true)
      position.x = x
      for (let frame = 1; frame <= frames; frame++) {
        assert.equal(blitz.walkFactor, 1.25)
        const spawn = blitz.update(position, delta, frame <= spawnFrame, false)

        assert.equal(spawn, frame === spawnFrame ? x < 0 ? 19 : -19 : undefined)
      }
      assert.equal(blitz.walkFactor, 1)
      assert.equal(blitz.mastered, true)
      blitz.update(position, delta, false, true)
      assert.equal(blitz.mastered, false)
    }
    blitz.dispose()
    assert.equal(scene.children.length, 0)
  })
}

test('leaving the relay cancels partial capture', () => {
  const scene = new Scene()
  const blitz = createBlitz(scene, () => {})
  const position = new Vector3(0, 0, 8)
  const tick = () => blitz.update(position, .1, true, false)

  blitz.reset(true, [])
  for (let frame = 0; frame < 29; frame++) {
    tick()
  }
  position.x = 4
  tick()
  position.x = 0
  for (let frame = 0; frame < 49; frame++) {
    assert.equal(tick(), undefined)
  }
  assert.equal(tick(), -19)
  blitz.dispose()
})

test('chapter ends only after both guards and the commander, with separate quick battle rules', t => {
  const duel = createDuel(() => {})
  const destroy = id => {
    for (let i = 0; i < 30; i++) {
      duel.hitEnemy('Rocket', id)
    }
  }

  mockStorage(t)
  career.finish(career.start('easy'), true)
  assert.equal(career.start('easy', '03'), undefined)
  career.finish(career.start('easy', '02'), true)
  duel.reset(undefined, 3, 1000, '03')
  destroy(0)
  assert.equal(duel.enemyHp(0), 500)
  destroy(2)
  destroy(0)
  assert.equal(duel.enemyHp(0), 500)
  destroy(1)
  assert.equal(duel.shielded, false)
  assert.equal(duel.over, false)
  destroy(0)
  assert.equal(duel.victory, true)
  assert.equal(career.finish(career.start('easy', '03'), true).earned, 100)
  assert.equal(career.read().argus.bossCleared, true)
  assert.equal(career.finish(career.start('hard', '03'), true).earned, 25)
  duel.reset(undefined, 3)
  destroy(0)
  assert.equal(duel.enemyHp(0), 0)
})

test('only Argus can be selected and renaming preserves campaign and quick battle saves', async t => {
  const { robotStorage } = await import('../src/storage/robotProfile.ts')
  const { data, storage } = mockStorage(t)
  const quick = 'vibe-robots-pvp.ashfall.v1'
  const key = 'vibe-robots-pvp.robot.v1'
  const model = 'Argus'

  career.finish(career.start('normal'), true)
  data.set(quick, 'quick battle')
  data.set('vibe-robots-pvp.pilot.v1', JSON.stringify({ id: 'phantom', name: 'Луна 7' }))
  assert.equal(robotStorage.previousName(), 'Луна 7')
  assert.equal(robotStorage.read(), undefined)
  assert.equal(robotStorage.save({ model, name: '  Луна 7  ' }), true)
  assert.deepEqual(robotStorage.read(), { model, name: 'Луна 7' })
  assert.equal(robotStorage.save({ model, name: 'Искра' }), true)
  for (const name of ['', '   ', 'a'.repeat(21), 'A\u202eB', 42]) {
    assert.equal(robotStorage.save({ model, name }), false)
  }
  assert.equal(robotStorage.read().name, 'Искра')
  assert.equal(career.read().xp, 100)
  assert.equal(data.get(quick), 'quick battle')
  for (const enemy of ['Scout', 'Assault']) {
    data.set(key, JSON.stringify({ model: enemy, name: 'Лев' }))
    assert.equal(robotStorage.read(), undefined)
  }
  storage.setItem = () => { throw new Error('storage blocked') }
  assert.equal(robotStorage.save({ model, name: 'Лев' }), false)
})
