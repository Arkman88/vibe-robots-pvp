import assert from 'node:assert/strict'
import test from 'node:test'

import { createFrameSample } from '../src/modelViewer/createFrameSample.ts'

test('Замер исключает прогрев и учитывает медленные кадры, среднюю и пиковую нагрузку', () => {
  const sample = createFrameSample(100)

  sample(2000, 999, 999)
  sample(3100, 999, 999)
  for (let i = 1; i <= 90; i++) {
    assert.equal(sample(3100 + i * 100, 10, 100), undefined)
  }
  for (let i = 1; i <= 5; i++) {
    assert.equal(sample(12100 + i * 150, 10, 100), undefined)
  }
  const result = sample(13100, 106, 196)

  assert.equal(result.frames, 96)
  assert.equal(result.fps, 9.6)
  assert.equal(result.mean, 10000 / 96)
  assert.equal(result.p95, 150)
  assert.equal(result.calls, 11)
  assert.equal(result.triangles, 101)
  assert.equal(result.peakCalls, 106)
  assert.equal(result.peakTriangles, 196)
  assert.equal(sample(13200, 0, 0), undefined)
})
