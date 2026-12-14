import assert from 'node:assert/strict'
import test from 'node:test'

import { registerHooks } from 'node:module'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === './primaryWeapons' ? specifier + '.ts' : specifier, context)
  }
})
const { createArgusAmmo } = await import('../src/robots/argus/weapons/createArgusAmmo.ts')

hooks.deregister()

test('last round starts one automatic two-second reload', () => {
  const ammo = createArgusAmmo()

  for (let i = 0; i < 50; i++) {
    assert.equal(ammo.fire(), true)
  }
  assert.equal(ammo.fire(), false)
  assert.equal(ammo.getSnapshot().gunTime, 2)
  assert.equal(ammo.launch(), true)
  ammo.update(1.99)
  assert.equal(ammo.fire(), false)
  ammo.update(.01)
  assert.equal(ammo.getSnapshot().rounds, 50)
})

test('restoring an empty magazine starts a missing timer and preserves an existing timer', () => {
  const ammo = createArgusAmmo()

  ammo.reset({ ...ammo.getSnapshot(), rounds: 0 })
  assert.equal(ammo.getSnapshot().gunTime, 2)
  ammo.update(1.5)
  ammo.reset(ammo.getSnapshot())
  assert.equal(ammo.getSnapshot().gunTime, .5)
  ammo.update(.5)
  assert.equal(ammo.getSnapshot().rounds, 50)
  ammo.fire()
  ammo.update(10)
  assert.equal(ammo.getSnapshot().rounds, 49)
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

test('pulse has six charges, reloads automatically and returns to the skirmish magazine', () => {
  const ammo = createArgusAmmo()

  ammo.reset(undefined, 'Pulse')
  for (let i = 0; i < 6; i++) {
    assert.equal(ammo.fire(), true)
    assert.equal(ammo.fire(), false)
    ammo.update(.8)
  }
  assert.equal(ammo.fire(), false)
  assert.equal(ammo.getSnapshot().gunTime, 1.2)
  ammo.update(1.19)
  assert.equal(ammo.getSnapshot().rounds, 0)
  ammo.update(.01)
  assert.equal(ammo.getSnapshot().rounds, 6)
  ammo.reset()
  assert.equal(ammo.weapon, 'Bullet')
  assert.equal(ammo.getSnapshot().rounds, 50)
})
