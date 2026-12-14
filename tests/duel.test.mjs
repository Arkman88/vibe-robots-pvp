import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const localModule = /^\.{1,2}\/([.\w]+\/)*\w+$/.test(specifier) && context.parentURL?.endsWith('.ts')

    return next(localModule ? specifier + '.ts' : specifier, context)
  }
})
const { createArgusAmmo } = await import('../src/robots/argus/weapons/createArgusAmmo.ts')
const { createCombatModules } = await import('../src/combat/createCombatModules.ts')
const { createCanyonBattle } = await import('../src/combat/patrol/createCanyonBattle.ts')
const { createDuel } = await import('../src/combat/createDuel.ts')
const { createRobotAnimation } = await import('../src/robots/animation/createRobotAnimation.ts')
const { createModuleRack } = await import('../src/robots/argus/createModuleRack.ts')
const { createModuleEffects } = await import('../src/effects/createModuleEffects.ts')
const { loadAshfallAssets } = await import('../src/maps/ashfall/loadAshfallAssets.ts')
const { createAshfallBounds } = await import('../src/maps/ashfall/createAshfallBounds.ts')
const { createGameStorage } = await import('../src/storage/createGameStorage.ts')
const { createCombatFeedback } = await import('../src/combat/createCombatFeedback.ts')
const { createArgusManeuver } = await import('../src/robots/argus/createArgusManeuver.ts')
const { createPlayerController } = await import('../src/player/createPlayerController.ts')
const { createDamageVisuals } = await import('../src/effects/createDamageVisuals.ts')
const { createEnemyRoute } = await import('../src/ai/createEnemyRoute.ts')
const { createEnemySquad } = await import('../src/ai/createEnemySquad.ts')
const { createEnemy } = await import('../src/ai/createEnemy.ts')
const { createArgusEffects } = await import('../src/robots/argus/weapons/createArgusEffects.ts')
const load = name => {
  const file = readFileSync(new URL('../public/assets/' + name + '.glb', import.meta.url))

  return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
}
const argus = await load('nvidra-argus/argus')
const argusRoster = wreck => Array(3).fill({ robot: 'Argus', model: argus.scene, animations: argus.animations, wreck })
const district = await load('ashfall/district')
const mockSounds = t => {
  const sounds = []
  const tracks = []

  globalThis.Audio = class {
    constructor(src) {
      this.volume = 1
      this.src = src
      tracks.push(this)
    }
    pause() {
      this.paused = true
    }
  }
  t.after(() => { delete globalThis.Audio })
  return { sounds, tracks }
}

const setup = (t, map = district.scene, effectsVolume, difficulty) => {
  const { sounds, tracks } = mockSounds(t)
  const scene = new Scene()
  const bounds = createAshfallBounds()
  const hits = []
  const duel = createDuel(health => hits.push(health))
  const enemy = createEnemy({ robot: 'Argus', wreck: new Object3D(), difficulty, id: 0, scene, model: argus.scene, animations: argus.animations, bounds, duel,
    district: map, effectsVolume, audible: () => true, play: track => {
      track.paused = false
      sounds.push(track.src.split('/').at(-1))
    }
  })
  const player = new Object3D()
  const run = seconds => {
    for (let frame = 0; frame < seconds * 60 && duel.active; frame++) {
      enemy.update(player.position, 1 / 60)
    }
  }

  return { sounds, tracks, hits, scene, duel, enemy, player, run }
}

const { createCanyonWalker } = await import('../src/modelViewer/createCanyonWalker.ts')
hooks.deregister()

test('enemy waits, fires a burst and stops after defeat', t => {
  const { duel, enemy, hits, run, scene } = setup(t)

  run(10)
  assert.equal(hits.length, 0)
  duel.start()
  run(2)
  assert.deepEqual(hits.map(({ player }) => player), [996, 992, 988, 984, 980])
  run(120)
  assert.equal(hits.at(-1).player, 0)
  assert.equal(duel.over, true)
  duel.hitEnemy('Rocket', 0)
  assert.equal(hits.at(-1).enemies[0], 500)
  duel.reset()
  assert.deepEqual(hits.at(-1), { player: 1000, enemies: [500] })
  assert.equal(duel.active, false)
  enemy.dispose()
  assert.equal(scene.children.length, 0)
})

test('victory blocks further damage', () => {
  const hits = []
  const duel = createDuel(health => hits.push(health))

  for (let i = 0; i < 46; i++) {
    duel.hitEnemy('Rocket', 0)
  }
  duel.hitPlayer('Bullet', 0)
  assert.ok(duel.victory)
  assert.deepEqual(hits.at(-1), { player: 1000, enemies: [0] })
})

test('Argus shots respect cover and rockets deal damage only on arrival', t => {
  const { duel, enemy, hits, scene } = setup(t)
  const camera = new PerspectiveCamera(58, 1, .1, 80)
  const ammo = createArgusAmmo()
  const sensor = argus.scene.getObjectByName('Sensor')
  const target = enemy.hitbox.getCenter(new Vector3())
  const shots = []
  const impacts = []
  const effects = createArgusEffects({
    onShot: rocket => shots.push(rocket),
    ammo, aim: camera, damage: duel.hitEnemy, sensor, duel, scene, district: district.scene, targets: [enemy],
    audible: () => true,
    play: ({ src, volume, playbackRate }) => {
      if (src.endsWith('/armor-hit.ogg')) {
        assert.equal(playbackRate, 2)
        impacts.push(volume)
      }
    }
  })

  camera.position.set(22, 1, 12)
  camera.lookAt(target)
  effects.burst()
  effects.endBurst()
  assert.equal(hits.length, 0)
  assert.deepEqual(impacts, [])
  camera.position.set(0, 4, -8)
  camera.lookAt(target)
  effects.burst()
  effects.endBurst()
  effects.launch()
  assert.equal(impacts.length, 1)
  assert.ok(impacts[0] > 0 && impacts[0] < .5)
  assert.equal(hits.at(-1).enemies[0], 496)
  for (let i = 0; i < 60; i++) {
    effects.update(1 / 60)
  }
  assert.equal(impacts.length, 2)
  assert.ok(impacts[1] > 0 && impacts[1] < .5)
  assert.equal(hits.at(-1).enemies[0], 474)
  assert.deepEqual(shots, [false, false, true])
  ammo.reset()
  assert.deepEqual(ammo.getSnapshot(), { rounds: 50, rockets: 6, gunTime: 0, rocketTime: 0 })
  effects.dispose()
  enemy.dispose()
  assert.equal(scene.children.length, 0)
})

test('contact keeps the player outside the enemy and preserves actual displacement', t => {
  const { enemy, player } = setup(t)
  const delta = new Vector3(0, 0, 2)

  player.position.set(-1.35, .012, 11)
  enemy.separate(player.position, delta, 2)
  assert.equal(player.position.z, 10)
  assert.equal(delta.z, 1)
  enemy.dispose()
})

test('smoke starts strictly below half health for either robot and clears on reset', () => {
  const scene = new Scene()
  const damage = createDamageVisuals(scene)
  const [particles] = scene.children
  const player = new Object3D()
  const enemy = new Object3D()

  damage.update(.1, player, 500, 2, [{ model: enemy, height: 3, hp: 250 }])
  assert.equal(particles.count, 0)
  damage.update(.1, player, 499, 2, [{ model: enemy, height: 3, hp: 250 }])
  assert.equal(particles.count, 1)
  damage.reset()
  damage.update(.1, player, 500, 2, [{ model: enemy, height: 3, hp: 249 }])
  assert.equal(particles.count, 1)
  damage.dispose()
  assert.equal(scene.children.length, 0)
})

test('victory leaves the player active and swaps the enemy for a removable wreck', async t => {
  const { scene, enemy, duel, player } = setup(t)
  const damage = createDamageVisuals(scene)
  const wreck = await load('nvidra-argus/wreck')

  for (let i = 0; i < 46; i++) {
    duel.hitEnemy('Rocket', 0)
  }
  assert.equal(duel.victory, true)
  assert.equal(duel.defeated, false)
  damage.destroy(enemy.model, wreck.scene)
  enemy.destroy()
  assert.equal(enemy.hitbox.isEmpty(), true)
  assert.equal(enemy.model.visible, false)
  assert.equal(wreck.scene.parent, scene)
  assert.equal(wreck.scene.position.equals(enemy.model.position), true)
  assert.equal(player.visible, true)
  damage.reset()
  duel.reset()
  assert.equal(wreck.scene.parent, null)
  assert.equal(duel.victory, false)
  damage.dispose()
  enemy.dispose()
})

