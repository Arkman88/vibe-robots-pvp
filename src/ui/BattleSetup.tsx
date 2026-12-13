import { useState } from 'react'

import { type Battle } from '../ai/difficulty'
import { SPAWNS } from '../maps/ashfall/ashfallLayout'
import './battleSetup.css'

const COUNTS = SPAWNS.map((_, index) => index + 1)

type SetupProps = {
  battle: Battle
  canContinue: boolean
  onNew: (battle: Battle) => void
  onContinue: () => void
  onBack: () => void
}

export const BattleSetup = ({ battle: { count, difficulty }, canContinue, onNew, onContinue, onBack }: SetupProps) => {
  const [opponents, setCount] = useState(count)

  return <header className="pause-menu battle-setup">
    <strong>ASHFALL　/　ARGUS</strong>
    <h2>Быстрый бой</h2>
    {canContinue && <button onClick={onContinue}>Продолжить сохранённый бой</button>}
    <section>
      <h3>Противники</h3>
      <div role="group" aria-label="Число противников">
        {COUNTS.map(value =>
          <button key={value} aria-pressed={opponents === value} onClick={() => setCount(value)}>1 × {value}</button>
        )}
      </div>
    </section>
    {canContinue && <small>Новый бой заменит текущее сохранение.</small>}
    <div className="battle-actions">
      <button onClick={onBack}>Назад</button>
      <button className="resume" onClick={() => onNew({ count: opponents, difficulty })}>Начать бой</button>
    </div>
  </header>
}
