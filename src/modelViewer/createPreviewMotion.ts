import {
  AnimationClip, AnimationMixer, AnimationUtils, type BufferGeometry, CylinderGeometry, IcosahedronGeometry, LoopOnce,
  Mesh, MeshBasicMaterial, Vector3
} from 'three'
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js'

import { ROBOT_ASSETS } from '../robots/robotCatalog'
import { createArgusSalvo } from './createArgusSalvo'
import { createClipMotion, type clipModes } from './createClipMotion'
import { createPreviewSalvo } from './createPreviewSalvo'
import { createVolley } from './createVolley'
import { type PreviewModel } from './previewModels'

export const modes = ['Авто', 'Ходьба', 'Стрельба', 'Ходьба с огнём', 'Попадание', 'Ожидание'] as const
export const argusModes = [...modes, 'Ракетный залп'] as const
export const hammerModes = [...modes, 'Плечевые пулемёты', 'Оглушающий удар'] as const
export type Mode = typeof hammerModes[number] | (typeof clipModes)[keyof typeof clipModes][number]
type Phase = Exclude<typeof hammerModes[number] | typeof argusModes[number], 'Авто'>

const sequence: readonly [Phase, number][] = [
  ['Ходьба', 2], ['Ходьба с огнём', 3], ['Стрельба', 2], ['Попадание', 1], ['Ожидание', 2]
]

const argusSequence: readonly [Phase, number][] = [
  ['Ходьба', 2], ['Ходьба с огнём', 2], ['Стрельба', 1.5], ['Ракетный залп', 2.5],
  ['Попадание', 1], ['Ожидание', 1]
]

const hammerSequence: readonly [Phase, number][] = [
  ['Ходьба', 2], ['Ходьба с огнём', 2], ['Стрельба', 1.4], ['Плечевые пулемёты', 1.2],
  ['Оглушающий удар', 1.8], ['Попадание', .8], ['Ожидание', .8]
]

const BEAM_SECONDS = ROBOT_ASSETS.Assault.beam.seconds

