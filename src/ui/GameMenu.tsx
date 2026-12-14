import { lazy, type ReactNode, Suspense, useState } from 'react'

import { DIFFICULTIES, type Battle } from '../ai/difficulty'
import { DIFFICULTY_LABELS } from './difficultyLabels'
import { type Settings } from '../storage/createGameStorage'

const PvpHangar = lazy(async () => {
  const { PvpHangar } = await import('./PvpHangar')

  return { default: PvpHangar }
})

const SLIDERS = [
  { key: 'musicVolume', label: 'Музыка', min: 0, max: 1, step: .01 },
  { key: 'effectsVolume', label: 'Звуковые эффекты', min: 0, max: 1, step: .01 },
  { key: 'touchSensitivity', label: 'Чувствительность касаний', min: .5, max: 2, step: .1 },
  { key: 'sensitivity', label: 'Чувствительность мыши', min: .5, max: 2, step: .1 }
] as const

type MenuProps = {
  missionTitle?: string
  robotName: string
  onEditRobot: () => void
  onCareer?: () => void
  musicAvailable: boolean
  onLeave: () => void
  onMainMenu?: () => void
  onContinue: () => void
  battle: Battle
  settings: Settings
  onSettings: (settings: Settings) => void
  children: ReactNode
}

export const GameMenu = ({ missionTitle, robotName, onEditRobot, battle, onCareer, musicAvailable, onLeave, onMainMenu, onContinue, settings, onSettings, children }: MenuProps) => {
  const [page, setPage] = useState<'menu' | 'settings' | 'pvp'>('menu')
  const editing = page === 'settings'
  const { sound } = settings

  if (page === 'pvp') {
    return <Suspense fallback={<div className="load-status">Загрузка ангара…</div>}>
      <PvpHangar onClose={() => setPage('menu')} />
    </Suspense>
  }
  return <header className="pause-menu">
    {onMainMenu && <strong>{missionTitle ?? 'ASHFALL　/　1 × ' + battle.count} · {DIFFICULTY_LABELS[battle.difficulty]}</strong>}
    <h2>{editing ? 'Настройки' : onMainMenu ? 'Пауза' : 'VIBE ROBOTS'}</h2>
    {editing ? <>
      <button onClick={onEditRobot}>Профиль</button>
      <span>Сложность новых боёв</span>
      <div role="group" aria-label="Сложность новых боёв">
        {DIFFICULTIES.map(difficulty =>
          <button key={difficulty} aria-pressed={settings.difficulty === difficulty}
            onClick={() => onSettings({ ...settings, difficulty })}>
            {DIFFICULTY_LABELS[difficulty]}
          </button>
        )}
      </div>
      <button aria-pressed={sound} onClick={() => onSettings({ ...settings, sound: !sound })}>
        Звук · {sound ? 'Вкл' : 'Выкл'}
      </button>
      {SLIDERS.map(({ key, label, min, max, step }) =>
        <label key={key} className="setting-slider">
          {label} · {Math.round(settings[key] * 100)}%
          <input type="range" min={min} max={max} step={step} value={settings[key]}
            onChange={({ currentTarget }) => onSettings({ ...settings, [key]: currentTarget.valueAsNumber })} />
          {key === 'musicVolume' && !musicAvailable && <small>Фоновая музыка пока не добавлена</small>}
        </label>
      )}
      {children}
      <button className="resume" onClick={() => setPage('menu')}>Назад</button>
    </> : <>
      {onCareer ? <>
        <button className="robot-link" onClick={onEditRobot}>
          <bdi>{robotName}</bdi><small>Профиль</small>
        </button>
        <button className="resume" onClick={onCareer}>Кампания</button>
        <button className="pvp-entry" disabled onClick={() => setPage('pvp')}>
          Арена PvP <small>скоро</small>
        </button>
      </> : <button className="resume" onClick={onContinue}>Продолжить</button>}
      <button onClick={() => setPage('settings')}>Настройки</button>
      {onMainMenu
        ? <button onClick={onMainMenu}>В главное меню</button>
        : <button onClick={onLeave}>На сайт</button>}
    </>}
  </header>
}
