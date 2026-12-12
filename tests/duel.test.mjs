import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { createArgusAmmo } from '../src/robots/argus/weapons/createArgusAmmo.ts'
import { createDuel } from '../src/combat/createDuel.ts'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const localModule = /^\.{1,2}\/([.\w]+\/)*\w+$/.test(specifier) && context.parentURL?.endsWith('.ts')

    return next(localModule ? specifier + '.ts' : specifier, context)
  }
})
const { createRobotAnimation } = await import('../src/robots/animation/createRobotAnimation.ts')
const { loadAshfallAssets } = await import('../src/maps/ashfall/loadAshfallAssets.ts')
const { createAshfallBounds } = await import('../src/maps/ashfall/createAshfallBounds.ts')
const { createGameStorage } = await import('../src/storage/createGameStorage.ts')
const { createCombatFeedback } = await import('../src/combat/createCombatFeedback.ts')
const { createPlayerController } = await import('../src/player/createPlayerController.ts')
const { createDamageVisuals } = await import('../src/effects/createDamageVisuals.ts')
const { readSelectedRobot, ROBOT_KEY } = await import('../src/storage/readSelectedRobot.ts')
const { createEnemyRoute } = await import('../src/ai/createEnemyRoute.ts')
const { createEnemySquad } = await import('../src/ai/createEnemySquad.ts')
const { createEnemyArgus } = await import('../src/ai/createEnemyArgus.ts')
const { createArgusEffects } = await import('../src/robots/argus/weapons/createArgusEffects.ts')
const load = name => {
  const file = readFileSync(new URL('../public/assets/' + name + '.glb', import.meta.url))

  return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
}
const argus = await load('nvidra-argus/argus')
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
  const enemy = createEnemyArgus({ difficulty, id: 0, scene, model: argus.scene, animations: argus.animations, bounds, duel,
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
  assert.equal(hits.at(-1).enemies[0], 1000)
  duel.reset()
  assert.deepEqual(hits.at(-1), { player: 1000, enemies: [1000] })
  assert.equal(duel.active, false)
  enemy.dispose()
  assert.equal(scene.children.length, 0)
})

test('drone checks reach and facing, victory blocks further damage', t => {
  const { duel, enemy, hits, player } = setup(t)

  enemy.strike(player, 'Pulse')
  player.position.set(-1.35, 0, 9)
  player.rotation.y = Math.PI
  enemy.strike(player, 'Quick')
  assert.equal(hits.length, 0)
  player.rotation.y = 0
  enemy.strike(player, 'Quick')
  enemy.strike(player, 'Heavy')
  enemy.strike(player, 'Pulse')
  enemy.strike(player, 'Pulse')
  assert.equal(duel.enemyHp(0), 898)
  for (let i = 0; i < 41; i++) {
    duel.hitEnemy('Rocket', 0)
  }
  duel.hitPlayer('Bullet', 0)
  assert.deepEqual(hits.at(-1), { player: 1000, enemies: [0] })
  enemy.dispose()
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
      if (src.endsWith('/armor-hit.wav')) {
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
  assert.equal(hits.at(-1).enemies[0], 996)
  for (let i = 0; i < 60; i++) {
    effects.update(1 / 60)
  }
  assert.equal(impacts.length, 2)
  assert.ok(impacts[1] > 0 && impacts[1] < .5)
  assert.equal(hits.at(-1).enemies[0], 974)
  assert.deepEqual(shots, [false, false, true])
  ammo.reload()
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

  damage.update(.1, player, 500, 2, [{ model: enemy, hp: 500 }])
  assert.equal(particles.count, 0)
  damage.update(.1, player, 499, 2, [{ model: enemy, hp: 500 }])
  assert.equal(particles.count, 1)
  damage.reset()
  damage.update(.1, player, 500, 2, [{ model: enemy, hp: 499 }])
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

test('robot preference handles saved, missing and unavailable storage', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => values.get(key) ?? null }
  })
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, 'localStorage', original)
    } else {
      delete globalThis.localStorage
    }
  })
  assert.equal(readSelectedRobot(), 'Argus')
  values.set(ROBOT_KEY, 'Repair Drone')
  assert.equal(readSelectedRobot(), 'Argus')
  assert.equal(values.get(ROBOT_KEY), 'Repair Drone')
  values.set(ROBOT_KEY, 'Argus')
  assert.equal(readSelectedRobot(), 'Argus')
  values.set(ROBOT_KEY, 'unknown')
  assert.equal(readSelectedRobot(), 'Argus')
  delete globalThis.localStorage
  assert.equal(readSelectedRobot(), 'Argus')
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
    scene: new Scene(), robot: 'Argus', drone: scene, animations, effects, camera, canvas,
    steps: { paused: true }, onStep: rate => footfalls.push(rate), onWalk: moving => walking.push(moving)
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
    scene: world, onActionSound: action => sounds.push(action), robot: 'Argus', drone: scene, animations, camera, canvas,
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
      scene: world, onActionSound: action => sounds.push(action), robot: 'Argus', drone: scene, animations, camera, canvas,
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
  assert.equal(sounds.filter(sound => sound === 'armor-hit.wav').length, 5)
  assert.equal(sounds.at(-1), 'missile-launch.wav')
  run(.4)
  assert.equal(duel.playerHp, 958)
  assert.deepEqual(sounds.slice(-2), ['missile-impact.wav', 'armor-hit.wav'])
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
  assert.equal(sounds.at(-1), 'missile-launch.wav')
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
  assert.equal(sounds.filter(sound => sound === 'machine-gun.wav').length, 10)
  assert.ok(sounds.includes('machine-gun-reload.wav'))
  assert.ok(sounds.includes('missile-impact.wav'))
  run(2)
  assert.ok(sounds.filter(sound => sound === 'machine-gun.wav').length > 10)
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
  assert.equal(sounds.filter(sound => sound === 'machine-gun.wav').length, 1)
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
  assert.equal(feedback.numbers.filter(({ amount }) => amount === 6).length, 1)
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
    scene, model: argus.scene, animations: argus.animations, district: district.scene,
    bounds: createAshfallBounds(), damage, duel, wreck: wreck.scene, audible: () => false, play() {}
  })
  const [front, left, right] = squad.members

  assert.ok(front.model.position.z > 0 && left.model.position.x < 0 && right.model.position.x > 0)
  assert.deepEqual(squad.members.map(({ hp }) => hp), [1000, 1000, 1000])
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
  assert.deepEqual([0, 1, 2].map(id => duel.enemyHp(id)), [1000, 1000, 1000])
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
    scene, model: argus.scene, animations: argus.animations, district, bounds: createAshfallBounds(),
    damage, duel, wreck: new Object3D(), audible: () => false, play() {}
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
  assert.deepEqual(squad.members.map(({ hp }) => hp), [1000, 1000, 974])
  assert.equal(feedback.numbers[0].id, 2)
  for (let shot = 0; shot < 45; shot++) {
    duel.hitEnemy('Rocket', 2)
  }
  squad.update(new Vector3(), 1 / 60)
  effects.burst()
  effects.endBurst()
  assert.deepEqual(squad.members.map(({ hp }) => hp), [1000, 996, 0])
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
      if (src.endsWith('/armor-hit.wav')) {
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
  const settings = { sound: false, sensitivity: 1.4, touchSensitivity: 1.7, musicVolume: 0, effectsVolume: .35 }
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
  assert.deepEqual(storage.settings(), { ...settings, touchSensitivity: 1, musicVolume: .5, effectsVolume: 1 })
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
  assert.deepEqual(storage.settings(), { sound: true, sensitivity: 1, touchSensitivity: 1, musicVolume: .5, effectsVolume: 1 })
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
    assert.equal(enemy.hp, 1000)
    assert.ok(Math.abs(Math.abs(position.x) - 5) < .1)
    enemy.incomingRocket(.4)
    advance(fps / 2)
    assert.ok(Math.abs(position.x) > 4 && Math.abs(position.x) < 5)
  })
}

