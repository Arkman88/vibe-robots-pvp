import { useState } from 'react'

import { HULL_WEAPONS } from '../combat/pvp/hullWeapons'
import { HULLS } from '../combat/pvp/balance'
import { arenas } from '../maps/pvp/arenas'
import { pvpLoadout } from '../storage/pvpLoadout'
import { type SoundProps } from './SoundSettings'
import { roomTicket } from '../network/roomTicket'
import { PvpRooms, type RoomPage } from './PvpRooms'
import { PvpArena } from './PvpArena'
import { PvpPreview } from './PvpPreview'
import './pvpHangar.css'

type Props = SoundProps & { robotName: string, onClose: () => void }

export const PvpHangar = ({ settings, onSettings, robotName, onClose }: Props) => {
  const [loadout] = useState(pvpLoadout.read)
  const [map, setMap] = useState(0)
  const [page, setPage] = useState<RoomPage | undefined>(() => roomTicket.read() ? 'Быстрый бой' : undefined)
  const [playing, setPlaying] = useState(false)
  const arena = arenas[map]
  const { name, secondary } = HULL_WEAPONS[loadout.active]
  const { hp, walkMps } = HULLS[loadout.active]

  if (page) {
    return <PvpRooms page={page} loadout={loadout} robotName={robotName} settings={settings} onSettings={onSettings}
      close={() => setPage(undefined)} />
  }
  if (playing && arena) {
    return <PvpArena onSettings={onSettings} settings={settings} robotName={robotName} arena={arena} loadout={loadout} onClose={() => setPlaying(false)} />
  }
  return <section className="pvp-hangar" aria-label="Арена PvP">
    <div className="pvp-bar">
      <button onClick={onClose}>← В меню</button>
      <h2>АРЕНА <em>PvP</em></h2>
      <small>Сеть и тренировка</small>
    </div>
    <div className="pvp-bay">
      <PvpPreview loadout={loadout} />
      <small className="pvp-stats">{hp} HP · {walkMps.toLocaleString('ru-RU')} м/с · {name}</small>
    </div>
    <div className="pvp-panel">
      <h3>Сетевая игра</h3>
      <button className="pvp-deploy" onClick={() => setPage('Быстрый бой')}>Быстрый бой</button>
      <button onClick={() => setPage('Создать комнату')}>Создать комнату</button>
      <button onClick={() => setPage('Войти по коду')}>Войти по коду</button>
      <h3>Тренировка с ИИ · 1 против 4</h3>
      {arenas.map(({ name }, index) => <button key={name} aria-pressed={map === index}
        onClick={() => setMap(index)}>{name}</button>)}
      <h3>Снаряжение на карте</h3>
      <strong className="pvp-weapon">◆ Оружие</strong>
      <span>1 — {name}. Выбери Вулкан, Призму или Иглу кнопками 2–4 или касанием. ПКМ — {secondary.name}.</span>
      <strong className="pvp-support">✚ Поддержка</strong>
      <span>Бастион, Регенератор или Форсаж. Нажми слот Форсажа для запуска. Остальные действуют автоматически.</span>
      <small>Заезжай в кольцо первым. Случайный навес займёт одно из трёх креплений до конца боя. Повторов нет.</small>
      <button className="pvp-deploy" onClick={() => setPlaying(true)}>Начать тренировку</button>
    </div>
  </section>
}
