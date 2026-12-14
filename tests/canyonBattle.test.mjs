import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { AnimationMixer, BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Ray, Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { createCombatFeedback } = await import('../src/combat/createCombatFeedback.ts')
const { createCanyonBattle } = await import('../src/combat/patrol/createCanyonBattle.ts')
const { createAshfallBounds } = await import('../src/maps/ashfall/createAshfallBounds.ts')
const { canyonHeight } = await import('../src/maps/canyon/canyonHeight.ts')
const { createSentryStream } = await import('../src/combat/patrol/createSentryStream.ts')
const { hammerPhase } = await import('../src/combat/patrol/hammerPhase.ts')
const { createPatrolEmitter } = await import('../src/combat/patrol/createPatrolEmitter.ts')
const { ROLES } = await import('../src/combat/patrol/canyonSquads.ts')
const { createGuardianField } = await import('../src/combat/patrol/createGuardianField.ts')
hooks.deregister()

const at = (x, z) => new Vector3(x, canyonHeight(z) + .012, z)
const setup = options => {
  const bounds = createAshfallBounds('canyon')
  const battle = createCanyonBattle(bounds, options)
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

test('shots alert only the local squad and sentries pursue beyond their sector', () => {
  const { battle, advance } = setup()
  const squad = battle.groups[1]
  const guard = squad.members[2]

  battle.hitEnemy('Bullet', guard.id)
  advance(at(-5, 31), 100)
  assert.equal(squad.alert, true)
  assert.equal(battle.groups[2].alert, false)
  assert.ok(guard.position.distanceTo(guard.home) > 2)
  advance(at(0, 0), 360)
  assert.equal(squad.alert, true)
  assert.ok(guard.position.distanceTo(guard.home) > 10)
})

test('guardian keeps the field facing the player through attacks and preserves energy on respawn', () => {
  const { battle, advance } = setup()
  const [guardian] = battle.groups[4].members
  const { shield, position } = guardian
  const full = shield.energy
  const contact = new Vector3()
  const player = at(0, 203)
  const ray = new Ray(new Vector3(0, 2.5, 203), new Vector3(0, 0, 1))
  let fired = false

  assert.equal(shield.intersect(ray, contact), false)
  for (let frame = 0; frame < 150; frame++) {
    advance(player, 1)
    assert.ok(shield.intersect(ray, contact))
    fired ||= guardian.flash > 0
  }
  assert.ok(fired)
  ray.origin.x = 3.3
  assert.equal(shield.intersect(ray, contact), false)
  player.copy(position)
  player.x += 6
  advance(player, 1)
  ray.origin.set(player.x, 2.5, player.z)
  ray.direction.set(-1, 0, 0)
  assert.ok(shield.intersect(ray, contact))
  shield.absorb('Bullet', contact)
  battle.respawn(false)
  assert.equal(shield.active, false)
  assert.equal(shield.energy, full - 10)
  battle.respawn(true)
  assert.equal(shield.energy, full)
})

test('support repairs a damaged ally', () => {
  const { battle, advance } = setup()
  const [assault, wing] = battle.groups[3].members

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
  const { groups, targets } = createCanyonBattle(bounds)
  const scene = new Scene()
  const stream = createSentryStream({ scene, camera: new PerspectiveCamera(), bounds, groups, targets })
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

test('red warnings precede one hit with the new damage at every frame rate', () => {
  const damage = { scout: 230, assault: 320, sniper: 500, support: 210, guardian: 290 }

  for (const fps of [30, 60, 144]) {
    for (const [role, amount] of Object.entries(damage)) {
      const { battle } = setup()
      const opponent = battle.targets.find(unit => unit.role === role)
      const player = at(opponent.home.x, opponent.home.z - 8)
      let warned = false

      for (const unit of battle.targets) {
        unit.ready = unit === opponent
      }
      for (let frame = 0; frame < fps * 4 && battle.hp === 1000; frame++) {
        battle.update(player, 1 / fps)
        warned ||= opponent.charge > 0
      }
      assert.ok(warned, role)
      assert.equal(battle.hp, 1000 - amount, role)
    }
  }
})

test('sniper takes half maximum HP twice even with Reserve on every difficulty', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const { battle, advance } = setup({ difficulty, maxHp: 1100 })
    const [sniper, escort] = battle.groups[2].members
    const player = at(sniper.home.x, sniper.home.z - 16)

    escort.ready = false
    advance(player, 3 * 60)
    assert.equal(battle.hp, 550)
    advance(player, 3 * 60)
    assert.equal(battle.hp, 0)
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
    assert.equal(battle.hp, dash ? 1000 : 770)
  }
})

test('outpost crossfire leaves time to respond but punishes standing still', () => {
  const { battle, advance } = setup()
  const player = at(-6, 48)

  advance(player, 3 * 60)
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

test('Hammer pursues the player at the captured gates even after respawn', () => {
  const { battle, boss } = duelHammer(3500)
  const player = at(0, 220)

  for (let attempt = 0; attempt < 2; attempt++) {
    for (let frame = 0; frame < 60; frame++) {
      battle.update(player, 1 / 60)
    }
    assert.ok(boss.position.z < 249)
    battle.respawn(false)
  }
})

test('both scouts fire through the active field beyond normal scout range', () => {
  const { battle, advance } = setup()
  const [guardian, left, right] = battle.groups[4].members

  advance(at(0, 197), 140)
  assert.ok(guardian.shield.active)
  assert.equal(guardian.shield.energy, 400)
  assert.equal(battle.hp, 1000 - left.stats.damage - right.stats.damage)
})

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
  assert.equal(battle.hp, 560)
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

test('the citadel requests Hammer before capture while his combat stays locked', t => {
  const { battle, bounds } = setup()
  const { boss } = battle
  const requests = []
  const stream = createSentryStream({
    scene: new Scene(), camera: new PerspectiveCamera(), bounds, groups: battle.groups, targets: [boss]
  })

  t.mock.method(GLTFLoader.prototype, 'loadAsync', path => {
    requests.push(path)
    return new Promise(() => {})
  })
  stream.update(at(0, 220), 0)
  assert.deepEqual(requests, ['/assets/hammer/lod1.glb'])
  assert.equal(boss.deployed, false)
  stream.dispose()
})

test('canyon feedback reports actual bullet damage at the impact location even for late targets', () => {
  const feedback = createCombatFeedback(3)
  const { battle } = setup({ recordHit: feedback.recordHit })
  const unit = battle.groups[4].members[1]
  const { id, position, size } = unit
  const [first, second, last] = feedback.numbers

  battle.hitEnemy('Bullet', battle.boss.id)
  assert.equal(feedback.showing, false)
  battle.hitEnemy('Bullet', id)
  assert.equal(first.amount, 10)
  assert.equal(first.id, id)
  assert.equal(first.anchored, true)
  assert.equal(first.position.y, position.y + size.y)
  battle.hitEnemy('Bullet', id)
  assert.equal(second.amount, 10)
  unit.hp = 2
  battle.hitEnemy('Bullet', id)
  assert.equal(last.amount, 2)
  position.z += 8
  assert.equal(first.position.z, unit.home.z)
  feedback.update(1)
  assert.equal(feedback.showing, false)
})

test('patrol emitters follow animated LOD1 mounts and keep the same barrel through each flash', async () => {
  for (const role of Object.keys(ROLES)) {
    const file = readFileSync(new URL('../public/assets/' + role + '/lod1.glb', import.meta.url))
    const { scene, animations } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const mixer = new AnimationMixer(scene)
    const emitter = createPatrolEmitter(scene, role)
    const first = new Vector3()
    const point = new Vector3()
    const paired = role === 'scout' || role === 'support'

    mixer.clipAction(animations.find(({ name }) => name === 'Attack') ?? animations[0]).play()
    mixer.update(.15)
    emitter(first, false)
    assert.ok(first.z > .5, role)
    emitter(point, true)
    assert.ok(first.equals(point), role)
    emitter(point, true)
    assert.ok(first.equals(point), role)
    emitter(point, false)
    assert.equal(first.distanceTo(point) > .1, paired, role)
    scene.rotation.y = Math.PI
    scene.position.set(2, 1, 4)
    first.copy(point).applyEuler(scene.rotation).add(scene.position)
    emitter(point, true)
    assert.ok(first.distanceTo(point) < 1e-5, role)
    scene.getObjectByName('Chest').position.y += .25
    emitter(point, true)
    assert.ok(first.distanceTo(point) > .2, role)
  }
})

test('Guardian field stays fully deployed during walk and attack clips', async () => {
  const file = readFileSync(new URL('../public/assets/guardian/lod1.glb', import.meta.url))
  const { scene, animations } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
  const mixer = new AnimationMixer(scene)
  const { battle } = setup()
  const [{ shield }] = battle.groups[4].members
  const barrier = scene.getObjectByName('Barrier')
  const updateField = createGuardianField(scene, shield)
  const origin = new Vector3()
  const expected = new Vector3()
  const contact = new Vector3()
  const ray = new Ray()

  scene.position.set(2, 1, 211)
  scene.rotation.y = .7
  barrier.getWorldPosition(expected)
  updateField()
  assert.equal(barrier.scale.x, 0)
  shield.raise(scene.position, scene.rotation.y)
  for (const name of ['Walk', 'Attack', 'Idle']) {
    mixer.stopAllAction()
    mixer.clipAction(animations.find(clip => clip.name === name)).play()
    for (let frame = 0; frame < 60; frame++) {
      mixer.update(1 / 60)
      updateField()
      barrier.getWorldPosition(origin)
      assert.ok(origin.distanceTo(expected) < 1e-5)
      assert.ok(Math.abs(barrier.scale.x - 1) < 1e-5)
      ray.direction.subVectors(scene.position, origin).setY(0).normalize()
      ray.origin.copy(origin).addScaledVector(ray.direction, -5)
      assert.ok(shield.intersect(ray, contact))
      assert.ok(contact.distanceTo(origin) < .04)
    }
  }
})

test('Hammer stays visible at the gates through capture and respawn even if LOD fails', async t => {
  const { battle, bounds, advance, destroy } = setup()
  const { boss } = battle
  const scene = new Scene()
  const player = at(0, 220)
  const labels = { append() {}, ownerDocument: { createElement: () => ({ style: {}, remove() {} }) } }
  const stream = createSentryStream({ scene, camera: new PerspectiveCamera(), bounds, labels, groups: battle.groups, targets: [boss] })
  const file = readFileSync(new URL('../public/assets/hammer/hammer.glb', import.meta.url))
  const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')

  t.after(() => stream.dispose())
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async path => {
    if (path === '/assets/hammer/hammer.glb') {
      return asset
    }
    throw new Error('LOD unavailable')
  })
  boss.ready = false
  stream.update(player, 0)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(stream.update(player, 0), '')
  const model = scene.getObjectByName('Front')

  assert.ok(model)
  model.traverseAncestors(parent => assert.equal(parent.visible, true))
  assert.equal(boss.ready, true)
  assert.equal(boss.deployed, false)
  destroy(boss)
  assert.equal(boss.hp, boss.stats.hp)
  for (const position of [at(-6, 48), at(8, 144), player]) {
    battle.guards.members.forEach(destroy)
    advance(position, 180)
  }
  assert.equal(boss.deployed, true)
  for (let attempt = 0; attempt < 2; attempt++) {
    advance(player, 60)
    stream.update(player, 1 / 60)
    assert.ok(boss.position.z < 249)
    model.traverseAncestors(parent => assert.equal(parent.visible, true))
    battle.respawn(false)
  }
})

test('each capture blocks bypasses until three seconds and stays open after respawn', () => {
  const { battle, advance, destroy } = setup()
  const first = battle.barrierZ

  for (const [x, z] of [[-6, 48], [8, 144], [0, 220]]) {
    const wall = battle.barrierZ

    assert.ok(wall > z + 3)
    battle.guards.members.forEach(destroy)
    advance(at(x, z), 179)
    for (const side of [-18, 0, 18]) {
      const player = at(side, z + 30)
      const step = new Vector3(1, 0, 30)

      player.y += 12
      battle.separate(player, step)
      assert.ok(player.z < wall && player.z >= z + 3)
      assert.equal(player.z - step.z, z)
      assert.equal(step.x, 1)
    }
    advance(at(x, z), 1)
    battle.respawn(false)
    assert.notEqual(battle.barrierZ, wall)
  }
  assert.equal(battle.barrierZ, undefined)
  battle.respawn(true)
  assert.equal(battle.barrierZ, first)
})
