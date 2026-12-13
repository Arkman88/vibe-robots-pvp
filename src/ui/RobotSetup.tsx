import { useState } from 'react'
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { NAME_LIMIT, robotStorage, type RobotProfile } from '../storage/robotProfile'
import { HangarPreview } from './HangarPreview'
import './robotSetup.css'

type SetupProps = {
  asset: GLTF
  profile?: RobotProfile
  onBack: () => void
  onSelect: (profile: RobotProfile) => void
}

export const RobotSetup = ({ asset, profile, onBack, onSelect }: SetupProps) => {
  const [name, setName] = useState(() => profile?.name ?? robotStorage.previousName() ?? '')
  const [failed, setFailed] = useState(false)
  const valid = robotStorage.parseName(name)
  const selection: RobotProfile | undefined = valid ? { model: 'Argus', name: valid } : undefined

  return <header className="pause-menu robot-setup">
    <div className="robot-layout">
      <section>
        <HangarPreview asset={asset} front />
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
        <strong>VIBE ROBOTS　/　ТВОЙ РОБОТ</strong>
        <h2>NVIDRA Argus</h2>
        <label>Имя робота
          <input value={name} maxLength={NAME_LIMIT} autoComplete="off" placeholder="Введи имя"
            onChange={event => setName(event.currentTarget.value)} />
        </label>
        {name && !valid && <small role="alert">Добавь букву или цифру и убери скрытые символы.</small>}
        <button className="resume" disabled={!selection}>{profile ? 'Сохранить имя' : 'Выбрать Argus'}</button>
        <button type="button" onClick={onBack}>{profile ? 'Отмена' : 'На сайт'}</button>
        {failed && <div role="alert">Не удалось сохранить имя.
          <button type="button" onClick={() => selection && onSelect(selection)} disabled={!selection}>Играть без сохранения имени</button>
        </div>}
      </form>
    </div>
  </header>
}
