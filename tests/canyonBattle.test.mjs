import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { createCanyonBattle } = await import('../src/combat/patrol/createCanyonBattle.ts')
const { createAshfallBounds } = await import('../src/maps/ashfall/createAshfallBounds.ts')
const { canyonHeight } = await import('../src/maps/canyon/canyonHeight.ts')
const { createSentryStream } = await import('../src/combat/patrol/createSentryStream.ts')
const { hammerPhase } = await import('../src/combat/patrol/hammerPhase.ts')
hooks.deregister()

const at = (x, z) => new Vector3(x, canyonHeight(z) + .012, z)
const setup = () => {
  const bounds = createAshfallBounds('canyon')
  const battle = createCanyonBattle(bounds)
  const advance = (player, frames) => {
    for (let i = 0; i < frames; i++) {
      battle.update(player, 1 / 60)
    }
  }
  const destroy = unit => {
    for (let i = 0; i < Math.ceil(unit.stats.hp / 14); i++) {
      battle.hitEnemy('Rocket', unit.id)
    }
  }

  for (const unit of battle.targets) {
    unit.ready = true
  }
  return { battle, bounds, advance, destroy }
}

test('all patrol legs are navigable and the entrance stays safe', () => {
  const { battle, bounds, advance } = setup()

  assert.equal(battle.targets.length, 13)
  for (const { home, patrol, role } of battle.targets) {
    assert.ok(bounds.routes.walkable(home, patrol), role)
    const probe = home.clone()
    bounds.constrain(probe, new Vector3())
    assert.deepEqual(probe, home)
  }
  advance(at(0, 0), 180)
  assert.ok(battle.targets[0].position.x > -6)
  assert.equal(battle.hp, 1000)
  assert.equal(battle.groups.some(group => group.alert), false)
})

test('shots alert only the local squad and sentries return when the player leaves', () => {
  const { battle, advance } = setup()
  const squad = battle.groups[1]
  const guard = squad.members[2]

  battle.hitEnemy('Bullet', guard.id)
  advance(at(-5, 31), 100)
  assert.equal(squad.alert, true)
  assert.equal(battle.groups[2].alert, false)
  assert.ok(guard.position.distanceTo(guard.home) > 2)
  advance(at(0, 0), 360)
  assert.equal(squad.alert, false)
  assert.ok(guard.position.distanceTo(guard.home) < .25)
})

test('guardian protects nearby scouts and support repairs a damaged ally', () => {
  const { battle, advance, destroy } = setup()
  const [guardian, scout] = battle.groups[4].members
  const [assault, wing] = battle.groups[3].members

  advance(at(0, 203), 1)
  battle.hitEnemy('Bullet', scout.id)
  assert.equal(scout.hp, scout.stats.hp - 3)
  destroy(guardian)
  advance(at(0, 203), 1)
  battle.hitEnemy('Bullet', scout.id)
  assert.equal(scout.hp, scout.stats.hp - 13)
  battle.hitEnemy('Rocket', wing.id)
  advance(at(5, 139), 180)
  assert.ok(wing.hp > assault.stats.hp - 48)
})

test('capture is continuous, checkpoints persist and a fresh run restores the garrison', () => {
  const { battle, advance, destroy } = setup()
  const outpost = at(-6, 48)

  advance(outpost, 180)
  assert.equal(battle.checkpoint, undefined)
  battle.guards.members.forEach(destroy)
  advance(outpost, 120)
  advance(at(-1, 48), 1)
  advance(outpost, 120)
  assert.equal(battle.checkpoint, undefined)
  advance(outpost, 60)
  assert.equal(battle.checkpoint.z, 48)
  advance(at(4, 135), 60 * 100)
  assert.equal(battle.hp, 0)
  battle.respawn(false)
  assert.equal(battle.hp, 1000)
  assert.equal(battle.checkpoint.z, 48)
  assert.ok(battle.groups[1].members.every(unit => unit.hp === 0))
  battle.guards.members.forEach(destroy)
  advance(at(8, 144), 180)
  assert.equal(battle.checkpoint.z, 144)
  advance(at(-5, 182), 1)
  assert.equal(battle.supplied, true)
  battle.guards.members.forEach(destroy)
  advance(at(0, 220), 180)
  assert.equal(battle.over, false)
  destroy(battle.boss)
  assert.equal(battle.victory, true)
  assert.ok(battle.groups[0].members[0].hp > 0)
  battle.respawn(true)
  assert.equal(battle.victory, false)
  assert.equal(battle.checkpoint, undefined)
  assert.ok(battle.targets.every(unit => unit.hp === unit.stats.hp))
})

