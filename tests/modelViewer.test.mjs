import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { Box3, BoxGeometry, Group, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { createPreviewMotion } = await import('../src/modelViewer/createPreviewMotion.ts')
const { previewModels } = await import('../src/modelViewer/previewModels.ts')

const { createPreviewPlayback } = await import('../src/modelViewer/createPreviewPlayback.ts')

const { createPreviewRack } = await import('../src/modelViewer/createPreviewRack.ts')
const { previewModules, previewSlots } = await import('../src/modelViewer/previewModules.ts')
const { loadArgusRack } = await import('../src/modelViewer/loadArgusRack.ts')

const { mergePaintedParts } = await import('../src/modelViewer/mergePaintedParts.ts')
const { loadArenaRobot } = await import('../src/modelViewer/loadArenaRobot.ts')
const { arenas } = await import('../src/maps/pvp/arenas.ts')

const { createTrainingGun } = await import('../src/combat/pvp/createTrainingGun.ts')
const { createTrainingFire } = await import('../src/modelViewer/createTrainingFire.ts')
const { createTrainingTrace } = await import('../src/modelViewer/createTrainingTrace.ts')

const { createTrainingBots } = await import('../src/modelViewer/createTrainingBots.ts')
const { createArenaScenery } = await import('../src/maps/pvp/createArenaScenery.ts')

const { createHullTrial } = await import('../src/combat/pvp/createHullTrial.ts')
const { createTrainingMovement } = await import('../src/modelViewer/createTrainingMovement.ts')
const { createTrainingRockets } = await import('../src/modelViewer/createTrainingRockets.ts')
const { createTrainingAudio } = await import('../src/modelViewer/createTrainingAudio.ts')

const { createOnlineMotion } = await import('../src/modelViewer/createOnlineMotion.ts')
const { createFlights } = await import('../src/combat/pvp/createFlights.ts')
const { HULL_WEAPONS } = await import('../src/combat/pvp/hullWeapons.ts')
const { createOnlineRockets } = await import('../src/modelViewer/createOnlineRockets.ts')

hooks.deregister()
for (const model of previewModels.filter(({ shots }) => shots)) {
  test(model.name + ' completes preview cycle and releases effects', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const { scene, animations } = asset
    const children = [...scene.children]
    const motion = createPreviewMotion(asset, model)
    const phases = new Set()
    const walk = animations.find(({ name }) => name === 'Walk')
    const effects = scene.children.filter(child => !children.includes(child))
    const [flash, trace, rocket] = effects
    const launches = new Set()
    const sides = new Set()
    const origins = new Set()
    const point = new Vector3()
    let distance = 0
    let flashes = 0

    for (let frame = 0; frame < 660; frame++) {
      const step = motion.update(1 / 60, 'Авто')

      phases.add(motion.phase)
      if (frame < 60) {
        distance += step
      }
      if (model.routine === 'argus' && rocket.visible) {
        assert.equal(motion.phase, 'Ракетный залп')
        assert.equal(trace.visible, false)
        if (flash.visible) {
          const local = scene.getObjectByName('Sensor').worldToLocal(flash.position.clone())

          launches.add([local.x, local.y, local.z].map(value => Math.round(value * 1000)).join(','))
          assert.ok(rocket.position.z > flash.position.z)
        }
      }
      if (flash.visible && trace.visible) {
        if (motion.phase === 'Ходьба с огнём') {
          flashes++
          assert.ok(step > 0)
        }
        assert.ok(flash.position.y > 1 && flash.position.z > 0)
        assert.ok(trace.position.z > flash.position.z)
        if (model.beam && flash.position.x < 0) {
          const emitter = scene.getObjectByName(model.beam.node)
          const center = emitter.localToWorld(new Vector3(...model.beam.offset))
          const start = trace.localToWorld(new Vector3(0, 0, -1))

          assert.ok(center.distanceTo(flash.position) < 1e-5)
          assert.ok(center.distanceTo(start) < 1e-5)
          sides.add('beam')
        } else {
          const index = model.shots.findIndex(({ node, offset }) => {
            const part = scene.getObjectByName(node)

            return part.localToWorld(point.set(...offset)).distanceTo(flash.position) < 1e-5
          })

          assert.ok(index >= 0)
          if (model.rockets) {
            const remaining = model.shots.filter(({ node }) => scene.getObjectByName(node).scale.x > 0)

            assert.equal(remaining.length, 11 - index)
            assert.equal(model.shots[index].node, 'Round_' + (index % 2 === 0 ? 'L' : 'R') + (Math.floor(index / 2) + 1))
          }
          origins.add(index)
          assert.ok(trace.position.y > 1)
          sides.add('shot')
        }
      }
    }
    assert.ok(Math.abs(distance - model.metersPerCycle / walk.duration) < 1e-6)
    assert.deepEqual([...phases], [
      'Ходьба', 'Ходьба с огнём', 'Стрельба',
      ...(model.routine === 'argus' ? ['Ракетный залп'] : []),
      ...(model.routine === 'hammer' ? ['Плечевые пулемёты', 'Оглушающий удар'] : []),
      'Попадание', 'Ожидание'
    ])
    assert.equal(motion.phase, 'Ходьба')
    assert.ok(flashes > 0)
    assert.equal(origins.size, model.shots.length)
    if (model.beam) {
      assert.deepEqual([...sides], ['shot', 'beam'])
    }
    if (model.rockets) {
      assert.equal(origins.size, 12)
      assert.ok(model.shots.every(({ node }) => scene.getObjectByName(node).scale.x === 1))
    }
    if (model.routine === 'argus') {
      assert.equal(launches.size, 6)
      motion.update(1 / 60, 'Ракетный залп')
      assert.ok(rocket.visible && flash.visible)
    }
    assert.equal(effects.length, model.routine === 'argus' ? 3 : 2)
    motion.update(1 / 60, 'Стрельба')
    assert.ok(flash.visible && trace.visible)
    motion.update(1 / 60, 'Ожидание')
    assert.ok(effects.every(effect => effect.visible === false))
    motion.dispose()
    assert.deepEqual(scene.children, children)
  })
}

for (const model of previewModels.filter(({ model }) => /^\/assets\/(assault|support|rocketeer|sniper|hammer)\//.test(model))) {
  test(model.name + ' keeps animated modules on target while walking and firing', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const motion = createPreviewMotion(asset, model)
    const support = model.model.startsWith('/assets/support/') || model.rockets
    const hammer = model.model.startsWith('/assets/hammer/')
    const names = hammer ? ['Front', 'Shoulder_L', 'Shoulder_R'] : model.heavyPulse ? ['Front'] : support ? ['Pod_L', 'Pod_R'] : ['Front', 'Beam']
    const modules = names.map(name => asset.scene.getObjectByName(name))
    const target = new Vector3(0, hammer ? 2.914 : model.heavyPulse ? 1.991 : support ? 2.416 : 1.717, 20)
    const origin = new Vector3()
    const direction = new Vector3()

    for (const mode of ['Ходьба', 'Ходьба с огнём']) {
      for (let frame = 0; frame < 320; frame++) {
        motion.update(1 / 120, mode)
        for (const part of modules) {
          part.getWorldPosition(origin)
          part.localToWorld(direction.set(0, -1, 0)).sub(origin)
          origin.addScaledVector(direction, (target.z - origin.z) / direction.z)
          assert.ok(origin.distanceTo(target) < .01, part.name + ' ' + mode + ' ' + origin.distanceTo(target))
        }
      }
    }
    motion.dispose()
  })
}

