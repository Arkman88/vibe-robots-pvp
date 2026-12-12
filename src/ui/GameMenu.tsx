import { type ReactNode, useState } from 'react'

import { type Settings } from '../scene/createGameStorage'

const SLIDERS = [
  { key: 'musicVolume', label: 'Музыка', min: 0, max: 1, step: .01 },
  { key: 'effectsVolume', label: 'Звуковые эффекты', min: 0, max: 1, step: .01 },
  { key: 'sensitivity', label: 'Чувствительность мыши', min: .5, max: 2, step: .1 }
] as const

type MenuProps = {
  musicAvailable: boolean
  initial: boolean
  canContinue: boolean
  onContinue: () => void
  onNew: () => void
  settings: Settings
  onSettings: (settings: Settings) => void
  children: ReactNode
}

export const GameMenu = ({ musicAvailable, initial, canContinue, onContinue, onNew, settings, onSettings, children }: MenuProps) => {
  const [editing, setEditing] = useState(false)
  const { sound } = settings

  return <header className="pause-menu">
    <strong>ASHFALL　/　1 × 3</strong>
    <h2>{editing ? 'Настройки' : initial ? 'VIBE ROBOTS' : 'Пауза'}</h2>
    {editing ? <>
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
      <button className="resume" onClick={() => setEditing(false)}>Назад</button>
    </> : <>
      <button className={canContinue ? 'resume' : ''} disabled={!canContinue} onClick={onContinue}>Продолжить</button>
      <button className={canContinue ? '' : 'resume'} onClick={onNew}>Начать новую игру</button>
      <button onClick={() => setEditing(true)}>Настройки</button>
    </>}
  </header>
}
