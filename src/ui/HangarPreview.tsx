import { useEffect, useRef } from 'react'
import { AnimationMixer, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SkinnedMesh, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { createModuleRack } from '../robots/argus/createModuleRack'
import { type Mission } from '../career/campaign'
import { MODULES, type ModuleId } from '../career/modules'

type PreviewProps = { badges?: Mission[], asset: Pick<GLTF, 'scene' | 'animations'>, modules?: readonly ModuleId[], focus?: ModuleId, front?: boolean }

export const HangarPreview = ({ asset, modules, focus, badges, front = false }: PreviewProps) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const select = useRef<((modules: readonly ModuleId[], focus?: ModuleId) => void) | undefined>(undefined)

  useEffect(() => {
    const { current } = canvas

    if (current) {
      const scene = new Scene()
      const camera = new PerspectiveCamera(36, 1, .1, 30)
      const renderer = new WebGLRenderer({ canvas: current, antialias: true, alpha: true })
      const controls = new OrbitControls(camera, current)
      const robot = clone(asset.scene)
      const mixer = new AnimationMixer(robot)
      const idle = asset.animations.find(({ name }) => name === 'Idle')
      const key = new DirectionalLight(0xfff2d8, 3)
      const rim = new DirectionalLight(0x79dfff, 3)
      const frame = robot.getObjectByName('ModuleRack')
      const rack = front ? undefined : createModuleRack(robot)
      const point = new Vector3()
      const draw = () => renderer.render(scene, camera)
      const resize = new ResizeObserver(() => {
        const { clientWidth, clientHeight } = current

        if (clientWidth > 0 && clientHeight > 0) {
          camera.aspect = clientWidth / clientHeight
          camera.zoom = Math.min(1, camera.aspect)
          camera.updateProjectionMatrix()
          renderer.setSize(clientWidth, clientHeight, false)
          draw()
        }
      })

      if (front && frame) {
        frame.visible = false
      }
      robot.visible = true
      robot.position.set(0, 0, 0)
      robot.rotation.set(0, 0, 0)
      if (idle) {
        mixer.clipAction(idle).play()
        mixer.update(0)
      }
      key.position.set(-4, 6, 4)
      rim.position.set(3, 3, -4)
      scene.add(robot, key, rim, new HemisphereLight(0xd5f2ff, 0x68737e, 1.7))
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      camera.position.set(-3.2, 3.2, front ? 6.1 : -6.1)
      controls.target.set(0, 1.6, front ? 0 : .45)
      controls.enablePan = false
      controls.minDistance = 1.8
      controls.maxDistance = 10
      controls.update()
      controls.saveState()
      controls.addEventListener('change', draw)
      resize.observe(current)
      select.current = (modules, focus) => {
        const socket = focus && robot.getObjectByName(MODULES[focus].mount)

        rack?.show(modules, true, badges)
        if (socket) {
          socket.getWorldPosition(point)
          controls.target.copy(point)
          camera.position.set(point.x * 1.7, point.y + .75, point.z - 2.45)
        } else {
          controls.reset()
        }
        controls.update()
        draw()
      }

      return () => {
        select.current = undefined
        resize.disconnect()
        controls.removeEventListener('change', draw)
        controls.dispose()
        mixer.stopAllAction()
        mixer.uncacheRoot(robot)
        rack?.dispose()
        robot.traverse(part => {
          if (part instanceof SkinnedMesh) {
            part.skeleton.dispose()
          }
        })
        renderer.dispose()
      }
    }
  }, [asset, badges, front])

  useEffect(() => {
    select.current?.(modules ?? [], focus)
  }, [asset, modules, focus, badges, front])

  return <canvas ref={canvas} aria-label="Предпросмотр робота. Перетащи для вращения" />
}
