import { useState } from 'react'

import { HULLS } from '../combat/pvp/balance'
import { arenas } from '../maps/pvp/arenas'
import { pvpLoadout } from '../storage/pvpLoadout'
import { type SoundProps } from './SoundSettings'
import { PvpArena } from './PvpArena'
import { PvpPreview } from './PvpPreview'
import './pvpHangar.css'

type Props = SoundProps & { robotName: string, onClose: () => void }

export const PvpHangar = ({ settings, onSettings, robotName, onClose }: Props) => {
  const [loadout] = useState(pvpLoadout.read)
  const [map, setMap] = useState(0)
  const [playing, setPlaying] = useState(false)
  const arena = arenas[map]
  const { hp, walkMps } = HULLS[loadout.active]

  if (playing && arena) {
    return <PvpArena onSettings={onSettings} settings={settings} robotName={robotName} arena={arena} loadout={loadout} onClose={() => setPlaying(false)} />
  }
  return <section className="pvp-hangar" aria-label="Арена PvP">
    <div className="pvp-bar">
      <button onClick={onClose}>← В меню</button>
      <h2>АРЕНА <em>PvP</em></h2>
      <small>Тренировка · 1 против 4</small>
    </div>
    <div className="pvp-bay">
      <PvpPreview loadout={loadout} />
      <small className="pvp-stats">{hp} HP · {walkMps.toLocaleString('ru-RU')} м/с · Пулемёт</small>
    </div>
    <div className="pvp-panel">
      <h3>Выбери карту</h3>
      {arenas.map(({ name }, index) => <button key={name} aria-pressed={map === index}
        onClick={() => setMap(index)}>{name}</button>)}
      <h3>Снаряжение на карте</h3>
      <strong className="pvp-weapon">◆ Оружие</strong>
      <span>1 — пулемёт. Выбери Вулкан, Призму или Иглу кнопками 2–4 или касанием. Ракеты всегда доступны отдельно.</span>
      <strong className="pvp-support">✚ Поддержка</strong>
      <span>Бастион, Регенератор или Форсаж. Нажми слот Форсажа для запуска. Остальные действуют автоматически.</span>
      <small>Заезжай в кольцо первым. Случайный навес займёт одно из трёх креплений до конца боя. Повторов нет.</small>
      <button className="pvp-deploy" onClick={() => setPlaying(true)}>В бой</button>
    </div>
  </section>
}
