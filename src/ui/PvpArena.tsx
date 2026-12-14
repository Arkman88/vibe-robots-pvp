import { useLayoutEffect, useRef, useState } from 'react'

import { type Connection } from '../network/rooms'
import { HULL_WEAPONS } from '../combat/pvp/hullWeapons'
import { MAX_CHARGES } from '../combat/pvp/createHullAbility'
import { createHullTrial } from '../combat/pvp/createHullTrial'
import { HULLS } from '../combat/pvp/balance'
import { createTouchInput } from '../player/createTouchInput'
import { TouchControls } from './TouchControls'
import { PvpTouchAmmo } from './PvpTouchAmmo'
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

const SECONDARY_ICONS = {
  argus: undefined,
  spectre: 'M3 6h12l2-2m-2 2 2 2M6 12h13l2-2m-2 2 2 2M3 18h12l2-2m-2 2 2 2',
  titan: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 1v3m0 16v3M1 12h3m16 0h3'
}

type Props = SoundProps & { network?: Connection, testing?: boolean, robotName: string, arena: Arena, loadout: PvpLoadout, onClose: () => void }

export const PvpArena = ({ network, testing = false, settings, onSettings, robotName, arena, loadout, onClose }: Props) => {
  const { active } = loadout
  const { damage, rate, ability, name, secondary } = HULL_WEAPONS[active]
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

  const team = network?.room?.members.find(member => member.id === network.id)?.team
  const ended = network === undefined && hud !== undefined && (hud.hp === 0 || hud.remaining === 0)
  const weapons = hud && testing === false && ended === false && mode !== 'menu' &&
    <PvpWeapons primaryName={name} hud={hud} select={slot => controls.current?.select(slot)} />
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
      const seat = network?.room?.members.find(member => member.id === network.id)?.seat ?? 0
      const landing = arena.starts[seat % arena.starts.length]
      const trial = testing ? createHullTrial(loadout.active) : undefined
      const input = createPvpInput(canvas.current, sensitivity, setMode, trial ? 1 / trial.weapon.rate : undefined, touch, touchSensitivity)
      const styles = network ? [loadout.active, ...Array.from({ length: 10 }, (_, seat) =>
        network.room?.members.find(member => member.seat === seat)?.style ?? 'argus')] as const :
        [loadout.active, 'spectre', 'titan', 'argus', 'spectre'] as const
      const mixer = createTrainingAudio(preferences.current, styles, trial?.weapon.rate)
      let dispose: (() => void) | undefined

      audio.current = mixer
      controls.current = input
      try {
        dispose = createArenaStage(canvas.current, arena, landing, failed, { network, trial, audio: mixer, root: root.current, input, styles, report: setHud })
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
  }, [network, arena, loadout, sensitivity, attempt, testing, touch, touchSensitivity])

  return <section className={'pvp-hangar pvp-arena' + (touch ? ' touch-mode' : '')}>
    <canvas ref={canvas} aria-label={arena.name} />
    <div className="pvp-bar">
      {mode === 'finished' ? <button onClick={onClose}>← {back}</button> :
        <button onClick={() => controls.current?.open()}>{touch ? 'Меню' : 'Меню · Esc'}</button>}
      {mode === 'limited' && <button onClick={() => controls.current?.resume()}>Захватить мышь</button>}
    </div>
    <div ref={root} className="combat-hud" hidden={!hud || ended || mode === 'menu'} />
    {hud && <>
      <DuelHud health={{ player: hud.hp, enemies: hud.enemies }} maxHp={hud.maxHp}
        damageEvent={hud.damageEvent} robotName={robotName} hull={loadout.active.toUpperCase()}>
        <div className="pvp-ability">
          <div className="pvp-ability-title">
            {touch === undefined && <kbd>Shift</kbd>}
            <span>{ability}</span>
            <strong>{hud.energy !== undefined ? hud.energy + '%' : hud.charges + '/' + MAX_CHARGES}</strong>
          </div>
          {hud.energy !== undefined ?
            <progress aria-label="Энергия скольжения" max={100} value={hud.energy} /> :
            <div className="pvp-charges" aria-hidden="true">
              {Array.from({ length: MAX_CHARGES }, (_, index) =>
                <i key={index} className={index < (hud.charges ?? 0) ? 'ready' : undefined} />)}
            </div>}
          {hud.energy === 0 && <small>{touch ? 'Отпусти кнопку' : 'Отпусти Shift'}</small>}
          {hud.charges !== undefined && hud.chargeSeconds ? <small>
            {hud.guardSeconds ? 'Защита ' + hud.guardSeconds.toFixed(1) + ' с · ' : ''}
            +1 через {hud.chargeSeconds.toFixed(1)} с
          </small> : null}
        </div>
        {touch && weapons}
      </DuelHud>
      {touch === undefined && <ArgusHud primaryName={name} secondaryName={secondary.name} secondaryIcon={SECONDARY_ICONS[active]}
        secondaryDelay={secondary.cooldown} ammo={hud.ammo} primary={testing} />}
    </>}
    {hud && <div className="pvp-loot" aria-live="polite">
      {network && hud.hp === 0 && <strong>Робот уничтожен · Ожидание итогов</strong>}
      {network && hud.summary && <div data-team={team}>{hud.summary}</div>}
      {testing && <div className="trial-info">
        <strong>{active.toUpperCase()} · {HULLS[active].walkMps} м/с</strong>
        <div>{damage} урона × {rate} выстр./с</div>
        {active === 'titan' && <small>−50% урона и скорости на 3 с</small>}
        <div>{hud.summary}</div>
      </div>}
      {active === 'argus' && touch === undefined && <small>Пробел · Прыжок　</small>}
      {touch === undefined && <small>ЛКМ · {name}　ПКМ · {secondary.name}</small>}
      {hud.missingVisual && <small>Навес работает без модели</small>}
    </div>}
    {hud && mode === 'touch' && touch && <TouchControls input={touch} fireLabel={name} secondaryName={secondary.name} secondaryIcon={SECONDARY_ICONS[active]}
      fireMeter={<PvpTouchAmmo hud={hud} />}
      secondaryMeter={<PvpTouchAmmo hud={hud} secondaryDelay={secondary.cooldown} />}
      jump={active === 'argus'}
      dash={active === 'titan' ? 'Броня' : ability}
      onAction={(action, pressed) => controls.current?.touchAction(action, pressed)} />}
    {touch === undefined && weapons}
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
