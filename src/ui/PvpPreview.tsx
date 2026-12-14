import { useEffect, useRef, useState } from 'react'

import { createPreviewStage } from '../modelViewer/createPreviewStage'
import { previewModels } from '../modelViewer/previewModels'
import { type RackStyle } from '../modelViewer/previewModules'
import { type PvpLoadout } from '../storage/pvpLoadout'
import './pvpPreview.css'

const ROBOTS = previewModels.flatMap(model => {
  const { rack, name } = model

  return rack ? [{ rack, name: name.replace(' · PvP', ''), model: { ...model, wreck: undefined } }] : []
})

type PreviewProps = {
  loadout: PvpLoadout
  onSelect?: (rack: RackStyle) => void
}

export const PvpPreview = ({ loadout, onSelect }: PreviewProps) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof createPreviewStage> | null>(null)
  const [testing, setTesting] = useState(false)
  const [status, setStatus] = useState('Загрузка…')
  const { active } = loadout
  const equipment = loadout[active]
  const robot = ROBOTS.find(item => item.rack === active)

  useEffect(() => {
    if (canvas.current) {
      try {
        const viewer = createPreviewStage({ canvas: canvas.current, onStatus: setStatus })

        viewer.playback.mode = 'Ожидание'
        stage.current = viewer
        return () => {
          stage.current = null
          viewer.dispose()
        }
      } catch {
        setStatus('Не удалось запустить 3D-просмотр')
      }
    }
  }, [])

  useEffect(() => {
    if (robot) {
      void stage.current?.load(robot.model)
    }
  }, [robot])

  useEffect(() => {
    stage.current?.selectModules(equipment)
  }, [equipment])

  useEffect(() => {
    if (stage.current) {
      stage.current.playback.working = testing
    }
  }, [testing])

  return <>
    <div className="pvp-model">
      <canvas ref={canvas} aria-label={robot?.name} />
      <output>{status === 'Ожидание' ? robot?.name : status}</output>
    </div>
    {onSelect ? <div className="profile-robots" role="group" aria-label="Модель для арены PvP">
      {ROBOTS.map(({ rack, name }) => <button key={rack} aria-pressed={active === rack}
        onClick={() => onSelect(rack)}>{name}</button>)}
    </div> : <div className="pvp-tools">
      <button onClick={() => stage.current?.resetCamera()}>Сбросить камеру</button>
      <button aria-pressed={testing} onClick={() => setTesting(!testing)}>
        {testing ? 'Остановить тест' : 'Испытать навесы'}
      </button>
    </div>}
  </>
}