for (const model of previewModels.filter(({ routine }) => routine === 'engineer')) {
  test(model.name + ' alternates hands and leaves a stationary mine during placement', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const { scene } = asset
    const motion = createPreviewMotion(asset, model)
    const mine = scene.getObjectByName('Mine')
    const hands = ['Hand_L', 'Hand_R'].map(name => scene.getObjectByName(name))
    const strikes = new Set()
    const phases = new Set()
    const point = new Vector3()
    const landing = new Vector3()
    let grounded = 0

    for (let frame = 0; frame < 660; frame++) {
      motion.update(1 / 60, 'Авто')
      phases.add(motion.phase)
      if (motion.phase === 'Удары руками') {
        for (const hand of hands) {
          if (hand.getWorldPosition(point).z > 1.3) {
            strikes.add(hand.name)
          }
        }
      }
      if (motion.phase === 'Установка мины') {
        mine.getWorldPosition(point)
        if (point.y < .076 && mine.scale.x > .99) {
          if (grounded === 0) {
            landing.copy(point)
          }
          assert.ok(landing.distanceTo(point) < .001)
          grounded++
        }
      } else {
        assert.ok(mine.scale.x < .001)
      }
    }
    assert.deepEqual([...phases], ['Ходьба', 'Удары руками', 'Установка мины', 'Попадание', 'Ожидание'])
    assert.equal(motion.phase, 'Ходьба')
    assert.deepEqual([...strikes], ['Hand_L', 'Hand_R'])
    assert.ok(grounded > 50)
    motion.update(.01, 'Установка мины')
    assert.equal(motion.phase, 'Установка мины')
    motion.update(.01, 'Удары руками')
    assert.equal(motion.phase, 'Удары руками')
    assert.ok(mine.scale.x < .001)
    motion.dispose()
  })
}

for (const model of previewModels.filter(({ routine }) => routine === 'interceptor')) {
  test(model.name + ' chains two dashes and blade combos before a chest beam', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const { scene } = asset
    const motion = createPreviewMotion(asset, model)
    const beam = scene.getObjectByName('ChestBeam')
    const trail = scene.getObjectByName('Trail_L')
    const hands = ['Hand_L', 'Hand_R'].map(name => scene.getObjectByName(name))
    const phases = []
    const strikes = new Set()
    const point = new Vector3()
    let lit = false

    for (let frame = 0; frame < 630; frame++) {
      motion.update(1 / 60, 'Авто')
      if (phases.at(-1) !== motion.phase) {
        phases.push(motion.phase)
      }
      if (motion.phase === 'Удары клинками') {
        for (const hand of hands) {
          if (hand.getWorldPosition(point).z > 1.15) {
            strikes.add(hand.name)
          }
        }
      }
      if (beam.scale.y > .9) {
        assert.equal(motion.phase, 'Луч из груди')
        assert.equal(beam.parent.name, 'Core')
        lit = true
      }
    }
    assert.deepEqual(phases, ['Ходьба', 'Рывок', 'Удары клинками', 'Рывок', 'Удары клинками', 'Луч из груди', 'Попадание', 'Ожидание', 'Ходьба'])
    assert.deepEqual([...strikes], ['Hand_L', 'Hand_R'])
    assert.ok(lit)
    for (const fps of [30, 120]) {
      let distance = 0
      let peak = 0

      for (let frame = 0; frame < fps * .7; frame++) {
        const step = motion.update(1 / fps, 'Рывок')

        distance += step
        peak = Math.max(peak, step * fps)
        assert.ok(beam.scale.y < .001)
      }
      assert.ok(Math.abs(distance - 4.5) < .001)
      assert.ok(peak > 12)
      motion.update(.01, 'Ожидание')
      assert.ok(trail.scale.y < .001)
    }
    motion.dispose()
  })
}

for (const model of previewModels.filter(({ routine }) => routine === 'guardian')) {
  test(model.name + ' projects a transparent shield beyond both sides of the chassis', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const { scene } = asset
    const motion = createPreviewMotion(asset, model)
    const field = scene.getObjectByName('Barrier')
    const body = new Box3()
    const shield = new Box3()
    const point = new Vector3()
    let transparent = false

    for (let frame = 0; frame < 240; frame++) {
      motion.update(1 / 60, 'Авто')
    }
    assert.equal(motion.phase, 'Энергетический щит')
    scene.updateMatrixWorld(true)
    scene.traverse(part => {
      if (part.isSkinnedMesh) {
        const { geometry: { attributes: { skinIndex, position } }, skeleton, material } = part

        skeleton.update()
        for (let i = 0; i < position.count; i++) {
          const onField = skeleton.bones[skinIndex.getX(i)] === field

          part.getVertexPosition(i, point)
          part.localToWorld(point)
          if (onField) {
            shield.expandByPoint(point)
            if (material.transparent && material.opacity > 0 && material.opacity < 1) {
              transparent = true
            }
          } else {
            body.expandByPoint(point)
          }
        }
      }
    })
    assert.ok(transparent)
    assert.ok(shield.min.x < body.min.x - 1)
    assert.ok(shield.max.x > body.max.x + 1)
    assert.ok(shield.max.y > body.max.y)
    assert.ok(shield.min.z > body.max.z)
    assert.equal(scene.getObjectByName('Buckler'), undefined)
    for (const action of ['Удар щитом', 'Ожидание', 'Ходьба', 'Попадание']) {
      motion.update(.01, action)
      assert.equal(motion.phase, action)
      assert.ok(field.scale.x > .2 && field.scale.x < .25)
      assert.ok(field.scale.z > .4 && field.scale.z < .5)
    }
    motion.update(.01, 'Энергетический щит')
    motion.update(.25, 'Энергетический щит')
    assert.ok(field.scale.x > .25 && field.scale.x < .95)
    motion.dispose()
  })
}

for (const model of previewModels.filter(({ routine }) => routine === 'hammer')) {
  test(model.name + ' alternates shoulder flashes and lands both front feet before the stun waves', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const motion = createPreviewMotion(asset, model)
    const sides = ['L', 'R'].map(side => ({
      flash: asset.scene.getObjectByName('Spark_' + side),
      wave: asset.scene.getObjectByName('Wave_' + side),
      front: asset.scene.getObjectByName('Ankle_' + side + 'F'),
      rear: asset.scene.getObjectByName('Ankle_' + side + 'B')
    }))
    const point = new Vector3()
    const bursts = new Set()

    for (let frame = 0; frame < 36; frame++) {
      motion.update(1 / 30, 'Плечевые пулемёты')
      const lit = sides.filter(({ flash }) => flash.scale.x > .5)

      assert.ok(lit.length <= 1)
      for (const { flash } of lit) {
        bursts.add(flash.name)
      }
    }
    assert.equal(bursts.size, 2)
    for (let frame = 1; frame <= 40; frame++) {
      motion.update(1 / 30, 'Оглушающий удар')
      for (const { flash, wave, front, rear } of sides) {
        const height = front.getWorldPosition(point).y

        assert.ok(Math.abs(rear.getWorldPosition(point).y - .36) < .002)
        assert.ok(flash.scale.x < .001)
        if (frame === 20) {
          assert.ok(height > 1.6)
        }
        if (frame <= 27) {
          assert.ok(wave.scale.x < .001)
        } else {
          assert.ok(Math.abs(height - .36) < .002)
          assert.ok(wave.scale.x > .1)
        }
      }
    }
    motion.update(.2, 'Ожидание')
    assert.ok(sides.every(({ wave }) => wave.scale.x < .001))
    motion.dispose()
  })
}

for (const model of previewModels.filter(({ routine }) => routine === 'forge')) {
  test(model.name + ' fires twelve rockets, breathes fire and drops four bombs in one cycle', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const motion = createPreviewMotion(asset, model)
    const { scene } = asset
    const rockets = scene.getObjectsByProperty('isBone', true).filter(({ name }) => name.startsWith('Rocket_'))
    const top = scene.getObjectByName('Gate_T')
    const bottom = scene.getObjectByName('Gate_B')
    const flames = scene.getObjectsByProperty('isBone', true).filter(({ name }) => name.startsWith('Flame_'))
    const bombs = Array.from({ length: 4 }, (_, index) => ({
      bomb: scene.getObjectByName('Bomb_' + index),
      blast: scene.getObjectByName('Blast_' + index)
    }))
    const phases = new Set()
    const launches = new Set()
    const airborne = new Set()
    const gap = () => top.getWorldPosition(point).y - bottom.getWorldPosition(point).y
    const impacts = new Set()
    const point = new Vector3()
    let reach = 0

    for (let frame = 0; frame < 612; frame++) {
      motion.update(1 / 60, 'Авто')
      phases.add(motion.phase)
      for (const rocket of rockets) {
        if (rocket.scale.x > .5 && rocket.getWorldPosition(point).z > 4) {
          assert.equal(motion.phase, 'Ракетный залп')
          launches.add(rocket.name)
        }
      }
      for (const flame of flames) {
        if (flame.scale.x > .01) {
          assert.equal(motion.phase, 'Огненное дыхание')
          reach = Math.max(reach, flame.getWorldPosition(point).z)
        }
      }
      for (const { bomb, blast } of bombs) {
        if (bomb.scale.x > .5 && bomb.getWorldPosition(point).y > 6) {
          assert.equal(motion.phase, 'Бомбы из труб')
          airborne.add(bomb.name)
        }
        if (blast.scale.x > .1) {
          assert.ok(airborne.has(bomb.name))
          assert.ok(bomb.scale.x < .01)
          impacts.add(blast.name)
        }
      }
    }
    assert.deepEqual([...phases], ['Ходьба', 'Ракетный залп', 'Огненное дыхание', 'Бомбы из труб', 'Попадание', 'Ожидание'])
    assert.equal(launches.size, 12)
    assert.equal(impacts.size, 4)
    assert.ok(reach > 6)
    assert.ok(rockets.every(rocket => rocket.scale.x > .99))
    assert.ok(gap() < .9)
    motion.update(.9, 'Огненное дыхание')
    assert.ok(gap() > 1.95)
    assert.ok(flames.some(flame => flame.scale.x > .1))
    motion.update(.5, 'Бомбы из труб')
    assert.ok(gap() < .9)
    assert.ok(flames.every(flame => flame.scale.x < .001))
    assert.ok(bombs.some(({ bomb }) => bomb.scale.x > .5))
    motion.update(.01, 'Ожидание')
    assert.ok(bombs.every(({ bomb, blast }) => bomb.scale.x < .001 && blast.scale.x < .001))
    motion.dispose()
  })
}