test('Argus can start, change and stop movement during a sustained burst', async t => {
  const { scene, animations } = await load('nvidra-argus/argus')
  const canvas = new EventTarget()
  const camera = new PerspectiveCamera()
  const arms = scene.getObjectByName('Arms')
  const chest = scene.getObjectByName('Chest')
  const initial = arms.position.clone()
  const target = new Vector3(0, 2, -10)
  const walking = []
  const footfalls = []
  const effects = {
    firing: false,
    burst() {
      this.firing = true
      return true
    },
    endBurst() {
      this.firing = false
    },
    update() {},
    dispose() {}
  }
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }))

  globalThis.window = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  canvas.focus = () => {}
  const controller = createPlayerController({
    scene: new Scene(), model: scene, animations, effects, camera, canvas,
    onStep: rate => footfalls.push(rate), onWalk: moving => walking.push(moving)
  })

  t.after(() => {
    controller.dispose()
    delete globalThis.window
    delete globalThis.document
  })
  canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }))
  for (const [code, x, z] of [['KeyW', 0, -1], ['KeyD', 1, 0], ['KeyS', 0, 1], ['KeyA', -1, 0]]) {
    key('keydown', code)
    for (let frame = 0; frame < 60; frame++) {
      const delta = controller.update(1 / 60, false)

      controller.turnTowardsAim(target, 1 / 60)
      if (frame === 59) {
        assert.ok(Math.abs(delta.x * x + delta.z * z - 3.5 / 60) < .00001)
      }
      if (frame === 14) {
        assert.ok(arms.position.distanceTo(initial) > .05)
      }
    }
    assert.ok(scene.getWorldDirection(new Vector3()).dot(new Vector3(x, 0, z)) > .999)
    assert.ok(chest.getWorldDirection(new Vector3()).dot(target.clone().sub(scene.position).setY(0).normalize()) > .995)
    key('keyup', code)
  }
  key('keydown', 'KeyS')
  key('keydown', 'KeyD')
  for (let frame = 0; frame < 60; frame++) {
    controller.update(1 / 60, false)
    controller.turnTowardsAim(target, 1 / 60)
  }
  assert.ok(scene.getWorldDirection(new Vector3()).dot(new Vector3(1, 0, 1).normalize()) > .999)
  assert.ok(chest.getWorldDirection(new Vector3()).dot(target.clone().sub(scene.position).setY(0).normalize()) > .995)
  key('keyup', 'KeyS')
  key('keyup', 'KeyD')
  assert.ok(controller.update(.01, false).length() > 0)
  target.set(10, 2, 0).add(scene.position)
  for (let frame = 0; frame < 30; frame++) {
    controller.update(1 / 60, false)
    controller.turnTowardsAim(target, 1 / 60)
  }
  assert.ok(scene.getWorldDirection(new Vector3()).dot(new Vector3(1, 0, 1).normalize()) > .999)
  assert.ok(chest.getWorldDirection(new Vector3()).x > .99)
  assert.equal(effects.firing, true)
  assert.deepEqual(walking, [true, false])
  window.dispatchEvent(Object.assign(new Event('mouseup'), { button: 0 }))
  assert.equal(effects.firing, false)
  for (let frame = 0; frame < 40; frame++) {
    controller.update(1 / 60, false)
    controller.turnTowardsAim(target, 1 / 60)
  }
  assert.ok(arms.position.distanceTo(initial) < .00001)
  footfalls.length = 0
  for (let tap = 0; tap < 10; tap++) {
    key('keydown', 'KeyW')
    controller.update(.02, false)
    controller.turnTowardsAim(target, .02)
    key('keyup', 'KeyW')
    for (let frame = 0; frame < 5; frame++) {
      controller.update(.08, false)
      controller.turnTowardsAim(target, .08)
    }
  }
  assert.ok(footfalls.length <= 1)
  walking.length = 0
  key('keydown', 'KeyW')
  for (let frame = 0; frame < 30; frame++) {
    controller.update(1 / 60, false)
    controller.turnTowardsAim(target, 1 / 60)
  }
  assert.ok(Math.abs(footfalls.at(-1) - 3.5 / 1.588) < .00001)
  controller.update(1 / 60, false).setScalar(0)
  controller.turnTowardsAim(target, 1 / 60)
  assert.deepEqual(walking, [true, false])
})

test('Shift slides sideways in a crouch without footsteps and respects cooldown', async t => {
  const { scene, animations } = await load('nvidra-argus/argus')
  const canvas = new EventTarget()
  const camera = new PerspectiveCamera()
  const pelvis = scene.getObjectByName('Pelvis')
  const knee = scene.getObjectByName('KneeL')
  const foot = scene.getObjectByName('FootL')
  const target = new Vector3(0, 2, -20)
  const height = pelvis.position.y
  const world = new Scene()
  const sounds = []
  const sole = foot.getWorldPosition(new Vector3()).y
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }))
  const frame = () => {
    controller.update(1 / 60, false)
    controller.turnTowardsAim(target, 1 / 60)
  }

  globalThis.window = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  globalThis.HTMLButtonElement = class {}
  const controller = createPlayerController({
    scene: world, onActionSound: action => sounds.push(action), model: scene, animations, camera, canvas,
    onWalk: moving => assert.equal(moving, false),
    onStep: () => assert.fail('footstep during slide')
  })

  t.after(() => {
    controller.dispose()
    delete globalThis.window
    delete globalThis.document
    delete globalThis.HTMLButtonElement
  })
  const jets = scene.getObjectByName('Chest').children.filter(child => child.isMesh)

  assert.equal(jets.length, 2)
  key('keydown', 'KeyD')
  key('keydown', 'ShiftLeft')
  key('keyup', 'KeyD')
  key('keyup', 'ShiftLeft')
  for (let i = 0; i < 30; i++) {
    frame()
    if (i === 14) {
      assert.ok(Math.abs(scene.position.x - 2.5) < 1e-6)
      assert.ok(jets.every(jet => jet.visible))
      assert.ok(world.children[0].count > 0)
      assert.ok(pelvis.position.y < height - .3)
      assert.ok(knee.rotation.x > .7)
      assert.ok(Math.abs(foot.getWorldPosition(new Vector3()).y - sole) < .04)
      assert.ok(scene.getWorldDirection(new Vector3()).x > .99)
    }
  }
  assert.ok(Math.abs(scene.position.x - 5) < 1e-6)
  assert.ok(Math.abs(pelvis.position.y - height) < .04)
  key('keydown', 'ShiftLeft')
  key('keyup', 'ShiftLeft')
  for (let i = 30; i < 240; i++) {
    frame()
  }
  assert.ok(jets.every(jet => jet.visible === false))
  assert.equal(world.children[0].count, 0)
  assert.deepEqual(sounds, ['Dash'])
  assert.equal(scene.position.z, 0)
  key('keydown', 'ShiftRight')
  frame()
  assert.ok(scene.position.z < 0)
})

