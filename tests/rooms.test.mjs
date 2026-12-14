import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { Vector3 } from 'three'
import { WebSocket } from 'ws'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith('.') && context.parentURL?.endsWith('.ts') ? specifier + '.ts' : specifier, context)
  }
})
const { sendBattleInput } = await import('../src/network/sendBattleInput.ts')
const { createPvpInput } = await import('../src/modelViewer/createPvpInput.ts')
const { attachRooms } = await import('../server/pvp/attachRooms.ts')
const { createMatch } = await import('../server/pvp/createMatch.ts')
const { arenas } = await import('../src/maps/pvp/arenas.ts')
const { createArenaBounds } = await import('../src/maps/pvp/createArenaBounds.ts')
const { ROOM_PATH } = await import('../src/network/rooms.ts')

hooks.deregister()

const rules = { type: 'create', name: 'Тест', mode: 'solo', map: 0, access: 'open', late: false, capacity: 3, bots: 0, difficulty: 1 }

const lobby = async (t, reserveMs) => {
  const server = createServer()
  const clients = []

  attachRooms(server, undefined, reserveMs)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    for (const socket of clients) {
      socket.terminate()
    }
    server.close()
  })
  return async nickname => {
    const host = '127.0.0.1:' + server.address().port
    const socket = new WebSocket('ws://' + host + ROOM_PATH, { origin: 'http://' + host })
    const messages = []
    const next = async predicate => {
      const deadline = Date.now() + 4000

      while (Date.now() < deadline) {
        const index = messages.findIndex(predicate)

        if (index >= 0) {
          return messages.splice(index, 1)[0]
        }
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      throw new Error('Нет ответа для ' + nickname + ' ' + predicate)
    }

    clients.push(socket)
    socket.on('message', data => messages.push(JSON.parse(data)))
    const hello = await next(message => message.id)

    return { ...hello, next, disconnect: () => socket.terminate(), send(data) {
      socket.send(JSON.stringify({ nickname, style: 'argus', ...data }))
    } }
  }
}

test('Комнаты · без ботов, старт владельцем, запрет входа, движение и передача комнаты', async t => {
  const connect = await lobby(t)
  const owner = await connect('А')
  const guest = await connect('Б')
  const watcher = await connect('В')

  owner.send({ ...rules, bots: 3 })
  assert.ok((await owner.next(m => m.error)).error)
  owner.send(rules)
  const { room } = await owner.next(m => m.room)

  assert.equal(room.members.length, 1)
  assert.equal((await guest.next(m => m.list)).list[0].bots, 0)
  guest.send({ type: 'join', code: room.code })
  await guest.next(m => m.room)
  guest.send({ type: 'start' })
  await guest.next(m => m.error)
  owner.send({ type: 'start' })
  await guest.next(m => m.room?.running)
  await watcher.next(m => m.list?.length === 0)
  watcher.send({ type: 'join', code: room.code })
  assert.match((await watcher.next(m => m.error)).error, /до старта/)
  const { frame } = await owner.next(m => m.frame)
  const x = frame.fighters[0].x

  owner.send({ type: 'input', x: 1, z: 0, yaw: 0, aim: [0, 2, 0], fire: true, hp: 1 })
  const update = await guest.next(m => m.frame?.fighters[0].x > x)

  assert.equal(update.frame.fighters[0].hp, 1000)
  assert.ok(update.frame.fighters[0].shots > 0)
  owner.send({ type: 'leave' })
  const result = await guest.next(m => m.room?.winner)

  assert.equal(result.room.owner, guest.id)
  assert.equal(result.room.winner, 'Б')
})