const loadDebrisAsset = path => {
  const file = readFileSync(new URL('../public' + path, import.meta.url))

  return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
}

test('PvP · объединение сохраняет треугольники и окраску каждого подвижного узла', async () => {
  const paths = [
    '/assets/spectre/spectre.glb', '/assets/titan/titan.glb',
    ...previewModules.map(([id]) => '/assets/pvp-modules/' + id + '.glb')
  ]
  const capture = scene => {
    const triangles = []
    let calls = 0

    scene.traverse(mesh => {
      if (mesh.isMesh) {
        const { geometry: { attributes: { position, normal, color }, index }, material } = mesh
        const surface = [mesh.parent.uuid, material.metalness, material.roughness,
          material.emissiveIntensity, ...material.emissive.toArray()].join(',')
        const vertices = []

        calls++
        for (let i = 0; i < position.count; i++) {
          const rgb = color ? [color.getX(i), color.getY(i), color.getZ(i)] : material.color.toArray()

          vertices.push([position.getX(i), position.getY(i), position.getZ(i),
            normal.getX(i), normal.getY(i), normal.getZ(i), ...rgb.map(Math.fround)].join(','))
        }
        for (let i = 0; i < index.count; i += 3) {
          triangles.push([surface, vertices[index.getX(i)], vertices[index.getX(i + 1)], vertices[index.getX(i + 2)]].join('|'))
        }
      }
    })
    return { calls, triangles: triangles.sort() }
  }

  for (const path of paths) {
    const asset = await loadDebrisAsset(path)
    const before = capture(asset.scene)

    mergePaintedParts(asset)
    const after = capture(asset.scene)

    assert.equal(after.triangles.length, before.triangles.length, path)
    assert.ok(after.triangles.every((triangle, i) => triangle === before.triangles[i]), path)
    assert.ok(after.calls <= before.calls, path)
    if (path.includes('/pvp-modules/') === false) {
      assert.ok(after.calls < before.calls, path)
    }
  }
})

for (const model of previewModels.filter(({ wreck, model }) => wreck && model.endsWith('/lod1.glb') === false)) {
  test(model.name + ' breaks apart in four keys, settles and replays', async t => {
    const asset = await loadDebrisAsset(model.model)
    const debris = await loadDebrisAsset(model.wreck)
    const intact = new Box3().setFromObject(asset.scene, true)
    const playback = createPreviewPlayback(asset, model, debris)
    const { scene, animations: [clip] } = debris
    const box = new Box3()
    const initial = new Box3().setFromObject(scene, true)
    const starting = scene.children.map(part => box.setFromObject(part, true).getCenter(new Vector3()))
    const center = new Vector3()
    const step = clip.duration / 60
    let lowest = 0

    t.after(playback.dispose)
    if (model.volley || model.name === 'NVIDRA Argus') {
      assert.ok(initial.min.distanceTo(intact.min) < .001)
      assert.ok(initial.max.distanceTo(intact.max) < .001)
    }
    assert.equal(clip.name, 'Destroy')
    assert.equal(clip.tracks.length, scene.children.length * 2)
    assert.ok(clip.tracks.every(({ times }) => times.length === 4))
    playback.update(0, 'Уничтожение')
    assert.equal(asset.scene.visible, false)
    assert.equal(scene.visible, true)
    for (let i = 0; i < 61; i++) {
      playback.update(step, 'Уничтожение')
      lowest = Math.min(lowest, box.setFromObject(scene, true).min.y)
    }
    for (const [i, part] of scene.children.entries()) {
      assert.ok(Math.abs(box.setFromObject(part, true).min.y) < .0001, part.name)
      assert.ok(box.getCenter(center).distanceTo(starting[i]) > .05, part.name)
    }
    assert.ok(lowest > -.005, 'ground penetration ' + lowest)
    playback.update(1 - step, 'Уничтожение')
    assert.ok(box.setFromObject(scene.children[0], true).getCenter(center).distanceTo(starting[0]) < .001)
    playback.update(0, 'Ожидание')
    assert.equal(asset.scene.visible, true)
    assert.equal(scene.visible, false)
  })
}

for (const model of previewModels.filter(({ volley }) => volley)) {
  test(model.name + ' varies bursts and recoils only at the firing socket', async () => {
    const file = readFileSync(new URL('../public' + model.model, import.meta.url))
    const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
    const { scene } = asset
    const guns = model.shots.map(({ node }) => scene.getObjectByName(node))
    const rest = guns.map(({ position }) => position.z)
    const motion = createPreviewMotion(asset, model)
    const flash = scene.children.at(-2)
    const firing = []
    const colors = new Set()
    let lit = false

    for (let frame = 0; frame < 120; frame++) {
      motion.update(1 / 60, 'Стрельба')
      if (flash.visible && lit === false) {
        const active = guns.filter(({ position }, index) => rest[index] - position.z > .001)

        assert.equal(active.length, 1)
        firing.push(active[0].name)
        colors.add(flash.material.color.getHex())
      }
      lit = flash.visible
    }
    assert.equal(colors.size, 2)
    assert.deepEqual(firing.slice(0, 4), model.volley === 'spectre'
      ? ['Top', 'Left', 'Right', 'Left']
      : ['Right', 'Left', 'Left', 'Left'])
    motion.dispose()
  })
}

for (const model of previewModels.filter(({ volley }) => volley)) {
  test(model.name + ' carries three mounts on a detachable rack', async () => {
    const { scene } = await loadDebrisAsset(model.model)
    const debris = await loadDebrisAsset(model.wreck)
    const rack = scene.getObjectByName('Rack')
    const mounts = ['Mount_L', 'Mount_Core', 'Mount_R'].map(name => rack.getObjectByName(name))
    const [left, center, right] = mounts

    assert.equal(rack.parent.name, 'Chest')
    assert.ok(mounts.every(mount => mount.parent === rack))
    assert.ok(left.position.x > center.position.x && center.position.x > right.position.x)
    assert.ok(debris.scene.getObjectByName('Debris_Rack'))
  })
}

test('Argus preview mounts the empty rack on Chest without campaign badges', async () => {
  const { scene } = await loadDebrisAsset('/assets/nvidra-argus/argus.glb')
  const chest = scene.getObjectByName('Chest')

  await loadArgusRack(scene, { loadAsync: loadDebrisAsset })
  for (const name of ['Mount_L', 'Mount_R', 'Mount_Core']) {
    assert.ok(chest.getObjectByName(name))
  }
  for (const name of ['Badge_01', 'Badge_02', 'Badge_03']) {
    assert.equal(chest.getObjectByName(name).visible, false)
  }
})

