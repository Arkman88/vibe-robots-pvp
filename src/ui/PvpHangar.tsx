import { useState } from 'react'

import { canEquipModule } from '../modelViewer/canEquipModule'
import { PvpPreview } from './PvpPreview'
import { previewModules, previewSlots } from '../modelViewer/previewModules'
import { pvpLoadout, type PvpLoadout } from '../storage/pvpLoadout'
import { pvpModuleCatalog } from './pvpModuleCatalog'
import './pvpHangar.css'

const ALL_MODULES = pvpModuleCatalog.flatMap(({ items }) => items)

type Props = { onClose: () => void }

export const PvpHangar = ({ onClose }: Props) => {
  const [loadout, setLoadout] = useState(pvpLoadout.read)
  const [filter, setFilter] = useState('')
  const [slot, setSlot] = useState(0)
  const [failed, setFailed] = useState(false)
  const { active } = loadout
  const equipment = loadout[active]
  const selected = equipment[slot]
  const [preview, setPreview] = useState(selected)
  const items = pvpModuleCatalog.find(({ category }) => category === filter)?.items ?? ALL_MODULES
  const current = items.find(({ id }) => id === preview) ?? items[0]
  const occupied = current ? equipment.indexOf(current.id) : -1
  const save = (next: PvpLoadout) => {
    setLoadout(next)
    setFailed(pvpLoadout.save(next) === false)
  }
  const equip = (id: string) => {
    if (id !== selected && canEquipModule(equipment, slot, id)) {
      const next = [...equipment]

      next[slot] = id
      save({ ...loadout, [active]: next })
    }
  }

  return <section className="pvp-hangar" aria-label="Арена PvP">
    <div className="pvp-bar">
      <button onClick={onClose}>← В меню</button>
      <h2>АРЕНА <em>PvP</em></h2>
      {failed ? <button role="alert" onClick={() => save(loadout)}>Не сохранено · Повторить</button> :
        <small>Автосохранение на устройстве</small>}
    </div>
    <div className="pvp-bay">
      <PvpPreview loadout={loadout} />
    </div>
    <div className="pvp-panel">
      <div className="pvp-title pvp-heading">Крепления <span>{equipment.filter(Boolean).length} / {previewSlots.length}</span></div>
      <div className="pvp-slots" role="group" aria-label="Крепления">
        {previewSlots.map(([key, label], index) => <button key={key} aria-pressed={index === slot}
          onClick={() => {
            const id = equipment[index]

            setSlot(index)
            if (id) {
              setPreview(id)
              if (items.some(item => item.id === id) === false) {
                setFilter('')
              }
            }
          }}>
          <small>{label}</small>
          {previewModules.find(([id]) => id === equipment[index])?.[1] ?? 'Пусто'}
        </button>)}
      </div>
      <div className="pvp-title">
        <select aria-label="Категория навесов" value={filter} onChange={({ target }) => setFilter(target.value)}>
          <option value="">Все навесы · {previewModules.length}</option>
          {pvpModuleCatalog.map(({ category, items }) =>
            <option key={category} value={category}>{category} · {items.length}</option>
          )}
        </select>
        <button disabled={!selected} onClick={() => equip('')}>Снять</button>
      </div>
      <div className="pvp-catalog">
        <div className="pvp-list" role="group" aria-label="Навесы" key={filter}>
          {items.map(({ id, name, category }) => <button key={id} data-category={category}
            aria-label={name + ' · ' + category} title={category} aria-pressed={current?.id === id}
            onClick={() => setPreview(id)}>{name}</button>)}
        </div>
        {current && <div className="pvp-detail">
          <div className="pvp-description" key={current.id} aria-live="polite">
            <img src={'/assets/pvp-modules/previews/' + current.id + '.webp'} alt="" width="480" height="256" />
            <h3>{current.name}</h3>
            <small>{current.kind} · {current.category}</small>
            <p>{current.effect}</p>
          </div>
          <button disabled={occupied >= 0} onClick={() => equip(current.id)}>
            {occupied >= 0 ? 'Установлено · ' + previewSlots[occupied]?.[1] : 'Установить'}
          </button>
        </div>}
      </div>
      <small className="pvp-note">Боевые эффекты в разработке. Здесь можно проверить анимации.</small>
    </div>
  </section>
}