test('Комнаты · скрытый код, пароль, вход во время боя и фиксированные места ИИ', async t => {
  const connect = await lobby(t)
  const host = await connect('А')

  host.send({ ...rules, access: 'code' })
  const initial = await host.next(m => m.room)
  const guest = await connect('Б')

  assert.deepEqual(guest.list, [])
  guest.send({ type: 'join', code: initial.room.code.toLowerCase() })
  await guest.next(m => m.room)
  guest.send({ type: 'leave' })
  await guest.next(m => m.room === null)
  host.send({ type: 'leave' })
  await host.next(m => m.room === null)
  host.send({ ...rules, access: 'password', password: 'секрет', bots: 1, late: true })
  const { list } = await guest.next(m => m.list?.length)
  const [{ code }] = list

  assert.equal(JSON.stringify(list).includes('секрет'), false)
  guest.send({ type: 'join', code, password: 'нет' })
  assert.match((await guest.next(m => m.error)).error, /пароль/)
  host.send({ type: 'start' })
  await guest.next(m => m.list?.[0]?.running)
  guest.send({ type: 'join', code, password: 'секрет' })
  const { room } = await guest.next(m => m.room?.running)

  assert.equal(room.members.filter(member => member.bot).length, 1)
  assert.equal(room.humans, 2)
  const extra = await connect('В')

  assert.deepEqual(extra.list, [])
  extra.send({ type: 'join', code, password: 'секрет' })
  assert.match((await extra.next(m => m.error)).error, /места заняты/)
  guest.send({ type: 'leave' })
  await guest.next(m => m.list?.[0]?.humans === 1)
  host.send({ type: 'leave' })
  await extra.next(m => m.list?.length === 0)
})

for (const arena of arenas) {
  test('Сеть · 10 независимых точек старта · ' + arena.name, () => {
    const members = Array.from({ length: 10 }, (_, seat) => ({ seat, team: seat + 1, id: String(seat), style: 'argus', bot: false }))
    const { players } = createMatch(arena, members, 1)
    const constrain = createArenaBounds(arena)

    for (const { position } of players) {
      const step = new Vector3(.01, 0, .01)

      constrain(position.clone().add(step), step)
      assert.ok(step.x > 0 && step.z > 0)
      assert.equal(players.filter(other => other.position.distanceTo(position) < 3.5).length, 1)
    }
  })
}

test('Сеть · сервер рассчитывает попадания, союзники закрывают цель, победа завершает матч', () => {
  const members = [1, 1, 2].map((team, seat) => ({ seat, team, id: String(seat), style: 'argus', bot: false }))
  const match = createMatch(arenas[0], members, 1)
  const [actor, friend, enemy] = match.players
  const fire = () => {
    actor.input({ x: 0, z: 0, yaw: 0, aim: [0, 2, 12], fire: true })
    return match.update()
  }

  actor.position.set(0, 0, -10)
  friend.position.set(0, 0, 0)
  enemy.position.set(0, 0, 10)
  fire()
  assert.equal(enemy.health, 1000)
  assert.equal(friend.health, 1000)
  friend.position.x = 12
  for (let i = 0; i < 4; i++) {
    fire()
  }
  assert.equal(enemy.health, 996)
  enemy.state.hit(995)
  assert.equal(fire(), undefined)
  assert.equal(fire(), 1)
})

test('Комнаты · конкурентный вход в 5×5 выдаёт ровно десять мест', async t => {
  const connect = await lobby(t)
  const host = await connect('Хозяин')
  const guests = await Promise.all(Array.from({ length: 10 }, (_, i) => connect('Пилот ' + i)))

  host.send({ ...rules, capacity: 10, mode: 'teams' })
  const { room } = await host.next(m => m.room)

  for (const guest of guests) {
    guest.send({ type: 'join', code: room.code })
  }
  const results = await Promise.all(guests.map(guest => guest.next(m => m.room || m.error)))
  const full = await host.next(m => m.room?.members.length === 10)

  assert.equal(results.filter(m => m.error).length, 1)
  assert.equal(full.room.members.filter(member => member.team === 1).length, 5)
  assert.equal(full.room.members.filter(member => member.team === 2).length, 5)
  host.send({ type: 'start' })
  const snapshots = await Promise.all(guests.filter((_, i) => results[i].room).map(guest => guest.next(m => m.frame)))

  assert.ok(snapshots.every(({ frame }) => frame.fighters.length === 10))
  for (const { id, team } of full.room.members) {
    const fighter = snapshots[0].frame.fighters.find(item => item.id === id)

    assert.ok(team === 1 ? fighter.z < 0 : fighter.z > 0)
  }
})

test('Сеть · полёт ракеты, укрытие и сброс устаревшей команды', () => {
  const members = [1, 2].map((team, seat) => ({ seat, team, id: String(seat), style: 'argus', bot: false }))
  const match = createMatch(arenas[0], members, 1)
  const [actor, enemy] = match.players

  actor.position.set(0, 0, -10)
  enemy.position.set(0, 0, 10)
  actor.input({ x: 0, z: 0, yaw: 0, aim: [0, 2, 10], rocket: true })
  match.update()
  assert.equal(match.snapshot()(actor).rockets.length, 1)
  assert.equal(enemy.health, 1000)
  for (let i = 0; i < 24; i++) {
    match.update()
  }
  assert.equal(enemy.health, 978)
  enemy.position.z = 32
  actor.input({ x: 1, z: 0, yaw: 0, aim: [0, 2, 32], rocket: true, fire: true })
  for (let i = 0; i < 48; i++) {
    match.update()
  }
  assert.equal(enemy.health, 978)
  assert.equal(match.snapshot()(actor).rockets.length, 0)
  assert.ok(actor.position.x > 0 && actor.position.x < 2)
})

