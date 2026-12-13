import { useState } from 'react'

import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { Hangar, type HangarMode } from './Hangar'
import { MODULES } from '../career/modules'
import { type Loadout } from '../career/loadout'
import { CAMPAIGN, MISSIONS, type Mission } from '../career/campaign'
import { DIFFICULTIES, type Difficulty } from '../ai/difficulty'
import { BOOST } from '../career/createOperation'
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
  const [level, setLevel] = useState(difficulty)
  const [failed, setFailed] = useState(false)
  const next = profile?.argus.blitzCleared ? '03' : profile?.argus.duelCleared ? '02' : '01'
  const [mission, setMission] = useState<Mission>(outcome && !outcome.victory ? outcome.mission : next)
  const { robot, kit } = DUEL_MISSION
  const { title, unlocks, story, objective, mastery, cleared } = CAMPAIGN[mission]
  const best = profile?.argus.records?.[mission]?.[level]
  const { xp = 0, result } = profile ?? {}
  const equipped = profile?.argus.loadout.modules ?? []
  const duration = BOOST.seconds + (equipped.includes('Capacitor') ? MODULES.Capacitor.extraSeconds : 0)
  const completed = Boolean(profile?.argus[cleared])
  const points = Math.floor(xp / XP_PER_LEVEL)
  const reward = duelReward(xp, completed)
  const pending = outcome && outcome.id !== result?.id
  const report = outcome && result?.id === outcome.id ? result : undefined
  const start = () => {
    const attempt = career.start(level, mission)

    if (attempt && profile) {
      onStart(level, attempt, profile.argus.loadout, mission)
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
    <strong>Кампания　/　ГЛАВА 1</strong>
    <h2>{outcome ? outcome.victory ? 'Победа' : 'Поражение' : 'Блокада Эшфолла'}</h2>
    {profile && <section>
      <div className="career-profile">
        <b>{robot} · Ур. {points + 1} · Свободно очков {points - profile.argus.loadout.talents.length}</b>
        <span>{xp} / {XP_LIMIT} XP</span>
        <progress max={XP_LIMIT} value={xp} />
      </div>
      <div role="group" aria-label="Ангар">
        <button disabled={Boolean(pending)} onClick={() => setMode('talents')}>Таланты</button>
        <button disabled={Boolean(pending)} onClick={() => setMode('upgrade')}>Апгрейд</button>
      </div>
      {report && <div className="career-next">
        {CAMPAIGN[report.mission].title} · {DIFFICULTY_LABELS[report.difficulty]} · +{report.earned} XP
        {outcome && ' · ' + outcome.performance.seconds.toFixed(2) + ' с'}
        {outcome?.performance.mastered && ' · ★ Мастерство'}
        {report.first && <p>{report.mission === '03' ? 'Связь восстановлена. Эшфолл свободен. Глава завершена.' : report.mission === '02' ? 'Открыты «Конденсатор» и финал главы.' : 'Открыты «Захват завода», «Купол» и «Спутник».'}</p>}
      </div>}
      <div role="group" aria-label="Миссии главы">
        {MISSIONS.map(id => <button key={id} disabled={id > next || Boolean(pending)}
          aria-pressed={mission === id} onClick={() => setMission(id)}>
          {profile.argus[CAMPAIGN[id].cleared] && '✓ '}{id} · {id === '03' ? 'Босс' : CAMPAIGN[id].title}
        </button>)}
      </div>
      <article>
        <b>{mission}　/　{title}</b>
        {best && <strong>Рекорд {best.toFixed(2)} с</strong>}
        <p>{story}</p>
        <p><b>{objective}</b></p>
        <p>{mission === '02' && 'Янтарные стрелки дают +' + BOOST.percent + '% к ходьбе на ' + duration + ' с. '}
          {mission === '01' ? 'Захват даёт точку возрождения, до 220 HP и боезапас. Зелёное кольцо после насосной полностью восстанавливает Аргуса.' :
            'Аптечка на западе восстанавливает до ' + kit.hp + ' HP.'}</p>
        <p>{profile.badges?.includes(mission) ? '★' : '☆'} Мастерство · {mastery}</p>
        <p>{reward > 0 ? 'За победу +' + reward + ' XP' : 'Достигнут предел опыта'}</p>
        {unlocks.length > 0 && <p>{completed ? 'Открыто' : 'За первую победу'} · {unlocks.join(' · ')}</p>}
      </article>
      {profile.invalidLoadout && <small>Проверь комплект в разделе «Апгрейд».</small>}
      <h3>Сложность ИИ</h3>
      <div role="group" aria-label="Сложность ИИ">
        {DIFFICULTIES.map(value => <button key={value} aria-pressed={level === value}
          onClick={() => setLevel(value)}>{DIFFICULTY_LABELS[value]}</button>)}
      </div>
    </section>}
    {profile === undefined || pending || failed
      ? <small role="alert">{pending ? 'Итог не сохранён. Повтори запись перед выходом.' : 'Профиль недоступен. Проверь хранилище браузера или версию игры.'}</small>
      : <small>Прогресс сохраняется после боя. При выходе из боя попытка прервётся. Быстрый бой сохраняется отдельно.</small>}
    <div className="battle-actions">
      <button onClick={onBack}>В меню</button>
      {pending || profile === undefined
        ? <button className="resume" onClick={retry}>{pending ? 'Повторить запись' : 'Прочитать профиль'}</button>
        : <button className="resume" disabled={profile.invalidLoadout} onClick={start}>{completed || outcome?.mission === mission ? 'Повторить' : 'Начать'} миссию {mission}</button>}
    </div>
  </header>
}