test('Hammer joins after the gates and a timed jump avoids his stomp', () => {
  const { battle, advance, destroy } = setup()

  destroy(battle.boss)
  assert.equal(battle.boss.hp, battle.boss.stats.hp)
  for (const [x, z] of [[-6, 48], [8, 144], [0, 220]]) {
    battle.guards.members.forEach(destroy)
    advance(at(x, z), 180)
  }
  const player = at(0, 246)

  assert.equal(battle.boss.deployed, true)
  advance(player, 120)
  assert.ok(battle.boss.charge > 0)
  player.y += 1.4
  advance(player, 35)
  assert.equal(battle.hp, 1000)
  player.y -= 1.4
  advance(player, 135)
  assert.equal(battle.hp, 600)
})

test('sniper backs away and a telegraphed shot misses a moving player', () => {
  const { battle, advance } = setup()
  const sniper = battle.groups[2].members[0]
  const player = at(5, 86)

  battle.groups[2].members[1].ready = false
  advance(player, 30)
  assert.ok(sniper.position.z > sniper.home.z)
  advance(player, 75)
  assert.ok(sniper.charge > 0)
  player.x += 4
  advance(player, 64)
  assert.equal(battle.hp, 1000)
})

test('the stream shares role loads and discards models that arrive after leaving a sector', async t => {
  const bounds = createAshfallBounds('canyon')
  const { targets } = createCanyonBattle(bounds)
  const scene = new Scene()
  const stream = createSentryStream({ scene, camera: new PerspectiveCamera(), bounds, targets })
  const requests = []
  const loads = []
  let disposed = 0

  t.mock.method(GLTFLoader.prototype, 'loadAsync', path => {
    requests.push(path)
    return new Promise(resolve => {
      loads.push(() => {
        const root = new Group()
        const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())

        mesh.geometry.addEventListener('dispose', () => disposed++)
        root.add(mesh)
        resolve({ scene: root })
      })
    })
  })
  stream.update(at(0, 0), 0)
  stream.update(at(0, 0), 0)
  assert.deepEqual(requests, ['/assets/scout/lod1.glb'])
  stream.update(at(0, 125), 0)
  assert.equal(requests.includes('/assets/hammer/lod1.glb'), false)
  loads[0]()
  await Promise.resolve()
  assert.equal(disposed, 1)
  stream.dispose()
  for (const complete of loads.slice(1)) {
    complete()
  }
  await Promise.resolve()
  assert.equal(disposed, requests.length)
  assert.equal(scene.children.length, 0)
})

test('quiet patrols walk at quarter pace and resume full pursuit speed on alert', () => {
  for (const fps of [30, 60, 144]) {
    const { battle } = setup()
    const scout = battle.targets[0]
    const player = at(0, 0)

    for (let frame = 0; frame < fps * 2; frame++) {
      battle.update(player, 1 / fps)
    }
    assert.ok(Math.abs(scout.position.distanceTo(scout.home) - 1.95) < 1e-6)
    assert.equal(scout.walkScale, .25)
    battle.hitEnemy('Bullet', scout.id)
    const start = scout.position.clone()

    for (let frame = 0; frame < fps; frame++) {
      battle.update(player, 1 / fps)
    }
    assert.ok(Math.abs(scout.position.distanceTo(start) - 3.9) < 1e-6)
    assert.equal(scout.walkScale, 1)
  }
})

