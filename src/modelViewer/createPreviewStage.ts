import {
  Color, DirectionalLight, Fog, Group, GridHelper, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, SkinnedMesh, WebGLRenderer
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { createPreviewPlayback, type PreviewMode } from './createPreviewPlayback'
import { createPreviewRack } from './createPreviewRack'
import { loadArgusRack } from './loadArgusRack'
import { type PreviewModel } from './previewModels'

const DEFAULT_FRAMING = { centerZ: .25, fov: 38, view: undefined }
const DEFAULT_EYE = [5.6, 3.1, 5.8] as const

type StageOptions = {
  canvas: HTMLCanvasElement
  onStatus: (text: string) => void
}

export const createPreviewStage = ({ canvas, onStatus }: StageOptions) => {
  const fog = new Fog(0x15212b, 10, 30)
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  const scene = new Scene()
  const camera = new PerspectiveCamera(DEFAULT_FRAMING.fov, 1, .05, 70)
  const controls = new OrbitControls(camera, canvas)
  const sun = new DirectionalLight(0xffe6c9, 3)
  const rim = new DirectionalLight(0x99ceff, 2.2)
  const floor = new Mesh(new PlaneGeometry(100, 100), new MeshStandardMaterial({ color: 0x26313b }))
  const grid = new GridHelper(80, 80, 0x465561, 0x465561)
  const loader = new GLTFLoader()
  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas

    if (clientWidth > 0 && clientHeight > 0) {
      camera.aspect = clientWidth / clientHeight
      camera.zoom = Math.min(1, camera.aspect / 1.16)
      controls.zoom0 = camera.zoom
      camera.updateProjectionMatrix()
      renderer.setSize(clientWidth, clientHeight, false)
    }
  })
  let active: ReturnType<typeof createPreviewPlayback> | undefined
  let rack: ReturnType<typeof createPreviewRack> | undefined
  let selected: readonly string[] = []
  let moduleError = false
  let release: (() => void) | undefined
  let currentView: NonNullable<PreviewModel['framing']>['view']
  let request = 0
  let last = 0
  let status = ''
  const playback: { mode: PreviewMode, paused: boolean, speed: number, working: boolean } = {
    mode: 'Авто', paused: false, speed: 1, working: true
  }
  const report = (text: string) => {
    if (status !== text) {
      status = text
      onStatus(text)
    }
  }
  const selectModules = (ids: readonly string[]) => {
    selected = ids
    moduleError = false
    rack?.select(ids).catch(() => {
      moduleError = true
    })
  }

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  scene.background = new Color(0x15212b)
  scene.fog = fog
  sun.position.set(-4, 8, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = .018
  rim.position.set(3, 4, -5)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  grid.position.y = .003
  scene.add(sun, rim, new HemisphereLight(0xedf6ff, 0xbda88a, 1.6), floor, grid)
  camera.position.set(...DEFAULT_EYE)
  controls.target.set(0, 1.45, DEFAULT_FRAMING.centerZ)
  controls.minDistance = 2
  controls.maxDistance = 14
  controls.maxPolarAngle = Math.PI / 2
  controls.enablePan = false
  controls.update()
  controls.saveState()
  resize.observe(canvas)
  renderer.setAnimationLoop(now => {
    const delta = Math.min(.05, (now - last) / 1000) * playback.speed

    last = now
    if (active && playback.paused === false) {
      grid.position.z = (grid.position.z - active.update(delta, playback.mode)) % 1
      rack?.update(delta, playback.working, active.destructionTime)
      report(moduleError ? 'Не удалось загрузить навес' : active.phase)
    }
    renderer.render(scene, camera)
  })

  return {
    playback,
    selectModules,
    resetCamera: () => controls.reset(),
    async load(model: PreviewModel) {
      const group = new Group()
      const disposeRobot = () => {
        group.removeFromParent()
        group.traverse(part => {
          if (part instanceof Mesh) {
            part.geometry.dispose()
            for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
              material.dispose()
            }
          }
          if (part instanceof SkinnedMesh) {
            part.skeleton.dispose()
          }
        })
      }

      const id = ++request
      const { centerZ, fov, view } = model.framing ?? DEFAULT_FRAMING

      rack?.dispose()
      rack = undefined
      moduleError = false
      active?.dispose()
      release?.()
      release = undefined
      active = undefined
      grid.position.z = 0
      report('Загрузка…')
      try {
        const asset = await loader.loadAsync(model.model)
        const { scene: robot } = asset
        let debris

        group.add(robot)
        if (model.routine === 'argus' && id === request) {
          await loadArgusRack(robot, loader)
        }
        if (model.wreck && id === request) {
          debris = await loader.loadAsync(model.wreck)
          group.add(debris.scene)
        }
        if (id === request) {
          if (view !== currentView) {
            currentView = view
            fog.near = view === 'wide' ? 16 : 10
            controls.target.set(0, view === 'wide' ? 3.24 : 1.45, DEFAULT_FRAMING.centerZ)
            if (view === 'wide') {
              camera.position.set(9.5, 5.7, 8.7)
            } else if (view === 'front') {
              camera.position.set(-1.55, 2.7, 8.4)
            } else {
              camera.position.set(...DEFAULT_EYE)
            }
            controls.update()
            controls.saveState()
          }
          camera.fov = fov
          camera.updateProjectionMatrix()
          robot.position.z += DEFAULT_FRAMING.centerZ - centerZ
          release = disposeRobot
          active = createPreviewPlayback(asset, model, debris)
          group.traverse(part => {
            if (part instanceof Mesh) {
              const { material } = part

              part.castShadow = Array.isArray(material)
                ? material.some(item => item.transparent === false)
                : material.transparent === false
            }
          })
          if (model.rack) {
            rack = createPreviewRack(robot, model.rack, loader, group)
            selectModules(selected)
          }
          scene.add(group)
          active.update(0, playback.mode)
          report(active.phase)
        } else {
          disposeRobot()
        }
      } catch (error) {
        disposeRobot()
        if (id === request) {
          rack?.dispose()
          rack = undefined
          active?.dispose()
          release = undefined
          active = undefined
          report(error instanceof Error ? error.message : 'Ошибка загрузки модели')
        }
      }
    },
    dispose() {
      request++
      renderer.setAnimationLoop(null)
      resize.disconnect()
      rack?.dispose()
      rack = undefined
      moduleError = false
      active?.dispose()
      release?.()
      controls.dispose()
      grid.dispose()
      floor.geometry.dispose()
      floor.material.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    }
  }
}