for (const fps of [30, 60, 144]) {
  test(`Space jumps once, tucks the legs and lands at spawn height at ${fps} fps`, async t => {
    const { scene, animations } = await load('nvidra-argus/argus')
    const canvas = new EventTarget()
    const camera = new PerspectiveCamera()
    const pelvis = scene.getObjectByName('Pelvis')
    const knee = scene.getObjectByName('KneeL')
    const height = pelvis.position.y
    const target = new Vector3(0, 2, -20)
    const world = new Scene()
    const sounds = []
    const ground = .012
    const press = code => {
      window.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false }))
      window.dispatchEvent(Object.assign(new Event('keyup'), { code }))
    }
    let peak = 0
    let shake = 0

    globalThis.window = new EventTarget()
    globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
    globalThis.HTMLButtonElement = class {}
    scene.position.y = ground
    const controller = createPlayerController({
      scene: world, onActionSound: action => sounds.push(action), model: scene, animations, camera, canvas,
      onWalk: moving => assert.equal(moving, false),
      onStep: () => assert.fail('footstep during jump')
    })

    t.after(() => {
      controller.dispose()
      delete globalThis.window
      delete globalThis.document
      delete globalThis.HTMLButtonElement
    })
    press('Space')
    for (let frame = 1; frame <= fps * 2; frame++) {
      controller.update(1 / fps, false)
      controller.turnTowardsAim(target, 1 / fps)
      shake = Math.max(shake, Math.abs(controller.cameraOffset))
      peak = Math.max(peak, scene.position.y - ground)
      if (frame === Math.round(.07 * fps) || frame === Math.round(1.04 * fps)) {
        assert.ok(pelvis.position.y < height - .2)
      }
      if (frame === Math.round(.54 * fps)) {
        assert.ok(knee.rotation.x > .5)
        press('Space')
        press('ShiftLeft')
      }
      if (frame === fps) {
        assert.ok(world.children[0].count > 0)
      }
      if (frame >= fps) {
        assert.ok(Math.abs(scene.position.y - ground) < 1e-8)
      }
    }
    assert.deepEqual(sounds, ['Jump', 'Landing'])
    assert.ok(shake > .07 && shake < .15)
    assert.equal(controller.cameraOffset, 0)
    assert.equal(world.children[0].count, 0)
    assert.ok(Math.abs(peak - 1.5) < .005)
    assert.equal(scene.position.z, 0)
    assert.ok(Math.abs(pelvis.position.y - height) < .04)
  })
}

test('enemy rockets deal 22 on arrival and play launch and impact separately', t => {
  const { duel, enemy, run, sounds, tracks } = setup(t)

  duel.start()
  run(1.5)
  assert.equal(tracks[0].loop, true)
  assert.equal(tracks[0].paused, false)
  enemy.silence()
  assert.equal(tracks[0].paused, true)
  run(.9)
  assert.equal(duel.playerHp, 980)
  assert.equal(sounds.filter(sound => sound === 'armor-hit.ogg').length, 5)
  assert.equal(sounds.at(-1), 'missile-launch.ogg')
  run(.4)
  assert.equal(duel.playerHp, 958)
  assert.deepEqual(sounds.slice(-2), ['missile-impact.ogg', 'armor-hit.ogg'])
  assert.equal(tracks[4].volume, .5)
  assert.equal(tracks[4].playbackRate, 2)
  assert.ok(tracks[2].volume > tracks[1].volume)
  enemy.destroy()
  assert.ok(tracks.every(({ paused }) => paused))
  enemy.dispose()
})

test('a sidestep dodges the remaining burst and a rocket in flight', t => {
  const { duel, enemy, player, run, sounds } = setup(t)

  duel.start()
  run(1.5)
  player.position.x = 3
  run(.9)
  assert.equal(sounds.at(-1), 'missile-launch.ogg')
  player.position.x = 0
  run(.5)
  assert.equal(duel.playerHp, 996)
  enemy.dispose()
})

test('cover blocks both enemy attacks and the AI reloads after 50 shots', t => {
  const wall = new Mesh(new BoxGeometry(10, 6, 1), new MeshBasicMaterial())
  wall.position.set(0, 2, 4)
  const { duel, enemy, run, sounds } = setup(t, wall)

  duel.start()
  run(17)
  assert.equal(duel.playerHp, 1000)
  assert.equal(sounds.filter(sound => sound === 'machine-gun.ogg').length, 10)
  assert.ok(sounds.includes('machine-gun-reload.ogg'))
  assert.ok(sounds.includes('missile-impact.ogg'))
  run(2)
  assert.ok(sounds.filter(sound => sound === 'machine-gun.ogg').length > 10)
  enemy.dispose()
  wall.geometry.dispose()
  wall.material.dispose()
})

test('enemy gun volume follows distance during the same burst', t => {
  const { duel, enemy, player, run, tracks, sounds } = setup(t)
  const [gun] = tracks

  duel.start()
  run(1.5)
  const initial = gun.volume

  player.position.z = 4
  run(.1)
  assert.ok(gun.volume > initial && gun.volume < 1)
  player.position.z = -3
  run(.1)
  assert.ok(gun.volume > 0 && gun.volume < initial)
  assert.equal(sounds.filter(sound => sound === 'machine-gun.ogg').length, 1)
  enemy.dispose()
})

test('combat feedback separates impacts, clamps lethal damage and clears on restart', () => {
  const feedback = createCombatFeedback()
  const duel = createDuel(feedback.record)

  feedback.shot(false)
  assert.ok(feedback.recoil > 0)
  assert.equal(feedback.hit, 0)
  duel.hitEnemy('Bullet', 0)
  duel.hitPlayer('Rocket', 0)
  assert.equal(feedback.hit, 1)
  assert.equal(feedback.incoming[0], 1)
  feedback.update(.25)
  assert.equal(feedback.hit, 0)
  assert.ok(feedback.incoming[0] > 0)
  for (let shot = 0; shot < 46; shot++) {
    duel.hitEnemy('Rocket', 0)
  }
  assert.equal(feedback.numbers.filter(({ amount }) => amount === 12).length, 1)
  feedback.reset()
  duel.reset()
  assert.equal(feedback.showing, false)
  assert.equal(feedback.incoming[0], 0)
  assert.equal(feedback.recoil, 0)
  duel.hitEnemy('Rocket', 0)
  assert.equal(feedback.numbers[0].amount, 22)
  feedback.update(1)
  assert.equal(feedback.showing, false)
})

test('camera kick recovers consistently at different frame rates', () => {
  const samples = [30, 60, 144].map(fps => {
    const feedback = createCombatFeedback()

    feedback.shot(true)
    for (let frame = 0; frame < fps / 6; frame++) {
      feedback.update(1 / fps)
    }
    return feedback.recoil
  })

  assert.ok(Math.max(...samples) - Math.min(...samples) < 1e-9)
})

test('three independent Argus attack from different streets and leave three wrecks', async t => {
  const scene = new Scene()
  const feedback = createCombatFeedback(3)
  const duel = createDuel(feedback.record, 3)
  const damage = createDamageVisuals(scene)
  const wreck = await load('nvidra-argus/wreck')
  const player = new Vector3()
  const attackers = new Set()

  mockSounds(t)
  const squad = createEnemySquad({
    scene, district: district.scene,
    bounds: createAshfallBounds(), damage, duel, roster: argusRoster(wreck.scene), audible: () => false, play() {}
  })
  const [front, left, right] = squad.members

  assert.ok(front.model.position.z > 0 && left.model.position.x < 0 && right.model.position.x > 0)
  assert.deepEqual(squad.members.map(({ hp }) => hp), [500, 500, 500])
  duel.start()
  for (let frame = 0; frame < 360; frame++) {
    feedback.update(1 / 60)
    squad.update(player, 1 / 60)
    feedback.incoming.forEach((life, id) => {
      if (life > 0) {
        attackers.add(id)
      }
    })
  }
  assert.equal(attackers.size, 3)
  assert.ok(duel.playerHp > 0 && duel.playerHp < 1000)
  for (const id of [1, 0, 2]) {
    for (let shot = 0; shot < 46; shot++) {
      duel.hitEnemy('Rocket', id)
    }
    squad.update(player, 1 / 60)
    assert.equal(squad.members[id].hitbox.isEmpty(), true)
    assert.equal(duel.victory, id === 2)
    assert.equal(duel.active, id !== 2)
  }
  squad.dispose()
  assert.equal(scene.children.filter(child => child.name === wreck.scene.name).length, 3)
  damage.reset()
  duel.reset()
  assert.deepEqual([0, 1, 2].map(id => duel.enemyHp(id)), [500, 500, 500])
  assert.equal(duel.playerHp, 1000)
  assert.equal(duel.active, false)
  damage.dispose()
  assert.equal(scene.children.length, 0)
})