test('enemy cannot dodge a rocket arriving before the reaction delay', t => {
  const { enemy, advance } = launchAtEnemy(t, 60, 0, 3)

  advance(30)
  assert.equal(enemy.hp, 978)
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
    firing: false, rockets: 0, reloads: 0,
    burst() {
      this.firing = true
      return true
    },
    endBurst() { this.firing = false },
    launch() { this.rockets++ },
    reload() { this.reloads++ },
    silence() { this.firing = false },
    update() {},
    dispose() {}
  }

  globalThis.window = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: null })
  const controller = createPlayerController({
    scene: new Scene(), robot: 'Argus', drone: scene, animations, effects, camera, touch,
    canvas: new EventTarget(), steps: { paused: true }, onStep() {}, onWalk() {}, onActionSound: name => sounds.push(name)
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
  for (const action of ['rocket', 'reload']) {
    controller.action(action, true)
    controller.action(action, false)
  }
  assert.equal(effects.rockets, 1)
  assert.equal(effects.reloads, 1)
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
  for (let hit = 0; hit < 32; hit++) {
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

test('Ashfall loads only the district and one shared Argus asset pair', async t => {
  const requests = []
  const { district, getRobot, disposeAssets } = await loadAshfallAssets({
    async loadAsync(path) {
      const scene = new Object3D()

      requests.push(path)
      scene.name = path
      return { scene }
    }
  })
  const { model, wreck } = getRobot('Argus')

  t.after(disposeAssets)
  assert.equal(district.name, '/assets/ashfall/district.glb')
  assert.equal(model.scene.name, '/assets/nvidra-argus/argus.glb')
  assert.equal(wreck.name, '/assets/nvidra-argus/wreck.glb')
  assert.deepEqual(requests.sort(), [district.name, model.scene.name, wreck.name].sort())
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
  assert.deepEqual(disposed, ['/assets/ashfall/district.glb'])
  late.resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(disposed, ['/assets/ashfall/district.glb', '/assets/nvidra-argus/argus.glb'])
})

test('restarting with a different squad size updates targets and victory together', t => {
  const scene = new Scene()
  const damage = createDamageVisuals(scene)
  const snapshots = []
  const duel = createDuel(health => snapshots.push(health), 3)
  const options = {
    scene, damage, duel, model: argus.scene, animations: argus.animations, district: district.scene,
    bounds: createAshfallBounds(), wreck: new Object3D(), audible: () => false, play() {}
  }

  mockSounds(t)
  t.after(() => damage.dispose())
  for (const count of [3, 1, 2, 3]) {
    duel.reset(undefined, count)
    const squad = createEnemySquad(options)

    assert.equal(squad.members.length, count)
    assert.deepEqual(snapshots.at(-1).enemies, Array(count).fill(1000))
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
      bursts: sounds.filter(name => name === 'machine-gun.wav').length,
      rockets: sounds.filter(name => name === 'missile-launch.wav').length
    }
  })
  const [easy, normal, hard] = results

  for (const key of ['lateral', 'bursts', 'rockets']) {
    assert.ok(easy[key] < normal[key] && normal[key] < hard[key], JSON.stringify(results))
  }
})
