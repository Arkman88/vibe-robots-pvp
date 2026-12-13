import { useState } from 'react'

import { DIFFICULTIES, type Battle } from '../ai/difficulty'
import { SPAWNS } from '../maps/ashfall/ashfallLayout'
import { DIFFICULTY_LABELS } from './difficultyLabels'
import './battleSetup.css'

const COUNTS = SPAWNS.map((_, index) => index + 1)
const HINTS = {
  easy: 'Боты медленнее реагируют и делают длинные паузы между атаками.',
  normal: 'Стандартная реакция и темп атак. С этого режима удобно начать.',
  hard: 'Боты быстрее уклоняются и чаще атакуют. Используй укрытия.'
}

type SetupProps = {
  battle: Battle
  canContinue: boolean
  onNew: (battle: Battle) => void
  onContinue: () => void
  onBack: () => void
}

export const BattleSetup = ({ battle, canContinue, onNew, onContinue, onBack }: SetupProps) => {
  const [count, setCount] = useState(battle.count)
  const [difficulty, setDifficulty] = useState(battle.difficulty)

  return <header className="pause-menu battle-setup">
    <strong>ASHFALL　/　ARGUS</strong>
    <h2>Быстрый бой</h2>
    {canContinue && <button onClick={onContinue}>Продолжить сохранённый бой</button>}
    <section>
      <h3>Противники</h3>
      <div role="group" aria-label="Число противников">
        {COUNTS.map(value =>
          <button key={value} aria-pressed={count === value} onClick={() => setCount(value)}>1 × {value}</button>
        )}
      </div>
      <h3>Сложность ИИ</h3>
      <div role="group" aria-label="Сложность ИИ">
        {DIFFICULTIES.map(level =>
          <button key={level} aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}>
            {DIFFICULTY_LABELS[level]}
          </button>
        )}
      </div>
      <p aria-live="polite">{HINTS[difficulty]}</p>
    </section>
    {canContinue && <small>Новый бой заменит текущее сохранение.</small>}
    <div className="battle-actions">
      <button onClick={onBack}>Назад</button>
      <button className="resume" onClick={() => onNew({ count, difficulty })}>Начать бой</button>
    </div>
  </header>
}
