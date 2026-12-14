import { lazy, Suspense, useLayoutEffect, useState } from 'react'

import { HULLS } from './combat/pvp/balance'
import { lockFullscreenEscape } from './ui/lockFullscreenEscape'
import { RotationPrompt } from './ui/RotationPrompt'
import { watchGameOrientation } from './ui/watchGameOrientation'
import argus from '../art/renders/Nvidra-Argus.png'
import spectre from '../art/renders/spectre/front.png'
import titan from '../art/renders/titan/front.png'
import './gamePage.css'

const Game = lazy(async () => {
  const { NvidraScene } = await import('./scene/NvidraScene')

  return { default: NvidraScene }
})

const ROBOTS = [
  { name: 'Argus', image: argus, hp: HULLS.argus.hp, description: 'Уходи с линии огня рывком и отвечай ракетами.' },
  { name: 'Spectre', image: spectre, hp: HULLS.spectre.hp, description: 'Обходи соперников на скольжении. Следи за запасом энергии.' },
  { name: 'Titan', image: titan, hp: HULLS.titan.hp, description: 'Прикрывай союзников и накрывай группу врагов плазмой.' }
]

const CONTROLS = [
  ['Движение', 'W A S D', 'Джойстик слева'],
  ['Прицел', 'Мышь', 'Свайп по экрану'],
  ['Основной огонь', 'ЛКМ', 'Кнопка огня'],
  ['Второй огонь', 'ПКМ', 'Вторая кнопка огня'],
  ['Способность корпуса', 'Shift', 'Двойная стрелка'],
  ['Выбор оружия', '1–4', 'Касание слота'],
  ['Прыжок', 'Пробел', 'Стрелка вверх'],
  ['Меню', 'Esc', '«Меню»']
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
      <a href="#about">Роботы</a>
      <a href="#controls">Управление</a>
      <button className="play-game" onClick={play}>Играть</button>
    </nav>
    <section className="game-cover" aria-labelledby="game-title">
      <div className="cover-radar" aria-hidden="true" />
      <img className="cover-robot" src={argus} alt="Штурмовой робот NVIDRA Argus" />
      <div className="cover-copy">
        <div className="page-tag">ОНЛАЙН-ШУТЕР В БРАУЗЕРЕ</div>
        <h1 id="game-title">VIBE<br />ROBOTS <em>PVP</em></h1>
        <p>Вызови друга на дуэль, вступи в командный бой или играй в режиме «Каждый за себя».</p>
        <button className="play-game" onClick={play}>
          <svg width="20" height="22" viewBox="0 0 20 22" fill="currentColor" aria-hidden="true">
            <path d="M2 1 19 11 2 21z" />
          </svg>
          Играть
        </button>
      </div>
      <span className="cover-caption">NVIDRA　/　ARGUS</span>
    </section>
    <section className="page-modes" aria-label="Режимы игры">
      <article>
        <h2>Арена PvP</h2>
        <p>Выбери «Быстрый бой» или создай комнату и отправь друзьям код для входа.</p>
      </article>
      <article>
        <h2>Тренировка</h2>
        <p>Сыграй против четырёх ботов на «Верфи» или «Полярной станции».</p>
      </article>
      <article>
        <h2>Кампания</h2>
        <p>Пройди первую главу за Argus. Начни в каньоне и доберись до босса.</p>
      </article>
    </section>
    <section id="about" className="page-about">
      <div className="page-tag">01　 /　 АРЕНА PVP</div>
      <h2>Выбери корпус</h2>
      <div className="page-robots">
        {ROBOTS.map(({ name, image, hp, description }) =>
          <article key={name}>
            <img src={image} loading="lazy" alt="" />
            <h3>{name} <span>{hp} HP</span></h3>
            <p>{description}</p>
          </article>
        )}
      </div>
    </section>
    <section id="controls" className="page-controls">
      <div className="page-tag">02　 /　 УПРАВЛЕНИЕ</div>
      <h2>Управление в PvP</h2>
      <table>
        <thead><tr><th>Действие</th><th>Компьютер</th><th>Сенсорный экран</th></tr></thead>
        <tbody>{CONTROLS.map(([action, keyboard, touch]) =>
          <tr key={action}><th scope="row">{action}</th><td>{keyboard}</td><td>{touch}</td></tr>
        )}</tbody>
      </table>
      <p>Для игры на телефоне поверни экран горизонтально.</p>
      <button className="play-game" onClick={play}>Играть</button>
    </section>
  </main>
}
