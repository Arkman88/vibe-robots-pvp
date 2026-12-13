import { strict as assert } from 'node:assert'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('./') && context.parentURL.endsWith('.ts') ? specifier + '.ts' : specifier, context)
  }
})
const { syncRobotProfile } = await import('../src/storage/syncRobotProfile.ts')
const { robotStorage } = await import('#robot-profile')
hooks.deregister()

test('pending edits survive offline play and a stale response', async t => {
  const local = { name: 'Луна', model: 'Argus' }
  const edited = { name: 'Маяк', model: 'Argus' }
  const remote = { name: 'Искра', model: 'Argus' }
  const calls = []
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let value = JSON.stringify(local)

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => value, setItem: (_, data) => { value = data } }
  })
  t.after(() => {
    if (storage) {
      Object.defineProperty(globalThis, 'localStorage', storage)
    } else {
      delete globalThis.localStorage
    }
  })
  t.mock.method(globalThis, 'fetch', async (_, { method, body }) => {
    calls.push([method, JSON.parse(body)])
    if (calls.length === 1) {
      robotStorage.save(edited)
      return Response.json(remote)
    }
    if (calls.length === 2) {
      throw new Error('offline')
    }
    return Response.json(method === 'PUT' ? edited : remote)
  })
  await syncRobotProfile()
  await syncRobotProfile()
  assert.deepEqual(robotStorage.snapshot(), { profile: edited, pending: true })
  await syncRobotProfile()
  assert.deepEqual(robotStorage.snapshot(), { profile: edited, pending: false })
  await syncRobotProfile()
  assert.deepEqual(robotStorage.read(), remote)
  assert.deepEqual(calls, [['POST', local], ['PUT', edited], ['PUT', edited], ['POST', edited]])
})
