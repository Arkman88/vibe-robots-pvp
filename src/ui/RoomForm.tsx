import { useState } from 'react'
import { arenas } from '../maps/pvp/arenas'
import { DIFFICULTIES, MODES } from '../network/rooms'

type Props = { submit: (values: object) => void }

export const RoomForm = ({ submit }: Props) => {
  const [mode, setMode] = useState('duel')
  const [capacity, setCapacity] = useState(2)
  const [access, setAccess] = useState('open')
  const [bots, setBots] = useState(0)
  const count = Math.min(capacity - 1, bots)

  return <form className="room-form" onSubmit={event => {
    const data = new FormData(event.currentTarget)

    event.preventDefault()
    submit({ type: 'create', name: data.get('name'), map: Number(data.get('map')), mode, capacity, bots: count,
      difficulty: Number(data.get('difficulty') ?? 1), access, late: data.has('late'), password: data.get('password') })
  }}>
    <label>Название<input name="name" defaultValue="Моя комната" maxLength={32} required /></label>
    <label>Карта<select name="map">{arenas.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}</select></label>
    <label>Режим<select value={mode} onChange={({ target: { value } }) => {
      setMode(value)
      setCapacity(value === 'duel' ? 2 : value === 'teams' ? 6 : 5)
      setBots(0)
    }}>{Object.entries(MODES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label>Всего мест<select disabled={mode === 'duel'} value={capacity} onChange={({ target }) => {
      setCapacity(Number(target.value))
      setBots(Math.min(bots, Number(target.value) - 1))
    }}>
      {Array.from({ length: 9 }, (_, i) => i + 2).filter(n => mode !== 'teams' || (n >= 4 && n % 2 === 0))
        .map(n => <option key={n}>{n}</option>)}
    </select></label>
    <label>Доступ<select value={access} onChange={({ target }) => setAccess(target.value)}>
      <option value="open">Открытая</option><option value="code">Только по коду</option><option value="password">С паролем</option>
    </select></label>
    {access === 'password' && <label>Пароль<input name="password" type="password" required maxLength={64} /></label>}
    <label><input name="late" type="checkbox" /> Разрешить вход во время боя</label>
    <label><input type="checkbox" checked={count > 0} onChange={({ target }) => setBots(target.checked ? 1 : 0)} /> Добавить ботов</label>
    {count > 0 && <>
      <label>Ботов<select value={count} onChange={({ target }) => setBots(Number(target.value))}>
        {Array.from({ length: capacity - 1 }, (_, i) => <option key={i}>{i + 1}</option>)}
      </select></label>
      <label>Сложность<select name="difficulty" defaultValue="1">
        {DIFFICULTIES.map((level, i) => <option key={level} value={i}>{level}</option>)}
      </select></label>
    </>}
    <small>Мест для людей с учётом создателя — {capacity - count}. Ботов — {count}.</small>
    {capacity === count + 1 && <strong>Все остальные места займут боты. Другие игроки не смогут войти.</strong>}
    {access === 'code' && <small>Комната не появится в «Быстром бою». Передайте игрокам код приглашения.</small>}
    <button className="pvp-deploy">Создать комнату</button>
  </form>
}
