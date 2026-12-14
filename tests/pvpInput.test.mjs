import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('.') && context.parentURL?.endsWith('.ts')

    return next(local ? specifier + '.ts' : specifier, context)
  }
})
const { createPvpInput } = await import('../src/modelViewer/createPvpInput.ts')

const { createTouchInput } = await import('../src/player/createTouchInput.ts')

hooks.deregister()

test('Esc освобождает мышь и сбрасывает ввод без остановки перезарядки', async () => {
  const canvas = new EventTarget()
  const modes = []
  const key = code => window.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false }))
  const press = () => canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }))
  const move = () => document.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 100, movementY: 20 }))
  const capture = element => {
    document.pointerLockElement = element
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  const run = async () => {
    const input = createPvpInput(canvas, 2, mode => modes.push(mode))
    const { gun, keys } = input

    input.resume()
    assert.equal(modes.at(-1), 'captured')
    move()
    assert.equal(input.yaw, -.5)
    assert.ok(input.pitch > .2)
    key('KeyW')
    key('Digit4')
    assert.equal(input.takeSlot(), 4)
    key('Digit1')
    press()
    assert.equal(gun.update(.01), true)
    key('Space')
    key('ShiftRight')
    canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 2 }))
    assert.deepEqual([...input.actions], ['jump', 'dash', 'rocket'])
    assert.equal(canvas.dispatchEvent(new Event('contextmenu', { cancelable: true })), false)
    key('KeyR')
    assert.equal(gun.ammo.getSnapshot().gunTime, 0)
    for (let i = 0; i < 49; i++) {
      assert.equal(gun.update(.1), true)
    }
    assert.equal(gun.ammo.getSnapshot().gunTime, 2)
    key('Escape')
    assert.equal(modes.at(-1), 'menu')
    assert.equal(document.pointerLockElement, null)
    assert.equal(keys.size, 0)
    assert.equal(input.takeSlot(), 0)
    assert.equal(input.actions.size, 0)
    key('KeyD')
    press()
    move()
    assert.equal(input.yaw, -.5)
    assert.equal(keys.size, 0)
    assert.equal(gun.update(2), false)
    assert.equal(gun.ammo.getSnapshot().gunTime, 0)
    key('Escape')
    assert.equal(modes.at(-1), 'captured')
    assert.equal(gun.update(.1), false)
    press()
    capture(null)
    assert.equal(gun.update(.1), false)
    assert.equal(modes.at(-1), 'menu')
    canvas.requestPointerLock = () => Promise.reject(new Error('denied'))
    input.resume()
    await Promise.resolve()
    assert.equal(modes.at(-1), 'limited')
    window.dispatchEvent(new Event('blur'))
    assert.equal(modes.at(-1), 'menu')
    input.finish()
    key('Escape')
    assert.equal(modes.at(-1), 'finished')
    input.dispose()
    capture(canvas)
    assert.equal(document.pointerLockElement, canvas)
  }

  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  document.exitPointerLock = () => capture(null)
  canvas.requestPointerLock = () => capture(canvas)
  try {
    await run()
  } finally {
    globalThis.window = originalWindow
    globalThis.document = originalDocument
  }
})

test('Сенсорное управление PvP · движение, огонь с наведением, Shift и панель слотов', () => {
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  const canvas = Object.assign(new EventTarget(), { clientHeight: 400 })
  const touch = createTouchInput()
  const modes = []

  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  try {
    const input = createPvpInput(canvas, 1, mode => modes.push(mode), undefined, touch, 1)

    input.resume()
    assert.equal(modes.at(-1), 'touch')
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ShiftLeft', repeat: false }))
    canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 2 }))
    assert.ok(input.actions.delete('dash'))
    assert.equal(input.dashHeld, true)
    window.dispatchEvent(Object.assign(new Event('keyup'), { code: 'ShiftLeft' }))
    assert.equal(input.dashHeld, false)
    assert.ok(input.actions.delete('rocket'))
    touch.press(1, 'stick', 0, 0, 40)
    touch.move(1, 0, -40)
    touch.press(2, 'fire', 0, 0)
    input.touchAction('fire', true)
    touch.move(2, 50, 0)
    input.updateLook()
    assert.equal(input.yaw, -.25)
    assert.equal(input.gun.update(.05), true)
    input.touchAction(touch.release(2), false)
    input.touchAction('dash', true)
    assert.equal(input.dashHeld, true)
    input.touchAction('dash', false)
    assert.equal(input.dashHeld, false)
    input.touchAction('rocket', true)
    assert.ok(input.actions.has('rocket'))
    assert.ok(input.actions.has('dash'))
    assert.equal(touch.forward, 1)
    input.select(3)
    assert.equal(input.takeSlot(), 3)
    input.open()
    assert.equal(touch.forward, 0)
    assert.equal(input.actions.size, 0)
    assert.equal(input.gun.update(.3), false)
    input.dispose()
  } finally {
    globalThis.window = originalWindow
    globalThis.document = originalDocument
  }
})
