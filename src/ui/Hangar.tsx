import { useState } from 'react'
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { argusStats } from '../career/argusStats'
import { career, type Profile } from '../career/career'
import { ENERGY, MODULE_IDS, MODULES, type ModuleId } from '../career/modules'
import { moduleEnergy } from '../career/moduleEnergy'
import { XP_PER_LEVEL } from '../career/duelMission'
import { type Talent, TALENTS } from '../career/loadout'
import { AIM_METERS, PRIMARY_WEAPONS } from '../robots/argus/weapons/primaryWeapons'
import { RELOAD_SECONDS } from '../robots/argus/weapons/createArgusAmmo'
import { HangarPreview } from './HangarPreview'
import './hangar.css'

export type HangarMode = 'talents' | 'upgrade'

type HangarProps = {
  mode: HangarMode
  asset: GLTF
  profile: Profile
  onClose: () => void
}

export const Hangar = ({ mode, asset, profile: { xp, badges, argus: { loadout, duelCleared, blitzCleared }, invalidLoadout }, onClose }: HangarProps) => {
  const upgrade = mode === 'upgrade'
  const { weapon } = loadout
  const [modules, setModules] = useState<readonly ModuleId[]>(loadout.modules ?? [])
  const [focus, setFocus] = useState<ModuleId>()
  const balance = ENERGY - moduleEnergy(modules)
  const [talents, setTalents] = useState(loadout.talents)
  const [failed, setFailed] = useState(false)
  const { name, damage, magazine, interval, automatic } = PRIMARY_WEAPONS[weapon]
  const { maxHp, dashSeconds, moduleCooldownFactor } = argusStats({ weapon, talents })
  const available = Math.floor(xp / XP_PER_LEVEL) - talents.length
  const toggle = (id: Talent) => {
    setTalents(talents.includes(id) ? talents.filter(item => item !== id) : [...talents, id])
  }
  const toggleModule = (id: ModuleId) => {
    setFocus(id)
    setModules(modules.includes(id) ? modules.filter(item => item !== id) : [...modules, id])
  }
  const apply = () => {
    if (career.equip({ weapon, talents, modules })) {
      onClose()
    } else {
      setFailed(true)
    }
  }

  return <header className="pause-menu hangar">
    <div className="hangar-layout">
      <section className="hangar-view">
        <strong>NVIDRA　/　ARGUS</strong>
        <h2>{upgrade ? 'Апгрейд' : 'Таланты'}</h2>
        <HangarPreview badges={badges} asset={asset} modules={modules} focus={focus} />
        <p>Перетащи, чтобы повернуть</p>
        {upgrade && <div   role="group" aria-label="Камера ангара">
            <button aria-pressed={focus === undefined} onClick={() => setFocus(undefined)}>Общий вид</button>
            <button aria-pressed={focus === 'Dome'} onClick={() => setFocus('Dome')}>Лево</button>
            <button aria-pressed={focus === 'Capacitor'} onClick={() => setFocus('Capacitor')}>Центр</button>
            <button aria-pressed={focus === 'Satellite'} onClick={() => setFocus('Satellite')}>Право</button>
        </div>}
        <b>{maxHp} HP　·　Откат рывка {dashSeconds.toLocaleString('ru')} с</b>
      </section>
      <section className="hangar-kit">
        {upgrade ? <>
          <h3>Основное оружие · {name}</h3>
          <p>{damage} урона · {magazine} в магазине · до {AIM_METERS} м<br />
            {automatic ? 'Удерживай для очереди' : 'Один импульс за нажатие'} · интервал {interval.toLocaleString('ru')} с<br />
            Перезарядка {RELOAD_SECONDS} с · Второе действие — ракеты</p>
          <h3>Навесы　·　Энергия {ENERGY - balance} / {ENERGY}</h3>
          {duelCleared === false && <small>Победи в дуэли, чтобы открыть плечевые навесы.</small>}
          {MODULE_IDS.map(id => {
            const item = MODULES[id]
            const installed = modules.includes(id)
  
            return <button key={id} className="module-choice" aria-pressed={installed}
              disabled={id === 'Capacitor' ? !blitzCleared : !duelCleared} onClick={() => toggleModule(id)}>
              <b>{item.name} · {item.cost} энергии</b>　{installed ? 'Снять' : 'Установить'}
              <small>{item.slot} · {item.mount === 'Mount_L'
                ? 'E · Щит ' + item.barrier + ' на ' + item.duration + ' с · Откат ' + (item.cooldown * moduleCooldownFactor).toLocaleString('ru') + ' с'
                : item.mount === 'Mount_Core' ? 'Ускорение дольше на ' + item.extraSeconds + ' с'
                : 'Авто · +' + item.damage + ' при попадании из пулемёта раз в ' + item.cooldown + ' с'}</small>
            </button>
          })}
          {balance < 0 && <small role="alert">Не хватает {Math.abs(balance)} энергии. Сними один навес.</small>}
          {!blitzCleared && <small>«Конденсатор» откроется за победу в миссии «Захват завода».</small>}
        </> : <>
          <h3>Свободно очков　·　{available}</h3>
          <p>Каждые {XP_PER_LEVEL} XP в сюжете дают одно очко. Сейчас {xp} XP.</p>
          {TALENTS.map(({ id, name, effect }) => <button key={id} className="talent"
            aria-pressed={talents.includes(id)} disabled={available === 0 && talents.includes(id) === false}
            onClick={() => toggle(id)}><b>{name}</b> {effect}</button>)}
          <button disabled={talents.length === 0} onClick={() => setTalents([])}>Сбросить бесплатно</button>
        </>}
        {invalidLoadout && <small role="alert">Комплект повреждён. Предложена базовая сборка. Опыт сохранён.</small>}
        {failed && <small role="alert">Не удалось сохранить комплект. Проверь хранилище браузера.</small>}
        <div className="hangar-actions">
          <button onClick={onClose}>Отмена</button>
          <button className="resume" disabled={balance < 0} onClick={apply}>Применить</button>
        </div>
      </section>
    </div>
  </header>
}