for (const model of previewModels.filter(({ rack }) => rack)) {
  test(model.name + ' fits every animated attachment in all three slots', async () => {
    const { scene } = await loadDebrisAsset(model.model)
    const group = new Group()
    const loader = { loadAsync: loadDebrisAsset }

    group.add(scene)
    if (model.rack === 'argus') {
      await loadArgusRack(scene, loader)
    }
    const rack = createPreviewRack(scene, model.rack, loader, group)
    const sockets = previewSlots.map(([name]) => scene.getObjectByName(name))
    const boxes = sockets.map(() => new Box3())

    for (const [id] of previewModules) {
      const [first, second] = previewModules.filter(([key]) => key !== id).map(([key]) => key)

      await rack.select([id, '', ''])
      for (const duplicate of [[id, id], [id, '', id], ['', id, id], [id, id, id]]) {
        await assert.rejects(rack.select(duplicate), /уже установлен/)
        assert.deepEqual(sockets.map(socket => socket.children.length), [1, 0, 0])
      }
      await rack.select([])
      for (const ids of [[first, id, second], [first, second, id], [id, first, second]]) {
        await rack.select(ids)
        for (const working of [false, true]) {
          for (let i = 0; i < 36; i++) {
            rack.update(.125, working)
            group.updateMatrixWorld()
            for (const [index, socket] of sockets.entries()) {
              const bounds = boxes[index].setFromObject(socket, true)

              assert.ok(bounds.max.y > socket.getWorldPosition(new Vector3()).y + .3, id)
            }
            assert.equal(boxes[0].intersectsBox(boxes[1]), false, id)
            assert.equal(boxes[1].intersectsBox(boxes[2]), false, id)
          }
        }
      }
      rack.update(0, true, 0)
      assert.equal(group.children.length, 4)
      rack.update(0, true, 1)
      rack.update(0, false)
      assert.equal(group.children.length, 1)
    }
    rack.dispose()
    assert.ok(sockets.every(socket => socket.children.length === 0))
  })
}

test('each PvP module ships with distinct idle and active motion', async () => {
  for (const [id] of previewModules) {
    const { animations } = await loadDebrisAsset('/assets/pvp-modules/' + id + '.glb')

    assert.deepEqual(animations.map(({ name }) => name).sort(), ['Active', 'Idle'])
    for (const clip of animations) {
      assert.ok(clip.validate(), id)
      assert.ok(clip.tracks.some(track => track.values.some((value, i) =>
        Math.abs(value - track.values[i % track.getValueSize()]) > .001)), id)
    }
  }
})

test('mounted weapons emit only when active and release their effects on replacement', async () => {
  const { scene } = await loadDebrisAsset('/assets/spectre/spectre.glb')
  const group = new Group()
  const rack = createPreviewRack(scene, 'spectre', { loadAsync: loadDebrisAsset }, group)
  const socket = scene.getObjectByName('Mount_L')

  group.add(scene)
  for (const [id] of previewModules.slice(0, 8)) {
    const launches = new Set()
    let emitted = false
    let airborne = false

    await rack.select([id])
    rack.update(0, false)
    assert.equal(group.getObjectByName('ModuleFX'), undefined)
    for (let frame = 0; frame < 270; frame++) {
      rack.update(1 / 60, true)
      const effects = group.getObjectByName('ModuleFX')
      const [particles, ...rockets] = effects.children

      assert.ok(particles.count <= particles.instanceMatrix.count)
      if (particles.count > 0) {
        emitted = true
        assert.ok(particles.instanceMatrix.array.every(Number.isFinite))
      }
      if (id === 'Hornet') {
        for (const rocket of rockets) {
          if (rocket.visible && !rocket.isInstancedMesh) {
            const local = socket.worldToLocal(rocket.position.clone())

            launches.add([local.x, local.y].map(value => value.toFixed(3)).join(','))
          }
        }
      }
      if (id === 'Wasp' && socket.getObjectByName('Drone1').position.z > 1 &&
        socket.getObjectByName('Drone-1').position.z > 1 && particles.count > 0) {
        airborne = true
      }
    }
    assert.ok(emitted, id)
    if (id === 'Hornet') {
      assert.equal(launches.size, 6)
    }
    if (id === 'Wasp') {
      assert.ok(airborne)
      assert.ok(socket.getObjectByName('Drone1').position.z < .01)
    }
    rack.update(0, false)
    assert.equal(group.children.length, 1)
    rack.update(.02, true)
    await rack.select([])
    assert.equal(group.children.length, 1)
  }
  rack.dispose()
})

for (const { rack } of previewModels.filter(({ rack }) => rack)) {
  test(rack + ' высаживается с навесами и освобождает сцену', async () => {
    const world = new Scene()
    const loader = { loadAsync: loadDebrisAsset }
    const equipment = ['Vulcan', '', 'Hornet']

    for (const { starts } of arenas) {
      const [landing] = starts
      const robot = await loadArenaRobot(loader, world, landing, rack, equipment)
      const { scene } = robot
      const { position } = scene

      world.add(scene)
      assert.equal(position.y, landing.launch.y)
      for (let frame = 0; frame < 120; frame++) {
        robot.update(1 / 60)
      }
      assert.ok(robot.landed)
      assert.ok(position.distanceTo(new Vector3(landing.x, 0, landing.z)) < .001)
      assert.ok(scene.getObjectByName('Mount_L').children.length > 0)
      assert.ok(scene.getObjectByName('Mount_R').children.length > 0)
      position.x += .05
      robot.update(1 / 60, .05)
      assert.ok(Math.abs(position.x - landing.x - .05) < .001)
      robot.dispose()
      assert.equal(world.children.length, 0)
    }
  })
}

test('5×5 одновременно активирует 30 эффектов и выгружает все модели', async () => {
  const world = new Scene()
  const loader = { loadAsync: loadDebrisAsset }
  const team = ['argus', 'spectre', 'titan', 'spectre', 'argus']
  const robots = await Promise.all([...team, ...team].map(style =>
    loadArenaRobot(loader, world, undefined, style, ['Vulcan', 'Prism', 'Hornet'])
  ))

  for (const robot of robots) {
    world.add(robot.scene)
    robot.scene.position.set(1, 6, 3)
    robot.update(.05, .1, true)
    assert.equal(robot.scene.position.y, 6)
  }
  assert.equal(world.children.filter(({ name }) => name === 'ModuleFX').length, 30)
  for (const robot of robots) {
    robot.dispose()
  }
  assert.equal(world.children.length, 0)
})

test('Прицел учитывает ближнюю живую цель, дальность и укрытия между камерой, корпусом и целью', () => {
  const scenery = new Group()
  const trace = createTrainingTrace(scenery)
  const eye = new Vector3(0, 6, -4)
  const body = new Vector3(0, 2, 0)
  const muzzle = new Vector3(0, 2, 2)
  const direction = new Vector3(0, 2, 20).sub(eye).normalize()
  const near = { box: new Box3(new Vector3(-1, 0, 19), new Vector3(1, 4, 21)), health: 1 }
  const far = { box: new Box3(new Vector3(-1, 0, 24), new Vector3(1, 4, 26)), health: 1 }
  const wall = new Mesh(new BoxGeometry(4, 3, .5))
  const focus = () => trace.focus([far, near], eye, direction, body)
  const shoot = () => trace.shoot([far, near], eye, direction, body, muzzle)

  assert.equal(focus(), near)
  assert.equal(trace.focus([near], eye, new Vector3(1, 0, 0), body), undefined)
  assert.equal(shoot(), near)
  near.health = 0
  assert.equal(focus(), far)
  assert.equal(shoot(), far)
  far.box.translate(new Vector3(0, 0, 35))
  far.box.getCenter(direction).sub(eye).normalize()
  assert.equal(focus(), far)
  far.box.translate(new Vector3(0, 0, 35))
  far.box.getCenter(direction).sub(eye).normalize()
  assert.equal(focus(), undefined)
  assert.equal(shoot(), undefined)
  near.health = 1
  near.box.getCenter(direction).sub(eye).normalize()
  scenery.add(wall)
  for (const z of [1, 8, 18]) {
    wall.position.set(0, 1.5, z)
    wall.updateMatrixWorld()
    assert.equal(shoot(), undefined)
    assert.ok(trace.destination.z <= z)
    if (z === 18) {
      assert.equal(focus(), undefined)
    }
  }
  wall.geometry.dispose()
  wall.material.dispose()
})