for (const arena of arenas) {
  test('5×5 · две встречные базы и свободная позиция при замене участника · ' + arena.name, () => {
    const members = Array.from({ length: 10 }, (_, seat) => ({
      seat, team: seat % 2 + 1, id: String(seat), style: 'argus', bot: seat > 6
    }))
    const match = createMatch(arena, members, 1, true)
    const constrain = createArenaBounds(arena)
    const { players } = match
    const origin = players[4].position.clone()

    for (const { team, control, position } of players) {
      const forward = team === 1 ? 1 : -1
      const step = new Vector3(0, 0, forward * 2)

      assert.ok(position.z * forward < -25)
      assert.equal(Math.cos(control.yaw), forward)
      assert.ok(players.some(other => other.team !== team && position.clone().add(other.position).length() < .001))
      assert.equal(players.filter(other => other.position.distanceTo(position) < 4).length, 1)
      constrain(position.clone().add(step), step)
      assert.ok(Math.abs(step.z - forward * 2) < 1e-6)
    }
    match.remove('4')
    match.add({ ...members[4], id: 'new' })
    assert.deepEqual(players.at(-1).position, origin)
    match.update()
    assert.ok(players.every(player => player.kit.slots.length === 0))
  })
}

for (const style of ['argus', 'spectre', 'titan']) {
  test('Созданная комната · ПКМ и Shift через WebSocket · ' + style, async t => {
    const connect = await lobby(t)
    const host = await connect('Пилот')
    const guest = await connect('Наблюдатель')
    const canvas = new EventTarget()
    const originalWindow = globalThis.window
    const originalDocument = globalThis.document
    const link = { writable: false, send: host.send }
    const send = () => sendBattleInput(link, input, new Vector3(), 0, new Vector3(-40, 2, 0))

    globalThis.window = new EventTarget()
    globalThis.document = new EventTarget()
    canvas.requestPointerLock = () => {
      document.pointerLockElement = canvas
      document.dispatchEvent(new Event('pointerlockchange'))
    }
    document.exitPointerLock = () => {
      document.pointerLockElement = null
    }
    const input = createPvpInput(canvas, 1, () => {})

    t.after(() => {
      input.dispose()
      globalThis.window = originalWindow
      globalThis.document = originalDocument
    })
    host.send({ ...rules, style })
    const { room } = await host.next(m => m.room)

    guest.send({ type: 'join', code: room.code })
    await guest.next(m => m.room)
    host.send({ type: 'start' })
    const { frame } = await host.next(m => m.frame)

    input.resume()
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ShiftLeft', repeat: false }))
    canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 2 }))
    send()
    assert.equal(input.actions.size, 2)
    link.writable = true
    send()
    send()
    assert.equal(input.actions.size, 0)
    const { frame: launch } = await host.next(m => m.frame?.rockets.length)
    const { frame: remote } = await guest.next(m => m.frame?.rockets.length)

    assert.equal(launch.ammo.rockets, 5)
    assert.ok(launch.cooldown > 0)
    assert.equal(remote.fighters[0].guarding, style === 'titan')
    assert.equal(remote.fighters[0].sliding, style !== 'titan')
    assert.equal(remote.rockets.length, 1)
    assert.equal(remote.rockets[0].style, style)
    assert.equal(remote.rockets[0].owner, host.id)
    window.dispatchEvent(Object.assign(new Event('keyup'), { code: 'ShiftLeft' }))
    send()
    const { frame: after } = await host.next(m => style === 'spectre' ?
      m.frame?.energy === 100 : m.frame && m.frame.cooldown < launch.cooldown - .55 && m.frame.cooldown > 0)
    const distance = after.fighters[0].z - frame.fighters[0].z

    if (style === 'spectre') {
      assert.ok(launch.energy < 100)
      assert.ok(distance > 0 && distance < 20)
    } else {
      assert.ok(Math.abs(distance - (style === 'argus' ? 5 : 0)) < .001)
    }
    assert.equal(after.ammo.rockets, 5)
    if (style === 'argus') {
      window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space', repeat: false }))
      send()
      await guest.next(m => m.frame?.fighters[0].jumping && m.frame.fighters[0].y > 0)
    }
  })
}

