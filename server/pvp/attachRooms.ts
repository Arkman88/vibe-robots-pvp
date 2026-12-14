import { randomBytes, randomUUID } from 'node:crypto'
import { type Server } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { arenas } from '../../src/maps/pvp/arenas'
import { ROOM_PATH, TEAMS, type Listing, type Member, type Message, type Room } from '../../src/network/rooms'
import { createMatch, TICK } from './createMatch'
import { readRules } from './readRules'

type Session = { room: Room, password: string, match?: ReturnType<typeof createMatch> }
type Peer = { id: string, socket: WebSocket, session?: Session, alive: boolean, budget: number }

export const attachRooms = (server: Server, origin?: string) => {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 })
  const sessions = new Map<string, Session>()
  const peers = new Map<string, Peer>()
  const send = ({ socket }: Peer, data: Message) => {
    if (socket.readyState === socket.OPEN && socket.bufferedAmount < 128_000) {
      socket.send(JSON.stringify(data))
    }
  }
  const available = ({ room }: Session) => room.members.length < room.capacity && (room.running === false || room.late)
  const list = () => {
    const result: Listing[] = []

    for (const session of sessions.values()) {
      const { owner, winner, members, ...listing } = session.room

      if (available(session) && listing.access !== 'code') {
        result.push(listing)
      }
    }
    return result
  }
  const publish = ({ room }: Session) => {
    const rooms = list()

    for (const peer of peers.values()) {
      if (peer.session?.room === room) {
        send(peer, { room })
      } else if (peer.session === undefined) {
        send(peer, { list: rooms })
      }
    }
  }
  const balance = ({ mode, members }: Room) => {
    if (mode === 'teams') {
      members.forEach((member, index) => {
        member.team = 1 + index % 2
      })
    }
  }
  const leave = (peer: Peer) => {
    const { session, id } = peer

    if (session) {
      const { room, match } = session

      peer.session = undefined
      room.members = room.members.filter(member => member.id !== id)
      room.humans--
      match?.remove(id)
      if (room.running === false) {
        balance(room)
      }
      room.owner = room.members.find(member => member.bot === false)?.id ?? ''
      if (room.humans === 0) {
        sessions.delete(room.code)
      }
      send(peer, { room: null })
      publish(session)
    }
  }
  const add = ({ room, match }: Session, id: string, name: string, style: Member['style'], bot: boolean) => {
    const { members, mode } = room
    const seats = new Set(members.map(member => member.seat))
    const red = members.filter(member => member.team === 1).length
    let seat = 0

    while (seats.has(seat)) {
      seat++
    }
    const team = mode === 'teams' ? (red * 2 <= members.length ? 1 : 2) : seat + 1
    const member = { id, name, style, bot, seat, team }

    members.push(member)
    match?.add(member)
    if (bot === false) {
      room.humans++
    }
  }
  const handle = (peer: Peer, data: Record<string, unknown>) => {
    const { type, code, password, style, nickname, ping } = data
    const { id, session } = peer

    if (typeof ping === 'number') {
      send(peer, { pong: ping })
    } else if (type === 'leave') {
      leave(peer)
    } else if (session) {
      const { room, match } = session
      const arena = arenas[room.map]

      if (type === 'input') {
        match?.players.find(player => player.id === id)?.input(data)
      } else if (type === 'start' && room.owner === id && room.running === false && arena && room.members.length >= 2) {
        session.match = createMatch(arena, room.members, room.difficulty, room.mode === 'teams' && room.capacity === 10)
        room.running = true
        room.winner = ''
        publish(session)
      } else {
        send(peer, { error: 'Для старта нужны минимум два участника и команда создателя' })
      }
    } else if ((style === 'argus' || style === 'spectre' || style === 'titan') &&
        typeof nickname === 'string' && nickname.trim() && nickname.length <= 32) {
      if (type === 'create') {
        const rules = readRules(data)
        const key = randomBytes(5).toString('hex').toUpperCase()

        if (rules.access === 'password' && (typeof password !== 'string' || password.trim() === '' || password.length > 64)) {
          throw new Error('Введите пароль комнаты')
        }
        const created: Session = {
          password: rules.access === 'password' ? String(password) : '',
          room: { ...rules, code: key, humans: 0, running: false, owner: id, members: [], winner: '' }
        }

        add(created, id, nickname.trim(), style, false)
        for (let i = 0; i < rules.bots; i++) {
          add(created, 'bot-' + i, 'Бот ' + (i + 1), i % 2 ? 'titan' : 'spectre', true)
        }
        sessions.set(key, created)
        peer.session = created
        publish(created)
      } else if (type === 'join' && typeof code === 'string') {
        const target = sessions.get(code.trim().toUpperCase())

        if (target && available(target) && (target.password === '' || target.password === password)) {
          peer.session = target
          add(target, id, nickname.trim(), style, false)
          publish(target)
        } else {
          send(peer, { error: 'Проверьте код, пароль и наличие свободных мест' })
        }
      }
    } else {
      send(peer, { error: 'Проверьте имя и корпус' })
    }
  }
  const timer = setInterval(() => {
    for (const session of sessions.values()) {
      const { match, room } = session

      if (match) {
        const winner = match.update()

        if (winner !== undefined) {
          const survivor = room.members.find(member => member.team === winner)

          room.winner = survivor ? (room.mode === 'teams' ? TEAMS[winner] + ' команда' : survivor.name) : 'Ничья'
          room.running = false
          session.match = undefined
          balance(room)
          publish(session)
        } else {
          const frame = match.snapshot()

          for (const player of match.players) {
            const peer = peers.get(player.id)

            if (peer) {
              send(peer, { frame: frame(player) })
            }
          }
        }
      }
    }
    for (const peer of peers.values()) {
      peer.budget = Math.min(90, peer.budget + 2)
    }
  }, TICK * 1000)
  const heartbeat = setInterval(() => {
    for (const peer of peers.values()) {
      if (peer.alive) {
        peer.alive = false
        peer.socket.ping()
      } else {
        peer.socket.terminate()
      }
    }
  }, 15000)

  timer.unref()
  heartbeat.unref()
  server.on('upgrade', (request, socket, head) => {
    if (request.url === ROOM_PATH) {
      const expected = origin ?? 'http://' + request.headers.host

      if (request.headers.origin === expected && peers.size < 100) {
        sockets.handleUpgrade(request, socket, head, client => sockets.emit('connection', client))
      } else {
        socket.destroy()
      }
    }
  })
  sockets.on('connection', socket => {
    const id = randomUUID()
    const peer: Peer = { id, socket, alive: true, budget: 90 }

    peers.set(id, peer)
    send(peer, { id, list: list() })
    socket.on('pong', () => {
      peer.alive = true
    })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      peers.delete(id)
      leave(peer)
    })
    socket.on('message', bytes => {
      if (--peer.budget > 0) {
        try {
          const data: unknown = JSON.parse(bytes.toString())

          if (data && typeof data === 'object' && Array.isArray(data) === false) {
            handle(peer, data as Record<string, unknown>)
          }
        } catch {
          send(peer, { error: 'Проверьте параметры комнаты' })
        }
      } else {
        socket.close(1008)
      }
    })
  })
  server.once('close', () => {
    clearInterval(timer)
    clearInterval(heartbeat)
    sockets.close()
  })
}
