import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { ArenaViewer } from './ArenaViewer'
import { CanyonViewer } from './CanyonViewer'
import { canEquipModule } from './canEquipModule'
import { clipModes } from './createClipMotion'
import { argusModes, hammerModes, modes } from './createPreviewMotion'
import { createPreviewStage } from './createPreviewStage'
import { previewModels } from './previewModels'
import { previewModules, previewSlots } from './previewModules'
import './viewer.css'

const DEMO_MODULES = ['Vulcan', 'Dome', 'Hornet']

const ModelViewer = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof createPreviewStage> | null>(null)
  const [status, setStatus] = useState('Загрузка…')
  const [paused, setPaused] = useState(false)
  const [index, setIndex] = useState(0)
  const [equipment, setEquipment] = useState(DEMO_MODULES)
  const [working, setWorking] = useState(true)
  const routine = previewModels[index]?.routine
  const base = routine === 'argus' ? argusModes : routine === 'hammer' ? hammerModes : routine ? clipModes[routine] : modes
  const actions = previewModels[index]?.wreck ? [...base, 'Уничтожение'] as const : base
  const resume = () => {
    if (stage.current) {
      stage.current.playback.paused = false
      setPaused(false)
    }
  }

  useEffect(() => {
    if (canvas.current) {
      try {
        const viewer = createPreviewStage({ canvas: canvas.current, onStatus: setStatus })

        viewer.selectModules(DEMO_MODULES)
        stage.current = viewer
        return () => {
          viewer.dispose()
          stage.current = null
        }
      } catch {
        setStatus('Не удалось запустить 3D-сцену. Проверьте поддержку WebGL 2.')
      }
    }
  }, [])

  useEffect(() => {
    const model = previewModels[index]

    if (model) {
      void stage.current?.load(model)
    }
  }, [index])

  return <main>
    <header>
      <strong>ASHFALL <small>/ МОДЕЛИ</small></strong>
      <a href="/models.html?scene=pvp">Арены PvP</a>
      <a href="/models.html?scene=canyon">Каньон</a>
      <select aria-label="Модель" value={index} onChange={({ target }) => {
        if (stage.current && (previewModels[target.selectedIndex]?.routine !== routine ||
          Boolean(previewModels[target.selectedIndex]?.wreck) !== Boolean(previewModels[index]?.wreck))) {
          stage.current.playback.mode = 'Авто'
        }
        setIndex(target.selectedIndex)
        resume()
      }}>
        {previewModels.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
      </select>
      {previewModels[index]?.rack && <div className="module-tools">
        {previewSlots.map(([slot, label], i) => <select key={slot} aria-label={label} value={equipment[i]}
          onChange={({ target }) => {
            const { value } = target

            if (canEquipModule(equipment, i, value)) {
              const next = [...equipment]

              next[i] = value
              setEquipment(next)
              stage.current?.selectModules(next)
              resume()
            }
          }}>
          <option value="">{label} · пусто</option>
          {previewModules.map(([id, name]) => {
            const allowed = canEquipModule(equipment, i, id)

            return <option key={id} value={id} disabled={!allowed}>
              {label} · {name}{allowed ? '' : ' (уже установлен)'}
            </option>
          })}
        </select>)}
        <button onClick={() => {
          const viewer = stage.current

          if (viewer) {
            viewer.playback.working = !working
            setWorking(!working)
            resume()
          }
        }}>{working ? 'Навесы · работа' : 'Навесы · ожидание'}</button>
      </div>}
    </header>
    <section>
      <canvas ref={canvas} aria-label="Трёхмерный просмотр робота" />
      <output>{paused ? 'Пауза · ' : ''}{status}</output>
    </section>
    <footer>
      <select key={routine ?? actions.length} aria-label="Действие" onChange={({ target }) => {
        const mode = actions[target.selectedIndex]

        if (stage.current && mode) {
          stage.current.playback.mode = mode
          resume()
        }
      }}>
        {actions.map(mode => <option key={mode}>{mode}</option>)}
      </select>
      <button onClick={() => {
        if (stage.current) {
          stage.current.playback.paused = !paused
          setPaused(!paused)
        }
      }}>{paused ? 'Продолжить' : 'Пауза'}</button>
      <select aria-label="Скорость" defaultValue="1" onChange={({ target }) => {
        if (stage.current) {
          stage.current.playback.speed = Number(target.value)
        }
      }}>
        {[.25, .5, 1, 1.5, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
      </select>
      <button onClick={() => stage.current?.resetCamera()}>Сбросить камеру</button>
      <small>Тяните для поворота · Колесо или щипок для масштаба</small>
    </footer>
  </main>
}

const container = document.getElementById('app')

if (container) {
  const root = createRoot(container)
  const scene = new URLSearchParams(location.search).get('scene')

  if (scene === 'pvp') {
    document.title = 'Арены PvP'
    root.render(<ArenaViewer />)
  } else if (scene === 'canyon') {
    document.title = 'Красный каньон · Ashfall'
    root.render(<CanyonViewer />)
  } else {
    root.render(<ModelViewer />)
  }

  import.meta.hot?.dispose(() => root.unmount())
}
