import { useEffect, useRef, useState } from 'react'

import { arenas } from '../maps/pvp/arenas'
import { createArenaStage } from './createArenaStage'

export const ArenaViewer = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [arena, setArena] = useState(arenas[0])
  const [start, setStart] = useState(0)
  const [walking, setWalking] = useState(false)
  const [failed, setFailed] = useState(false)

  const landing = walking ? arena?.starts[start] : undefined
  const dimensions = arena?.deck ? `Платформа +${arena.deck.height} м` :
    arena && `${arena.radius * 2} × ${arena.halfDepth * 2} м`
  const hint = walking ? 'WASD · Shift — рывок · Пробел — прыжок' : 'Зелёные стрелки — стартовые площадки'

  useEffect(() => {
    setFailed(false)
    if (arena && canvas.current) {
      return createArenaStage(canvas.current, arena, landing, () => setFailed(true))
    }
  }, [arena, landing])

  return <main>
    <header>
      <strong>АРЕНЫ PvP</strong>
      {arenas.map(item => <button key={item.name} aria-pressed={arena === item}
        onClick={() => setArena(item)}>{item.name}</button>)}
      <select aria-label="Стартовая площадка" value={start} onChange={({ target }) => setStart(target.selectedIndex)}>
        {arena?.starts.map((_, index) => <option key={index} value={index}>Старт {index + 1}</option>)}
      </select>
      <button onClick={() => setWalking(!walking)}>{walking ? 'Обзор' : 'Пройти на Argus'}</button>
      <a href="/models.html">Роботы</a>
    </header>
    <section>
      <canvas ref={canvas} tabIndex={0} />
      {arena && <output>{arena.name} · {dimensions}</output>}
    </section>
    <footer>
      {failed ? 'Ошибка загрузки Argus' : hint}
      <small>Вращение мышью · Масштаб колесом</small>
    </footer>
  </main>
}
