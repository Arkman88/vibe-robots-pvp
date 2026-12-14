import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { Vector3 } from 'three'

import { arenas } from '../src/maps/pvp/arenas.ts'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { createArenaDrop } = await import('../src/maps/pvp/createArenaDrop.ts')
const { createArenaBounds } = await import('../src/maps/pvp/createArenaBounds.ts')
const { createArenaScenery } = await import('../src/maps/pvp/createArenaScenery.ts')

const { createArenaRoutes } = await import('../src/maps/pvp/createArenaRoutes.ts')

const { createSupplyPoints } = await import('../src/maps/pvp/createSupplyPoints.ts')

hooks.deregister()

for (const { name, radius, halfDepth, deck, starts, blocks } of arenas) {
  const clear = (x, z, margin) => (deck ? Math.hypot(x, z) + margin <= radius : Math.abs(x) + margin <= radius && Math.abs(z) + margin <= halfDepth) &&
    blocks.every(({ x: cx, z: cz, angle, width, depth }) => {
      const dx = (x - cx) * Math.cos(angle) - (z - cz) * Math.sin(angle)
      const dz = (x - cx) * Math.sin(angle) + (z - cz) * Math.cos(angle)

      return Math.abs(dx) > width / 2 + margin || Math.abs(dz) > depth / 2 + margin
    })

  test(name + ' — точки приземления закрыты друг от друга', () => {
    for (const [i, start] of starts.entries()) {
      for (const end of starts.slice(i + 1)) {
        const samples = Array.from({ length: 100 }, (_, step) => step / 100)
        const visible = samples.every(t => clear(start.x + (end.x - start.x) * t, start.z + (end.z - start.z) * t, 0))

        assert.equal(visible, false)
      }
    }
  })

  test(name + ' — все точки приземления связаны проходами с запасом 2,25 м по сторонам', () => {
    const queue = [[starts[0].x, Math.round(starts[0].z)]]
    const seen = new Set()

    for (const [x, z] of queue) {
      const key = x + ',' + z

      if (seen.has(key) === false && clear(x, z, 2.25)) {
        seen.add(key)
        queue.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1])
      }
    }
    for (const { x, z } of starts) {
      assert.ok(clear(x, z, 3))
      assert.ok(seen.has(Math.round(x) + ',' + Math.round(z)))
    }
  })
}

for (const arena of arenas) {
  test(arena.name + ' — геометрия имеет конечные размеры', () => {
    const scenery = createArenaScenery(arena)

    for (const mesh of scenery.group.children) {
      const bounds = mesh.isInstancedMesh ? mesh : mesh.geometry

      bounds.computeBoundingSphere()
      assert.ok(Number.isFinite(bounds.boundingSphere.radius) && bounds.boundingSphere.radius > 0)
    }
    scenery.dispose()
  })
}

test('Станция — подъём и спуск с четырёх сторон, боковая стена непроходима', () => {
  const station = arenas.find(item => item.deck)
  const { half, height, run } = station.deck
  const constrain = createArenaBounds(station)
  const distance = half + run + 2

  for (const axis of ['x', 'z']) {
    for (const side of [-1, 1]) {
      const position = new Vector3()
      const step = new Vector3()

      position[axis] = distance * side
      for (let i = 0; i < 2 * distance; i++) {
        step.set(0, 0, 0)
        step[axis] = -side
        position.add(step)
        constrain(position, step)
        if (i === distance - 1) {
          assert.ok(Math.abs(position.y - height) < .001)
        }
      }
      assert.ok(Math.abs(position.y) < .001)
      assert.ok(Math.abs(position[axis] + distance * side) < .001)
    }
  }
  const step = new Vector3(-8, 0, 0)
  const position = new Vector3(half + 4, 0, half - 2).add(step)

  constrain(position, step)
  assert.ok(position.x > half)
})

test('Верфь — длинный шаг не проходит сквозь контейнер', () => {
  const constrain = createArenaBounds(arenas[0])
  const step = new Vector3(0, 0, -18)
  const position = new Vector3(0, 0, 33).add(step)

  constrain(position, step)
  assert.ok(position.z > 26.5 && position.z < 33)
})

