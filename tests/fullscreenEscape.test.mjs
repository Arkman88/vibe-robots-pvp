import assert from 'node:assert/strict'
import test from 'node:test'

import { lockFullscreenEscape } from '../src/ui/lockFullscreenEscape.ts'

test('fullscreen requests only Escape and releases it on exit and session cleanup', async t => {
  const calls = []
  const events = new EventTarget()
  const keyboard = {
    async lock(keys) {
      calls.push(keys)
      if (calls.length === 1) {
        throw new Error('Permission denied')
      }
    },
    unlock() {
      calls.push('release')
    }
  }
  const change = active => {
    events.fullscreenElement = active ? {} : null
    events.dispatchEvent(new Event('fullscreenchange'))
  }

  globalThis.document = events
  Object.defineProperty(navigator, 'keyboard', { configurable: true, value: keyboard })
  t.after(() => {
    delete navigator.keyboard
    delete globalThis.document
  })
  const cleanup = lockFullscreenEscape()

  assert.deepEqual(calls, [])
  change(true)
  await Promise.resolve()
  change(false)
  change(true)
  cleanup()
  change(false)
  change(true)
  assert.deepEqual(calls, [['Escape'], 'release', ['Escape'], 'release'])
})
