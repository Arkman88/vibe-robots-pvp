import {
  Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { type Arena, type Landing } from '../maps/pvp/arenas'
import { createArenaScenery } from '../maps/pvp/createArenaScenery'
import { type Training } from './createArenaTraining'
import { createArenaWalk } from './createArenaWalk'

export type ArenaBenchmark = (scene: Scene, camera: PerspectiveCamera, renderer: WebGLRenderer) => () => void

export const createArenaStage = (canvas: HTMLCanvasElement, arena: Arena, landing: Landing | undefined, failed: () => void, mode?: Training | ArenaBenchmark) => {
  const { radius, deck } = arena
  const walking = Boolean(landing)
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 1, .15, 500)
  const controls = new OrbitControls(camera, canvas)
  const sun = new DirectionalLight(deck ? 0xfff7ec : 0xffdeb1, 2.35)
  const scenery = createArenaScenery(arena)
  const sky = new Color(deck ? 0xb3cedf : 0xe6c7a1)
  const render = () => renderer.render(scene, camera)
  const observer = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas

    if (clientWidth > 0 && clientHeight > 0) {
      renderer.setSize(clientWidth, clientHeight, false)
      camera.aspect = clientWidth / clientHeight
      camera.fov = walking ? 58 : 2 * Math.atan(.5 / Math.min(camera.aspect, 1)) * 180 / Math.PI
      camera.updateProjectionMatrix()
      render()
    }
  })
  let stopBenchmark: (() => void) | undefined
  let previous = performance.now()
  let walk: ReturnType<typeof createArenaWalk> | undefined

  sun.position.set(52, 80, 34)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = .035
  sun.shadow.bias = -.00012
  Object.assign(sun.shadow.camera, { left: -72, right: 72, bottom: -72, top: 72, near: 1, far: 210 })
  sun.shadow.camera.updateProjectionMatrix()
  scene.background = sky
  scene.fog = new Fog(sky, walking ? 55 : 175, walking ? 145 : 320)
  scene.add(scenery.group, sun, new HemisphereLight(0xe3f3ff, 0x8795a0, 1.55))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  camera.rotation.order = 'YXZ'
  camera.position.set(0, radius * 2, radius * 1.6)
  controls.maxPolarAngle = Math.PI * .47
  controls.minDistance = walking ? 5 : 8
  controls.maxDistance = walking ? 24 : radius * 4
  controls.enablePan = walking === false
  controls.update()
  observer.observe(canvas)
  if (typeof mode === 'function') {
    controls.enabled = false
    stopBenchmark = mode(scene, camera, renderer)
  } else if (landing) {
    walk = createArenaWalk({ scenery: scenery.group, arena, landing, camera, canvas, scene, controls, failed, training: mode })
    renderer.setAnimationLoop(time => {
      const delta = Math.max(0, Math.min(.05, (time - previous) / 1000))

      previous = time
      walk?.update(delta)
      render()
      walk?.restoreView()
    })
  } else {
    controls.addEventListener('change', render)
  }

  return () => {
    renderer.setAnimationLoop(null)
    observer.disconnect()
    controls.removeEventListener('change', render)
    controls.dispose()
    stopBenchmark?.()
    walk?.dispose()
    scenery.dispose()
    sun.shadow.dispose()
    renderer.dispose()
  }
}