test('Мишени всех трёх корпусов получают хитбокс и освобождают обломки вместе с навесами', async () => {
  const loader = { loadAsync: loadDebrisAsset }
  const world = new Scene()

  for (const style of ['argus', 'spectre', 'titan']) {
    const robot = await loadArenaRobot(loader, world, arenas[0].starts[1], style, ['Boost', 'Dome', 'Hornet'], true)
    const { scene, bounds } = robot

    world.add(scene)
    robot.update(2)
    scene.updateMatrixWorld()
    assert.ok(bounds.containsPoint(new Vector3(0, 1.5, 0)))
    assert.ok(bounds.max.y < 6)
    robot.destroy()
    robot.update(.1)
    assert.equal(scene.visible, false)
    assert.ok(world.children.some(child => child.visible && child.position.equals(scene.position)))
    robot.update(3)
    robot.dispose()
    assert.equal(world.children.length, 0)
  }
})

test('Огонь по центру камеры из трёх моделей с перезарядкой до уничтожения Spectre', async () => {
  const loader = { loadAsync: loadDebrisAsset }
  const scene = new Scene()
  const scenery = new Group()
  const camera = new PerspectiveCamera(58, 1, .15, 500)

  camera.position.set(0, 8, -8)
  camera.lookAt(0, 1.5, 20)
  camera.updateMatrixWorld()
  for (const active of ['argus', 'titan', 'spectre']) {
    const player = await loadArenaRobot(loader, scene, undefined, active, [], true)
    const opponent = await loadArenaRobot(loader, scene, undefined, 'spectre', [], true)
    let hud
    const run = () => {
      const gun = createTrainingGun()
      const combat = createTrainingFire({
        scene, scenery, camera, gun, player, opponents: [opponent],
        report(next) {
          hud = next
        }
      })

      gun.press()
      for (let i = 0; i < 1800 && hud.remaining > 0; i++) {
        combat.update(1 / 60)
      }
      assert.equal(hud.remaining, 0, active)
      assert.equal(hud.ammo.getSnapshot().rounds, { argus: 0, titan: 35, spectre: 33 }[active])
      assert.equal(opponent.scene.visible, false)
      combat.dispose()
    }

    scene.add(player.scene, opponent.scene)
    opponent.scene.position.z = 20
    scene.updateMatrixWorld()
    run()
    opponent.dispose()
    player.dispose()
    assert.equal(scene.children.length, 0)
  }

})

for (const arena of arenas) {
  test(arena.name + ' — четыре бота преследуют и уничтожают игрока, затем бой останавливается', async () => {
    const scene = new Scene()
    const scenery = createArenaScenery(arena)
    const loader = { loadAsync: loadDebrisAsset }
    const styles = ['argus', 'spectre', 'titan', 'argus', 'spectre']
    const robots = await Promise.all(styles.map((style, index) =>
      loadArenaRobot(loader, scene, arena.starts[index], style, [], true)
    ))
    const [player, ...opponents] = robots
    const run = () => {
      const camera = new PerspectiveCamera()
      let hud
      const combat = createTrainingFire({
        scene, scenery: scenery.group, camera, gun: createTrainingGun(), player, opponents,
        report(next) {
          hud = next
        }
      })
      const bots = createTrainingBots(arena, scene, scenery.group, combat)
      const tick = () => {
        player.update(.05)
        bots.update(.05)
        combat.update(.05)
      }

      assert.equal(hud.hp, 1000)
      assert.deepEqual(hud.slots, [])
      for (let i = 0; i < 2400 && combat.playing(); i++) {
        tick()
      }
      assert.ok(combat.targets.some(({ kit }) => kit.slots.length > 0))
      assert.equal(hud.hp, 0)
      assert.equal(player.scene.visible, false)
      assert.equal(hud.remaining, 4)
      for (const [index, robot] of opponents.entries()) {
        const { x, z } = arena.starts[index + 1]
        const { position } = robot.scene
        const final = position.clone()

        assert.ok(Math.hypot(position.x - x, position.z - z) > 3)
        tick()
        assert.ok(position.equals(final))
      }
      bots.dispose()
      combat.dispose()
    }

    try {
      scene.add(scenery.group)
      for (const robot of robots) {
        scene.add(robot.scene)
        robot.update(2)
      }
      scene.updateMatrixWorld()
      run()
    } finally {
      for (const robot of robots) {
        robot.dispose()
      }
      scenery.dispose()
      scenery.group.removeFromParent()
    }
    assert.equal(scene.children.length, 0)
  })
}

test('Огонь бота учитывает уход игрока с линии огня, союзника и укрытие', () => {
  const scenery = new Group()
  const trace = createTrainingTrace(scenery)
  const body = new Vector3(0, 2, 0)
  const muzzle = new Vector3(0, 2, 2)
  const aim = new Vector3(0, 2, 15)
  const player = { box: new Box3(new Vector3(-1, 0, 14), new Vector3(1, 4, 16)), health: 100 }
  const ally = { box: new Box3(new Vector3(-1, 0, 8), new Vector3(1, 4, 10)), health: 100 }
  const wall = new Mesh(new BoxGeometry(6, 6, 1))
  const shoot = () => trace.direct([player, ally], body, muzzle, aim)

  assert.equal(shoot(), ally)
  ally.health = 0
  assert.equal(shoot(), player)
  player.box.translate(new Vector3(3, 0, 0))
  assert.equal(shoot(), undefined)
  player.box.translate(new Vector3(-3, 0, 0))
  scenery.add(wall)
  wall.position.set(0, 3, 5)
  scenery.updateMatrixWorld()
  assert.equal(trace.visible(body, aim), false)
  assert.equal(shoot(), undefined)
  wall.geometry.dispose()
  wall.material.dispose()
})

test('PvP · прыжок и рывок Argus, откат и приземление с открытым меню', async () => {
  const scene = new Scene()
  const player = await loadArenaRobot({ loadAsync: loadDebrisAsset }, scene, undefined, 'argus', [], true)
  const actions = new Set(['jump'])
  const effects = []
  const arena = { radius: 50, halfDepth: 50, blocks: [] }
  const movement = createTrainingMovement(scene, arena, player, { actions, keys: new Set() },
    { playEffect: name => effects.push(name) })
  const step = new Vector3()
  const advance = (count, menu = false) => {
    for (let i = 0; i < count; i++) {
      movement.update(.01, step, 0, 4.55, menu)
    }
  }

  advance(54)
  assert.ok(Math.abs(player.scene.position.y - 1.5) < .001)
  advance(66, true)
  assert.ok(Math.abs(player.scene.position.y) < .001)
  actions.add('dash')
  advance(50)
  actions.add('dash')
  advance(50)
  actions.add('dash')
  advance(50)
  actions.add('dash')
  advance(10)
  assert.ok(Math.abs(player.scene.position.z + 15) < .001)
  assert.equal(movement.ability.charges, 0)
  assert.ok(movement.cooldown > 2)
  assert.deepEqual(effects, ['jump', 'landing', 'dash', 'dash', 'dash'])
  advance(240)
  assert.equal(movement.ability.charges, 1)
  assert.equal(movement.cooldown, 0)
  advance(50)
  assert.equal(movement.ability.charges, 2)
  advance(50)
  assert.equal(movement.ability.charges, 3)
  movement.dispose()
  player.dispose()
  assert.equal(scene.children.length, 0)
})

