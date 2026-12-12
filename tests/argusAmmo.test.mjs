import assert from 'node:assert/strict'
import test from 'node:test'

import { createArgusAmmo } from '../src/robots/argus/weapons/createArgusAmmo.ts'

test('empty magazine stays empty until a manual reload', () => {
  const ammo = createArgusAmmo()

  for (let i = 0; i < 50; i++) {
    assert.equal(ammo.fire(), true)
  }
  assert.equal(ammo.fire(), false)
  ammo.update(30)
  assert.equal(ammo.getSnapshot().gunTime, 0)
  assert.equal(ammo.fire(), false)
  assert.equal(ammo.reload(), true)
  ammo.update(1.99)
  assert.equal(ammo.fire(), false)
  ammo.update(.01)
  assert.equal(ammo.getSnapshot().rounds, 50)
})

test('manual reload cannot restart or interrupt a full magazine', () => {
  const ammo = createArgusAmmo()

  assert.equal(ammo.reload(), false)
  ammo.fire()
  assert.equal(ammo.reload(), true)
  ammo.update(1)
  assert.equal(ammo.reload(), false)
  assert.equal(ammo.fire(), false)
  ammo.update(1)
  assert.equal(ammo.getSnapshot().rounds, 50)
})

for (const fps of [30, 60, 144]) {
  test(`rockets refill five seconds after the sixth launch at ${fps} fps`, () => {
    const ammo = createArgusAmmo()

    for (let i = 0; i < 5; i++) {
      assert.equal(ammo.launch(), true)
      assert.equal(ammo.getSnapshot().rocketTime, 0)
      ammo.update(10)
      assert.equal(ammo.getSnapshot().rockets, 5 - i)
    }
    assert.equal(ammo.launch(), true)
    assert.equal(ammo.getSnapshot().rocketTime, 5)
    assert.equal(ammo.launch(), false)
    ammo.fire()
    for (let i = 0; i < fps * 5 - 1; i++) {
      ammo.update(1 / fps)
    }
    assert.equal(ammo.getSnapshot().rockets, 0)
    ammo.update(1 / fps)
    assert.equal(ammo.getSnapshot().rockets, 6)
    assert.equal(ammo.getSnapshot().rounds, 49)
  })
}