export const createPreviewMotion = (
  { scene, animations }: GLTF,
  { metersPerCycle, ...profile }: PreviewModel
) => {
  const mixer = new AnimationMixer(scene)
  const clip = (name: string) => {
    const found = animations.find(item => item.name === name)

    if (found) {
      return found
    }
    throw new Error('Нет анимации ' + name)
  }

  if (profile.routine && profile.routine !== 'hammer' && profile.routine !== 'argus') {
    return createClipMotion(mixer, clip, metersPerCycle, profile.routine)
  }

  const hammer = profile.routine === 'hammer'
  const argus = profile.routine === 'argus'
  const timeline = argus ? argusSequence : hammer ? hammerSequence : sequence
  const cycleSeconds = timeline.reduce((total, [, seconds]) => total + seconds, 0)
  const burst = hammer ? mixer.clipAction(clip('Burst')) : undefined
  const stomp = hammer ? mixer.clipAction(clip('Stomp')) : undefined
  const { shots, recoilTracks, beam, rockets, heavyPulse } = profile
  const emitter = beam && scene.getObjectByName(beam.node)
  const idle = mixer.clipAction(clip('Idle'))
  const walk = mixer.clipAction(clip('Walk'))
  const reaction = clip('Hit').clone()
  const hit = mixer.clipAction(AnimationUtils.makeClipAdditive(reaction, 0, idle.getClip())).setLoop(LoopOnce, 1)
  const attack = clip('Attack')
  const tracks = attack.tracks.filter(({ name }) => recoilTracks.includes(name)).map(track => track.clone())
  const recoil = new AnimationClip('PreviewRecoil', attack.duration, tracks)
  const shot = mixer.clipAction(AnimationUtils.makeClipAdditive(recoil, 0, idle.getClip())).setLoop(LoopOnce, 1)
  const volley = profile.volley && createVolley(profile.volley, mixer, attack, idle.getClip(), recoilTracks)
  const speed = metersPerCycle / walk.getClip().duration
  const geometry = new IcosahedronGeometry(1)
  const material = new MeshBasicMaterial({ color: 0xffdb77, toneMapped: false })
  const flash = new Mesh(geometry, material)
  const trace = new Mesh<BufferGeometry, MeshBasicMaterial>(geometry, material)
  const ray = emitter && new CylinderGeometry(1, 1, 2, 12).rotateX(Math.PI / 2)
  const beamPoint = beam && new Vector3(...beam.offset)
  const points = shots.map(({ node, offset }) => ({
    origin: scene.getObjectByName(node),
    point: new Vector3(...offset)
  }))
  const forward = new Vector3()
  const axis = new Vector3(0, 0, 1)
  let selectedPhase: Phase = 'Ходьба'
  let mode: Mode = 'Авто'
  let phase: Phase = 'Ходьба'
  let elapsed = 0
  let cooldown = 0
  let age = Infinity
  let socketIndex = 0
  let current = walk
  let useBeam = false
  let nextBeam = false

  if (points.every(({ origin }) => origin) && tracks.length > 0 && (beam === undefined || emitter)) {
    const salvo = rockets ? createPreviewSalvo(scene, points.flatMap(({ origin }) => origin ?? [])) : undefined
    const launcher = argus ? createArgusSalvo(scene) : undefined

    scene.add(flash, salvo?.rocket ?? trace)
    if (launcher) {
      scene.add(launcher.rocket)
    }
    if (salvo) {
      flash.scale.set(.13, .13, .23)
    }
    flash.visible = false
    trace.visible = false
    walk.play()
    return {
      get phase() {
        return phase
      },
      update(delta: number, selected: Mode) {
        let launch = false
        let next: Phase = 'Ходьба'
        let time = selected === mode ? elapsed : 0

        if (mode !== selected) {
          selectedPhase = timeline.find(([action]) => action === selected)?.[0] ?? 'Ходьба'
          mode = selected
          elapsed = 0
          cooldown = 0
          age = Infinity
          nextBeam = false
          launcher?.reset()
          salvo?.reset()
          volley?.reset()
          hit.stop()
          shot.stop()
        }
        if (selected === 'Авто') {
          for (const [action, duration] of timeline) {
            if (time < duration) {
              next = action
              break
            }
            time -= duration
          }
        } else {
          next = selectedPhase
        }
        if (phase !== next) {
          const special = next === 'Плечевые пулемёты' ? burst : next === 'Оглушающий удар' ? stomp : undefined
          const base = special ?? (next === 'Ходьба' || next === 'Ходьба с огнём' ? walk : idle)

          if (phase === 'Ракетный залп') {
            launcher?.reset()
          }
          phase = next
          if (base !== current) {
            if (current === burst || current === stomp) {
              current.stop()
              base.reset().play()
            } else {
              current.fadeOut(.16)
              base.reset().fadeIn(.16).play()
            }
            current = base
          }
          if (special || next === 'Попадание' || next === 'Ракетный залп') {
            volley?.reset()
            shot.stop()
            age = Infinity
            cooldown = 0
          }
        }
        if (cooldown <= 0) {
          if (phase === 'Ракетный залп' && launcher?.ready) {
            launch = true
            cooldown = .36
            flash.scale.set(.14, .14, .26)
          } else if ((phase === 'Стрельба' || phase === 'Ходьба с огнём') && (salvo === undefined || salvo.ready)) {
            const step = volley?.next()

            useBeam = nextBeam
            nextBeam = emitter !== undefined && !useBeam
            if (step) {
              const { action, color, radius, length, size } = step

              action.reset().play()
              material.color.setHex(color)
              trace.scale.set(radius, radius, length)
              flash.scale.set(size, size, size * 1.8)
            } else if (salvo) {
              launch = true
              shot.reset().play()
            } else if (useBeam && ray) {
              shot.stop()
              material.color.setHex(0x55eaff)
              trace.geometry = ray
              trace.scale.set(.055, .055, 4)
              flash.scale.setScalar(.16)
            } else {
              shot.reset().play()
              material.color.setHex(heavyPulse ? 0x93efff : 0xffdb77)
              trace.geometry = geometry
              if (heavyPulse) {
                trace.scale.set(.063, .063, 1.65)
                flash.scale.set(.32, .32, .61)
              } else {
                trace.scale.set(.019, .019, .65)
                flash.scale.set(.13, .13, .3)
              }
            }
            age = 0
            cooldown = step?.delay ?? attack.duration + .12
            socketIndex = step?.index ?? (socketIndex + 1) % points.length
          } else if (phase === 'Попадание') {
            hit.reset().play()
            cooldown = hit.getClip().duration + .4
          }
        }
        mixer.update(delta)
        if (launcher && phase === 'Ракетный залп') {
          launcher.update(delta, launch, flash)
          trace.visible = false
        } else if (salvo) {
          salvo.update(delta, launch, flash)
        } else {
          flash.visible = age < (useBeam ? BEAM_SECONDS : .075)
          trace.visible = age < (useBeam ? BEAM_SECONDS : .15)
          if (trace.visible) {
            const socket = points[socketIndex]
            const origin = useBeam ? emitter : socket?.origin
            const point = useBeam ? beamPoint : socket?.point

            if (point && origin) {
              origin.localToWorld(flash.position.copy(point))
              scene.worldToLocal(flash.position)
              origin.getWorldPosition(forward)
              scene.worldToLocal(forward)
              forward.subVectors(flash.position, forward).normalize()
              flash.quaternion.setFromUnitVectors(axis, forward)
              trace.quaternion.copy(flash.quaternion)
              trace.position.copy(flash.position).addScaledVector(forward, useBeam ? trace.scale.z : trace.scale.z + .05 + age * 36)
            }
          }
        }
        age += delta
        cooldown -= delta
        elapsed = (elapsed + delta) % cycleSeconds
        return speed * delta * walk.getEffectiveWeight()
      },
      dispose() {
        launcher?.dispose()
        salvo?.dispose()
        mixer.stopAllAction()
        mixer.uncacheRoot(scene)
        flash.removeFromParent()
        trace.removeFromParent()
        ray?.dispose()
        geometry.dispose()
        material.dispose()
      }
    }
  }
  ray?.dispose()
  geometry.dispose()
  material.dispose()
  throw new Error('Проверьте узлы модели и клип Attack')
}
