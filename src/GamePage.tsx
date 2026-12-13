import { lazy, Suspense, useLayoutEffect, useState } from 'react'

import { ENEMY_MAX_HP, MAX_HP } from './combat/createDuel'
import { lockFullscreenEscape } from './ui/lockFullscreenEscape'
import { RotationPrompt } from './ui/RotationPrompt'
import { watchGameOrientation } from './ui/watchGameOrientation'
import argus from '../art/renders/Nvidra-Argus.png'
import ashfall from '../art/renders/Ashfall.png'
import './gamePage.css'

const Game = lazy(async () => {
  const { NvidraScene } = await import('./scene/NvidraScene')

  return { default: NvidraScene }
})

const CONTROLS = [
  ['Движение', 'W A S D', 'Джойстик слева'],
  ['Прицел', 'Мышь', 'Свайп по экрану'],
  ['Пулемёт', 'Удерживать ЛКМ', 'Удерживать огонь и вести пальцем'],
  ['Ракета', 'ПКМ', 'Кнопка ракеты'],
  ['Перезарядка', 'R', 'Круговая стрелка'],
  ['Рывок', 'Shift', 'Двойная стрелка'],
  ['Прыжок', 'Пробел', 'Стрелка вверх'],
  ['Пауза', 'Esc', 'Кнопка Ⅱ']
]

type SessionProps = { onLeave: () => void }

const GameSession = ({ onLeave }: SessionProps) => {
  const [touchMode] = useState(() => matchMedia('(pointer: coarse)').matches)
  const [portrait] = useState(() => matchMedia('(orientation: portrait)'))
  const [blocked, setBlocked] = useState(touchMode && portrait.matches)

  useLayoutEffect(lockFullscreenEscape, [])

  useLayoutEffect(() => {
    if (touchMode) {
      return watchGameOrientation(portrait, setBlocked)
    }
  }, [portrait, touchMode])

  return <>
    <div className="game-window" inert={blocked}>
      <Suspense fallback={<div className="load-status" role="status">Загрузка игры…</div>}>
        <Game onLeave={onLeave} touchMode={touchMode} blocked={blocked} />
      </Suspense>
    </div>
    {blocked && <RotationPrompt onLeave={onLeave} />}
  </>
}

export const GamePage = () => {
  const [playing, setPlaying] = useState(false)
  const play = () => {
    setPlaying(true)
    window.scrollTo(0, 0)
    if (document.fullscreenEnabled && document.fullscreenElement === null) {
      // The game still fills the viewport if the browser declines fullscreen.
      void document.documentElement.requestFullscreen().catch(() => {})
    }
  }
  const leave = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }
    setPlaying(false)
  }

  if (playing) {
    return <GameSession onLeave={leave} />
  }

  return <main className="game-page">
    <nav aria-label="Разделы страницы">
      <svg width="34" height="24" viewBox="0 0 34 24" fill="currentColor" aria-hidden="true">
        <path d="M0 2h8l7 13-4 7zm11 0h8l4 7-4 7zm15 0h8L23 22h-8z" />
      </svg>
      <a href="#about">Об игре</a>
      <a href="#controls">Управление</a>
    </nav>
    <section className="game-cover" aria-labelledby="game-title">
      <div className="cover-radar" aria-hidden="true" />
      <img className="cover-robot" src={argus} alt="Штурмовой робот NVIDRA Argus" />
      <div className="cover-copy">
        <div className="page-tag">ASHFALL　 /　 1 × 1 — 1 × 3</div>
        <h1 id="game-title">VIBE<br />ROBOTS <em>PVP</em></h1>
        <p>Выйди на дуэль или брось вызов трём роботам. Удержись на улицах разрушенного города.</p>
        <button className="play-game" onClick={play}>
          <svg width="20" height="22" viewBox="0 0 20 22" fill="currentColor" aria-hidden="true">
            <path d="M2 1 19 11 2 21z" />
          </svg>
          Играть
        </button>
      </div>
      <span className="cover-caption">NVIDRA　/　ARGUS</span>
    </section>
    <section id="about" className="page-about">
      <div>
        <div className="page-tag">01　 /　 ОБ ИГРЕ</div>
        <h2>Бой на Ashfall</h2>
        <p>Управляй Argus от третьего лица. Перед боем выбери число противников и сложность ИИ. У твоего Argus {MAX_HP} HP, у каждого противника — {ENEMY_MAX_HP} HP.</p>
        <p>Используй здания как укрытия, меняй позицию рывком и следи за магазином. Пулемёт нужно перезаряжать вручную. Для победы уничтожь всех противников.</p>
        <p>Сейчас доступен одиночный бой. Прогресс сохраняется в этом браузере.</p>
      </div>
      <figure>
        <img src={ashfall} width="1350" height="1100" loading="lazy" alt="Карта Ashfall с центральным перекрёстком и разрушенными зданиями" />
        <figcaption>ASHFALL　 /　 52 × 52 М</figcaption>
      </figure>
    </section>
    <section id="controls" className="page-controls">
      <div className="page-tag">02　 /　 УПРАВЛЕНИЕ</div>
      <h2>Как играть</h2>
      <table>
        <thead><tr><th>Действие</th><th>Компьютер</th><th>Сенсорный экран</th></tr></thead>
        <tbody>{CONTROLS.map(([action, keyboard, touch]) =>
          <tr key={action}><th scope="row">{action}</th><td>{keyboard}</td><td>{touch}</td></tr>
        )}</tbody>
      </table>
      <p>На телефоне удобнее играть в горизонтальном положении.</p>
      <button className="play-game" onClick={play}>Играть</button>
    </section>
  </main>
}