test('bullets and rockets hit the nearest living Argus regardless of spawn order', t => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(58, 1, .1, 80)
  const feedback = createCombatFeedback(3)
  const duel = createDuel(feedback.record, 3)
  const damage = createDamageVisuals(scene)
  const district = new Object3D()

  mockSounds(t)
  const squad = createEnemySquad({
    scene, district, bounds: createAshfallBounds(),
    damage, duel, roster: argusRoster(new Object3D()), audible: () => false, play() {}
  })
  const effects = createArgusEffects({
    scene, sensor: argus.scene.getObjectByName('Sensor'), district, aim: camera, duel,
    targets: squad.members, ammo: createArgusAmmo(), damage: duel.hitEnemy, audible: () => false, play() {}
  })

  camera.position.set(23, 1.6, 0)
  camera.lookAt(-19, 1.6, 0)
  effects.burst()
  effects.endBurst()
  effects.launch()
  for (let frame = 0; frame < 60; frame++) {
    effects.update(1 / 60)
  }
  assert.deepEqual(squad.members.map(({ hp }) => hp), [500, 500, 474])
  assert.equal(feedback.numbers[0].id, 2)
  for (let shot = 0; shot < 45; shot++) {
    duel.hitEnemy('Rocket', 2)
  }
  squad.update(new Vector3(), 1 / 60)
  effects.burst()
  effects.endBurst()
  assert.deepEqual(squad.members.map(({ hp }) => hp), [500, 496, 0])
  effects.dispose()
  squad.dispose()
  damage.dispose()
})

test('armor hits attenuate from the player to the contact point independently of camera distance', t => {
  const { duel, enemy, scene } = setup(t)
  const camera = new PerspectiveCamera(58, 1, .1, 80)
  const sensor = new Object3D()
  const target = enemy.hitbox.getCenter(new Vector3())
  const volumes = []
  const effects = createArgusEffects({
    ammo: createArgusAmmo(), aim: camera, damage: duel.hitEnemy, sensor, duel, scene,
    district: new Object3D(), targets: [enemy], audible: () => true,
    play: ({ src, volume }) => {
      if (src.endsWith('/armor-hit.ogg')) {
        volumes.push(volume)
      }
    }
  })

  camera.position.copy(target)
  camera.position.z -= 24
  camera.lookAt(target)
  for (const distance of [8, 16]) {
    sensor.position.copy(target)
    sensor.position.z = enemy.hitbox.min.z - distance
    effects.burst()
    effects.endBurst()
  }
  assert.deepEqual(volumes, [.25, .1])
  effects.dispose()
  enemy.dispose()
})

for (const fps of [30, 120]) {
  test(`enemy circles a visible player and keeps firing at ${fps} fps`, t => {
    const { enemy, duel, player, hits } = setup(t)
    const { position } = enemy.model

    t.after(() => enemy.dispose())
    position.set(0, .012, 4)
    player.position.set(0, 0, -4)
    duel.start()
    for (let frame = 0; frame < fps * 2; frame++) {
      enemy.update(player.position, 1 / fps)
      if (frame + 1 === fps * 1.5) {
        assert.ok(Math.abs(position.x) > 2.3)
      }
    }
    assert.ok(Math.abs(position.x) > 1.5 && Math.abs(position.x) < 1.6)
    assert.ok(Math.abs(Math.hypot(position.x - player.position.x, position.z - player.position.z) - 8) < 1e-6)
    assert.ok(hits.length > 0)
  })
}

test('browser checkpoint restores an unfinished fight and keeps settings after clearing it', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()
  const storage = createGameStorage(2)
  const settings = { difficulty: 'hard', sound: false, sensitivity: 1.4, touchSensitivity: 1.7, musicVolume: 0, effectsVolume: .35 }
  const pose = { x: 1, z: 3, yaw: 2.7 }
  const ammo = createArgusAmmo()
  const duel = createDuel(() => {}, 2)
  const game = {
    health: { player: 600, enemies: [0, 4] },
    player: pose, enemies: [pose, { x: -5, z: 1, yaw: 0 }],
    ammo: { rounds: 16, rockets: 0, gunTime: .5, rocketTime: 1 },
    yaw: 3, pitch: .2, distance: 8
  }

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key)
    }
  })
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, 'localStorage', original)
    } else {
      delete globalThis.localStorage
    }
  })
  assert.equal(storage.load(), null)
  storage.saveSettings({ sound: false, sensitivity: 1.4 })
  assert.deepEqual(storage.settings(), { ...settings, difficulty: 'normal', touchSensitivity: 1, musicVolume: .5, effectsVolume: 1 })
  storage.saveSettings({ ...settings, difficulty: 'unknown' })
  assert.equal(storage.settings().difficulty, 'normal')
  storage.saveSettings({ ...settings, effectsVolume: 1.5 })
  assert.deepEqual(storage.settings(), { ...settings, effectsVolume: 1 })
  assert.equal(storage.saveSettings(settings), true)
  assert.equal(storage.save(game), true)
  const loaded = createGameStorage(2).load()

  assert.deepEqual(loaded, game)
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const single = { ...game, difficulty, enemies: [pose], health: { player: 600, enemies: [8] } }

    storage.save(single)
    assert.deepEqual(storage.load(), single)
  }
  storage.save({ ...game, health: { player: 910, enemies: [980, 224] } })
  assert.deepEqual(storage.load().health, { player: 910, enemies: [500, 224] })
  duel.reset(loaded.health)
  ammo.reset(loaded.ammo)
  assert.equal(duel.playerHp, 600)
  assert.equal(duel.enemyHp(0), 0)
  assert.equal(duel.victory, false)
  duel.hitEnemy('Bullet', 1)
  assert.equal(duel.victory, true)
  ammo.update(.5)
  assert.equal(ammo.getSnapshot().rounds, 50)
  assert.equal(ammo.getSnapshot().rockets, 0)
  ammo.update(.5)
  assert.equal(ammo.getSnapshot().rockets, 6)
  storage.save(null)
  assert.equal(storage.load(), null)
  assert.deepEqual(storage.settings(), settings)
  for (const invalid of [
    { difficulty: 'unknown' }, { difficulty: null },
    { enemies: [pose, pose, pose], health: { player: 600, enemies: [8, 9, 10] } },
    { enemies: [pose] }, { health: { player: 0, enemies: [1, 1] } },
    { health: { player: 10, enemies: [0, 0] } }, { player: { ...pose, x: 300 } },
    { ammo: { ...game.ammo, rounds: -1 } }
  ]) {
    storage.save({ ...game, ...invalid })
    assert.equal(storage.load(), null)
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => '{' }
  })
  assert.equal(storage.load(), null)
  delete globalThis.localStorage
  assert.equal(storage.save(game), false)
  assert.equal(storage.load(), null)
  assert.deepEqual(storage.settings(), { difficulty: 'normal', sound: true, sensitivity: 1, touchSensitivity: 1, musicVolume: .5, effectsVolume: 1 })
})

test('restoring an enemy moves its collision box before the first frame', t => {
  const { enemy } = setup(t)
  const center = new Vector3()

  t.after(() => enemy.dispose())
  enemy.restore(-7, 1, 2.9)
  enemy.hitbox.getCenter(center)
  assert.equal(center.x, -7)
  assert.equal(center.z, 1)
  assert.ok(enemy.model.getWorldDirection(center).z < -.9)
})

const launchAtEnemy = (t, fps, playerZ, enemyZ) => {
  const { enemy, scene, duel, player } = setup(t)
  const camera = new PerspectiveCamera()
  const sensor = new Object3D()
  const effects = createArgusEffects({
    scene, sensor, aim: camera, district: new Object3D(), duel, targets: [enemy],
    ammo: createArgusAmmo(), damage: duel.hitEnemy, audible: () => false, play() {}
  })
  const advance = frames => {
    for (let frame = 0; frame < frames; frame++) {
      effects.update(1 / fps)
      enemy.update(player.position, 1 / fps)
    }
  }

  t.after(() => {
    effects.dispose()
    enemy.dispose()
  })
  enemy.restore(0, enemyZ, Math.PI)
  player.position.set(0, 0, playerZ)
  camera.position.set(0, 1.6, playerZ)
  sensor.position.copy(camera.position)
  camera.lookAt(0, 1.6, enemyZ)
  effects.launch()
  return { enemy, advance }
}

