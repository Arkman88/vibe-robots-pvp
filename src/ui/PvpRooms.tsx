import { useEffect, useState } from 'react'
import { roomTicket } from '../network/roomTicket'
import { arenas } from '../maps/pvp/arenas'
import { DIFFICULTIES, MODES, ROOM_PATH, TEAMS, type Connection, type Listing, type Message, type Room } from '../network/rooms'
import { type PvpLoadout } from '../storage/pvpLoadout'
import { type SoundProps } from './SoundSettings'
import { PvpArena } from './PvpArena'
import { RoomForm } from './RoomForm'

export type RoomPage = 'Быстрый бой' | 'Создать комнату' | 'Войти по коду'
type Props = SoundProps & { page: RoomPage, loadout: PvpLoadout, robotName: string, close: () => void }

export const PvpRooms = ({ page, loadout, robotName, close, settings, onSettings }: Props) => {
  const [connection, setConnection] = useState<Connection>()
  const [rooms, setRooms] = useState<Listing[]>([])
  const [room, setRoom] = useState<Room>()
  const [error, setError] = useState('')
  const [humans, setHumans] = useState(false)
  const [code, setCode] = useState('')
  const [ping, setPing] = useState(0)
  const [retry, setRetry] = useState(0)
  const exit = () => {
    connection?.send({ type: 'leave' })
    roomTicket.save()
    close()
  }
  const arena = room && arenas[room.map]
  const submit = (data: object) => {
    setError('')
    connection?.send({ ...data, reconnect: true, nickname: robotName.trim() || 'Пилот', style: loadout.active })
  }

  useEffect(() => {
    const socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + ROOM_PATH)
    const link: Connection = {
      id: '',
      get writable() {
        return socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 16384
      },
      send(data) {
        if (link.writable) {
          socket.send(JSON.stringify(data))
        }
      }
    }
    const ticket = roomTicket.read()
    let lastReply = Date.now()
    let reconnect: number | undefined
    const measure = () => {
      if (Date.now() - lastReply > 15000) {
        socket.close()
      } else {
        link.send({ ping: performance.now() })
      }
    }
    const wake = () => {
      if (document.visibilityState === 'visible') {
        if (socket.readyState >= WebSocket.CLOSING || Date.now() - lastReply > 15000) {
          setRetry(value => value + 1)
        } else {
          measure()
        }
      }
    }
    const timer = window.setInterval(measure, 5000)

    setConnection(undefined)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('pageshow', wake)
    window.addEventListener('online', wake)

    socket.onmessage = ({ data }) => {
      const message: Message = JSON.parse(data)

      lastReply = Date.now()
      if (message.id) {
        link.id = message.id
        if (ticket && message.token === undefined) {
          const [id, token] = ticket.split(':')

          link.send({ type: 'resume', id, token })
        } else if (message.token === undefined) {
          setConnection(link)
          setError('')
          measure()
        }
      }
      if (message.token) {
        roomTicket.save(link.id + ':' + message.token)
      }
      if (message.expired) {
        roomTicket.save()
        setRoom(undefined)
        setConnection(link)
      }
      if (message.list) {
        setRooms(message.list)
      }
      if (message.room !== undefined) {
        if (message.room === null) {
          roomTicket.save()
        }
        link.room = message.room ?? undefined
        if (link.room?.running !== true) {
          link.frame = undefined
        }
        setConnection(link)
        setRoom(link.room)
        setError('')
      }
      if (message.frame) {
        link.frame = message.frame
      }
      if (message.error) {
        setError(message.error)
      }
      if (message.pong !== undefined) {
        setPing(Math.round(performance.now() - message.pong))
      }
    }
    socket.onclose = () => {
      window.clearInterval(timer)
      setConnection(undefined)
      if (roomTicket.read()) {
        setError('')
        if (document.visibilityState === 'visible') {
          reconnect = window.setTimeout(() => setRetry(value => value + 1), 1500)
        }
      } else {
        setRoom(undefined)
        setError('Соединение с сервером арены потеряно')
      }
    }
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(reconnect)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('pageshow', wake)
      window.removeEventListener('online', wake)
      socket.onmessage = null
      socket.onclose = null
      socket.close()
    }
  }, [retry])

  if (connection && room?.running && arena) {
    return <PvpArena network={connection} onSettings={onSettings} settings={settings} robotName={robotName}
      arena={arena} loadout={loadout} onClose={exit} />
  }
  if (connection && room?.winner) {
    const players = room.members.filter(member => !member.bot)
    const ready = players.filter(member => member.ready).length
    const accepted = players.some(member => member.id === connection.id && member.ready)
    const waiting = room.members.length < 2

    return <section className="pvp-hangar room-screen">
      <div className="pvp-menu room-rematch" role="dialog" aria-labelledby="round-result">
        <small>{room.name} · {arena?.name}</small>
        <h2 id="round-result">{room.winner === 'Ничья' ? room.winner : 'Победитель — ' + room.winner}</h2>
        <div aria-live="polite">{waiting ? 'Ждём соперника · Код ' + room.code :
          accepted ? 'Ждём подтверждения · ' + ready + '/' + players.length :
            ready ? 'Вас приглашают сыграть ещё раз' : 'Бой завершён'}</div>
        {players.filter(member => member.offline).map(member =>
          <small key={member.id}>{member.name} восстанавливает связь</small>)}
        {error && <small role="alert">{error}</small>}
        <button disabled={accepted || waiting} onClick={() => submit({ type: 'rematch' })}>
          {accepted ? 'Повтор подтверждён' : ready ? 'Подтвердить повтор' : 'Повторить'}
        </button>
        <button onClick={exit}>Выйти</button>
      </div>
    </section>
  }
  const visible = rooms.filter(entry => humans === false || entry.bots === 0)

  return <section className="pvp-hangar room-screen">
    <header className="pvp-bar">
      <button onClick={exit}>← {room ? 'Покинуть комнату' : 'В ангар'}</button>
      <h2>{room?.name ?? page}</h2>
      {connection && <small>{ping} мс</small>}
    </header>
    <div className="pvp-panel">
      {error && <strong role="alert" className="pvp-weapon">{error}</strong>}
      {!connection ? error ? <button onClick={() => {
        setError('')
        setRetry(retry + 1)
      }}>Подключиться снова</button> : <small>{roomTicket.read() ? 'Возвращаемся в комнату…' : 'Подключение…'}</small> :
        room ? <>
          <h3>{arena?.name} · {MODES[room.mode]} · {room.members.length}/{room.capacity}</h3>
          <div>Код приглашения <strong className="room-code">{room.code}</strong></div>
          <small>{room.members.length === room.capacity ? 'Свободных мест нет. Комната скрыта из списка.' :
            room.access === 'code' ? 'Только по коду. Комната скрыта из списка.' :
              'В «Быстром бою» · свободно мест ' + (room.capacity - room.members.length)}</small>
          <small>{room.late ? 'Можно войти во время боя' : 'Вход до старта'} · Ботов {room.bots}
            {room.bots > 0 && ' · ' + DIFFICULTIES[room.difficulty]}</small>
          {room.members.map(member => <div className="room-row" key={member.id}>
            <strong>{member.name}{member.id === connection.id && ' · Вы'}</strong>
            <small>{member.style.toUpperCase()} {member.offline && '· Нет связи'} {member.bot && '· ИИ'} {member.id === room.owner && '· Создатель'}</small>
            {room.mode === 'teams' && <span data-team={member.team}>{TEAMS[member.team]} команда</span>}
          </div>)}
          {room.members.length < 2 && <small>Ждём второго участника…</small>}
          {room.owner === connection.id ? <button className="pvp-deploy" disabled={room.members.length < 2 || room.members.some(member => member.offline)}
            onClick={() => submit({ type: 'start' })}>Начать бой</button> :
            <small>Бой запускает создатель комнаты</small>}
        </> : page === 'Создать комнату' ? <RoomForm submit={submit} /> :
          page === 'Войти по коду' || code ? <form className="room-form" onSubmit={event => {
            const data = new FormData(event.currentTarget)

            event.preventDefault()
            submit({ type: 'join', code: data.get('code'), password: data.get('password') })
          }}>
            <label>Код комнаты<input defaultValue={code} name="code" maxLength={10} required /></label>
            <label>Пароль, если установлен<input type="password" name="password" maxLength={64} /></label>
            <button className="pvp-deploy">Войти</button>
            {code && <button type="button" onClick={() => setCode('')}>К списку</button>}
          </form> : <>
            <label><input type="checkbox" checked={humans} onChange={({ target }) => setHumans(target.checked)} /> Только реальные игроки</label>
            {rooms.length > visible.length && <button onClick={() => setHumans(false)}>
              Показать комнаты с ботами ({rooms.length - visible.length})
            </button>}
            {rooms.length === 0 && <small>Нет доступных комнат. Список обновляется автоматически. Для закрытой комнаты выберите «Войти по коду» в ангаре.</small>}
            {visible.map(entry => <div className="room-row" key={entry.code}>
              <div><strong>{entry.name}</strong><br /><small>{arenas[entry.map]?.name} · {MODES[entry.mode]} · {entry.running ? 'Идёт бой' : 'Ожидание'}</small></div>
              <span>Игроки {entry.humans}/{entry.capacity - entry.bots} · Боты {entry.bots}</span>
              <button onClick={() => entry.access === 'password' ? setCode(entry.code) : submit({ type: 'join', code: entry.code })}>
                {entry.access === 'password' ? 'С паролем' : 'Войти'}
              </button>
            </div>)}
          </>}
    </div>
  </section>
}
