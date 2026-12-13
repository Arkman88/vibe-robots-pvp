import { useMemo, useState } from 'react'

import { type loadAshfallAssets } from '../maps/ashfall/loadAshfallAssets'
import { ROBOT_ASSETS } from '../robots/robotCatalog'
import { NAME_LIMIT, PLAYER_MODEL, robotStorage, type RobotProfile } from '../storage/robotProfile'
import { ProfileLink } from './ProfileLink'
import { HangarPreview } from './HangarPreview'
import './robotSetup.css'

type SetupProps = {
  roster: Awaited<ReturnType<typeof loadAshfallAssets>>['roster']
  synced: boolean
  profile?: RobotProfile
  onBack: () => void
  onSelect: (profile: RobotProfile, saved: boolean) => void
}

export const RobotSetup = ({ roster, profile, synced, onBack, onSelect }: SetupProps) => {
  const [linking, setLinking] = useState(false)
  const asset = useMemo(() => {
    const entry = roster.find(({ robot }) => robot === PLAYER_MODEL)

    if (entry) {
      return { scene: entry.model, animations: entry.animations }
    }
  }, [roster])
  const [name, setName] = useState(() => profile?.name ?? robotStorage.previousName() ?? '')
  const [failed, setFailed] = useState(false)
  const valid = robotStorage.parseName(name)
  const selection: RobotProfile | undefined = valid ? { model: PLAYER_MODEL, name: valid } : undefined

  return <header className="pause-menu robot-setup">
    <div className="robot-layout">
      <section>
        {asset && <HangarPreview asset={asset} front />}
        <small>Перетащи, чтобы повернуть робота</small>
      </section>
      {linking ? <ProfileLink hasProfile={Boolean(profile)} synced={synced} onBack={() => setLinking(false)}
        onLinked={linked => onSelect(linked, true)} /> : <form onSubmit={event => {
        event.preventDefault()
        if (selection) {
          if (robotStorage.save(selection)) {
            onSelect(selection, true)
          } else {
            setFailed(true)
          }
        }
      }}>
        <strong>VIBE ROBOTS　/　ПРОФИЛЬ</strong>
        <small>{synced ? 'Гостевой профиль синхронизирован' : 'Гостевой профиль · сохранение в браузере'}</small>
        <span>Модель · {ROBOT_ASSETS[PLAYER_MODEL].name}</span>
        <label>Ник
          <input value={name} maxLength={NAME_LIMIT} autoComplete="off" placeholder="Введи ник"
            onChange={event => setName(event.currentTarget.value)} />
        </label>
        {name && !valid && <small role="alert">Добавь букву или цифру и убери скрытые символы.</small>}
        <button className="resume" disabled={!selection}>{profile ? 'Сохранить профиль' : 'Продолжить'}</button>
        <button type="button" onClick={() => setLinking(true)}>Связать устройства</button>
        <button type="button" onClick={onBack}>{profile ? 'Отмена' : 'На сайт'}</button>
        {failed && <div role="alert">Не удалось сохранить профиль.
          <button type="button" onClick={() => selection && onSelect(selection, false)} disabled={!selection}>Играть без сохранения</button>
        </div>}
      </form>}
    </div>
  </header>
}
