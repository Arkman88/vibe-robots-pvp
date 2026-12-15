import { AnimationMixer, Box3, Mesh, type Scene, SkinnedMesh } from 'three'
import { type GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { mergePaintedParts } from './mergePaintedParts'
import { createDestruction } from '../effects/createDestruction'
import { type Landing } from '../maps/pvp/arenas'
import { createArenaDrop } from '../maps/pvp/createArenaDrop'
import { createVolley } from './createVolley'
import { createPreviewRack } from './createPreviewRack'
import { loadArgusRack } from './loadArgusRack'
import { previewModels } from './previewModels'
import { type RackStyle } from './previewModules'

export const loadArenaRobot = async (
  loader: Pick<GLTFLoader, 'loadAsync'>, world: Scene, landing: Landing | undefined, style: RackStyle, equipment: readonly string[], target = false
) => {
  const robot = previewModels.find(({ rack }) => rack === style)

  if (robot) {
    const asset = await loader.loadAsync(robot.model)
    const { scene, animations } = asset
    const { position } = scene
    const bounds = target ? new Box3().setFromObject(scene, true).translate(position.clone().negate()) : undefined
    const mixer = new AnimationMixer(scene)
    const drop = landing && createArenaDrop(landing, position)
    const idle = animations.find(({ name }) => name === 'Idle')
    const walk = animations.find(({ name }) => name === 'Walk')
    let wreck: typeof scene | undefined
    let destruction: ReturnType<typeof createDestruction>
    let destroyedTime = 0
    let firing = 0
    let firingModule = ''
    let rack: ReturnType<typeof createPreviewRack> | undefined
    const dispose = () => {
      rack?.dispose()
      destruction?.dispose()
      if (wreck) {
        scene.add(wreck)
      }
      scene.removeFromParent()
      mixer.stopAllAction()
      mixer.uncacheRoot(scene)
      scene.traverse(node => {
        if (node instanceof Mesh) {
          node.geometry.dispose()
          for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
            material.dispose()
          }
        }
        if (node instanceof SkinnedMesh) {
          node.skeleton.dispose()
        }
      })
    }

    try {
      if (idle && walk) {
        const rest = mixer.clipAction(idle).play()
        const stride = mixer.clipAction(walk).play()
        let landed = drop === undefined

        if (style === 'argus') {
          await loadArgusRack(scene, loader)
        } else {
          mergePaintedParts(asset)
        }
        if (target && robot.wreck) {
          const debris = await loader.loadAsync(robot.wreck)

          wreck = debris.scene
          destruction = createDestruction(wreck, debris.animations)
        }
        rack = createPreviewRack(scene, style, loader, world)
        await rack.select(equipment)
        scene.rotation.y = landing?.launch.angle ?? 0
        return {
          scene, dispose, bounds, style, metersPerCycle: robot.metersPerCycle, equip: rack.select, muzzle: rack.muzzle,
          trialVolley() {
            const attack = animations.find(({ name }) => name === 'Attack')

            if (attack && 'volley' in robot && robot.volley) {
              return createVolley(robot.volley, mixer, attack, idle, robot.recoilTracks)
            }
          },
          fire(id = '') {
            firingModule = id
            firing = .13
          },
          destroy() {
            if (wreck && scene.visible) {
              wreck.position.copy(position)
              wreck.quaternion.copy(scene.quaternion)
              world.add(wreck)
              destruction?.restart()
              rack?.update(0, false, 0)
              scene.visible = false
            }
          },
          get landed() {
            return landed
          },
          update(delta: number, distance = 0, working = false) {
            const moving = distance > .0001

            if (drop && landed === false) {
              landed = drop(delta)
            }
            if (scene.visible === false) {
              destroyedTime += delta
              destruction?.update(delta)
              rack?.update(delta, false, destroyedTime)
            } else {
              rest.enabled = moving === false
              stride.enabled = moving
              stride.timeScale = delta > 0 ? distance * walk.duration / (robot.metersPerCycle * delta) : 0
              mixer.update(delta)
              rack?.update(delta, working || (firing > 0 && firingModule))
              firing = Math.max(0, firing - delta)
            }
          }
        }
      }
      throw new Error('Нет анимаций ' + style)
    } catch (error) {
      dispose()
      throw error
    }
  }
  throw new Error('Нет модели ' + style)
}
