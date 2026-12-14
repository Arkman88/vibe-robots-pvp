import { useLayoutEffect, useRef, useState } from 'react'

import { createHullTrial, TRIAL_WEAPONS } from '../combat/pvp/createHullTrial'
import { HULLS } from '../combat/pvp/balance'
import { createTouchInput } from '../player/createTouchInput'
import { TouchControls } from './TouchControls'
import { PvpWeapons } from './PvpWeapons'
import { type Arena } from '../maps/pvp/arenas'
import { createArenaStage } from '../modelViewer/createArenaStage'
import { createPvpInput, type PvpInputMode } from '../modelViewer/createPvpInput'
import { type TrainingHud } from '../modelViewer/createTrainingFire'
import { createTrainingAudio } from '../modelViewer/createTrainingAudio'
import { SoundSettings, type SoundProps } from './SoundSettings'
import { DuelHud } from './DuelHud'
import { ArgusHud } from './ArgusHud'
import { type PvpLoadout } from '../storage/pvpLoadout'

type Props = SoundProps & { testing?: boolean, robotName: string, arena: Arena, loadout: PvpLoadout, onClose: () => void }

export const PvpArena = ({ testing = false, settings, onSettings, robotName, arena, loadout, onClose }: Props) => {
  const { active } = loadout
  const { damage, rate, ability } = TRIAL_WEAPONS[active]
  const back = testing ? 'К выбору корпуса' : 'В ангар'
  const { sensitivity, touchSensitivity } = settings
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches ? createTouchInput() : undefined)
  const preferences = useRef(settings)
  const audio = useRef<ReturnType<typeof createTrainingAudio> | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const controls = useRef<ReturnType<typeof createPvpInput> | null>(null)
  const [mode, setMode] = useState<PvpInputMode>('free')
  const [attempt, setAttempt] = useState(0)
  const [hud, setHud] = useState<TrainingHud>()
  const [status, setStatus] = useState('Загрузка арены…')

  const ended = hud && (hud.hp === 0 || hud.remaining === 0)
  const restart = () => {
    setMode('free')
    setHud(undefined)
    setStatus('Загрузка арены…')
    setAttempt(value => value + 1)
  }

  useLayoutEffect(() => {
    preferences.current = settings
    audio.current?.configure(settings)
  }, [settings])

  useLayoutEffect(() => {
    const failed = () => {
      controls.current?.finish()
      setStatus('Ошибка загрузки арены')
    }
    if (canvas.current && root.current) {
      const trial = testing ? createHullTrial(loadout.active) : undefined
      const input = createPvpInput(canvas.current, sensitivity, setMode, trial ? 1 / trial.weapon.rate : undefined, touch, touchSensitivity)
      const styles = [loadout.active, 'spectre', 'titan', 'argus', 'spectre'] as const
      const mixer = createTrainingAudio(preferences.current, styles, trial?.weapon.rate)
      let dispose: (() => void) | undefined

      audio.current = mixer
      controls.current = input
      try {
        dispose = createArenaStage(canvas.current, arena, arena.starts[0], failed, { trial, audio: mixer, root: root.current, input, styles, report: setHud })
        input.resume()
      } catch {
        failed()
      }
      return () => {
        audio.current = null
        mixer.dispose()
        controls.current = null
        input.dispose()
        dispose?.()
      }
    }
  }, [arena, loadout, sensitivity, attempt, testing, touch, touchSensitivity])

  return <section className={'pvp-hangar pvp-arena' + (touch ? ' touch-mode' : '')}>
    <canvas ref={canvas} aria-label={arena.name} />
    <div className="pvp-bar">
      {mode === 'finished' ? <button onClick={onClose}>← {back}</button> :
        <button onClick={() => controls.current?.open()}>{touch ? 'Меню' : 'Меню · Esc'}</button>}
      {mode === 'limited' && <button onClick={() => controls.current?.resume()}>Захватить мышь</button>}
    </div>
    <div ref={root} className="combat-hud" data-hull={loadout.active} hidden={!hud || ended || mode === 'menu'} />
    {hud && <>
      <DuelHud health={{ player: hud.hp, enemies: hud.enemies }} maxHp={hud.maxHp}
        damageEvent={hud.damageEvent} robotName={robotName} hull={loadout.active.toUpperCase()} />
      <ArgusHud ammo={hud.ammo} primary={testing} />
    </>}
    {hud && <div className="pvp-loot" aria-live="polite">
      {testing && <div className="trial-info">
        <strong>{active.toUpperCase()} · {HULLS[active].walkMps} м/с</strong>
        <div>{damage} урона × {rate} выстр./с</div>
        <div>{touch ? '' : 'Shift · '}{ability} {hud.ability}</div>
        {active === 'titan' && <small>−50% урона и скорости на 3 с</small>}
        {active === 'spectre' && <small>6 м по направлению движения</small>}
        <div>{hud.summary}</div>
      </div>}
      {testing === false && hud.ability && <div>{touch ? '' : 'Shift · '}Броня {hud.ability}</div>}
      {touch === undefined && <small>ЛКМ · Основной огонь　ПКМ · Ракеты</small>}
      {hud.missingVisual && <small>Навес работает без модели</small>}
    </div>}
    {hud && mode === 'touch' && touch && <TouchControls input={touch} fireLabel="Основной огонь" jump={active === 'argus'}
      dash={active === 'titan' ? 'Броня' : active === 'argus' || testing ? ability : ''}
      onAction={(action, pressed) => controls.current?.touchAction(action, pressed)} />}
    {hud && testing === false && ended === false && mode !== 'menu' &&
      <PvpWeapons hud={hud} select={slot => controls.current?.select(slot)} />}
    {mode === 'menu' && <div className="pvp-menu" role="dialog" aria-modal="true" aria-label="Меню боя">
      <strong>Бой продолжается</strong>
      <small>Противники могут нанести урон</small>
      <button autoFocus onClick={() => controls.current?.resume()}>Продолжить</button>
      <SoundSettings settings={settings} onSettings={onSettings} />
      <button onClick={onClose}>{testing ? back : 'Выйти в ангар'}</button>
    </div>}
    {ended ? <div className="pvp-result">
      <strong>{hud.hp === 0 ? 'Робот уничтожен' : 'Победа'}</strong>
      <button onClick={restart}>Ещё бой</button>
    </div> : (!hud || mode === 'free' || mode === 'limited') && <output>
      {mode === 'free' ? 'Нажми на поле боя для захвата мыши' :
        mode === 'limited' ? 'Захват недоступен · Двигай мышью в окне · Esc — меню' : status}
    </output>}
  </section>
}
