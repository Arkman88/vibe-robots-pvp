import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

import { argusSoundUrl } from '../src/audio/argusSoundUrl.ts'

test('all Argus effects are available as Vorbis without public WAV copies', () => {
  const assets = new URL('../public/assets/nvidra-argus/', import.meta.url)
  const effects = [
    'armor-hit', 'dash', 'jump', 'landing', 'machine-gun', 'machine-gun-reload',
    'missile-impact', 'missile-launch', 'steps', 'torso-turn'
  ]

  assert.equal(readdirSync(assets).some(name => name.endsWith('.wav')), false)
  for (const effect of effects) {
    const url = argusSoundUrl(effect)
    const data = readFileSync(new URL('../public' + url, import.meta.url))

    assert.equal(data.toString('ascii', 0, 4), 'OggS')
    assert.ok(data.includes(Buffer.from('\x01vorbis')))
  }
})
