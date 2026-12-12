import assert from 'node:assert/strict'
import test from 'node:test'

import { watchGameOrientation } from '../src/ui/watchGameOrientation.ts'

const setup = (t, orientation) => {
  const portrait = Object.assign(new EventTarget(), { matches: true })
  const states = []
  const page = Object.assign(new EventTarget(), { fullscreenElement: null })
  const rotate = value => {
    portrait.matches = value
    portrait.dispatchEvent(new Event('change'))
  }
  const fullscreen = value => {
    page.fullscreenElement = value ? {} : null
    page.dispatchEvent(new Event('fullscreenchange'))
  }

  globalThis.document = page
  globalThis.window = { screen: { orientation } }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  return { portrait, states, rotate, fullscreen }
}

test('portrait detection works without a native orientation API and stops on exit', t => {
  const { portrait, states, rotate, fullscreen } = setup(t)
  const stop = watchGameOrientation(portrait, value => states.push(value))

  fullscreen(true)
  rotate(false)
  rotate(true)
  stop()
  rotate(false)
  assert.deepEqual(states, [true, false, true])
})

test('landscape lock follows fullscreen and is released on session cleanup', t => {
  const calls = []
  const { portrait, fullscreen } = setup(t, {
    async lock(mode) { calls.push(mode) },
    unlock() { calls.push('unlock') }
  })

  fullscreen(true)
  const stop = watchGameOrientation(portrait, () => {})

  fullscreen(false)
  fullscreen(true)
  stop()
  fullscreen(true)
  assert.deepEqual(calls, ['landscape', 'unlock', 'landscape', 'unlock'])
})

test('a rejected fullscreen lock still allows manual rotation', async t => {
  const { portrait, states, rotate, fullscreen } = setup(t, {
    async lock() { throw new Error('denied') }
  })
  const stop = watchGameOrientation(portrait, value => states.push(value))

  fullscreen(true)
  await Promise.resolve()
  rotate(false)
  rotate(true)
  stop()
  assert.deepEqual(states, [true, false, true])
})
