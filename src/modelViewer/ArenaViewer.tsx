import { useEffect, useRef, useState } from 'react'

import { createGameStorage, type Settings } from '../storage/createGameStorage'
import { pvpLoadout, type PvpLoadout } from '../storage/pvpLoadout'
import { PvpArena } from '../ui/PvpArena'
import '../ui/pvpHangar.css'
import { arenas } from '../maps/pvp/arenas'
import { createArenaBenchmark } from './createArenaBenchmark'
import { createArenaStage } from './createArenaStage'

const storage = createGameStorage(4)
const hulls = ['spectre', 'titan', 'argus'] as const

export const ArenaViewer = () => {
  const [trial, setTrial] = useState<PvpLoadout>()
  const [settings, setSettings] = useState(storage.settings)
  const changeSettings = (next: Settings) => {
    setSettings(next)
    storage.saveSettings(next)
  }
  const canvas = useRef<HTMLCanvasElement>(null)
  const [arena, setArena] = useState(arenas[0])
  const [start, setStart] = useState(0)
  const [walking, setWalking] = useState(false)
  const [benchmark, setBenchmark] = useState(false)
  const [stats, setStats] = useState('')
  const [failed, setFailed] = useState(false)

  const [course, setCourse] = useState(arena)
  const landing = walking && benchmark === false ? arena?.starts[start] : undefined
  const dimensions = arena?.deck ? `Платформа +${arena.deck.height} м` :
    arena && `${arena.radius * 2} × ${arena.halfDepth * 2} м`
  const hint = walking ? 'WASD · Shift — рывок · Пробел — прыжок' : 'Зелёные стрелки — стартовые площадки'

  useEffect(() => {
    const mode = benchmark && arena ? createArenaBenchmark(arena, setStats) : undefined

    setStats('Загрузка 5×5…')
    setFailed(false)
    if (trial === undefined && arena && canvas.current) {
      return createArenaStage(canvas.current, arena, landing, () => setFailed(true), mode)
    }
  }, [arena, landing, benchmark, trial])

  if (trial && course) {
    return <PvpArena testing settings={settings} onSettings={changeSettings} robotName="Полигон"
      arena={course} loadout={trial} onClose={() => setTrial(undefined)} />
  }

  return <main>
    <header>
      <strong>АРЕНЫ PvP</strong>
      {arenas.map(item => <button key={item.name} aria-pressed={arena === item}
        onClick={() => setArena(item)}>{item.name}</button>)}
      <select disabled={benchmark} aria-label="Стартовая площадка" value={start} onChange={({ target }) => setStart(target.selectedIndex)}>
        {arena?.starts.map((_, index) => <option key={index} value={index}>Старт {index + 1}</option>)}
      </select>
      <button aria-pressed={benchmark} onClick={() => setBenchmark(!benchmark)}>Тест 5×5</button>
      <button disabled={benchmark} onClick={() => setWalking(!walking)}>{walking ? 'Обзор' : 'Пройти на Argus'}</button>
      {hulls.map(active => <button key={active} disabled={benchmark} onClick={() => {
        if (arena) {
          setCourse({ ...arena, starts: [...arena.starts.slice(start), ...arena.starts.slice(0, start)] })
          setTrial({ ...pvpLoadout.read(), active })
        }
      }}>Бой · {active.toUpperCase()}</button>)}
      <a href="/models.html">Роботы</a>
    </header>
    <section>
      <canvas ref={canvas} tabIndex={0} />
      {arena && <output>{arena.name} · {benchmark ? stats : dimensions}</output>}
    </section>
    <footer>
      {failed ? 'Ошибка загрузки Argus' : benchmark ? 'Вулкан · Призма · Шершень × 10' : hint}
      <small>{benchmark ? 'Вызовы и треугольники за кадр · среднее / максимум' : 'Вращение мышью · Масштаб колесом'}</small>
    </footer>
  </main>
}
