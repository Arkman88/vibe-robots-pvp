import { useMemo, useState } from 'react'

import { type loadAshfallAssets } from '../maps/ashfall/loadAshfallAssets'
import { ROBOT_ASSETS } from '../robots/robotCatalog'
import { NAME_LIMIT, PLAYER_MODELS, robotStorage, type RobotProfile } from '../storage/robotProfile'
import { HangarPreview } from './HangarPreview'
import './robotSetup.css'

type SetupProps = {
  roster: Awaited<ReturnType<typeof loadAshfallAssets>>['roster']
  profile?: RobotProfile
  onBack: () => void
  onSelect: (profile: RobotProfile) => void
}

export const RobotSetup = ({ roster, profile, onBack, onSelect }: SetupProps) => {
  const [model, setModel] = useState<RobotProfile['model']>(profile?.model ?? 'Argus')
  const asset = useMemo(() => {
    const entry = roster.find(({ robot }) => robot === model)

    if (entry) {
      return { scene: entry.model, animations: entry.animations }
    }
  }, [model, roster])
  const [name, setName] = useState(() => profile?.name ?? robotStorage.previousName() ?? '')
  const [failed, setFailed] = useState(false)
  const valid = robotStorage.parseName(name)
  const selection: RobotProfile | undefined = valid ? { model, name: valid } : undefined

  return <header className="pause-menu robot-setup">
    <div className="robot-layout">
      <section>
        {asset && <HangarPreview asset={asset} front />}
        <small>Перетащи, чтобы повернуть робота</small>
      </section>
      <form onSubmit={event => {
        event.preventDefault()
        if (selection) {
          if (robotStorage.save(selection)) {
            onSelect(selection)
          } else {
            setFailed(true)
          }
        }
      }}>
        <strong>VIBE ROBOTS　/　ПРОФИЛЬ</strong>
        <label>Модель для быстрого боя
          <select value={model} onChange={({ currentTarget }) => {
            const selected = PLAYER_MODELS.find(id => id === currentTarget.value)

            if (selected) {
              setModel(selected)
            }
          }}>
            {PLAYER_MODELS.map(id => <option key={id} value={id}>{ROBOT_ASSETS[id].name}</option>)}
          </select>
        </label>
        <small>Модель применяется при запуске боя. В кампании — Argus.</small>
        <label>Ник
          <input value={name} maxLength={NAME_LIMIT} autoComplete="off" placeholder="Введи ник"
            onChange={event => setName(event.currentTarget.value)} />
        </label>
        {name && !valid && <small role="alert">Добавь букву или цифру и убери скрытые символы.</small>}
        <button className="resume" disabled={!selection}>{profile ? 'Сохранить профиль' : 'Продолжить'}</button>
        <button type="button" onClick={onBack}>{profile ? 'Отмена' : 'На сайт'}</button>
        {failed && <div role="alert">Не удалось сохранить профиль.
          <button type="button" onClick={() => selection && onSelect(selection)} disabled={!selection}>Играть без сохранения</button>
        </div>}
      </form>
    </div>
  </header>
}
