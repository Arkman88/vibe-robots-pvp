import assert from 'node:assert/strict'
import test from 'node:test'

import { createTouchInput } from '../src/player/createTouchInput.ts'

test('stick, aim and fire track independent fingers and release in any order', () => {
  const input = createTouchInput()

  assert.ok(input.press(1, 'stick', 50, 50, 40))
  input.move(1, 52, 50)
  assert.equal(input.x, 0)
  input.move(1, 90, 10)
  assert.ok(Math.abs(Math.hypot(input.x, input.forward) - 1) < 1e-8)
  assert.ok(input.forward > 0 && input.x > 0)
  assert.ok(input.press(2, 'look', 200, 90))
  assert.ok(input.press(3, 'fire', 300, 70))
  assert.equal(input.press(4, 'fire', 330, 60), false)
  assert.equal(input.release(4), undefined)
  input.move(2, 190, 95)
  input.move(3, 320, 80)
  input.move(3, 321, 80)
  assert.equal(input.yawDelta, -11)
  assert.equal(input.pitchDelta, 15)
  assert.equal(input.release(2), 'look')
  assert.equal(input.release(3), 'fire')
  assert.equal(input.release(3), undefined)
  assert.ok(input.forward > 0)
  input.release(1)
  assert.equal(input.forward, 0)
  assert.equal(input.x, 0)
})

test('interrupt discards queued swipes and frees controls for new fingers', () => {
  const input = createTouchInput()

  input.press(1, 'stick', 10, 10, 20)
  input.move(1, 20, 10)
  assert.equal(input.x, .5)
  input.press(2, 'fire', 80, 60)
  input.move(2, 120, 0)
  input.reset()
  input.move(2, 130, 50)
  assert.equal(input.x, 0)
  assert.equal(input.yawDelta, 0)
  assert.equal(input.pitchDelta, 0)
  assert.ok(input.press(3, 'fire', 20, 10))
  assert.ok(input.press(4, 'stick', 10, 10, 20))
  assert.equal(input.release(2), undefined)
})
