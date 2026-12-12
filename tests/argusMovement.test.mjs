import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'

import { createArgusMovement } from '../src/robots/argus/createArgusMovement.ts'

for (const fps of [30, 60, 144]) {
  test(`Argus walk covers the same diagonal distance at ${fps} fps`, () => {
    const movement = createArgusMovement()
    const direction = new Vector3(1, 0, -1).normalize()
    const step = new Vector3()
    const speed = 3.5
    let distance = 0

    for (let frame = 0; frame < fps; frame++) {
      movement.advance(direction, 1 / fps, step)
      distance += step.dot(direction)
    }
    assert.ok(Math.abs(distance - speed * .825) < 1e-8)
    direction.setScalar(0)
    for (let frame = 0; frame < fps; frame++) {
      movement.advance(direction, 1 / fps, step)
      distance += step.length()
    }
    assert.ok(Math.abs(distance - speed * .95) < 1e-8)
    assert.equal(step.length(), 0)
  })
}

test('a blocked walk cannot carry momentum through a wall', () => {
  const movement = createArgusMovement()
  const direction = new Vector3(0, 0, -1)
  const step = new Vector3()

  movement.advance(direction, .5, step)
  movement.resolve(step.setScalar(0))
  movement.advance(direction.setScalar(0), .1, step)
  assert.equal(step.length(), 0)
})