test('each ordinary sentry alone defeats an exposed full-health Argus in 9–15 seconds', () => {
  for (const fps of [30, 60, 144]) {
    for (const role of ['scout', 'assault', 'sniper', 'support', 'guardian']) {
      const { battle } = setup()
      const opponent = battle.targets.find(unit => unit.role === role)
      const player = at(opponent.home.x, opponent.home.z - 8)
      let frames = 0

      for (const unit of battle.targets) {
        unit.ready = unit === opponent
      }
      while (battle.hp > 0 && frames < fps * 15) {
        battle.update(player, 1 / fps)
        frames++
      }
      assert.equal(battle.hp, 0, role)
      assert.ok(frames >= fps * 9, role)
    }
  }
})

test('a normal sidestep is tracked but a late dash avoids the scout shot', () => {
  for (const dash of [false, true]) {
    const { battle, advance } = setup()
    const player = at(-6, 13)

    advance(player, 60)
    for (let frame = 1; frame <= 36; frame++) {
      player.x += (dash && frame > 15 ? 12 : 3.5) / 60
      battle.update(player, 1 / 60)
    }
    assert.equal(battle.hp, dash ? 1000 : 885)
  }
})

test('outpost crossfire leaves time to respond but punishes standing still', () => {
  const { battle, advance } = setup()
  const player = at(-6, 48)

  advance(player, 5 * 60)
  assert.ok(battle.hp > 0 && battle.hp < 500)
  advance(player, 3 * 60)
  assert.equal(battle.hp, 0)
})

const duelHammer = hp => {
  const { battle, advance, destroy } = setup()
  const { boss } = battle

  for (const [x, z] of [[-6, 48], [8, 144], [0, 220]]) {
    battle.guards.members.forEach(destroy)
    advance(at(x, z), 180)
  }
  boss.hp = hp
  boss.cooldown = 0
  return { battle, boss }
}

test('Hammer phase thresholds, opening shot and full reset', () => {
  const { battle, boss } = duelHammer(3500)
  const player = at(0, 238)

  assert.equal(hammerPhase(2276), 1)
  assert.equal(hammerPhase(2275), 2)
  assert.equal(hammerPhase(1050), 2)
  assert.equal(hammerPhase(1049), 3)
  for (let i = 0; i < 40; i++) {
    battle.update(player, 1 / 60)
  }
  assert.equal(boss.hammer.move, 'shot')
  assert.equal(battle.hp, 780)
  boss.hp = 1000
  battle.respawn(true)
  assert.equal(boss.hp, 3500)
  assert.equal(boss.deployed, false)
})

test('a telegraphed dash commits to its original lane and resets when returning to a checkpoint', () => {
  const { battle, boss } = duelHammer(2200)
  const player = at(0, 238)

  battle.update(player, .01)
  assert.equal(boss.hammer.move, 'dash')
  player.x += 8
  for (let i = 0; i < 75; i++) {
    battle.update(player, .01)
  }
  assert.ok(boss.hammer.rushing)
  for (let i = 0; i < 25; i++) {
    battle.update(player, .01)
  }
  assert.equal(boss.position.x, 0)
  assert.ok(boss.position.z < 246)
  battle.respawn(false)
  assert.equal(boss.hammer.rushing, false)
  assert.equal(boss.hp, 2200)
  assert.deepEqual(boss.position, boss.home)
})

test('double stomp leaves time for two jumps, and rage shortens the warning', () => {
  for (const fps of [30, 60, 144]) {
    for (const [hp, wait, gap] of [[2200, 1.1, 1.4], [900, .85, 1.2]]) {
      const { battle, boss } = duelHammer(hp)
      const player = at(0, 246)
      const hits = []

      for (let frame = 0; frame < fps * 3 && hits.length < 2; frame++) {
        const before = battle.hp
        battle.update(player, 1 / fps)
        if (before !== battle.hp) {
          hits.push(frame / fps)
        }
      }
      assert.equal(boss.hammer.move, 'repeat')
      assert.equal(battle.hp, 200)
      assert.ok(Math.abs(hits[0] - wait) <= 1 / fps)
      assert.ok(Math.abs(hits[1] - hits[0] - gap) <= 1 / fps)
    }
  }
})