for (const fps of [30, 120]) {
  test(`enemy dodges a distant rocket once and needs time to recover at ${fps} fps`, t => {
    const { enemy, advance } = launchAtEnemy(t, fps, -9, 3)
    const { position } = enemy.model

    advance(fps / 10)
    assert.equal(position.x, 0)
    advance(fps * .6)
    assert.equal(enemy.hp, 500)
    assert.ok(Math.abs(Math.abs(position.x) - 5) < .1)
    enemy.incomingRocket(.4)
    advance(fps / 2)
    assert.ok(Math.abs(position.x) > 4 && Math.abs(position.x) < 5)
  })
}

test('enemy cannot dodge a rocket arriving before the reaction delay', t => {
  const { enemy, advance } = launchAtEnemy(t, 60, 0, 3)

  advance(30)
  assert.equal(enemy.hp, 478)
  assert.ok(Math.abs(enemy.model.position.x) < 1)
})

test('Ashfall barriers limit enemy dodge distance', t => {
  const { enemy, advance } = launchAtEnemy(t, 60, -7, 5)

  advance(38)
  assert.ok(Math.abs(enemy.model.position.x) > 1)
  assert.ok(Math.abs(enemy.model.position.x) < 4.9)
})

test('enemy effects volume scales distance attenuation without compounding', t => {
  let volume = 1
  const { duel, enemy, tracks } = setup(t, district.scene, () => volume)
  const [gun] = tracks
  const player = new Vector3()

  t.after(() => enemy.dispose())
  duel.start()
  enemy.update(player, 1.5)
  enemy.update(player, 0)
  const full = gun.volume

  assert.ok(full > 0 && full < 1)
  volume = .25
  enemy.update(player, 0)
  enemy.update(player, 0)
  assert.ok(Math.abs(gun.volume - full * .25) < .001)
  volume = 0
  enemy.update(player, 0)
  assert.equal(gun.volume, 0)
})

test('touch Argus moves and aims during fire without pointer lock and dashes at full distance', async t => {
  const { scene, animations } = await load('nvidra-argus/argus')
  const { createTouchInput } = await import('../src/player/createTouchInput.ts')
  const touch = createTouchInput()
  const target = new Vector3(0, 2, -10)
  const camera = new PerspectiveCamera()
  const sounds = []
  const effects = {
    firing: false, rockets: 0,
    burst() {
      this.firing = true
      return true
    },
    endBurst() { this.firing = false },
    launch() { this.rockets++ },
    silence() { this.firing = false },
    update() {},
    dispose() {}
  }

  globalThis.window = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: null })
  const controller = createPlayerController({
    scene: new Scene(), model: scene, animations, effects, camera, touch,
    canvas: new EventTarget(), onStep() {}, onWalk() {}, onActionSound: name => sounds.push(name)
  })
  const run = frames => {
    for (let i = 0; i < frames; i++) {
      controller.update(1 / 60, false)
      controller.turnTowardsAim(target, 1 / 60)
    }
  }

  t.after(() => {
    controller.dispose()
    delete globalThis.window
    delete globalThis.document
  })
  touch.press(1, 'stick', 0, 0, 40)
  touch.move(1, 20, 0)
  controller.action('fire', true)
  run(60)
  assert.ok(effects.firing)
  assert.ok(scene.position.x > 1 && scene.position.x < 1.8)
  assert.ok(scene.getObjectByName('Chest').getWorldDirection(new Vector3()).z < -.9)
  controller.action('fire', false)
  assert.equal(effects.firing, false)
  controller.action('rocket', true)
  controller.action('rocket', false)
  assert.equal(effects.rockets, 1)
  const { x } = scene.position

  controller.action('dash', true)
  run(30)
  assert.ok(Math.abs(scene.position.x - x - 5) < 1e-6)
  touch.release(1)
  controller.action('jump', true)
  run(25)
  assert.ok(sounds.includes('Jump'))
  controller.action('fire', true)
  controller.update(.01, true)
  assert.equal(effects.firing, false)
})

for (const fps of [30, 120]) {
  test(`enemy jumps during dash recovery and lands with its hitbox at ${fps} fps`, t => {
    const { enemy, advance } = launchAtEnemy(t, fps, -9, 3)
    const { position } = enemy.model
    const ground = enemy.hitbox.min.y

    advance(fps * .7)
    enemy.incomingRocket(.6)
    advance(fps * .7)
    assert.ok(position.y > ground + 1.4)
    assert.ok(Math.abs(enemy.hitbox.min.y - position.y) < 1e-6)
    advance(fps)
    assert.ok(Math.abs(enemy.hitbox.min.y - ground) < 1e-6)
  })
}

test('enemy rounds a building and reaches the player street', t => {
  const { enemy, player, duel, run } = setup(t)

  t.after(() => enemy.dispose())
  enemy.restore(-19, 0, 0)
  player.position.set(0, 0, 19)
  duel.start()
  run(19)
  assert.ok(enemy.model.position.z > 10)
  assert.ok(duel.playerHp < 1000)
})

test('wing robots approach from opposite sides of an open street', () => {
  const bounds = createAshfallBounds()
  const origin = new Vector3(0, 0, 12)
  const player = new Vector3()
  const left = createEnemyRoute(1, bounds)
  const right = createEnemyRoute(2, bounds)

  assert.ok(left(origin, player, 1000, true, 0).x * right(origin, player, 1000, true, 0).x < 0)
})

test('wounded enemy breaks sight, waits behind cover and returns', t => {
  const { enemy, player, duel, run } = setup(t)
  const { position } = enemy.model
  const bounds = createAshfallBounds()

  t.after(() => enemy.dispose())
  enemy.restore(-6, 3, 0)
  player.position.set(0, 0, 16)
  duel.start()
  for (let hit = 0; hit < 16; hit++) {
    duel.hitEnemy('Rocket', 0)
  }
  assert.ok(bounds.clearPath(position, player.position))
  for (let tick = 0; tick < 60 && bounds.clearPath(position, player.position); tick++) {
    run(.1)
  }
  const hidden = position.clone()

  assert.equal(bounds.clearPath(position, player.position), false)
  run(1)
  assert.ok(position.distanceTo(hidden) < .01)
  run(4)
  assert.ok(bounds.clearPath(position, player.position))
})

test('robots sharing GLB clips keep independent animation and disposal state', t => {
  const changes = []
  const options = { robot: 'Argus', animations: argus.animations, fadeSeconds: .1 }
  const player = createRobotAnimation({ ...options, model: clone(argus.scene), onWalk: walking => changes.push(walking) })
  const bot = createRobotAnimation({ ...options, model: clone(argus.scene) })

  t.after(() => player.dispose())
  player.transition(player.walk)
  player.mixer.update(.25)
  player.transition(player.walk)
  assert.deepEqual(changes, [true])
  assert.equal(bot.walk.isRunning(), false)
  assert.ok(bot.idle.isRunning())
  bot.dispose()
  player.mixer.update(.25)
  assert.equal(player.walk.time, .5)
  player.transition(player.idle)
  assert.deepEqual(changes, [true, false])
})

test('Ashfall loads each model, LOD and wreck once', async t => {
  const requests = []
  const { district, argus, disposeAssets } = await loadAshfallAssets({
    async loadAsync(path) {
      const scene = new Object3D()

      requests.push(path)
      scene.name = path
      return { scene }
    }
  })
  const { model, wreck } = argus

  t.after(disposeAssets)
  assert.equal(district.name, '/assets/ashfall/district.glb')
  assert.equal(model.scene.name, '/assets/nvidra-argus/argus.glb')
  assert.equal(wreck.name, '/assets/nvidra-argus/wreck.glb')
  assert.deepEqual(requests.sort(), [district.name, model.scene.name, wreck.name,
    ...['Rack', 'Dome', 'Satellite', 'Capacitor'].map(name => '/assets/argus-modules/' + name + '.glb'),
    ...['scout', 'assault'].flatMap(robot => [robot, 'lod1', 'wreck'].map(file => '/assets/' + robot + '/' + file + '.glb'))
  ].sort())
})