for (const arena of arenas) {
  test(arena.name + ' — все старты направлены наружу и недоступны снизу', () => {
    const constrain = createArenaBounds(arena)

    for (const landing of arena.starts) {
      const { x, z, launch } = landing
      const position = new Vector3()
      const drop = createArenaDrop(landing, position)
      const facing = new Vector3(Math.sin(launch.angle), 0, Math.cos(launch.angle))
      const direction = new Vector3(x - launch.x, 0, z - launch.z)
      const reverse = direction.clone().negate()

      assert.ok(position.y > 5)
      assert.ok(facing.dot(direction.normalize()) > .999)
      assert.ok(facing.dot(position) > 0)
      for (let frame = 0; frame < 120; frame++) {
        drop(1 / 60)
        if (Math.hypot(position.x - launch.x, position.z - launch.z) < 3.5) {
          assert.ok(position.y >= launch.y)
        }
      }
      assert.ok(position.distanceTo(new Vector3(x, 0, z)) < .001)
      position.add(reverse)
      constrain(position, reverse)
      assert.ok(Math.hypot(position.x - launch.x, position.z - launch.z) > 3.5)
      assert.equal(position.y, 0)
    }
  })
}

for (const arena of arenas) {
  test(arena.name + ' — маршруты от каждой высадки до остальных, центра и точек подбора', () => {
    const routes = createArenaRoutes(arena)
    const constrain = createArenaBounds(arena)
    const step = new Vector3()
    const goals = arena.starts.map(({ x, z }) => new Vector3(x, 0, z))

    goals.push(new Vector3(0, arena.deck?.height ?? 0, 0))
    for (const { position } of createSupplyPoints(arena).points) {
      goals.push(position)
    }
    for (const goal of goals) {
      routes.track(goal)
      for (const { x, z } of arena.starts) {
        const position = new Vector3(x, 0, z)

        for (let tick = 0; tick < 240 && position.distanceTo(goal) > .5; tick++) {
          const waypoint = routes.next(position, goal)

          for (let frame = 0; frame < 15; frame++) {
            step.subVectors(waypoint, position).setY(0).clampLength(0, 3.5 / 60)
            position.add(step)
            constrain(position, step)
          }
        }
        assert.ok(position.distanceTo(goal) <= .5, [x, z, goal.toArray(), position.toArray()].join(' '))
      }
    }
  })
}

test('Подбор общий, отказ не расходует точку, новый матч сбрасывает таймеры', () => {
  for (const arena of arenas) {
    const supplies = createSupplyPoints(arena)
    const kinds = new Set()

    for (const { position, kind } of supplies.points) {
      const accept = value => value === kind

      kinds.add(kind)
      assert.equal(supplies.collect(position, () => false), false)
      assert.equal(supplies.collect(position, accept), true)
      assert.equal(supplies.collect(position, accept), false)
      supplies.advance(14)
      assert.equal(supplies.collect(position, accept), false)
      supplies.advance(1)
      assert.equal(supplies.collect(position, accept), true)
    }
    assert.deepEqual(kinds, new Set(['weapon', 'support']))
    assert.ok(createSupplyPoints(arena).points.every(({ remaining }) => remaining === 0))
  }
})

test('Верфь — между штабелями и вдоль краёв остаётся не менее семи метров', () => {
  const { blocks, radius, halfDepth } = arenas[0]
  const stacks = blocks.map(({ x, z, angle, width, depth }) => ({
    x, z, halfX: (angle ? depth : width) / 2, halfZ: (angle ? width : depth) / 2
  }))

  for (const [index, { x, z, halfX, halfZ }] of stacks.entries()) {
    assert.ok(radius - Math.abs(x) - halfX >= 7)
    assert.ok(halfDepth - Math.abs(z) - halfZ >= 7)
    for (const other of stacks.slice(index + 1)) {
      const gapX = Math.abs(x - other.x) - halfX - other.halfX
      const gapZ = Math.abs(z - other.z) - halfZ - other.halfZ

      assert.ok(Math.max(gapX, gapZ) >= 7, [x, z, other.x, other.z].join(' '))
    }
  }
})

test('Верфь — сквозное движение по продольным и поперечным проездам в обе стороны', () => {
  const constrain = createArenaBounds(arenas[0])
  const cross = (x, z, dx, dz) => {
    const step = new Vector3(dx, 0, dz)
    const position = new Vector3(x, 0, z).add(step)

    constrain(position, step)
    assert.ok(Math.abs(step.x - dx) < 1e-6 && Math.abs(step.z - dz) < 1e-6, [x, z, dx, dz].join(' '))
  }

  for (const direction of [-1, 1]) {
    for (const offset of [-1.5, 0, 1.5]) {
      for (const lane of [-43.5, -23, -10, 10, 23, 43.5]) {
        cross(lane + offset, -39 * direction, 0, 78 * direction)
      }
      cross(-24 * direction, offset, 48 * direction, 0)
      for (const side of [-1, 1]) {
        cross(-44 * direction, side * 39 + offset, 88 * direction, 0)
        cross(-24 * direction, side * 19.6 + offset, 48 * direction, 0)
      }
    }
  }
})