for (const [style, shots, damage] of [['argus', 10, 40], ['spectre', 15, 45], ['titan', 5, 35]]) {
  test('Комната · темп и урон ЛКМ за секунду · ' + style, () => {
    const members = [1, 2].map((team, seat) => ({ seat, team, id: String(seat), style: seat ? 'argus' : style, bot: false }))
    const match = createMatch(arenas[0], members, 1)
    const [actor, enemy] = match.players

    actor.position.set(0, 0, -10)
    enemy.position.set(0, 0, 10)
    for (let i = 0; i < 30; i++) {
      actor.input({ x: 0, z: 0, yaw: 0, aim: [0, 2, 10], fire: true })
      match.update()
    }
    assert.equal(actor.shots, shots)
    assert.equal(enemy.health, 1000 - damage)
  })
}

test('Spectre · один заряд на три независимых импульса при выбранной Игле', () => {
  const match = createMatch(arenas[0], [
    { id: 'A', seat: 0, team: 1, bot: false, style: 'spectre' },
    { id: 'B', seat: 1, team: 2, bot: false, style: 'argus' }
  ], 1)
  const [actor, enemy] = match.players
  const command = { x: 0, z: 0, yaw: 0, aim: [0, 2, 10], rocket: true }
  const hp = []

  actor.position.set(0, 0, -10)
  enemy.position.set(0, 0, 10)
  actor.kit.collect('weapon', () => .99)
  actor.kit.select(2)
  for (let i = 0; i < 25; i++) {
    if (i <= 1) {
      actor.input(command)
    }
    match.update()
    if (i === 6) {
      const { rockets } = match.snapshot()(actor)

      assert.equal(rockets.length, 3)
      assert.ok(rockets.every(shot => shot.style === 'spectre'))
    }
    if (enemy.health !== hp.at(-1)) {
      hp.push(enemy.health)
    }
  }
  assert.deepEqual(hp, [1000, 990, 980, 970])
  assert.equal(actor.gun.ammo.getSnapshot().rockets, 5)
  assert.equal(actor.gun.ammo.getSnapshot().rounds, 50)
  assert.equal(actor.kit.weapon.snapshot().rounds, 1)
})

test('Titan · прямой урон плазмы один раз, ослабление по радиусу, союзники и стена', () => {
  const members = [1, 2, 2, 2, 1, 2].map((team, seat) => ({
    seat, team, id: String(seat), style: seat ? 'argus' : 'titan', bot: false
  }))
  const arena = { ...arenas[0], blocks: [{ x: -2, z: 8, width: .5, depth: 8, height: 6, angle: 0 }] }
  const match = createMatch(arena, members, 1)
  const [actor, direct, near, edge, friend, hidden] = match.players
  const command = { x: 0, z: 0, yaw: 0, aim: [0, 2, 10], rocket: true }

  actor.position.set(0, 0, -10)
  direct.position.set(0, 0, 10)
  near.position.set(3, 0, 9)
  edge.position.set(6, 0, 9)
  friend.position.set(0, 0, 13)
  hidden.position.set(-4, 0, 9)
  actor.input(command)
  match.update()
  assert.equal(match.snapshot()(actor).rockets[0].style, 'titan')
  actor.input(command)
  for (let i = 0; i < 30; i++) {
    match.update()
  }
  assert.equal(direct.health, 1000)
  for (let i = 0; i < 10; i++) {
    match.update()
  }
  assert.equal(direct.health, 952)
  assert.ok(near.health < edge.health && edge.health < 1000)
  assert.equal(hidden.health, 1000)
  assert.equal(friend.health, 1000)
  assert.equal(actor.gun.ammo.getSnapshot().rockets, 5)
})

