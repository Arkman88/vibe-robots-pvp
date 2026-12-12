import { type Health, MAX_HP } from '../combat/createDuel'
import './duelHud.css'

type DuelHudProps = {
  health: Health
  restart: () => void
  onMainMenu: () => void
}

export const DuelHud = ({ health: { player, enemies }, restart, onMainMenu }: DuelHudProps) => {
  const alive = enemies.filter(hp => hp > 0).length

  return <>
    <div className="duel-health">
      <label>ARGUS <b>{player} / {MAX_HP}</b>
        <progress value={player} max={MAX_HP} />
      </label>
    </div>
    <div className="enemy-count">ПРОТИВНИКИ　<b>{alive} / {enemies.length}</b></div>
    {player < MAX_HP && <div key={player} className="damage-flash" />}
    {alive === 0 && <div className="victory-notice" role="status">Победа · Все противники уничтожены</div>}
    {player === 0 && (
      <div className="duel-result">
        <h2 role="status">Поражение</h2>
        <button onClick={restart}>Начать заново</button>
        <button onClick={onMainMenu}>В главное меню</button>
      </div>
    )}
  </>
}