test('a failed load releases both completed and late assets', async () => {
  const late = Promise.withResolvers()
  const disposed = []
  const loader = {
    async loadAsync(path) {
      const scene = new Mesh()

      scene.geometry.addEventListener('dispose', () => disposed.push(path))
      if (path.endsWith('wreck.glb')) {
        throw new Error('missing wreck')
      }
      if (path.endsWith('argus.glb')) {
        await late.promise
      }
      return { scene }
    }
  }

  await assert.rejects(loadAshfallAssets(loader), /missing wreck/)
  assert.equal(new Set(disposed).size, 9)
  late.resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(disposed.length, 10)
  assert.equal(disposed.at(-1), '/assets/nvidra-argus/argus.glb')
})

test('restarting with a different squad size updates targets and victory together', t => {
  const scene = new Scene()
  const damage = createDamageVisuals(scene)
  const snapshots = []
  const duel = createDuel(health => snapshots.push(health), 3)
  const options = {
    scene, damage, duel, district: district.scene,
    bounds: createAshfallBounds(), roster: argusRoster(new Object3D()), audible: () => false, play() {}
  }

  mockSounds(t)
  t.after(() => damage.dispose())
  for (const count of [3, 1, 2, 3]) {
    duel.reset(undefined, count)
    const squad = createEnemySquad(options)

    assert.equal(squad.members.length, count)
    assert.deepEqual(snapshots.at(-1).enemies, Array(count).fill(500))
    assert.equal(duel.enemyHp(count), 0)
    for (const member of squad.members) {
      assert.equal(duel.victory, false)
      while (member.hp > 0) {
        duel.hitEnemy('Rocket', member.id)
      }
    }
    assert.ok(duel.victory)
    squad.dispose()
  }
})

test('higher difficulty shortens reaction time and increases attack frequency', t => {
  const results = ['easy', 'normal', 'hard'].map(difficulty => {
    const { enemy, player, duel, run, sounds } = setup(t, district.scene, undefined, difficulty)
    const { position } = enemy.model

    enemy.restore(0, 12, Math.PI)
    player.position.set(0, 0, 0)
    duel.start()
    enemy.incomingRocket(.5)
    run(.2)
    const lateral = Math.abs(position.x)

    run(9)
    enemy.dispose()
    return {
      lateral,
      bursts: sounds.filter(name => name === 'machine-gun.ogg').length,
      rockets: sounds.filter(name => name === 'missile-launch.ogg').length
    }
  })
  const [easy, normal, hard] = results

  for (const key of ['lateral', 'bursts', 'rockets']) {
    assert.ok(easy[key] < normal[key] && normal[key] < hard[key], JSON.stringify(results))
  }
})

const mixedBattle = async (t, mission) => {
  const assets = await loadAshfallAssets({ loadAsync: path => load(path.slice(8, -4)) })
  const scene = new Scene()
  const damage = createDamageVisuals(scene)
  const duel = createDuel(() => {}, 3)

  const [assault, scout, argus] = assets.roster
  const roster = mission === '03' ? [argus, scout, scout] : mission === '02' ? [scout] : [assault, scout, argus]

  if (mission) {
    duel.reset(undefined, roster.length, 1000, mission)
  }
  mockSounds(t)
  const squad = createEnemySquad({
    scene, damage, duel, roster, mission, district: assets.district,
    bounds: createAshfallBounds(Boolean(mission)), audible: () => false, play() {}
  })

  t.after(() => {
    squad.dispose()
    damage.dispose()
    assets.disposeAssets()
  })
  return { squad, duel, scene, assets, damage }
}

test('mixed squad uses distinct bodies, movement, attacks and wrecks', async t => {
  const { squad, duel, scene, assets, damage } = await mixedBattle(t)
  const [assault, scout, argus] = squad.members
  const player = new Vector3()
  const distances = squad.members.map(({ model }) => model.position.length())

  assert.deepEqual(squad.members.map(({ name }) => name), ['Штурмовик', 'Разведчик', 'Argus'])
  assert.ok(scout.hitbox.max.y < assault.hitbox.max.y && assault.hitbox.max.y < argus.hitbox.max.y)
  duel.start()
  for (let frame = 0; frame < 60; frame++) {
    squad.update(player, 1 / 60)
  }
  const travel = squad.members.map(({ model }, id) => distances[id] - model.position.length())

  assert.ok(travel[1] > travel[2] && travel[2] > travel[0])
  for (const enemy of [assault, scout]) {
    const before = duel.playerHp
    const { wreck } = assets.roster[enemy.id]

    enemy.restore(0, 7, Math.PI)
    for (let frame = 0; frame < 180; frame++) {
      enemy.update(player, 1 / 60)
    }
    assert.ok(duel.playerHp < before)
    while (enemy.hp > 0) {
      duel.hitEnemy('Rocket', enemy.id)
    }
    squad.update(player, 0)
    assert.ok(enemy.hitbox.isEmpty())
    const debris = scene.children.at(-1)
    const part = debris.children[0]
    const initial = part.position.clone()

    assert.equal(debris.children.length, wreck.children.length)
    damage.update(.25, argus.model, 1000, 2.45, squad.members)
    assert.ok(part.position.distanceTo(initial) > .01)
    assert.ok(wreck.children[0].position.equals(initial))
    damage.update(1, argus.model, 1000, 2.45, squad.members)
    const settled = part.position.clone()

    damage.update(.5, argus.model, 1000, 2.45, squad.members)
    assert.ok(part.position.equals(settled))
  }
  assert.equal(duel.victory, false)
})

test('mixed squad switches geometry with hysteresis and keeps animation and hitboxes', async t => {
  const { squad } = await mixedBattle(t)
  const camera = new PerspectiveCamera(58, 1, .1, 80)
  const triangles = model => {
    let count = 0

    model.traverse(part => {
      if (part.isSkinnedMesh) {
        count += part.geometry.index.count / 3
      }
    })
    return count
  }

  for (const enemy of squad.members.slice(0, 2)) {
    const { model, height, hitbox } = enemy
    const chest = model.getObjectByName('Chest')
    const box = hitbox.clone()
    const at = fraction => {
      camera.position.copy(model.position)
      camera.position.z += height * camera.projectionMatrix.elements[5] / (2 * fraction)
      camera.updateMatrixWorld()
      squad.updateLod(camera)
      return triangles(model)
    }

    const near = at(.24)

    assert.equal(at(.20), near)
    const far = at(.17)

    assert.ok(far > 0 && far < near / 2)
    t.diagnostic(enemy.name + ' triangles ' + near + ' → ' + far)
    assert.equal(at(.20), far)
    assert.equal(at(.23), near)
    assert.equal(model.getObjectByName('Chest'), chest)
    assert.ok(hitbox.equals(box))
  }
})

for (const blocked of [false, true]) {
  test('Assault alternates bursts with a single laser pulse ' + (blocked ? 'behind cover' : 'in the open'), async t => {
    const { squad, duel, scene, assets } = await mixedBattle(t)
    const [assault] = squad.members
    const player = new Vector3()
    const wall = new Mesh(new BoxGeometry(12, 6, .4), new MeshBasicMaterial())
    const advance = frames => {
      for (let i = 0; i < frames; i++) {
        assault.update(player, 1 / 60)
      }
    }

    t.after(() => {
      wall.removeFromParent()
      wall.material.dispose()
      wall.geometry.dispose()
    })
    assault.restore(0, 10, Math.PI)
    duel.start()
    advance(175)
    const before = duel.playerHp

    assert.ok(before < 1000)
    if (blocked) {
      wall.position.set(0, 2, 3)
      assets.district.add(wall)
      wall.updateMatrixWorld()
    }
    advance(15)
    const beam = scene.children.find(child => child.geometry?.type === 'CylinderGeometry' && child.visible)

    assert.ok(beam)
    assert.equal(duel.playerHp, before - (blocked ? 0 : 32))
    advance(35)
    assert.equal(beam.visible, false)
    assert.equal(duel.playerHp, before - (blocked ? 0 : 32))
    wall.removeFromParent()
    advance(60)
    assert.ok(duel.playerHp < before - (blocked ? 0 : 32))
  })
}

