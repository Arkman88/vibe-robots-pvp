import { type ReactNode, useState } from 'react'

import { type Settings } from '../scene/createGameStorage'

type MenuProps = {
  initial: boolean
  canContinue: boolean
  onContinue: () => void
  onNew: () => void
  settings: Settings
  onSettings: (settings: Settings) => void
  children: ReactNode
}

export const GameMenu = ({ initial, canContinue, onContinue, onNew, settings, onSettings, children }: MenuProps) => {
  const [editing, setEditing] = useState(false)
  const { sound, sensitivity } = settings

  return <header className="pause-menu">
    <strong>ASHFALL　/　1 × 3</strong>
    <h2>{editing ? 'Настройки' : initial ? 'VIBE ROBOTS' : 'Пауза'}</h2>
    {editing ? <>
      <button aria-pressed={sound} onClick={() => onSettings({ sound: !sound, sensitivity })}>
        Звук · {sound ? 'Вкл' : 'Выкл'}
      </button>
      <label className="sensitivity">
        Чувствительность мыши · {Math.round(sensitivity * 100)}%
        <input type="range" min=".5" max="2" step=".1" value={sensitivity}
          onChange={({ currentTarget }) => onSettings({ sound, sensitivity: currentTarget.valueAsNumber })} />
      </label>
      {children}
      <button className="resume" onClick={() => setEditing(false)}>Назад</button>
    </> : <>
      <button className={canContinue ? 'resume' : ''} disabled={!canContinue} onClick={onContinue}>Продолжить</button>
      <button className={canContinue ? '' : 'resume'} onClick={onNew}>Начать новую игру</button>
      <button onClick={() => setEditing(true)}>Настройки</button>
    </>}
  </header>
}
