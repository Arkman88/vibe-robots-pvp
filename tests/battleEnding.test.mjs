import assert from 'node:assert/strict'
import test from 'node:test'

import { createBattleEnding } from '../src/scene/createBattleEnding.ts'

for (const fps of [30, 60, 120]) {
  test('destruction stays visible, fades and reveals the result once at 5 seconds at ' + fps + ' Hz', () => {
    const canvas = { style: { opacity: '' } }
    let results = 0
    const ending = createBattleEnding(canvas, () => {
      results++
    })
    let previous = 1

    for (let frame = 1; frame < fps * 5; frame++) {
      ending.update(1 / fps)
      const opacity = Number(canvas.style.opacity)

      assert.equal(results, 0)
      assert.ok(opacity > 0 && opacity <= previous)
      if (frame <= fps * 1.5) {
        assert.equal(opacity, 1)
      }
      if (frame === fps * 4) {
        assert.ok(opacity < .25)
      }
      previous = opacity
    }
    ending.update(1 / fps)
    assert.equal(canvas.style.opacity, '0')
    assert.equal(ending.active, false)
    assert.equal(results, 1)
    ending.update(1)
    assert.equal(results, 1)
    ending.reset()
    assert.equal(canvas.style.opacity, '')
  })
}