test('PvP · ПКМ трёх корпусов, задержка попадания, стена, звук и восстановление боекомплекта', async t => {
  const original = globalThis.Audio
  const played = []
  const loader = { loadAsync: loadDebrisAsset }
  const scene = new Scene()
  const camera = new PerspectiveCamera(58, 1, .15, 500)

  globalThis.Audio = class {
    constructor(url) {
      this.url = url
    }
    async play() {
      played.push(this.url)
    }
    pause() {}
  }
  t.after(() => {
    if (original) {
      globalThis.Audio = original
    } else {
      delete globalThis.Audio
    }
  })
  camera.position.set(0, 8, -8)
  camera.lookAt(0, 1.5, 20)
  camera.updateMatrixWorld()
  for (const style of ['argus', 'spectre', 'titan']) {
    const player = await loadArenaRobot(loader, scene, undefined, style, [], true)
    const enemy = await loadArenaRobot(loader, scene, undefined, 'spectre', [], true)
    const scenery = new Group()
    const gun = createTrainingGun()
    const audio = createTrainingAudio({ sound: true, effectsVolume: .5 }, [style, 'spectre'])
    const wall = new Mesh(new BoxGeometry(12, 12, 2))

    scene.add(player.scene, enemy.scene)
    enemy.scene.position.z = 20
    scene.updateMatrixWorld()
    const combat = createTrainingFire({ scene, scenery, player, opponents: [enemy], gun, camera, audio, report() {} })
    const rockets = createTrainingRockets(scene, scenery, camera, gun.ammo, combat)
    const target = combat.targets[0]
    const initial = target.health
    const advance = delta => {
      combat.update(delta)
      rockets.updateProjectiles(delta)
    }

    rockets.launch()
    advance(.1)
    assert.equal(target.health, initial)
    advance(1.3)
    const dealt = { argus: 22, spectre: 30, titan: 48 }[style]
    const sound = { argus: 'missile-launch.ogg', spectre: 'Needle.ogg', titan: 'shot.ogg' }[style]

    assert.equal(target.health, initial - dealt, style)
    assert.ok(played.some(url => url.endsWith(sound)))
    assert.ok(played.some(url => url.endsWith('missile-impact.ogg')))
    wall.position.z = 10
    scenery.add(wall)
    scenery.updateMatrixWorld()
    for (let i = 0; i < 5; i++) {
      advance(1.2)
      rockets.launch()
    }
    advance(3)
    assert.equal(target.health, initial - dealt)
    assert.equal(gun.ammo.getSnapshot().rocketTime, 2)
    advance(2)
    assert.equal(gun.ammo.getSnapshot().rockets, 6)
    wall.geometry.dispose()
    wall.material.dispose()
    rockets.dispose()
    combat.dispose()
    audio.dispose()
    player.dispose()
    enemy.dispose()
    assert.equal(scene.children.length, 0)
  }
})

test('PvP · громкость меняется во время очереди и сохраняет затухание звука', t => {
  const original = globalThis.Audio
  const tracks = []

  globalThis.Audio = class {
    async play() {
      tracks.push(this)
    }
    pause() {}
  }
  t.after(() => {
    if (original) {
      globalThis.Audio = original
    } else {
      delete globalThis.Audio
    }
  })
  const audio = createTrainingAudio({ sound: true, effectsVolume: 1 }, ['argus', 'spectre'])
  const rocket = new Audio()

  rocket.volume = .7
  audio.burst(0, 0)
  audio.burst(1, 8)
  audio.playEffect('jump')
  audio.play(rocket)
  const initial = tracks.map(track => track.volume)

  assert.ok(initial[0] > initial[1])
  audio.configure({ sound: false, effectsVolume: 1 })
  audio.playEffect('landing')
  assert.deepEqual(tracks.map(track => track.volume), [0, 0, 0, 0])
  audio.configure({ sound: true, effectsVolume: .25 })
  assert.deepEqual(tracks.map(track => track.volume), initial.map(volume => volume * .25))
  audio.dispose()
})

for (const style of ['spectre', 'titan', 'argus']) {
  test('Полигон · ' + style + ' · ходьба, Shift, огонь по Argus и ответный урон', async t => {
    const scene = new Scene()
    const loader = { loadAsync: loadDebrisAsset }
    const player = await loadArenaRobot(loader, scene, undefined, style, [], true)
    const opponent = await loadArenaRobot(loader, scene, undefined, 'argus', [], true)
    const camera = new PerspectiveCamera(58, 1, .15, 500)
    const arena = { radius: 50, halfDepth: 50, blocks: [] }
    const trial = createHullTrial(style)
    const gun = createTrainingGun(1 / trial.weapon.rate)
    const input = { keys: new Set(['KeyW']), actions: new Set(), dashHeld: false }
    const movement = createTrainingMovement(scene, arena, player, input, { playEffect() {} })
    const step = new Vector3()
    const dt = 1 / 60
    const offset = new Vector3(0, 6, -8)
    const speed = { spectre: 5.46, titan: 3.64, argus: 4.55 }[style]

    scene.add(player.scene, opponent.scene)
    opponent.scene.position.z = 32
    scene.updateMatrixWorld()
    const combat = createTrainingFire({
      ability: movement.ability, trial, scene, scenery: new Group(), camera, gun, player, opponents: [opponent], report() {}
    })
    const enemy = combat.targets[0]
    const advance = () => {
      movement.update(dt, step, Math.PI, speed, false)
      combat.pilot.sync()
      camera.position.copy(player.scene.position).add(offset)
      camera.lookAt(enemy.body)
      camera.updateMatrixWorld()
      combat.update(dt)
    }

    for (let i = 0; i < 120; i++) {
      advance()
    }
    const walked = player.scene.position.z
    const initial = combat.pilot.health

    assert.ok(Math.abs(walked - speed * 1.825) < .001)
    input.actions.add('dash')
    input.dashHeld = true
    gun.press()
    for (let i = 0; i < 60; i++) {
      advance()
    }
    const distance = player.scene.position.z - walked

    assert.equal(1000 - enemy.health, { spectre: 45, titan: 35, argus: 40 }[style])
    combat.hitPlayer(combat.pilot.body, enemy.kit)
    assert.equal(initial - combat.pilot.health, style === 'titan' ? 2 : 4)
    if (style === 'spectre') {
      assert.ok(Math.abs(distance - 20) < 1e-6)
    }
    if (style === 'titan') {
      assert.ok(Math.abs(distance - speed * .5 * .825) < .001)
    }
    t.diagnostic(style + ' · 2 с ходьбы ' + walked.toFixed(2) + ' м · 1 с с Shift ' + distance.toFixed(2) + ' м · ' + trial.summary())
    input.keys.clear()
    input.dashHeld = false
    let frames = 60

    for (; frames < 3660 && combat.playing(); frames++) {
      advance()
    }
    assert.equal(enemy.health, 0)
    t.diagnostic(style + ' · до уничтожения Argus ' + (frames * dt).toFixed(2) + ' с')
    assert.equal(movement.ability?.active ?? 0, 0)
    assert.equal(movement.ability?.cooldown ?? 0, 0)
    assert.equal(movement.ability?.damageFactor ?? 1, 1)
    movement.dispose()
    combat.dispose()
    player.dispose()
    opponent.dispose()
    assert.equal(scene.children.length, 0)
  })
}

for (const arena of arenas) {
  for (const style of ['spectre', 'titan']) {
    test('Полигон · ' + arena.name + ' · ' + style + ' против четырёх ботов без модулей', async t => {
      const scene = new Scene()
      const scenery = createArenaScenery(arena)
      const loader = { loadAsync: loadDebrisAsset }
      const robots = await Promise.all([style, 'spectre', 'titan', 'argus', 'spectre'].map((hull, index) =>
        loadArenaRobot(loader, scene, arena.starts[index], hull, [], true)))
      const [player, ...opponents] = robots
      const trial = createHullTrial(style)
      const camera = new PerspectiveCamera()
      const gun = createTrainingGun(1 / trial.weapon.rate)
      const input = { keys: new Set(['KeyW']), actions: new Set(), dashHeld: false }
      const movement = createTrainingMovement(scene, arena, player, input, { playEffect() {} })
      const step = new Vector3()
      const offset = new Vector3()
      const dt = .05
      const run = () => {
        const combat = createTrainingFire({
          ability: movement.ability, trial, scene, scenery: scenery.group, camera, gun, player, opponents, report() {}
        })
        const bots = createTrainingBots(arena, scene, scenery.group, combat)
        const { pilot, targets } = combat
        const trace = createTrainingTrace(scenery.group)
        let yaw = arena.starts[0].launch.angle + Math.PI
        let distance = 0
        let activated = false

        gun.press()
        for (let frame = 0; frame < 600 && combat.playing(); frame++) {
          const enemy = targets.find(target => target.health > 0 && trace.visible(pilot.body, target.body))

          if (enemy) {
            offset.subVectors(pilot.body, enemy.body)
            yaw = Math.atan2(offset.x, offset.z)
            if (activated === false && offset.length() < 25) {
              input.actions.add('dash')
              input.dashHeld = true
              activated = true
            }
          }
          input.keys.clear()
          input.keys.add(enemy ? 'KeyD' : 'KeyW')
          movement.update(dt, step, yaw, pilot.stats.walkMps, false)
          distance += step.length()
          bots.update(dt)
          camera.position.copy(pilot.body)
          camera.position.y += .5
          if (enemy) {
            camera.lookAt(enemy.body)
          }
          combat.update(dt)
        }
        t.diagnostic(style + ' · ' + arena.name + ' · ' + distance.toFixed(1) + ' м · ' + trial.summary() + ' · осталось ' + pilot.health)
        assert.ok(distance > 5)
        assert.ok(activated)
        assert.ok(targets.some(target => target.health < target.stats.hp))
        assert.ok([pilot, ...targets].every(fighter => fighter.kit.slots.length === 0))
        bots.dispose()
        combat.dispose()
      }

      scene.add(scenery.group)
      for (const robot of robots) {
        scene.add(robot.scene)
        robot.update(2)
      }
      scene.updateMatrixWorld()
      run()
      movement.dispose()
      for (const robot of robots) {
        robot.dispose()
      }
      scenery.dispose()
      scenery.group.removeFromParent()
      assert.equal(scene.children.length, 0)
    })
  }
}

