import { useState } from 'react'

import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { Hangar, type HangarMode } from './Hangar'
import { type Loadout } from '../career/loadout'
import { CAMPAIGN, type Mission } from '../career/campaign'
import { type Difficulty } from '../ai/difficulty'
import { career, type Performance } from '../career/career'
import { DUEL_MISSION, XP_LIMIT, XP_PER_LEVEL } from '../career/duelMission'
import { duelReward } from '../career/duelReward'
import { DIFFICULTY_LABELS } from './difficultyLabels'
import './career.css'

export type CareerOutcome = { id: string, victory: boolean, mission: Mission, performance: Performance }

type CareerProps = {
  asset: GLTF
  difficulty: Difficulty
  outcome?: CareerOutcome
  onBack: () => void
  onStart: (difficulty: Difficulty, id: string, loadout: Loadout, mission: Mission) => void
}

export const CareerMenu = ({ asset, difficulty, outcome, onBack, onStart }: CareerProps) => {
  const [mode, setMode] = useState<HangarMode>()
  const [profile, setProfile] = useState(career.read)
  const [failed, setFailed] = useState(false)
  const { id, robot } = DUEL_MISSION
  const { title, unlocks, story, objective, mastery, cleared } = CAMPAIGN[id]
  const best = profile?.argus.records?.[id]?.[difficulty]
  const { xp = 0, result } = profile ?? {}
  const completed = Boolean(profile?.argus[cleared])
  const points = Math.floor(xp / XP_PER_LEVEL)
  const reward = duelReward(xp, completed)
  const pending = outcome && outcome.id !== result?.id
  const report = outcome && result?.id === outcome.id ? result : undefined
  const start = () => {
    const attempt = career.start(difficulty, id)

    if (attempt && profile) {
      onStart(difficulty, attempt, profile.argus.loadout, id)
    } else {
      setFailed(true)
    }
  }
  const retry = () => {
    setFailed(false)
    if (outcome) {
      career.finish(outcome.id, outcome.victory, outcome.performance)
    }
    setProfile(career.read())
  }

  const closeHangar = () => {
    setProfile(career.read())
    setMode(undefined)
  }

  if (mode && profile) {
    return <Hangar mode={mode} asset={asset} profile={profile} onClose={closeHangar} />
  }

  return <header className="pause-menu battle-setup career">
    <strong>Кампания</strong>
    <h2>{outcome ? outcome.victory ? 'Победа' : 'Поражение' : 'Блокада Эшфолла'}</h2>
    {profile && <section>
      <div className="career-profile">
        <b>{robot} · Ур. {points + 1} · Свободно очков {points - profile.argus.loadout.talents.length}</b>
        <span>{xp} / {XP_LIMIT} XP</span>
        <progress max={XP_LIMIT} value={xp} />
      </div>
      {report && <div className="career-next">
        {CAMPAIGN[report.mission].title} · {DIFFICULTY_LABELS[report.difficulty]} · +{report.earned} XP
        {outcome && ' · ' + outcome.performance.seconds.toFixed(2) + ' с'}
        {outcome?.performance.mastered && ' · ★ Мастерство'}
        {report.first && <p>Открыты «Купол» и «Спутник».</p>}
      </div>}
      <article>
        <b>{title} · {DIFFICULTY_LABELS[difficulty]}</b>
        {best && <strong>Рекорд {best.toFixed(2)} с</strong>}
        <p>{story}</p>
        <p><b>{objective}</b></p>
        <p>Захват даёт точку возрождения, до 220 HP и боезапас. Зелёное кольцо после насосной полностью восстанавливает Аргуса.</p>
        <p>{profile.badges?.includes(id) ? '★' : '☆'} Мастерство · {mastery}</p>
        <p>{reward > 0 ? 'За победу +' + reward + ' XP' : 'Достигнут предел опыта'}</p>
        {unlocks.length > 0 && <p>{completed ? 'Открыто' : 'За первую победу'} · {unlocks.join(' · ')}</p>}
      </article>
      {profile.invalidLoadout && <small>Проверь комплект в разделе «Апгрейд».</small>}
    </section>}
    {profile === undefined || pending || failed
      ? <small role="alert">{pending ? 'Итог не сохранён. Повтори запись перед выходом.' : 'Профиль недоступен. Проверь хранилище браузера или версию игры.'}</small>
      : <small>Прогресс сохраняется после боя. При выходе из боя попытка прервётся. Быстрый бой сохраняется отдельно.</small>}
    <div className="battle-actions">
      {pending || profile === undefined
        ? <button className="resume" onClick={retry}>{pending ? 'Повторить запись' : 'Прочитать профиль'}</button>
        : <button className="resume" disabled={profile.invalidLoadout} onClick={start}>{completed || outcome ? 'Повторить' : 'Начать'} миссию</button>}
      {profile && <>
        <button disabled={Boolean(pending)} onClick={() => setMode('talents')}>Таланты</button>
        <button disabled={Boolean(pending)} onClick={() => setMode('upgrade')}>Апгрейд</button>
      </>}
      <button onClick={onBack}>В меню</button>
    </div>
  </header>
}
