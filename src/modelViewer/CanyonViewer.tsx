import { useEffect, useRef, useState } from 'react'
import { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import '../combat/patrol/tags.css'
import { hammerPhase } from '../combat/patrol/hammerPhase'
import { ROLES } from '../combat/patrol/canyonSquads'
import { createTouchInput } from '../player/createTouchInput'
import { createCanyonWalker } from './createCanyonWalker'
import { createCanyonSky } from '../maps/canyon/createCanyonSky'
import { createCanyonStream } from '../maps/canyon/createCanyonStream'
import { canyonHeight } from '../maps/canyon/canyonHeight'
import { APPROACH } from '../maps/canyon/canyonLayout'

type BattleHud = { message: string, hp: number, boss?: number, over: boolean }

const END = 264
const combat = new URLSearchParams(location.search).get('mode') !== 'walk'

export const CanyonViewer = () => {
  const labels = useRef<HTMLDivElement>(null)
  const [hud, setHud] = useState<BattleHud>({ message: 'Загрузка отрядов…', hp: 1000, over: false })
  const canvas = useRef<HTMLCanvasElement>(null)
  const progress = useRef<HTMLInputElement>(null)
  const walker = useRef<Awaited<ReturnType<typeof createCanyonWalker>> | undefined>(undefined)
  const [touch] = useState(createTouchInput)
  const walking = useRef(true)
  const [onFoot, setOnFoot] = useState(true)
  const [failed, setFailed] = useState(false)
  const playing = useRef(false)
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState('Подготовка карты…')
  const phase = hud.boss === undefined ? undefined : hammerPhase(hud.boss)
  const play = (enabled: boolean) => {
    playing.current = enabled
    setRunning(enabled)
  }
  const walk = (enabled: boolean) => {
    walking.current = enabled
    setOnFoot(enabled)
    play(false)
    if (enabled) {
      walker.current?.start(progress.current?.valueAsNumber ?? 0)
    } else {
      walker.current?.stop()
    }
  }
  const seek = (z: number) => {
    play(false)
    if (progress.current) {
      progress.current.valueAsNumber = z
      if (walking.current) {
        walker.current?.start(z)
      }
    }
  }

  useEffect(() => {
    const surface = canvas.current
    const slider = progress.current

    const overlay = labels.current

    if (surface && slider && overlay) {
      const scene = new Scene()
      const camera = new PerspectiveCamera(58, 1, .1, 100)
      const sun = new DirectionalLight(0xffcf94, 3)
      const sky = createCanyonSky(scene)
      const terrain = new Group()
      const stream = createCanyonStream(terrain)
      const orbit = camera.clone()
      const controls = new OrbitControls(orbit, surface)
      const shoulder = new Vector3()
      const aim = ({ movementX, movementY }: MouseEvent) => {
        if (document.pointerLockElement === surface) {
          controls.rotateLeft(movementX * .0025)
          controls.rotateUp(movementY * .0025)
        }
      }
      const lock = () => {
        controls.enabled = document.pointerLockElement !== surface
      }
      const resize = new ResizeObserver(() => {
        const { clientWidth, clientHeight } = surface

        camera.aspect = clientWidth / Math.max(1, clientHeight)
        camera.updateProjectionMatrix()
        orbit.aspect = camera.aspect
        orbit.updateProjectionMatrix()
        renderer.setSize(clientWidth, clientHeight, false)
      })
      let active = true
      let following = false
      let renderer: WebGLRenderer
      let previous = performance.now()
      let sampled = previous
      let frames = 0

      try {
        renderer = new WebGLRenderer({ canvas: surface })
      } catch {
        controls.dispose()
        sky.dispose()
        stream.dispose()
        setStatus('Не удалось запустить WebGL 2.')
        return
      }
      renderer.setPixelRatio(1)
      renderer.setClearColor(0x839399)
      sky.show(true)
      sun.position.set(11, 18, 34)
      scene.add(sun, terrain, new HemisphereLight(0xe0f5ff, 0xbda88a, 1.7))
      camera.rotation.order = 'YXZ'
      orbit.position.set(0, 19, -14)
      document.addEventListener('mousemove', aim)
      document.addEventListener('pointerlockchange', lock)
      void createCanyonWalker({
        canvas: surface, camera, scene, touch,
        patrol: combat ? {
          labels: overlay, terrain,
          report(message, hp, boss, over) {
            if (over && document.pointerLockElement === surface) {
              document.exitPointerLock()
            }
            setHud(previous => previous.message === message && previous.hp === hp &&
              previous.boss === boss && previous.over === over ? previous : { message, hp, boss, over })
          }
        } : undefined
      }).then(player => {
        if (active) {
          walker.current = player
          if (walking.current) {
            player.start(slider.valueAsNumber)
          }
        } else {
          player.dispose()
        }
      }).catch(() => {
        if (active) {
          setFailed(true)
          walk(false)
        }
      })
      controls.enablePan = false
      controls.minDistance = 3
      controls.maxDistance = 30
      controls.maxPolarAngle = Math.PI * (combat ? .61 : .48)
      resize.observe(surface)
      renderer.setAnimationLoop(now => {
        const delta = Math.max(0, Math.min(.1, (now - previous) / 1000))
        const player = walking.current ? walker.current : undefined
        const focus = controls.target
        let z = slider.valueAsNumber

        previous = now
        if (following !== Boolean(player)) {
          following = Boolean(player)
          controls.maxDistance = following ? 14 : 30
          orbit.position.set(0, following ? combat ? .36 : 2.6 : 18, following ? -8 : -14).add(focus)
        }
        if (player) {
          camera.quaternion.copy(orbit.quaternion)
          player.move(delta)
          z = player.position.z
          slider.valueAsNumber = z
        } else if (playing.current) {
          z = Math.min(END, z + delta * 9)
          slider.valueAsNumber = z
          if (z >= END) {
            play(false)
          }
        }
        stream.update(z)
        orbit.position.sub(focus)
        if (player) {
          focus.copy(player.position)
          focus.y += 1.85
        } else {
          focus.set(0, canyonHeight(z) + 1, z)
        }
        orbit.position.add(focus)
        controls.update()
        camera.position.copy(orbit.position)
        camera.quaternion.copy(orbit.quaternion)
        if (player && combat) {
          shoulder.set(1.45, .75, 0).applyQuaternion(camera.quaternion)
          camera.position.add(shoulder)
        }
        player?.follow(focus, delta)
        renderer.render(scene, camera)
        frames++
        if (now - sampled >= 500) {
          const fps = Math.round(frames * 1000 / (now - sampled))
          const { triangles } = renderer.info.render

          setStatus(Math.round(z) + ' м · ' + fps + ' FPS · Секций ' + terrain.children.length + ' · Треугольников ' + triangles)
          sampled = now
          frames = 0
        }
      })
      return () => {
        active = false
        renderer.setAnimationLoop(null)
        document.removeEventListener('mousemove', aim)
        document.removeEventListener('pointerlockchange', lock)
        walker.current?.dispose()
        walker.current = undefined
        resize.disconnect()
        controls.dispose()
        sky.dispose()
        stream.dispose()
        renderer.dispose()
      }
    }
  }, [touch])

  return <main>
    <header>
      <a href="/models.html">← Модели</a>
      <strong>КРАСНЫЙ КАНЬОН</strong>
      <a href={combat ? '?scene=canyon&mode=walk' : '?scene=canyon'}>{combat ? 'Мирная прогулка' : 'Боевой маршрут'}</a>
      {combat ? <button onClick={() => walker.current?.start(0, true)}>Заново</button> : <>
        <button onClick={() => seek(0)}>Старт</button>
        {APPROACH.map(({ name, z }) => <button key={name} onClick={() => seek(z)}>{name}</button>)}
      </>}
    </header>
    <section>
      <canvas tabIndex={0} ref={canvas} aria-label="Осмотр карты первой миссии" />
      <output>{failed ? 'Не удалось загрузить Аргуса' : status}</output>
      <div className="patrol-tags" ref={labels} />
      {combat && !failed && <>
        <div className="patrol-hud">
          <strong>{hud.hp} HP</strong> · {hud.message}
          {hud.boss !== undefined && <div>
            Молот · Фаза {phase} {phase === 3 ? '· ЯРОСТЬ' : ''}
            <progress max={ROLES.hammer.hp} value={hud.boss} /> {hud.boss} / {ROLES.hammer.hp} HP
          </div>}
        </div>
        {hud.over ? <button className="patrol-return" onClick={() => walker.current?.start(0, hud.hp > 0)}>
          {hud.hp > 0 ? 'Пройти снова' : 'С контрольной точки'}
        </button> : <span className="patrol-aim">＋</span>}
      </>}
      {onFoot && <div className="canyon-touch">
        <button aria-label="Движение" onPointerDown={({ currentTarget, pointerId, clientX, clientY }) => {
          currentTarget.setPointerCapture(pointerId)
          touch.press(pointerId, 'stick', clientX, clientY, 36)
        }} onPointerMove={({ pointerId, clientX, clientY }) => touch.move(pointerId, clientX, clientY)}
          onLostPointerCapture={({ pointerId }) => touch.release(pointerId)}>✥</button>
        {combat && <>
          <button onPointerDown={({ currentTarget, pointerId }) => {
            currentTarget.setPointerCapture(pointerId)
            walker.current?.action('fire')
          }} onLostPointerCapture={() => walker.current?.action('fire', false)}>Огонь</button>
          <button onClick={() => walker.current?.action('rocket')}>Ракета</button>
        </>}
        <button onClick={() => walker.current?.action('dash')}>Рывок</button>
        <button onClick={() => walker.current?.action('jump')}>Прыжок</button>
      </div>}
    </section>
    <footer>
      {combat && <span>Клик по сцене — захват мыши · ЛКМ — огонь · ПКМ — ракета · R — перезарядка · WASD · Shift · Пробел</span>}
      <div className="walk-tools" hidden={combat}>
        <button disabled={failed} onClick={() => walk(!onFoot)}>{onFoot ? 'Обзор' : 'Играть за Аргуса'}</button>
        <button onClick={() => {
          if (onFoot) {
            walk(false)
          }
          if (progress.current?.valueAsNumber === END) {
            seek(0)
          }
          play(!playing.current)
        }}>{running ? 'Пауза' : 'Пролёт'}</button>
        <input type="range" min="0" max={END} step="any" defaultValue="0" ref={progress}
          onInput={() => walk(false)} aria-label="Положение на маршруте" />
        <small>Нажмите и тяните для поворота · {onFoot ? 'WASD — ходьба · Shift — рывок · Пробел — прыжок' : 'Колесо — масштаб'}</small>
      </div>
    </footer>
  </main>
}
