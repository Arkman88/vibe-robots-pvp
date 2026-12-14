import { type ReactNode } from 'react'
import { type Health } from '../combat/createDuel'
import './duelHud.css'

type DuelHudProps = {
  children?: ReactNode
  hull?: string
  robotName?: string
  health: Health
  maxHp: number
  damageEvent: number
}

export const DuelHud = ({ children, hull = 'ARGUS', robotName, health: { player, enemies }, maxHp, damageEvent }: DuelHudProps) => {
  const alive = enemies.filter(hp => hp > 0).length

  return <>
    <div className="duel-health">
      {children}
      {robotName && <bdi className="robot-name">{robotName}</bdi>}
      <label>{hull} <b>{player} / {maxHp}</b>
        <progress value={player} max={maxHp} />
      </label>
    </div>
    <div className="enemy-count">ПРОТИВНИКИ　<b>{alive} / {enemies.length}</b></div>
    {damageEvent > 0 && <div key={damageEvent} className="damage-flash" />}
  </>
}