test('Titan в обычном PvP · броня на Shift уменьшает весь урон и учитывает откат', async () => {
  const scene = new Scene()
  const loader = { loadAsync: loadDebrisAsset }
  const player = await loadArenaRobot(loader, scene, undefined, 'titan', [], true)
  const opponent = await loadArenaRobot(loader, scene, undefined, 'argus', [], true)
  const arena = { radius: 50, halfDepth: 50, blocks: [] }
  const actions = new Set(['dash'])
  const sounds = []
  const step = new Vector3()
  const movement = createTrainingMovement(scene, arena, player, { actions, keys: new Set() },
    { playEffect: name => sounds.push(name) })
  const combat = createTrainingFire({
    ability: movement.ability, scene, scenery: new Group(), camera: new PerspectiveCamera(),
    gun: createTrainingGun(), player, opponents: [opponent], report() {}
  })
  const { pilot, targets } = combat
  const attack = () => combat.hitPlayer(step, targets[0].kit)
  const advance = count => {
    for (let i = 0; i < count; i++) {
      movement.update(.05, step, 0, 3.64, false)
    }
  }

  targets[0].kit.collect('weapon', () => 0)
  targets[0].kit.select(2)
  targets[0].kit.updateWeapons(.1, true)
  advance(1)
  attack()
  attack()
  assert.equal(pilot.health, 1250 - 3)
  advance(59)
  actions.add('dash')
  advance(1)
  attack()
  attack()
  assert.equal(pilot.health, 1250 - 6)
  assert.equal(movement.ability.charges, 1)
  actions.add('dash')
  advance(59)
  assert.equal(movement.ability.charges, 1)
  actions.add('dash')
  advance(60)
  actions.add('dash')
  advance(1)
  assert.equal(movement.ability.charges, 0)
  assert.equal(movement.ability.guarding, false)
  assert.deepEqual(sounds, ['guard', 'guard', 'guard'])
  advance(59)
  assert.equal(movement.ability.charges, 1)
  movement.dispose()
  combat.dispose()
  player.dispose()
  opponent.dispose()
})

test('PvP · шаги и сервопривод Argus, дистанция бота, отдельное включение брони', t => {
  const original = globalThis.Audio
  const played = []

  globalThis.Audio = class {
    constructor(url) {
      this.url = url
    }
    async play() {
      played.push(this)
    }
    pause() {
      this.paused = true
    }
  }
  t.after(() => {
    if (original) {
      globalThis.Audio = original
    } else {
      delete globalThis.Audio
    }
  })
  const audio = createTrainingAudio({ sound: true, effectsVolume: 1 }, ['argus', 'spectre'])

  audio.playEffect('step', 3)
  audio.botStep(0, 2, 8)
  audio.turn(.4, .05)
  audio.playEffect('guard')
  assert.deepEqual(played.map(track => track.url.split('/').pop()), ['steps.ogg', 'steps.ogg', 'torso-turn.ogg', 'guard.ogg'])
  assert.equal(played[3].url, '/assets/titan/guard.ogg')
  assert.equal(played[0].playbackRate, 3)
  assert.equal(played[0].currentTime, .5)
  assert.equal(played[1].volume, played[0].volume / 2)
  assert.equal(played[2].loop, true)
  audio.configure({ sound: false, effectsVolume: 1 })
  assert.ok(played[2].paused)
  audio.dispose()
  assert.ok(played.every(track => track.paused))
})

test('PvP · очередь Spectre следует темпу корпуса, Titan играет отдельные импульсы', t => {
  const original = globalThis.Audio
  const played = []

  globalThis.Audio = class {
    constructor(url) {
      this.url = url
    }
    async play() {
      played.push(this)
    }
    pause() {
      this.paused = true
    }
  }
  t.after(() => {
    if (original) {
      globalThis.Audio = original
    } else {
      delete globalThis.Audio
    }
  })
  const audio = createTrainingAudio({ sound: true, effectsVolume: 1 }, ['spectre', 'spectre', 'titan', 'argus'], 15)

  audio.burst(0, 0)
  audio.burst(0, 0)
  audio.burst(1, 8)
  audio.burst(2, 8)
  audio.burst(2, 8)
  audio.burst(3, 0)
  assert.deepEqual(played.map(track => track.url), [
    '/assets/spectre/burst.ogg', '/assets/spectre/burst.ogg', '/assets/titan/shot.ogg',
    '/assets/titan/shot.ogg', '/assets/nvidra-argus/machine-gun.ogg'
  ])
  assert.equal(played[0].playbackRate, 15 / 11)
  assert.equal(played[1].playbackRate, 15 / 11)
  assert.equal(played[2].loop, false)
  assert.notEqual(played[2], played[3])
  audio.update(.25)
  assert.ok(played[0].paused)
  audio.dispose()
  assert.ok(played.every(track => track.paused))
})

test('PvP · выбранный навес заменяет ЛКМ, ракета остаётся независимой, дальность ограничена', async () => {
  const scene = new Scene()
  const loader = { loadAsync: loadDebrisAsset }
  const player = await loadArenaRobot(loader, scene, undefined, 'argus', [], true)
  const opponent = await loadArenaRobot(loader, scene, undefined, 'titan', [], true)
  const gun = createTrainingGun()
  const camera = new PerspectiveCamera(58, 1, .15, 500)
  const combat = createTrainingFire({
    scene, scenery: new Group(), camera, gun, player, opponents: [opponent], report() {}
  })
  const { pilot, targets: [enemy] } = combat
  const setup = z => {
    opponent.scene.position.z = z
    scene.updateMatrixWorld()
    enemy.sync()
    camera.position.set(0, 6, -8)
    camera.lookAt(enemy.body)
    camera.updateMatrixWorld()
  }

  scene.add(player.scene, opponent.scene)
  for (let i = 0; i < 3; i++) {
    pilot.kit.collect('weapon', () => 0)
  }
  await player.equip(pilot.kit.slots)
  setup(20)
  gun.press()
  combat.update(.1)
  assert.equal(enemy.health, 1246)
  pilot.kit.select(2)
  combat.update(.1)
  assert.equal(enemy.health, 1243)
  combat.rocketHit(0)
  assert.equal(enemy.health, 1221)
  setup(45)
  combat.update(.1)
  assert.equal(enemy.health, 1221)
  assert.equal(pilot.kit.snapshot()[0].ammo.rounds, 38)
  pilot.kit.select(4)
  for (let i = 0; i < 10; i++) {
    combat.update(.1)
  }
  assert.equal(enemy.health, 1091)
  assert.equal(gun.ammo.getSnapshot().rounds, 49)
  pilot.kit.select(1)
  combat.update(.1)
  assert.equal(enemy.health, 1087)
  combat.dispose()
  player.dispose()
  opponent.dispose()
  assert.equal(scene.children.length, 0)
})

test('PvP · звук навеса сохраняет цикл, учитывает расстояние и выключается при смене', t => {
  const tracks = []
  const original = globalThis.Audio

  globalThis.Audio = class {
    constructor(url) {
      this.url = url
    }
    async play() {
      tracks.push(this)
    }
    pause() {
      this.paused = true
    }
  }
  t.after(() => {
    if (original) {
      globalThis.Audio = original
    } else {
      delete globalThis.Audio
    }
  })
  const audio = createTrainingAudio({ sound: true, effectsVolume: 1 }, ['argus', 'argus'])

  audio.burst(0, 0, 'Vulcan')
  audio.update(.1)
  audio.burst(0, 0, 'Vulcan')
  audio.burst(1, 8, 'Prism')
  audio.burst(0, 0, 'Needle')
  assert.deepEqual(tracks.map(track => track.url.split('/').pop()), ['Vulcan.ogg', 'Prism.ogg', 'Needle.ogg'])
  assert.deepEqual(tracks.map(track => track.loop), [true, true, false])
  assert.ok(tracks[0].paused)
  assert.ok(tracks[1].volume < tracks[0].volume)
  audio.update(.2)
  assert.ok(tracks[1].paused)
  audio.dispose()
  assert.ok(tracks.every(track => track.paused))
})

