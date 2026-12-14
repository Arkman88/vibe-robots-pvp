import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { type Arena } from '../maps/pvp/arenas'
import { type ArenaBenchmark } from './createArenaStage'
import { createFrameSample } from './createFrameSample'
import { loadArenaRobot } from './loadArenaRobot'

const TEAM = ['argus', 'spectre', 'titan', 'spectre', 'argus'] as const
const MODULES = ['Vulcan', 'Prism', 'Hornet']

export const createArenaBenchmark = ({ deck }: Arena, report: (text: string) => void): ArenaBenchmark =>
  (scene, camera, renderer) => {
    const loader = new GLTFLoader()
    const robots: Awaited<ReturnType<typeof loadArenaRobot>>[] = []
    const center = new Vector3(0, (deck?.height ?? 0) + 2, deck ? 0 : 15.5)
    const point = new Vector3()
    const { domElement } = renderer
    let minimumVisible = 0
    let disposed = false
    let elapsed = 0
    let previous = 0
    let width = 0
    let height = 0
    let sample: ReturnType<typeof createFrameSample> | undefined

    const restart = () => {
      sample = undefined
      previous = 0
      elapsed = 0
    }

    const frame = (time: number) => {
      const delta = previous ? Math.min(.05, (time - previous) / 1000) : 0
      const { render } = renderer.info
      let visible = 0

      if (document.hidden === false) {
        if (width !== domElement.width || height !== domElement.height || previous === 0) {
          width = domElement.width
          height = domElement.height
          elapsed = 0
          minimumVisible = robots.length
          sample = createFrameSample(time)
          report('5×5 · 30 навесов · Прогрев 3 с и замер 10 с')
        }
        previous = time
        elapsed += delta
        for (let index = 0; index < robots.length; index++) {
          const robot = robots[index]

          if (robot) {
            const { position } = robot.scene
            const side = index < TEAM.length ? 1 : -1
            const lane = index % TEAM.length
            const z = center.z + side * ((deck ? 5 : 3.4) + .74 * Math.sin(elapsed * 3 + lane))
            const distance = Math.abs(z - position.z)

            position.set((lane - 2) * 4, center.y - 2, z)
            robot.scene.rotation.y = side > 0 ? Math.PI : 0
            robot.update(delta, distance, true)
            point.copy(position)
            point.y += 2
            point.project(camera)
            if (Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1) {
              visible++
            }
          }
        }
        minimumVisible = Math.min(minimumVisible, visible)
        renderer.render(scene, camera)
        if (sample) {
          const result = sample(time, render.calls, render.triangles)

          if (result) {
            const { frames, fps, mean, p95, calls, triangles, peakCalls, peakTriangles } = result

            report([minimumVisible + '/10 в кадре', width + '×' + height, frames + ' кадров', fps.toFixed(1) + ' FPS',
              mean.toFixed(2) + ' мс', 'p95 ' + p95.toFixed(2) + ' мс',
              'Вызовы ' + calls + ' / ' + peakCalls, 'Треугольники ' + triangles + ' / ' + peakTriangles].join(' · '))
            sample = undefined
          }
        }
      }
    }

    camera.position.set(0, center.y + 23, center.z + 12)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    document.addEventListener('visibilitychange', restart)
    void Promise.allSettled([...TEAM, ...TEAM].map(style =>
      loadArenaRobot(loader, scene, undefined, style, MODULES)
    )).then(results => {
      const loaded = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])

      if (disposed === false && loaded.length === results.length) {
        for (const robot of loaded) {
          robots.push(robot)
          scene.add(robot.scene)
        }
        renderer.setAnimationLoop(frame)
      } else {
        for (const robot of loaded) {
          robot.dispose()
        }
        if (disposed === false) {
          report('Ошибка загрузки роботов')
        }
      }
    })

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', restart)
      for (const robot of robots) {
        robot.dispose()
      }
    }
  }
