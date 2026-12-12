import { useEffect, useRef, useState } from 'react'
import {
  MathUtils, DirectionalLight, Fog, HemisphereLight, Mesh, Vector3,
  PerspectiveCamera, Scene, SkinnedMesh,
  WebGLRenderer
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { TouchControls } from '../ui/TouchControls'
import { createTouchInput, type TouchAction } from '../player/createTouchInput'
import { GameMenu } from '../ui/GameMenu'
import { createGameStorage, type SaveGame, type Settings } from '../storage/createGameStorage'
import { createCombatHud } from '../ui/createCombatHud'
import { createCombatFeedback } from '../combat/createCombatFeedback'
import { createDamageVisuals } from '../effects/createDamageVisuals'
import { ROBOTS, AVAILABLE_ROBOTS, type Robot } from '../robots/robotCatalog'
import { readSelectedRobot, ROBOT_KEY } from '../storage/readSelectedRobot'
import { createDuel, type Health, MAX_HP } from '../combat/createDuel'
import { GROUND_Y, SPAWNS } from '../maps/ashfall/ashfallLayout'
import { createEnemySquad } from '../ai/createEnemySquad'
import { DuelHud } from '../ui/DuelHud'
import { FullscreenButton } from '../ui/FullscreenButton'
import { ArgusHud } from '../ui/ArgusHud'
import { createArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { createPlayerController } from '../player/createPlayerController'
import { createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { createTurnSound } from '../audio/createTurnSound'
import { createAshfallBounds } from '../maps/ashfall/createAshfallBounds'

const [musicUrl] = Object.values(import.meta.glob<string>('../audio/ashfall.{wav,mp3,ogg}', {
  eager: true, query: '?url', import: 'default'
}))
const storage = createGameStorage(SPAWNS.length)
const CAMERA_PIVOT_HEIGHT = 1.85
const SHOULDER_OFFSET = 1.35
const CAMERA_LIFT = 2.25

const CONTROLS: Record<Robot, string> = {
  'Repair Drone': 'WASD · ЛКМ — удар · ПКМ — вихрь · Q — импульс · Shift / пробел — рывок · Колесо — масштаб',
  Argus: 'WASD · Shift — рывок · Space — прыжок · ЛКМ — пулемёт · ПКМ — ракета · R — перезарядка · Колесо — масштаб'
}

type SceneProps = { onLeave: () => void }

export const NvidraScene = ({ onLeave }: SceneProps) => {
  const [health, setHealth] = useState<Health>(() => ({ player: MAX_HP, enemies: SPAWNS.map(() => MAX_HP) }))
  const defeated = health.player === 0
  const restart = useRef<((saved?: SaveGame) => void) | null>(null)
  const checkpoint = useRef<(() => void) | null>(null)
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches ? createTouchInput() : undefined)
  const touchAction = useRef<((action: TouchAction, pressed: boolean) => void) | null>(null)
  const [saved] = useState(storage.load)
  const [menu, setMenu] = useState<'start' | 'pause' | 'main' | null>('start')
  const paused = menu !== null
  const showHud = menu === null || menu === 'pause'
  const canContinue = menu === 'start' ? saved !== null : menu === 'pause' || health.enemies.some(hp => hp > 0)
  const [storageError, setStorageError] = useState(false)
  const [settings, setSettings] = useState(storage.settings)
  const preferences = useRef(settings)
  const [ammo] = useState(createArgusAmmo)
  const overlay = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const selectRobot = useRef<((robot: Robot) => void) | null>(null)
  const [robot, setRobot] = useState<Robot>(readSelectedRobot)
  const speed = useRef(0)
  const audio = useRef<HTMLAudioElement>(null)
  const torso = useRef<HTMLAudioElement>(null)
  const effects = useRef<ReturnType<typeof createArgusEffects> | undefined>(undefined)
  const silenceEnemy = useRef<(() => void) | null>(null)
  const turnSound = useRef<ReturnType<typeof createTurnSound> | null>(null)
  const quick = useRef<HTMLAudioElement>(null)
  const spin = useRef<HTMLAudioElement>(null)
  const pulse = useRef<HTMLAudioElement>(null)
  const dash = useRef<HTMLAudioElement>(null)
  const jump = useRef<HTMLAudioElement>(null)
  const landing = useRef<HTMLAudioElement>(null)
  const actionSound = useRef<HTMLAudioElement | null>(null)
  const walking = useRef(false)
  const music = useRef<HTMLAudioElement>(null)
  const [soundError, setSoundError] = useState(false)
  const [status, setStatus] = useState('Загрузка модели…')

  const effectsVolume = () => preferences.current.effectsVolume
  const audible = () => preferences.current.sound && effectsVolume() > 0 && speed.current > 0

  const playSound = (track: HTMLAudioElement) => {
    setSoundError(false)
    track.play().catch(error => {
      if (error.name !== 'AbortError') {
        setSoundError(true)
      }
    })
  }

  const playEffect = (track: HTMLAudioElement) => {
    track.volume = effectsVolume()
    playSound(track)
  }

  const syncMusic = () => {
    const { current } = music
    const { sound, musicVolume } = preferences.current

    if (current) {
      current.volume = musicVolume
      if (sound && musicVolume > 0 && speed.current > 0) {
        playSound(current)
      } else {
        current.pause()
      }
    }
  }

  const syncSound = (playing: boolean) => {
    const { current } = audio

    if (current) {
      if (playing) {
        current.playbackRate = 1
        current.currentTime = 0
        playEffect(current)
      } else {
        current.pause()
      }
    }
  }

  const pause = () => {
    if (speed.current > 0 && restart.current) {
      speed.current = 0
      music.current?.pause()
      effects.current?.silence()
      silenceEnemy.current?.()
      turnSound.current?.stop()
      actionSound.current?.pause()
      syncSound(false)
      checkpoint.current?.()
      setMenu('pause')
      if (document.pointerLockElement === canvas.current) {
        document.exitPointerLock()
      }
    }
  }

  const resume = () => {
    const { current } = actionSound

    speed.current = 1
    setMenu(null)
    syncMusic()
    if (current && audible() && current.ended === false) {
      playEffect(current)
    }
    syncSound(audible() && walking.current)
    canvas.current?.focus()
    if (touch === undefined) {
      void canvas.current?.requestPointerLock?.()?.catch(() => canvas.current?.focus())
    }
  }

  const changeSettings = (next: Settings) => {
    preferences.current = next
    setSettings(next)
    if (storage.saveSettings(next) === false) {
      setStorageError(true)
    }
  }

  useEffect(() => {
    const { current } = canvas
    const scene = new Scene()
    const camera = new PerspectiveCamera(58, 1, 0.1, 80)
    const sun = new DirectionalLight(0xffe4ba, 3)
    const feedback = createCombatFeedback(SPAWNS.length)
    const duel = createDuel((health, id) => {
      feedback.record(health, id)
      setHealth(health)
    }, SPAWNS.length)
    const bounds = createAshfallBounds()
    const target = new Vector3()
    const aimPoint = new Vector3()
    const viewDirection = new Vector3()
    const loader = new GLTFLoader()
    let active = true
    let release = () => {}

    if (current && overlay.current) {
      const hud = createCombatHud(overlay.current, camera, feedback, bounds, Boolean(touch))
      const renderer = new WebGLRenderer({ canvas: current, antialias: true })
      let yaw = Math.PI
      let pitch = .2
      let distance = 8
      let touchScale = 0
      let locked = false
      const lockChanged = () => {
        const captured = document.pointerLockElement === current

        if (locked && captured === false) {
          pause()
        }
        locked = captured
      }
      const escape = ({ code, repeat }: KeyboardEvent) => {
        if (code === 'Escape' && repeat === false && locked === false) {
          pause()
        }
      }
      const look = ({ movementX, movementY }: MouseEvent) => {
        if (document.pointerLockElement === current && speed.current > 0) {
          yaw -= movementX * .0025 * preferences.current.sensitivity
          pitch = MathUtils.clamp(pitch + movementY * .0025 * preferences.current.sensitivity, -.25, 1.18)
        }
      }
      const zoom = (event: WheelEvent) => {
        event.preventDefault()
        distance = MathUtils.clamp(distance * Math.exp(event.deltaY * .001), 5, 14)
      }
      const follow = (position: Vector3, offset = 0) => {
        target.copy(position)
        target.y += CAMERA_PIVOT_HEIGHT + offset
        camera.rotation.set(-pitch + feedback.recoil, yaw, 0, 'YXZ')
        camera.position.set(SHOULDER_OFFSET, CAMERA_LIFT, distance)
          .applyQuaternion(camera.quaternion).add(target)
        camera.position.y = Math.max(.35, camera.position.y)
        bounds.shortenView(target, camera.position)
        viewDirection.set(0, 0, -1).applyQuaternion(camera.quaternion)
        bounds.projectAim(camera.position, viewDirection, aimPoint)
      }
      const resize = new ResizeObserver(() => {
        const { clientWidth, clientHeight } = current

        touchScale = 2 / Math.max(1, clientHeight)
        camera.aspect = clientWidth / Math.max(1, clientHeight)
        camera.updateProjectionMatrix()
        renderer.setSize(clientWidth, clientHeight, false)
      })

      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.setClearColor(0x839399)
      renderer.shadowMap.enabled = true
      scene.fog = new Fog(0x839399, 14, 46)
      resize.observe(current)
      window.addEventListener('keydown', escape)
      document.addEventListener('pointerlockchange', lockChanged)
      document.addEventListener('mousemove', look)
      current.addEventListener('wheel', zoom, { passive: false })
      sun.position.set(4, 8, 3)
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 90 })
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias = .035
      sun.position.set(19, 34, 16)
      scene.add(sun, sun.target, new HemisphereLight(0xe0f5ff, 0xbda88a, 1.7))

      Promise.all([
        loader.loadAsync('/assets/nvidra-repair-drone/controls.glb'),
        loader.loadAsync('/assets/nvidra-argus/argus.glb'),
        loader.loadAsync('/assets/nvidra-repair-drone/wreck.glb'),
        loader.loadAsync('/assets/nvidra-argus/wreck.glb'),
        loader.loadAsync('/assets/ashfall/district.glb')
      ]).then(([repair, argus, repairWreck, argusWreck, { scene: district }]) => {
        const models = { 'Repair Drone': repair, Argus: argus }
        const wrecks = { 'Repair Drone': repairWreck.scene, Argus: argusWreck.scene }
        const steps = audio.current
        const motor = torso.current
        let previous = performance.now()
        const disposeAssets = () => {
          for (const asset of [district, repair.scene, argus.scene, repairWreck.scene, argusWreck.scene]) {
            asset.traverse(part => {
              if (part instanceof Mesh) {
                part.geometry.dispose()
                part.material.dispose()
              }
              if (part instanceof SkinnedMesh) {
                part.skeleton.dispose()
              }
            })
          }
        }

        if (active && steps && motor) {
          const tracks = { Quick: quick, Heavy: spin, Pulse: pulse, Dash: dash, Jump: jump, Landing: landing }
          const damage = createDamageVisuals(scene)
          let selected = robot
          let drone = models[selected].scene
          const spawnSquad = () => createEnemySquad({
            damage, wreck: wrecks.Argus,
            scene, model: argus.scene, animations: argus.animations, bounds, duel, district, play: playSound, effectsVolume, audible
          })
          let squad = spawnSquad()
          const sensor = argus.scene.getObjectByName('Sensor')
          const bindRobot = (name: Robot) => {
            effects.current = name === 'Argus' && sensor ? createArgusEffects({
              duel, targets: squad.members, ammo, scene, sensor, district, aim: camera,
              damage: duel.hitEnemy, onShot: feedback.shot, play: playSound, effectsVolume, audible
            }) : undefined

            return createPlayerController({
              scene, touch, effects: effects.current,
              robot: name, drone, animations: models[name].animations, camera, canvas: current, steps,
              onContact: action => squad.strike(drone, action),
              onActionSound: action => {
                const track = action ? tracks[action].current : null

                actionSound.current?.pause()
                actionSound.current = null
                if (track && audible()) {
                  actionSound.current = track
                  track.currentTime = 0
                  playEffect(track)
                }
              },
              onStep: rate => {
                if (audible()) {
                  // The second half of the one-second clip contains one complete footfall.
                  steps.playbackRate = rate
                  steps.currentTime = .5
                  playEffect(steps)
                }
              },
              onWalk: moving => {
                if (name === 'Repair Drone') {
                  walking.current = moving
                  syncSound(moving && audible())
                }
              }
            })
          }

          let controller = bindRobot(selected)
          const turn = createTurnSound(motor, playSound)

          const stopAudio = () => {
            squad.silence()
            turn.stop()
            effects.current?.silence()
            walking.current = false
            steps.pause()
            actionSound.current?.pause()
            actionSound.current = null
          }

          let playing = false
          let nextSave = 0
          const save = () => {
            if (playing) {
              const game = duel.over ? null : {
                player: { x: drone.position.x, z: drone.position.z, yaw: 2 * Math.atan2(drone.quaternion.y, drone.quaternion.w) },
                enemies: squad.members.map(({ model: { position, quaternion } }) => ({
                  x: position.x, z: position.z, yaw: 2 * Math.atan2(quaternion.y, quaternion.w)
                })),
                health: { player: duel.playerHp, enemies: squad.members.map(({ hp }) => hp) },
                ammo: ammo.getSnapshot(), yaw, pitch, distance
              }

              if (storage.save(game) === false) {
                setStorageError(true)
              }
              playing = game !== null
              nextSave = performance.now() + 2000
            }
          }
          const onVisibility = () => {
            if (document.hidden) {
              pause()
            }
          }

          silenceEnemy.current = () => squad.silence()
          turnSound.current = turn
          touchAction.current = (action, pressed) => {
            if (speed.current > 0) {
              controller.action(action, pressed)
            }
          }
          checkpoint.current = save
          window.addEventListener('pagehide', save)
          document.addEventListener('visibilitychange', onVisibility)
          restart.current = saved => {
            stopAudio()
            controller.dispose()
            squad.dispose()
            damage.reset()
            drone.visible = true
            duel.reset(saved?.health)
            feedback.reset(saved?.health)
            ammo.reset(saved?.ammo)
            drone.position.set(saved?.player.x ?? 0, GROUND_Y, saved?.player.z ?? 0)
            drone.rotation.set(0, saved?.player.yaw ?? 0, 0)
            sun.target.position.copy(drone.position).setY(0)
            sun.position.set(19, 34, 16).add(sun.target.position)
            yaw = saved?.yaw ?? Math.PI
            pitch = saved?.pitch ?? .2
            distance = saved?.distance ?? 8
            speed.current = 1
            syncMusic()
            previous = performance.now()
            setMenu(null)
            squad = spawnSquad()
            if (saved) {
              saved.enemies.forEach(({ x, z, yaw }, id) => squad.members[id]?.restore(x, z, yaw))
              squad.update(drone.position, 0)
            }
            controller = bindRobot(selected)
            playing = true
            save()
            follow(drone.position)
            current.focus({ preventScroll: true })
            if (touch === undefined) {
              void current.requestPointerLock?.()?.catch(() => current.focus())
            }
          }
          selectRobot.current = name => {
            const next = models[name].scene

            if (AVAILABLE_ROBOTS.includes(name) && next !== drone) {
              stopAudio()
              controller.dispose()
              selected = name
              next.position.copy(drone.position)
              next.quaternion.copy(drone.quaternion)
              scene.remove(drone)
              drone = next
              controller = bindRobot(name)
              scene.add(drone)
              setRobot(name)
              try {
                localStorage.setItem(ROBOT_KEY, name)
              } catch {
                // Storage may be unavailable in private browsing.
              }
            }
            current.focus({ preventScroll: true })
          }
          release = () => {
            window.removeEventListener('pagehide', save)
            document.removeEventListener('visibilitychange', onVisibility)
            touchAction.current = null
            checkpoint.current = null
            stopAudio()
            restart.current = null
            damage.dispose()
            squad.dispose()
            effects.current = undefined
            selectRobot.current = null
            silenceEnemy.current = null
            turnSound.current = null
            controller.dispose()
            disposeAssets()
          }
          drone.position.y = GROUND_Y
          for (const model of [repair, argus, repairWreck, argusWreck]) {
            model.scene.traverse(part => {
              part.castShadow = true
            })
          }
          district.traverse(part => {
            part.castShadow = true
            part.receiveShadow = true
          })
          scene.add(district, drone)
          follow(drone.position)
          setStatus('')
          renderer.setAnimationLoop(now => {
            const delta = Math.max(0, Math.min((now - previous) / 1000, 0.1))
            const { playerHp } = duel
            let displacement: Vector3

            if (speed.current > 0) {
              if (touch && (touch.yawDelta !== 0 || touch.pitchDelta !== 0)) {
                const scale = preferences.current.touchSensitivity * touchScale

                yaw += touch.yawDelta * scale
                pitch = MathUtils.clamp(pitch + touch.pitchDelta * scale, -.25, 1.18)
                touch.yawDelta = 0
                touch.pitchDelta = 0
              }
              feedback.update(delta)
            }
            displacement = controller.update(delta, speed.current === 0 || duel.defeated)

            previous = now
            if (speed.current > 0 && duel.over === false) {
              squad.separate(drone.position, displacement, selected === 'Argus' ? 2 : 2.9)
            }
            bounds.constrain(drone.position, displacement)
            follow(drone.position, controller.cameraOffset)
            if (speed.current > 0 && duel.defeated === false) {
              const turnSpeed = controller.turnTowardsAim(aimPoint, delta)

              if (touch || document.pointerLockElement === current || displacement.lengthSq() > 0) {
                duel.start()
              }
              squad.update(drone.position, delta)
              if (duel.playerHp < playerHp) {
                controller.reactToHit()
              }
              hud.update(drone.position, squad.members, displacement.lengthSq() > 0, controller.dashTime)
              if (audible() && drone === argus.scene) {
                turn.update(turnSpeed, delta, effectsVolume())
              }
            }
            if (playing && speed.current > 0 && (duel.over || now >= nextSave)) {
              save()
            }
            if (duel.defeated && drone.visible) {
              drone.position.y = GROUND_Y
              damage.destroy(drone, wrecks[selected])
              speed.current = 0
              music.current?.pause()
              stopAudio()
              if (document.pointerLockElement === current) {
                document.exitPointerLock()
              }
            }
            if (speed.current > 0 || duel.defeated) {
              damage.update(delta, drone, duel.playerHp, selected === 'Argus' ? 2.45 : 1.92, squad.members)
            }
            sun.position.add(displacement)
            sun.target.position.add(displacement)
            renderer.render(scene, camera)
          })
        } else {
          disposeAssets()
        }
      }).catch(() => {
        if (active) {
          setStatus('Не удалось загрузить карту или робота')
        }
      })

      return () => {
        active = false
        renderer.setAnimationLoop(null)
        resize.disconnect()
        window.removeEventListener('keydown', escape)
        document.removeEventListener('pointerlockchange', lockChanged)
        document.removeEventListener('mousemove', look)
        current.removeEventListener('wheel', zoom)
        if (document.pointerLockElement === current) {
          document.exitPointerLock()
        }
        release()
        sun.shadow.dispose()
        hud.dispose()
        renderer.dispose()
      }
    }
  }, [])

  return <>
    {musicUrl && <audio ref={music} loop preload="none" src={musicUrl} />}
    <audio ref={audio} loop={robot === 'Repair Drone'} preload="auto"
      src={robot === 'Argus' ? '/assets/nvidra-argus/steps.wav' : '/assets/nvidra-repair-drone/steps.wav'} />
    <audio ref={torso} loop preload="auto" src="/assets/nvidra-argus/torso-turn.wav" />
    <audio ref={dash} preload="auto" src="/assets/nvidra-argus/dash.wav" />
    <audio ref={jump} preload="auto" src="/assets/nvidra-argus/jump.wav" />
    <audio ref={landing} preload="auto" src="/assets/nvidra-argus/landing.wav" />
    <audio ref={quick} preload="auto" src="/assets/nvidra-repair-drone/quick.wav" />
    <audio ref={spin} preload="auto" src="/assets/nvidra-repair-drone/spin.wav" />
    <audio ref={pulse} preload="auto" src="/assets/nvidra-repair-drone/pulse.wav" />
    {status && <div className="load-status" role="status">
      {status}
      <button onClick={onLeave}>На сайт</button>
    </div>}
    {status === '' && paused === false && defeated === false &&
      <button className="open-pause" aria-label="Пауза" onClick={pause}
        onPointerDown={event => {
          // A second finger may not generate a click while the joystick is held.
          if (event.pointerType === 'touch') {
            event.preventDefault()
            pause()
          }
        }}>
        {touch ? 'Ⅱ' : 'Ⅱ　ESC'}
      </button>}
    {status === '' && paused && <GameMenu
      onLeave={onLeave} musicAvailable={Boolean(musicUrl)} canContinue={canContinue}
      onMainMenu={menu === 'pause' ? () => setMenu('main') : undefined}
      onContinue={menu === 'start' ? () => restart.current?.(saved ?? undefined) : resume}
      onNew={() => restart.current?.()} settings={settings} onSettings={changeSettings}>
      <div role="group" aria-label="Модель робота">
        {ROBOTS.map(name => (
          <button key={name} disabled={Boolean(status) || defeated || AVAILABLE_ROBOTS.includes(name) === false}
            aria-pressed={robot === name}
            onClick={() => selectRobot.current?.(name)}>{name}</button>
        ))}
      </div>
      <span>{touch ? 'Джойстик слева · Свайп для прицела · Удерживай огонь и веди пальцем для стрельбы' : CONTROLS[robot]}</span>
      {soundError && <span role="alert">Не удалось воспроизвести звук</span>}
    </GameMenu>}
    {storageError && <div className="storage-error" role="alert">Не удалось сохранить данные в браузере</div>}
    <div className={touch ? 'viewport touch-mode' : 'viewport'}>
      {document.fullscreenEnabled && <FullscreenButton />}
      {touch && status === '' && !paused && !defeated &&
        <TouchControls input={touch} onAction={(action, pressed) => touchAction.current?.(action, pressed)} />}
      <canvas tabIndex={0} ref={canvas} />
      {showHud && robot === 'Argus' && <ArgusHud ammo={ammo} active={paused === false && defeated === false} />}
      {status === '' && showHud && <DuelHud health={health} restart={() => restart.current?.()} />}
      <div ref={overlay} className="combat-hud" aria-hidden="true" hidden={Boolean(status) || paused || defeated} />
    </div>
  </>
}