for (const [style, distance] of [['argus', 6.5], ['spectre', 78], ['titan', 0]]) {
  test('Форсаж и способность корпуса в одном такте · ' + style, () => {
    const members = [1, 2].map((team, seat) => ({ seat, team, id: String(seat), style, bot: false }))
    const match = createMatch({ ...arenas[0], halfDepth: 100, blocks: [] }, members, 1)
    const [actor] = match.players

    actor.position.set(0, 0, 0)
    actor.kit.collect('support', () => .99)
    for (let i = 0; i < (style === 'spectre' ? 96 : 36); i++) {
      actor.input({ x: 0, z: 0, yaw: 0, aim: [0, 2, 10], slot: i === 0 ? 2 : 0, dash: i === 0, dashHeld: true })
      match.update()
    }
    assert.equal(match.snapshot()(actor).boosting, true)
    assert.ok(Math.abs(actor.position.z - distance) < 1e-6, String(actor.position.z))
    assert.equal(actor.ability?.guarding ?? false, style === 'titan')
  })
}

test('Комната · Бастион, Регенератор и Форсаж в четвёртом слоте', () => {
  const members = [1, 2].map((team, seat) => ({ seat, team, id: String(seat), style: 'argus', bot: false }))
  const match = createMatch({ ...arenas[0], blocks: [] }, members, 1)
  const [actor] = match.players

  actor.position.set(0, 0, 0)
  for (let i = 0; i < 3; i++) {
    actor.kit.collect('support', () => 0)
  }
  actor.state.hit(100)
  assert.equal(actor.health, 915)
  assert.equal(match.snapshot()(actor).repairSeconds, 5)
  for (let i = 0; i < 180; i++) {
    actor.input({ x: 0, z: Number(i < 30), yaw: 0, aim: [0, 2, 10], slot: i === 0 ? 4 : 0 })
    match.update()
    if (i === 149) {
      assert.equal(actor.health, 915)
      assert.equal(match.snapshot()(actor).repairSeconds, 0)
    }
  }
  assert.ok(Math.abs(actor.position.z - 4.55 * .9 * 1.3) < 1e-6)
  assert.equal(actor.health, 930)
})

for (const [style, duration, recovery] of [['argus', 15, 120], ['titan', 90, 360]]) {
  test('Комната · три заряда Shift восстанавливаются независимо · ' + style, () => {
    const members = [1, 2].map((team, seat) => ({ seat, team, id: String(seat), style, bot: false }))
    const match = createMatch({ ...arenas[0], blocks: [] }, members, 1)
    const [actor] = match.players
    const charges = () => match.snapshot()(actor).charges

    actor.position.set(0, 0, 0)
    assert.equal(charges(), 3)
    for (let tick = 0; tick < recovery + 2 * duration; tick++) {
      if (tick === 1 || (tick <= 3 * duration && tick % duration === 0)) {
        actor.input({ x: 0, z: 0, yaw: 0, aim: [0, 2, 10], dash: true })
      }
      match.update()
      if (tick === 3 * duration) {
        assert.equal(actor.dash, 0)
        assert.equal(actor.ability.guarding, false)
      }
      const spent = Math.min(3, 1 + Math.floor(tick / duration))
      const restored = Math.max(0, 1 + Math.floor((tick + 1 - recovery) / duration))

      assert.equal(charges(), 3 - spent + restored)
    }
    assert.ok(Math.abs(actor.position.z - (style === 'argus' ? 15 : 0)) < 1e-6)
  })
}

test('Открытая дуэль видна до и после подключения, при полном составе вход закрыт', async t => {
  const connect = await lobby(t)
  const owner = await connect('А')
  const watcher = await connect('Б')
  const duel = { ...rules, mode: 'duel', capacity: 2 }

  owner.send(duel)
  const { room } = await owner.next(m => m.room)
  const guest = await connect('В')

  assert.equal((await watcher.next(m => m.list)).list[0].code, room.code)
  assert.equal(guest.list[0].code, room.code)
  guest.send({ type: 'join', code: room.code })
  await guest.next(m => m.room)
  await watcher.next(m => m.list?.length === 0)
  guest.send({ type: 'leave' })
  await watcher.next(m => m.list?.[0]?.code === room.code)
  owner.send({ type: 'leave' })
  await watcher.next(m => m.list?.length === 0)
  watcher.send({ type: 'join', code: room.code })
  assert.match((await watcher.next(m => m.error)).error, /не найдена/)
  owner.send({ ...duel, bots: 1 })
  const full = await owner.next(m => m.room?.bots === 1)

  assert.deepEqual((await watcher.next(m => m.list)).list, [])
  watcher.send({ type: 'join', code: full.room.code })
  assert.match((await watcher.next(m => m.error)).error, /места заняты/)
})

