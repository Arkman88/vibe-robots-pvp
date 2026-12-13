import { useState } from 'react'

import { profileRequest } from '../storage/profileRequest'
import { parseProfile, robotStorage, type RobotProfile } from '../storage/robotProfile'

type LinkProps = {
  hasProfile: boolean
  synced: boolean
  onBack: () => void
  onLinked: (profile: RobotProfile) => void
}

export const ProfileLink = ({ hasProfile, synced, onBack, onLinked }: LinkProps) => {
  const [issued, setIssued] = useState('')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const code = input.replace(/[\s-]/g, '').toUpperCase()
  const link = async (value: string | null) => {
    const operation = async () => {
      const response = await fetch('/api/profile/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
        signal: AbortSignal.timeout(8000)
      })

      if (response.ok) {
        const data: unknown = await response.json()
        const profile = parseProfile(data)

        if (value && profile) {
          robotStorage.save(profile, false)
          return profile
        }
        if (data && typeof data === 'object' && 'code' in data && typeof data.code === 'string') {
          return data.code
        }
      }
    }
    const request = profileRequest(operation)

    setBusy(true)
    setError('')
    const result = await request

    setBusy(false)
    if (typeof result === 'string') {
      setIssued(result)
    } else if (result) {
      onLinked(result)
    } else {
      setError(value ? 'Не удалось войти. Проверь соединение и запроси новый код.' : 'Не удалось создать код. Проверь соединение.')
    }
  }

  return <form onSubmit={event => {
    event.preventDefault()
    if (hasProfile === false || window.confirm('Заменить текущий профиль? Если он не привязан к другому устройству, доступ к нему можно потерять.')) {
      void link(code)
    }
  }}>
    <strong>СВЯЗАТЬ УСТРОЙСТВА</strong>
    {synced ? <>
      <small>Для входа на другом устройстве создай код и введи его там в разделе «Связать устройства».</small>
      <button type="button" disabled={busy} onClick={() => void link(null)}>
        {issued ? 'Заменить код' : 'Создать код'}
      </button>
      {issued && <>
        <output>{issued.match(/.{4}/g)?.join('-')}</output>
        <small>Действует 10 минут один раз. Не передавай код другим людям.</small>
      </>}
    </> : <small>Чтобы создать код, сначала сохрани профиль и дождись синхронизации.</small>}
    <label>Код с другого устройства
      <input value={input} disabled={busy} autoComplete="off" spellCheck={false}
        maxLength={32} onChange={({ currentTarget }) => setInput(currentTarget.value)} />
    </label>
    <small>Ник будет общим. Прогресс кампании останется на устройстве.</small>
    <button className="resume" disabled={busy || !/^[0-9A-F]{20}$/.test(code)}>Войти по коду</button>
    {error && <small role="alert">{error}</small>}
    <button type="button" disabled={busy} onClick={onBack}>Назад</button>
  </form>
}
