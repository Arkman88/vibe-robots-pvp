import { useEffect, useState } from 'react'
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
  const arena = room && arenas[room.map]
  const submit = (data: object) => {
    setError('')
    connection?.send({ ...data, nickname: robotName.trim() || 'Пилот', style: loadout.active })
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
    const measure = () => link.send({ ping: performance.now() })
    const timer = window.setInterval(measure, 5000)

    socket.onmessage = ({ data }) => {
      const message: Message = JSON.parse(data)

      if (message.id) {
        link.id = message.id
        setConnection(link)
        measure()
      }
      if (message.list) {
        setRooms(message.list)
      }
      if (message.room !== undefined) {
        link.room = message.room ?? undefined
        if (link.room?.running !== true) {
          link.frame = undefined
        }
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
      setRoom(undefined)
      setError('Соединение с сервером арены потеряно')
    }
    return () => {
      window.clearInterval(timer)
      socket.onmessage = null
      socket.onclose = null
      socket.close()
    }
  }, [retry])

  if (connection && room?.running && arena) {
    return <PvpArena network={connection} onSettings={onSettings} settings={settings} robotName={robotName}
      arena={arena} loadout={loadout} onClose={close} />
  }
  const visible = rooms.filter(entry => humans === false || entry.bots === 0)

  return <section className="pvp-hangar room-screen">
    <header className="pvp-bar">
      <button onClick={close}>← {room ? 'Покинуть комнату' : 'В ангар'}</button>
      <h2>{room?.name ?? page}</h2>
      {connection && <small>{ping} мс</small>}
    </header>
    <div className="pvp-panel">
      {error && <strong role="alert" className="pvp-weapon">{error}</strong>}
      {!connection ? error ? <button onClick={() => {
        setError('')
        setRetry(retry + 1)
      }}>Подключиться снова</button> : <small>Подключение…</small> :
        room ? <>
          {room.winner && <h3>Итог боя · {room.winner}</h3>}
          <h3>{arena?.name} · {MODES[room.mode]} · {room.members.length}/{room.capacity}</h3>
          <div>Код приглашения <strong className="room-code">{room.code}</strong></div>
          <small>{room.late ? 'Можно войти во время боя' : 'Вход до старта'} · Ботов {room.bots}
            {room.bots > 0 && ' · ' + DIFFICULTIES[room.difficulty]}</small>
          {room.members.map(member => <div className="room-row" key={member.id}>
            <strong>{member.name}{member.id === connection.id && ' · Вы'}</strong>
            <small>{member.style.toUpperCase()} {member.bot && '· ИИ'} {member.id === room.owner && '· Создатель'}</small>
            {room.mode === 'teams' && <span data-team={member.team}>{TEAMS[member.team]} команда</span>}
          </div>)}
          {room.members.length < 2 && <small>Ждём второго участника…</small>}
          {room.owner === connection.id ? <button className="pvp-deploy" disabled={room.members.length < 2}
            onClick={() => submit({ type: 'start' })}>{room.winner ? 'Ещё бой' : 'Начать бой'}</button> :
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
            {visible.length === 0 && <small>Нет комнат со свободными местами. Список обновляется автоматически.</small>}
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