test('Комнаты · возврат в запущенную дуэль с тем же местом после разрыва', async t => {
  const connect = await lobby(t)
  const owner = await connect('А')
  const guest = await connect('Б')

  owner.send({ ...rules, mode: 'duel', capacity: 2, reconnect: true })
  const { token } = await owner.next(m => m.token)
  const { room } = await owner.next(m => m.room)

  assert.equal(JSON.stringify(room).includes(token), false)
  guest.send({ type: 'join', code: room.code })
  await guest.next(m => m.room)
  owner.send({ type: 'start' })
  await owner.next(m => m.frame)
  owner.disconnect()
  const offline = await guest.next(m => m.room?.members[0]?.offline)
  const restored = await connect('А')

  assert.equal(offline.room.running, true)
  assert.equal(offline.room.owner, owner.id)
  assert.equal(JSON.stringify(offline).includes(token), false)
  restored.send({ type: 'resume', id: owner.id, token: 'ошибка' })
  await restored.next(m => m.expired)
  restored.send({ type: 'resume', id: owner.id, token })
  assert.equal((await restored.next(m => m.id)).id, owner.id)
  const result = await restored.next(m => m.room)
  const { frame } = await restored.next(m => m.frame)

  assert.equal(result.room.code, room.code)
  assert.equal(result.room.members[0].offline, false)
  assert.equal(frame.fighters[0].id, owner.id)
  restored.send({ type: 'leave' })
  assert.equal((await guest.next(m => m.room?.winner)).room.owner, guest.id)
})

test('Комнаты · бронь истекает и старый ключ больше не действует', async t => {
  const connect = await lobby(t, 100)
  const owner = await connect('А')
  const guest = await connect('Б')

  owner.send({ ...rules, reconnect: true })
  const { token } = await owner.next(m => m.token)
  const { room } = await owner.next(m => m.room)

  guest.send({ type: 'join', code: room.code })
  await guest.next(m => m.room)
  owner.disconnect()
  await guest.next(m => m.room?.owner === guest.id)
  const late = await connect('В')

  late.send({ type: 'resume', id: owner.id, token })
  await late.next(m => m.expired)
})

test('Комнаты · повтор только по согласию обоих игроков, без смены кода', async t => {
  const connect = await lobby(t)
  const owner = await connect('А')
  const opponent = await connect('Б')
  const teammate = await connect('В')

  owner.send({ ...rules, capacity: 4, mode: 'teams' })
  const { room } = await owner.next(m => m.room)

  for (const client of [opponent, teammate]) {
    client.send({ type: 'join', code: room.code })
    await client.next(m => m.room)
  }
  owner.send({ type: 'start' })
  await teammate.next(m => m.room?.running)
  opponent.send({ type: 'leave' })
  await teammate.next(m => m.room?.winner)
  await owner.next(m => m.room?.winner)
  owner.send({ type: 'start' })
  await owner.next(m => m.error)
  teammate.send({ type: 'rematch' })
  teammate.send({ type: 'rematch' })
  const pending = await owner.next(m => m.room?.members.some(member => member.ready))

  assert.equal(pending.room.running, false)
  assert.equal(pending.room.members.filter(member => member.ready).length, 1)
  owner.send({ type: 'rematch' })
  const again = await teammate.next(m => m.room?.running)

  assert.equal(again.room.code, room.code)
  assert.equal(again.room.winner, '')
  assert.equal(again.room.members.some(member => member.ready), false)
  assert.equal(again.room.members.length, 2)
})

test('бот переключается на ближайшего живого противника', () => {
  const match = createMatch({ ...arenas[0], blocks: [] }, [
    { id: 'bot', seat: 0, team: 1, bot: true, style: 'argus' },
    { id: 'A', seat: 1, team: 2, bot: false, style: 'argus' },
    { id: 'B', seat: 2, team: 2, bot: false, style: 'argus' }
  ], 1)
  const [bot, first, second] = match.players

  bot.position.set(0, 0, 0)
  first.position.set(8, 0, 0)
  second.position.set(-16, 0, 0)
  for (const player of match.players) {
    player.sync()
  }
  match.update()
  assert.ok(bot.aim.x > 0)
  first.position.x = 22
  first.sync()
  for (let i = 0; i < 9; i++) {
    match.update()
  }
  assert.ok(bot.aim.x < 0)
  second.state.hit(10000)
  for (let i = 0; i < 9; i++) {
    match.update()
  }
  assert.ok(bot.aim.x > 0)
})
