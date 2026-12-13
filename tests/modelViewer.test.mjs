import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { Box3, Group, Vector3 } from 'three'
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