test('PvP · луч следует за линзой между импульсами, Игла ослабляет только Бастион', async () => {
  const scene = new Scene()
  const loader = { loadAsync: loadDebrisAsset }
  const player = await loadArenaRobot(loader, scene, undefined, 'argus', [], true)
  const opponent = await loadArenaRobot(loader, scene, undefined, 'titan', [], true)
  const camera = new PerspectiveCamera()
  const gun = createTrainingGun()
  const combat = createTrainingFire({ scene, scenery: new Group(), camera, gun, player, opponents: [opponent], report() {} })
  const { pilot, targets: [enemy] } = combat
  const lensPoint = () => player.scene.getObjectByName('Lens').localToWorld(new Vector3(0, 0, .078))

  scene.add(player.scene, opponent.scene)
  pilot.kit.collect('weapon', () => .5)
  pilot.kit.collect('weapon', () => .99)
  enemy.kit.collect('support', () => 0)
  await player.equip(pilot.kit.slots)
  opponent.scene.position.z = 20
  enemy.sync()
  camera.position.set(0, 6, -8)
  camera.lookAt(enemy.body)
  pilot.kit.select(2)
  gun.press()
  combat.update(.01)
  assert.ok(pilot.muzzle.distanceTo(lensPoint()) < 1e-6)
  const before = enemy.health

  player.scene.position.x += .5
  player.update(.05)
  pilot.sync()
  combat.update(.05)
  assert.ok(pilot.muzzle.distanceTo(lensPoint()) < 1e-6)
  assert.equal(enemy.health, before)
  pilot.kit.select(3)
  for (let i = 0; i < 10; i++) {
    combat.update(.1)
  }
  assert.ok(Math.abs(before - enemy.health - 130 * .925) < 1)
  combat.rocketHit(0)
  assert.ok(Math.abs(before - enemy.health - 130 * .925 - 22 * .85) < 1)
  combat.dispose()
  player.dispose()
  opponent.dispose()
  assert.equal(scene.children.length, 0)
})

test('Комнаты · движение трёх моделей, звук способности и освобождение эффектов', async () => {
  const scene = new Scene()
  const listener = new Vector3()
  const loader = { loadAsync: loadDebrisAsset }

  for (const style of ['argus', 'spectre', 'titan']) {
    const robot = await loadArenaRobot(loader, scene, undefined, style, [], true)
    const sounds = []
    const motion = createOnlineMotion(scene, robot, { playEffect: name => sounds.push(name) }, 0)
    const state = { x: 0, y: 0, z: 0, hp: 100, yaw: 0, jumping: false, sliding: false, guarding: false }
    const duration = 1 / 60

    scene.add(robot.scene)
    motion.update(duration, state, listener)
    state.guarding = style === 'titan'
    state.sliding = !state.guarding
    for (let i = 0; i < 10; i++) {
      if (state.sliding) {
        state.z += .15
      }
      motion.update(duration, state, listener)
    }
    assert.deepEqual(sounds, [style === 'titan' ? 'guard' : 'dash'])
    if (style === 'argus') {
      const jets = robot.scene.getObjectByName('Chest').children.filter(child => child.geometry?.type === 'ConeGeometry')

      assert.equal(jets.filter(jet => jet.visible).length, 2)
    }
    if (style === 'spectre') {
      assert.ok(scene.children.some(child => child.isInstancedMesh && child.count > 0))
    }
    if (style === 'titan') {
      assert.ok(robot.scene.children.some(child => child.material?.wireframe && child.visible))
    }
    motion.dispose()
    robot.dispose()
    assert.equal(scene.children.length, 0)
  }
})

test('PvP · после залпа Spectre слот получает новые координаты, владельца и направление', () => {
  const flights = createFlights([], () => true, () => {})
  const { gap, count } = HULL_WEAPONS.spectre.secondary
  const origin = new Vector3()
  const end = new Vector3(0, 0, 30)

  flights.launch('a', 1, 'spectre', origin, end)
  assert.equal(flights.currentRockets().length, 1)
  flights.advance(gap * (count - 1))
  const salvo = [...flights.currentRockets()]
  const ids = salvo.map(({ id }) => id)

  assert.equal(salvo.length, count)
  flights.advance(2)
  assert.equal(flights.currentRockets().length, 0)
  flights.launch('b', 2, 'titan', end, origin)
  const [rocket] = flights.currentRockets()

  assert.ok(salvo.includes(rocket))
  assert.equal(ids.includes(rocket.id), false)
  assert.equal(rocket.owner, 'b')
  assert.equal(rocket.style, 'titan')
  assert.deepEqual(rocket.position, end.toArray())
  assert.deepEqual(rocket.direction, [0, 0, -1])
})

test('Комнаты · замена ракеты в одном кадре сохраняет летящую плазму', () => {
  const scene = new Scene()
  const rockets = createOnlineRockets(scene)
  const listener = new Vector3()
  const first = { id: 1, style: 'argus', position: [1, 0, 0], direction: [1, 0, 0] }
  const plasma = { ...first, id: 2, style: 'titan', position: [2, 0, 0] }
  const next = { ...first, id: 3, position: [3, 0, 0] }

  rockets.update(0, [first, plasma], listener)
  const missile = scene.children.find(child => child.position.x === 1)
  const ball = scene.children.find(child => child.position.x === 2)

  rockets.update(0, [plasma, next], listener)
  assert.equal(missile.parent, scene)
  assert.deepEqual(missile.position.toArray(), next.position)
  assert.equal(ball.parent, scene)
  assert.deepEqual(ball.position.toArray(), plasma.position)
  rockets.dispose()
  assert.equal(scene.children.length, 0)
})

test('Комнаты · ракета оставляет след, звуки пуска и попадания играют однократно', () => {
  const scene = new Scene()
  const sounds = []
  const rockets = createOnlineRockets(scene, { playEffect: name => sounds.push(name) })
  const listener = new Vector3()
  const shot = { id: 1, style: 'argus', position: [0, 3, 0], direction: [0, 0, 1] }

  for (let i = 0; i < 6; i++) {
    shot.position[2] = i * .5
    rockets.update(1 / 60, [shot], listener)
  }
  assert.ok(scene.children.some(child => child.isInstancedMesh && child.count > 0))
  rockets.update(1 / 60, [], listener)
  rockets.update(1 / 60, [], listener)
  assert.deepEqual(sounds, ['launch', 'impact'])
  rockets.dispose()
  assert.equal(scene.children.length, 0)
})

test('Тренировка · Spectre расходует энергию только пока удерживается Shift', async () => {
  const scene = new Scene()
  const player = await loadArenaRobot({ loadAsync: loadDebrisAsset }, scene, undefined, 'spectre', [], true)
  const arena = { radius: 100, halfDepth: 50, blocks: [] }
  const input = { actions: new Set(), keys: new Set(), dashHeld: true }
  const movement = createTrainingMovement(scene, arena, player, input, { playEffect() {} })
  const step = new Vector3()
  const advance = (frames, factor = 1) => {
    for (let i = 0; i < frames; i++) {
      movement.update(1 / 60, step, 0, 5.46, false, factor)
    }
  }

  advance(90)
  assert.ok(Math.abs(player.scene.position.z + 30) < 1e-6)
  assert.equal(movement.ability.energy, 50)
  input.dashHeld = false
  advance(96)
  assert.equal(movement.ability.energy, 70)
  assert.ok(Math.abs(player.scene.position.z + 30) < 1e-6)
  input.dashHeld = true
  input.keys.add('KeyD')
  advance(126, 1.3)
  assert.ok(Math.abs(player.scene.position.x - 54.6) < 1e-6)
  input.keys.clear()
  advance(30)
  assert.equal(movement.ability.energy, 0)
  assert.equal(movement.ability.sliding, false)
  input.dashHeld = false
  advance(479)
  assert.equal(movement.ability.energy, 99)
  advance(1)
  assert.equal(movement.ability.energy, 100)
  movement.dispose()
  player.dispose()
})
