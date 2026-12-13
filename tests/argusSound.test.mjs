import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

import { argusSoundUrl } from '../src/audio/argusSoundUrl.ts'

test('each Argus source has a Vorbis effect and no public WAV copy', () => {
  const sources = new URL('../art/audio/nvidra-argus/', import.meta.url)
  const assets = new URL('../public/assets/nvidra-argus/', import.meta.url)
  const files = readdirSync(sources).filter(name => name.endsWith('.wav'))

  assert.ok(files.length > 0)
  assert.equal(readdirSync(assets).some(name => name.endsWith('.wav')), false)
  for (const file of files) {
    const url = argusSoundUrl(file.slice(0, -4))
    const data = readFileSync(new URL('../public' + url, import.meta.url))

    assert.equal(data.toString('ascii', 0, 4), 'OggS')
    assert.ok(data.includes(Buffer.from('\x01vorbis')))
  }
})
