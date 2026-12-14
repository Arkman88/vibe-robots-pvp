import { type Settings } from '../storage/createGameStorage'

export type SoundProps = {
  settings: Settings
  onSettings: (settings: Settings) => void
}

export const SoundSettings = ({ settings, onSettings }: SoundProps) => {
  const { sound, effectsVolume } = settings

  return <>
    <button aria-pressed={sound} onClick={() => onSettings({ ...settings, sound: !sound })}>
      Звук · {sound ? 'Вкл' : 'Выкл'}
    </button>
    <label className="setting-slider">
      Звуковые эффекты · {Math.round(effectsVolume * 100)}%
      <input type="range" min={0} max={1} step={.01} value={effectsVolume}
        onChange={({ currentTarget }) => onSettings({ ...settings, effectsVolume: currentTarget.valueAsNumber })} />
    </label>
  </>
}
