import { lazy, Suspense, useState } from 'react'

import { pvpLoadout } from '../storage/pvpLoadout'
import { NAME_LIMIT, PLAYER_MODEL, robotStorage, type RobotProfile } from '../storage/robotProfile'
import { ProfileLink } from './ProfileLink'
import './robotSetup.css'

const PvpPreview = lazy(async () => {
  const { PvpPreview } = await import('./PvpPreview')

  return { default: PvpPreview }
})

type SetupProps = {
  synced: boolean
  profile?: RobotProfile
  onBack: () => void
  onSelect: (profile: RobotProfile, saved: boolean) => void
}

export const RobotSetup = ({ profile, synced, onBack, onSelect }: SetupProps) => {
  const [linking, setLinking] = useState(false)
  const [initial] = useState(pvpLoadout.read)
  const [loadout, setLoadout] = useState(initial)
  const [name, setName] = useState(() => profile?.name ?? robotStorage.previousName() ?? '')
  const [failed, setFailed] = useState(false)
  const valid = robotStorage.parseName(name)
  const selection: RobotProfile | undefined = valid ? { model: PLAYER_MODEL, name: valid } : undefined

  return <header className="pause-menu robot-setup">
    <div className="robot-layout">
      <section>
        <Suspense fallback={<small>Загрузка модели…</small>}>
          <PvpPreview loadout={loadout} onSelect={active => setLoadout({ ...loadout, active })} />
        </Suspense>
        <small>Перетащи, чтобы повернуть робота</small>
      </section>
      {linking ? <ProfileLink hasProfile={Boolean(profile)} synced={synced} onBack={() => setLinking(false)}
        onLinked={linked => onSelect(linked, true)} /> : <form onSubmit={event => {
        event.preventDefault()
        if (selection) {
          if ((initial.active === loadout.active || pvpLoadout.save(loadout)) && robotStorage.save(selection)) {
            onSelect(selection, true)
          } else {
            setFailed(true)
          }
        }
      }}>
        <strong>VIBE ROBOTS　/　ПРОФИЛЬ</strong>
        <small>{synced ? 'Гостевой профиль синхронизирован' : 'Гостевой профиль · сохранение в браузере'}</small>
        <span>Модель PvP сохраняется на этом устройстве</span>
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