test('pulse fires once per press with independent rocket ammo and removes the shell on dispose', t => {
  const { duel, enemy, scene } = setup(t)
  const camera = new PerspectiveCamera(58, 1, .1, 80)
  const ammo = createArgusAmmo()
  const sensor = argus.scene.getObjectByName('Sensor')
  const target = enemy.hitbox.getCenter(new Vector3())

  ammo.reset(undefined, 'Pulse')
  const effects = createArgusEffects({
    ammo, aim: camera, damage: duel.hitEnemy, sensor, duel, scene, district: district.scene,
    targets: [enemy], audible: () => false, play() {}
  })

  t.after(() => enemy.dispose())
  camera.position.set(0, 4, -8)
  camera.lookAt(target)
  assert.ok(argus.scene.getObjectByName('PulseShell'))
  assert.equal(effects.burst(), true)
  assert.equal(effects.firing, false)
  assert.equal(enemy.hp, 466)
  effects.update(.79)
  assert.equal(effects.burst(), false)
  effects.update(.01)
  assert.equal(effects.burst(), true)
  assert.equal(enemy.hp, 432)
  effects.launch()
  assert.equal(ammo.getSnapshot().rockets, 5)
  assert.equal(ammo.getSnapshot().rounds, 4)
  effects.dispose()
  assert.equal(argus.scene.getObjectByName('PulseShell'), undefined)
})

test('career dash becomes available after 3.6 seconds', () => {
  const maneuver = createArgusManeuver(clone(argus.scene), 3.6)
  const step = new Vector3(1, 0, 0)

  assert.equal(maneuver.slide(step, 0), true)
  maneuver.advance(3.59, step)
  assert.equal(maneuver.slide(step, 0), false)
  maneuver.advance(.01, step)
  assert.equal(maneuver.slide(step, 0), true)
})

test('Argus rack follows Chest, previews independently and detaches before enemy cloning', async t => {
  const { assets } = await mixedBattle(t)
  const player = assets.argus.model.scene
  const rack = createModuleRack(player, assets.equipment)
  const { frame, Dome, Satellite } = assets.equipment
  const point = new Vector3()

  rack.show(['Dome', 'Capacitor'], true, ['02'])
  assert.equal(frame.getObjectByName('Badge_01').visible, false)
  assert.equal(frame.getObjectByName('Badge_02').visible, true)
  assert.equal(assets.equipment.Capacitor.parent.name, 'Mount_Core')
  assert.equal(assets.equipment.Capacitor.visible, true)
  rack.show(['Dome'])
  assert.equal(frame.parent.name, 'Chest')
  assert.equal(Dome.parent.name, 'Mount_L')
  assert.equal(Satellite.parent.name, 'Mount_R')
  assert.ok(frame.getObjectByName('Mount_Core'))
  assert.ok(Dome.visible && !Satellite.visible)
  const preview = clone(player)
  const second = createModuleRack(preview)

  second.show(['Satellite'])
  assert.equal(preview.getObjectByName('Module_Dome').visible, false)
  assert.equal(preview.getObjectByName('Module_Satellite').visible, true)
  assert.ok(Dome.visible && !Satellite.visible)
  rack.show(['Satellite'])
  const start = rack.emitter.getWorldPosition(point).clone()

  frame.parent.rotateY(.7)
  assert.ok(rack.emitter.getWorldPosition(point).distanceTo(start) > .4)
  rack.detach()
  assert.equal(player.getObjectByName('ModuleRack'), undefined)
  rack.show([], false)
  assert.equal(frame.visible, false)
  second.dispose()
  rack.dispose()
  assert.equal(frame.parent, null)
  assert.equal(Satellite.parent, null)
})

test('Satellite only follows visible primary hits, once in two seconds, independent of rockets and Timer', async t => {
  const { assets, scene, duel, squad } = await mixedBattle(t)
  const player = assets.argus.model.scene
  const rack = createModuleRack(player, assets.equipment)
  const modules = createCombatModules()
  const visuals = createModuleEffects(scene, player, rack.emitter, modules, duel)
  const camera = new PerspectiveCamera(58, 1, .1, 80)
  const [enemy] = squad.members
  const target = enemy.hitbox.getCenter(new Vector3())
  const effects = createArgusEffects({
    scene, sensor: player.getObjectByName('Sensor'), district: assets.district, aim: camera, duel,
    targets: [enemy], ammo: createArgusAmmo(), damage: duel.hitEnemy, audible: () => false, play() {},
    onPrimaryHit: visuals.primaryHit
  })
  const shoot = () => {
    effects.burst()
    effects.endBurst()
  }

  t.after(() => {
    effects.dispose()
    visuals.dispose()
    rack.dispose()
  })
  rack.show(['Satellite'])
  modules.reset('Satellite', .9)
  camera.position.set(22, 1, 12)
  camera.lookAt(target)
  shoot()
  assert.equal(modules.getSnapshot().remaining, 0)
  camera.position.set(0, 4, -8)
  camera.lookAt(target)
  effects.launch()
  for (let i = 0; i < 60; i++) {
    effects.update(1 / 60)
  }
  assert.equal(enemy.hp, 478)
  assert.equal(modules.getSnapshot().remaining, 0)
  shoot()
  visuals.update(.05)
  assert.equal(enemy.hp, 450)
  assert.equal(modules.getSnapshot().remaining, 2)
  modules.update(1.99)
  shoot()
  assert.equal(enemy.hp, 446)
  modules.update(.01)
  shoot()
  assert.equal(enemy.hp, 418)
  assert.equal(modules.activate(), false)
})

test('keyboard and touch module commands ignore repeat, release and pause', async t => {
  const { scene, animations } = await load('nvidra-argus/argus')
  const canvas = new EventTarget()
  const key = repeat => window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyE', repeat }))
  let activations = 0

  globalThis.window = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  const controller = createPlayerController({
    scene: new Scene(), model: scene, animations, camera: new PerspectiveCamera(), canvas,
    onStep() {}, onActionSound() {}, onModule() { activations++ }
  })

  t.after(() => {
    controller.dispose()
    delete globalThis.window
    delete globalThis.document
  })
  key(false)
  key(true)
  controller.action('module', true)
  controller.action('module', false)
  assert.equal(activations, 2)
  controller.update(.1, true)
  key(false)
  controller.action('module', true)
  assert.equal(activations, 2)
})

test('Blitz keeps player HP and replaces the destroyed Scout in the live target list', async t => {
  const { squad, duel } = await mixedBattle(t, '02')
  const { members } = squad
  const [first] = members
  const player = new Vector3()

  duel.start()
  duel.hitPlayer('Bullet', 0)
  const hp = duel.playerHp

  for (let wave = 1; wave <= 2; wave++) {
    for (let hit = 0; hit < 100; hit++) {
      duel.hitEnemy('Rocket', 0)
    }
    squad.update(player, 0)
    assert.equal(members[0].model.visible, false)
    assert.equal(duel.waiting, wave === 1)
    assert.equal(duel.over, wave === 2)
    assert.equal(duel.victory, wave === 2)
    if (duel.waiting) {
      duel.nextWave()
      squad.replaceScout(-19)
      assert.notEqual(members[0], first)
      assert.equal(members[0].name, first.name)
      assert.equal(members[0].model.position.x, -19)
      assert.equal(members[0].hp, 500)
      assert.equal(duel.playerHp, hp)
      assert.equal(duel.active, true)
    }
  }
})

test('commander squad has independent guards and drops the shield on the final guard', async t => {
  const { squad, duel } = await mixedBattle(t, '03')
  const [boss, left, right] = squad.members
  const player = new Vector3()
  const shield = boss.model.children.find(part => part.geometry?.type === 'SphereGeometry')

  assert.equal(boss.name, 'Комендант')
  assert.equal(left.name, 'Разведчик')
  assert.equal(right.name, left.name)
  assert.notEqual(left.model, right.model)
  for (const guard of [left, right]) {
    for (let hit = 0; hit < 30; hit++) {
      duel.hitEnemy('Rocket', guard.id)
    }
    squad.update(player, .01)
    assert.equal(shield.visible, guard === left)
  }
})

