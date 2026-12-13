import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Client } from 'pg'

test('PostgreSQL guest creation, recovery, isolation, editing and expiry', { timeout: 15000 }, async t => {
  const schema = 'profile_test_' + randomBytes(8).toString('hex')
  const origin = 'https://game.example'
  const db = new Client()
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  const first = { name: 'Луна', model: 'Argus' }
  const second = { name: 'Вега', model: 'Argus' }

  await db.connect()
  await db.query('CREATE SCHEMA ' + schema)
  t.after(async () => {
    await db.query('DROP SCHEMA ' + schema + ' CASCADE')
    await db.end()
  })
  await db.query('SET search_path TO ' + schema)
  await db.query(sql)
  await db.query(sql)
  const child = spawn(process.execPath, ['server/profileServer.ts'], {
    env: { ...process.env, PGOPTIONS: '-c search_path=' + schema, PORT: '0', ORIGIN: origin },
    stdio: ['ignore', 'pipe', 'inherit']
  })

  t.after(() => child.kill())
  const [message] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  const port = message.toString().match(/port: (\d+)/)[1]
  const request = (method, profile, cookie = '', source = origin) => fetch('http://127.0.0.1:' + port + '/api/profile', {
    method, headers: { origin: source, cookie, 'content-type': 'application/json' }, body: JSON.stringify(profile)
  })
  const guest = await request('POST', first)
  const header = guest.headers.get('set-cookie')
  const [cookie] = header.split(';')

  assert.equal(guest.status, 201)
  assert.match(header, /HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/)
  assert.deepEqual(await guest.json(), first)
  assert.deepEqual(await (await request('POST', null)).json(), null)
  assert.deepEqual(await (await request('POST', second, cookie)).json(), first)
  assert.equal((await request('PUT', second, cookie, 'https://other.example')).status, 403)
  assert.equal((await request('PUT', { ...second, model: 'fake' }, cookie)).status, 400)
  assert.equal((await request('PUT', { ...second, name: '  ' }, cookie)).status, 400)
  assert.deepEqual(await (await request('PUT', second, cookie)).json(), second)
  assert.equal((await request('POST', first)).status, 201)
  assert.deepEqual(await (await request('POST', null, cookie)).json(), second)
  assert.equal((await db.query('SELECT id FROM players')).rowCount, 2)
  const link = (code, cookie = '') => fetch('http://127.0.0.1:' + port + '/api/profile/link', {
    method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: JSON.stringify(code)
  })
  const initial = await (await link(null, cookie)).json()
  const { code } = await (await link(null, cookie)).json()
  const attempts = await Promise.all([link(code), link(code)])
  const success = attempts.find(response => response.ok)
  const [linked] = success.headers.get('set-cookie').split(';')

  assert.equal((await link(null)).status, 400)
  assert.equal((await link(initial.code)).status, 400)
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 400])
  assert.notEqual(linked, cookie)
  assert.deepEqual(await success.json(), second)
  assert.deepEqual(await (await request('PUT', first, linked)).json(), first)
  assert.deepEqual(await (await request('POST', null, cookie)).json(), first)
  assert.equal((await db.query('SELECT id FROM players')).rowCount, 2)
  const activity = (event, cookie) => fetch('http://127.0.0.1:' + port + '/api/profile/activity', {
    method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: JSON.stringify(event)
  })
  const presence = { kind: 'presence', id: randomUUID(), seconds: 80 }
  const match = { kind: 'campaign', id: randomUUID(), victory: null }
  const query = await readFile(new URL('../scripts/admin/report.sql', import.meta.url), 'utf8')

  assert.equal((await activity(presence, '')).status, 400)
  assert.equal((await activity({ ...presence, seconds: -1 }, cookie)).status, 400)
  assert.equal((await activity(presence, cookie)).status, 200)
  assert.equal((await activity({ ...presence, seconds: 10 }, linked)).status, 200)
  assert.equal((await activity(match, cookie)).status, 200)
  assert.equal((await activity({ ...match, victory: true }, linked)).status, 200)
  assert.equal((await activity({ ...match, victory: false }, cookie)).status, 200)
  await db.query("SET TIME ZONE 'Europe/Moscow'")
  await db.query(`INSERT INTO visits VALUES ('a',now(),'site','A'),('b',current_date-6,'game','A'),
    ('c',current_date-7,'site','B'),('d',current_date-29,'game','B'),('e',current_date-30,'site','C')`)
  const [, report] = await db.query(query)
  const { online, stats } = report.rows[0].json_build_object
  const period = days => stats.find(row => row.days === days && row.bucket === null)
  const week = period(7)

  assert.equal(online, 1)
  assert.deepEqual([week.active, week.duration, week.campaign, week.wins, week.losses, week.completed], [1,80,1,1,0,1])
  assert.deepEqual([period(1).site, week.site, week.game, week.browsers, period(30).site, period(30).game, period(0).site], [1,1,1,1,2,2,3])
  const expired = await (await link(null, cookie)).json()

  await db.query('UPDATE guest_sessions SET link_until=now()')
  assert.equal((await link(expired.code)).status, 400)
  await db.query('UPDATE guest_sessions SET expires_at=now()')
  assert.deepEqual(await (await request('POST', null, cookie)).json(), null)
})