test('campaign sentries wait behind cover and respond individually to sight or damage', t => {
  const scene = new Scene()
  const duel = createDuel(() => {})
  const damage = createDamageVisuals(scene)
  const player = new Vector3()

  mockSounds(t)
  duel.reset(undefined, 3, 1000, '03')
  const squad = createEnemySquad({
    scene, district: new Object3D(), bounds: createAshfallBounds(true), mission: '03',
    damage, duel, roster: argusRoster(new Object3D()), audible: () => false, play() {}
  })
  const [boss, north, south] = squad.members
  const start = squad.members.map(({ model }) => model.position.clone())
  const advance = () => {
    for (let frame = 0; frame < 60; frame++) {
      squad.update(player, 1 / 60)
    }
  }

  t.after(() => {
    squad.dispose()
    damage.dispose()
  })
  duel.start()
  advance()
  player.set(26, 0, 4.5)
  advance()
  assert.deepEqual(squad.members.map(({ model }) => model.position), start)
  player.set(0, 0, 0)
  duel.hitEnemy('Bullet', 1)
  advance()
  assert.ok(north.model.position.distanceTo(start[1]) > .1)
  assert.deepEqual(south.model.position, start[2])
  player.set(38, 0, 24)
  advance()
  assert.ok(south.model.position.distanceTo(start[2]) > .1)
  assert.deepEqual(boss.model.position, start[0])
})

test('Argus exploration follows camera heading, resets at checkpoints and releases the scene', async t => {
  const { createTouchInput } = await import('../src/player/createTouchInput.ts')
  const scene = new Scene()
  const camera = new PerspectiveCamera()
  const canvas = Object.assign(new EventTarget(), { focus() {}, requestPointerLock: assert.fail })
  const touch = createTouchInput()
  const target = new Vector3()

  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  t.mock.method(GLTFLoader.prototype, 'loadAsync', path => load(path.slice(8, -4)))
  const walker = await createCanyonWalker({ scene, camera, canvas, touch })

  camera.rotation.set(-.25, Math.PI, 0, 'YXZ')
  walker.start(0)
  canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }))
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW', repeat: false }))
  for (let frame = 0; frame < 60; frame++) {
    walker.move(1 / 60)
    target.copy(walker.position)
    target.y += 1.85
    camera.position.set(0, 2, -8).add(target)
    walker.follow(target, 1 / 60)
  }
  assert.ok(walker.position.z > 2)
  walker.action('jump')
  walker.move(.25)
  assert.ok(walker.position.y > .5)
  walker.start(144)
  assert.deepEqual(walker.position, new Vector3(8, 5.012, 144))
  walker.stop()
  assert.equal(scene.children.length, 0)
  walker.start(248)
  walker.dispose()
  assert.equal(scene.children.length, 0)
})

test('guardian intercepts bullets and rockets aimed at allies until the field is depleted', t => {
  const battle = createCanyonBattle(createAshfallBounds('canyon'))
  const { members } = battle.groups[4]
  const [guardian, scout] = members
  const { shield } = guardian
  const full = shield.energy
  const sensor = new Object3D()
  const camera = new PerspectiveCamera()
  const hits = []
  const aim = x => {
    camera.position.set(x, 2.6, 203)
    camera.lookAt(x, 2.6, 213)
    sensor.position.copy(camera.position)
  }

  mockSounds(t)
  const effects = createArgusEffects({
    scene: new Scene(), sensor, aim: camera, district: new Object3D(), duel: battle, targets: members,
    ammo: createArgusAmmo(), damage: battle.hitEnemy, audible: () => false, play() {},
    onPrimaryHit: id => hits.push(id)
  })
  const shoot = () => {
    effects.burst()
    effects.endBurst()
    effects.update(.11)
  }

  t.after(() => effects.dispose())
  for (const unit of members) {
    unit.ready = true
  }
  battle.update(new Vector3(0, 1, 203), 1 / 60)
  aim(0)
  shoot()
  assert.equal(shield.energy, full - 10)
  aim(scout.position.x)
  shoot()
  assert.equal(shield.energy, full - 20)
  effects.launch()
  for (let frame = 0; frame < 30; frame++) {
    effects.update(1 / 60)
  }
  assert.equal(shield.energy, full - 68)
  for (let shot = 0; shot < Math.ceil((full - 68) / 10); shot++) {
    shoot()
  }
  assert.equal(shield.energy, 0)
  assert.deepEqual(hits, [])
  assert.ok(members.every(unit => unit.hp === unit.stats.hp))
  shoot()
  assert.equal(scout.hp, scout.stats.hp - 10)
  assert.deepEqual(hits, [scout.id])
})

for (const robot of ['Scout', 'Assault']) {
  test(robot + ' player walks, aims and jumps with its own skeleton', async t => {
    const id = robot.toLowerCase()
    const { scene, animations } = await load(id + '/' + id)
    const canvas = new EventTarget()
    const target = new Vector3(15, 2, 0)
    const forward = new Vector3()
    const world = new Scene()
    const sounds = []

    globalThis.window = new EventTarget()
    globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
    globalThis.HTMLButtonElement = class {}
    const controller = createPlayerController({
      robot, model: scene, animations, canvas, scene: world, camera: new PerspectiveCamera(),
      onActionSound: action => sounds.push(action), onStep: () => {}
    })

    t.after(() => {
      controller.dispose()
      delete globalThis.window
      delete globalThis.document
      delete globalThis.HTMLButtonElement
    })
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW', repeat: false }))
    for (let i = 0; i < 60; i++) {
      controller.update(1 / 60, false)
      controller.turnTowardsAim(target, 1 / 60)
    }
    assert.ok(scene.position.z < 0)
    scene.getObjectByName('Front').localToWorld(forward.set(0, -1, 0))
    forward.sub(scene.getObjectByName('Front').getWorldPosition(new Vector3()))
    assert.ok(forward.x > .8)
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space', repeat: false }))
    for (let i = 0; i < 75; i++) {
      controller.update(1 / 60, false)
      controller.turnTowardsAim(target, 1 / 60)
    }
    assert.deepEqual(sounds, ['Jump', 'Landing'])
    assert.ok(Math.abs(scene.position.y) < 1e-8)
  })
}

for (const covered of [false, true]) {
  test(`rocket follows its straight path as the target retreats (cover: ${covered})`, t => {
    const map = new Object3D()
    const { duel, enemy, scene } = setup(t, map)
    const { hitbox } = enemy
    const step = new Vector3(0, 0, -.1)
    const effects = createArgusEffects({
      scene, sensor: new Object3D(), aim: new PerspectiveCamera(), district: map,
      duel, targets: [enemy], ammo: createArgusAmmo(), damage: duel.hitEnemy,
      audible: () => false, play() {}
    })

    t.after(() => {
      effects.dispose()
      enemy.dispose()
    })
    hitbox.min.set(-1, -1, -11)
    hitbox.max.set(1, 1, -10)
    if (covered) {
      const wall = new Mesh(new BoxGeometry(5, 5, .2), new MeshBasicMaterial())

      wall.position.z = -11.5
      map.add(wall)
      map.updateMatrixWorld()
    }
    effects.launch()
    for (let frame = 0; frame < 60; frame++) {
      hitbox.translate(step)
      effects.update(1 / 60)
    }
    assert.equal(duel.enemyHp(0), covered ? 500 : 478)
  })
}

test('Campaign resumes a held burst after reloading and honours release during reload', t => {
  const { duel, enemy, scene, sounds } = setup(t)
  const ammo = createArgusAmmo()
  const effects = createArgusEffects({
    ammo, aim: new PerspectiveCamera(), sensor: argus.scene.getObjectByName('Sensor'),
    duel, scene, district: new Object3D(), targets: [], damage: duel.hitEnemy,
    audible: () => true, play: track => sounds.push(track.src.split('/').at(-1))
  })
  const run = frames => {
    for (let frame = 0; frame < frames; frame++) {
      effects.update(1 / 60)
    }
  }

  effects.burst()
  run(294)
  assert.equal(ammo.getSnapshot().gunTime, 2)
  assert.equal(effects.firing, false)
  run(119)
  assert.equal(ammo.getSnapshot().rounds, 0)
  run(1)
  assert.equal(ammo.getSnapshot().rounds, 49)
  assert.equal(effects.firing, true)
  run(294)
  effects.endBurst()
  run(150)
  assert.equal(ammo.getSnapshot().rounds, 50)
  assert.equal(effects.firing, false)
  assert.equal(sounds.filter(name => name === 'machine-gun-reload.ogg').length, 2)
  effects.dispose()
  enemy.dispose()
})
