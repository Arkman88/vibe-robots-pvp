import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  MathUtils, DirectionalLight, Fog, HemisphereLight, Vector3,
  PerspectiveCamera, Scene,
  WebGLRenderer
} from 'three'
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { createCombatModules } from '../combat/createCombatModules'
import { createModuleEffects } from '../effects/createModuleEffects'
import { createModuleRack } from '../robots/argus/createModuleRack'
import { ModuleHud } from '../ui/ModuleHud'
import { createBattleEnding } from './createBattleEnding'
import { argusStats } from '../career/argusStats'
import { BASIC_LOADOUT, type Loadout } from '../career/loadout'
import { AIM_METERS } from '../robots/argus/weapons/primaryWeapons'
import { createBlitz } from '../career/createBlitz'
import { CAMPAIGN, type Mission } from '../career/campaign'
import { career } from '../career/career'
import { createRepairKit } from '../career/createRepairKit'
import { DUEL_MISSION } from '../career/duelMission'
import { CareerMenu, type CareerOutcome } from '../ui/CareerMenu'
import { argusSoundUrl } from '../audio/argusSoundUrl'
import { TouchControls } from '../ui/TouchControls'
import { createTouchInput, type TouchAction } from '../player/createTouchInput'
import { DEFAULT_DIFFICULTY, type Battle } from '../ai/difficulty'
import { RobotSetup } from '../ui/RobotSetup'
import { robotStorage, type RobotProfile } from '../storage/robotProfile'
import { GameMenu, type Section } from '../ui/GameMenu'
import { createGameStorage, type SaveGame, type Settings } from '../storage/createGameStorage'
import { createCombatHud } from '../ui/createCombatHud'
import { createCombatFeedback } from '../combat/createCombatFeedback'
import { createDamageVisuals } from '../effects/createDamageVisuals'
import { createDuel, ENEMY_MAX_HP, type Health, MAX_HP } from '../combat/createDuel'
import { GROUND_Y, SPAWNS } from '../maps/ashfall/ashfallLayout'
import { createEnemySquad } from '../ai/createEnemySquad'
import { DuelHud } from '../ui/DuelHud'
import { FullscreenButton } from '../ui/FullscreenButton'
import { ArgusHud } from '../ui/ArgusHud'
import { createArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { createPlayerController } from '../player/createPlayerController'
import { createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { createTurnSound } from '../audio/createTurnSound'
import { loadAshfallAssets } from '../maps/ashfall/loadAshfallAssets'
import { createAshfallBounds } from '../maps/ashfall/createAshfallBounds'

const [musicUrl] = Object.values(import.meta.glob<string>('../audio/ashfall.{wav,mp3,ogg}', {
  eager: true, query: '?url', import: 'default'
}))
const storage = createGameStorage(SPAWNS.length)
const CAMERA_PIVOT_HEIGHT = 1.85
const SHOULDER_OFFSET = 1.35
const CAMERA_LIFT = 2.25

const CONTROLS = 'WASD · Shift — рывок · Space — прыжок · ЛКМ — пулемёт · ПКМ — ракета · R — перезарядка · Колесо — масштаб'

type SceneProps = { onLeave: () => void, touchMode: boolean, blocked: boolean }

export const NvidraScene = ({ onLeave, touchMode, blocked }: SceneProps) => {
  const [health, setHealth] = useState<Health>(() => ({ player: MAX_HP, enemies: SPAWNS.map(() => ENEMY_MAX_HP) }))
  const [robotProfile, setRobotProfile] = useState<RobotProfile | undefined>(robotStorage.read)
  const [editingRobot, setEditingRobot] = useState(false)
  const [asset, setAsset] = useState<GLTF>()
  const [maxHp, setMaxHp] = useState(MAX_HP)
  const [damageEvent, setDamageEvent] = useState(0)
  const [wave, setWave] = useState('')
  const [inCareer, setInCareer] = useState(false)
  const guards = health.enemies.slice(1).filter(hp => hp > 0).length
  const objective = inCareer && health.enemies.length === 3
    ? guards ? 'Щит Коменданта · Осталось Разведчиков ' + guards : 'Щит снят · Уничтожь Коменданта'
    : wave
  const over = health.player === 0 || (!health.waiting && health.enemies.every(hp => hp === 0))
  const restart = useRef<((battle: Battle, saved?: SaveGame, attemptId?: string, loadout?: Loadout, mission?: Mission) => void) | null>(null)
  const checkpoint = useRef<(() => void) | null>(null)
  const [touch] = useState(() => touchMode ? createTouchInput() : undefined)
  const touchAction = useRef<((action: TouchAction, pressed: boolean) => void) | null>(null)
  const [saved, setSaved] = useState(storage.load)
  const [section, setSection] = useState<Section>()
  const careerOpen = section !== undefined
  const [outcome, setOutcome] = useState<CareerOutcome>()
  const [kitAvailable, setKitAvailable] = useState(false)
  const [battle, setBattle] = useState<Battle>(() => ({
    count: saved?.enemies.length ?? SPAWNS.length,
    difficulty: saved?.difficulty ?? DEFAULT_DIFFICULTY
  }))
  const [menu, setMenu] = useState<'start' | 'pause' | 'main' | 'result' | null>('start')
  const returnToMenu = () => {
    const game = storage.load()

    setSaved(game)
    setBattle({ count: game?.enemies.length ?? SPAWNS.length, difficulty: game?.difficulty ?? DEFAULT_DIFFICULTY })
    setMenu('start')
    setInCareer(false)
    setSection(undefined)
    setOutcome(undefined)
  }
  const paused = menu !== null
  const showHud = over === false && (menu === null || menu === 'pause')
  const canContinue = menu === 'start' ? saved !== null : menu === 'pause' || (health.player > 0 && health.enemies.some(hp => hp > 0))
  const [storageError, setStorageError] = useState(false)
  const [settings, setSettings] = useState(storage.settings)
  const preferences = useRef(settings)
  const [modules] = useState(createCombatModules)
  const [ammo] = useState(createArgusAmmo)
  const overlay = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const speed = useRef(0)
  const audio = useRef<HTMLAudioElement>(null)
  const torso = useRef<HTMLAudioElement>(null)
  const effects = useRef<ReturnType<typeof createArgusEffects> | undefined>(undefined)
  const silenceEnemy = useRef<(() => void) | null>(null)
  const turnSound = useRef<ReturnType<typeof createTurnSound> | null>(null)
  const dash = useRef<HTMLAudioElement>(null)
  const jump = useRef<HTMLAudioElement>(null)
  const landing = useRef<HTMLAudioElement>(null)
  const actionSound = useRef<HTMLAudioElement | null>(null)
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

  const pause = () => {
    if (speed.current > 0 && restart.current) {
      speed.current = 0
      music.current?.pause()
      effects.current?.silence()
      silenceEnemy.current?.()
      turnSound.current?.stop()
      actionSound.current?.pause()
      audio.current?.pause()
      checkpoint.current?.()
      setMenu('pause')
      if (document.pointerLockElement === canvas.current) {
        document.exitPointerLock()
      }
    }
  }

  useLayoutEffect(() => {
    if (blocked) {
      pause()
      touch?.reset()
    }
  }, [blocked, touch])

  const resume = () => {
    const { current } = actionSound

    speed.current = 1
    setMenu(null)
    syncMusic()
    if (current && audible() && current.ended === false) {
      playEffect(current)
    }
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
    const camera = new PerspectiveCamera(58, 1, 0.1, AIM_METERS)
    const sun = new DirectionalLight(0xffe4ba, 3)
    const feedback = createCombatFeedback(SPAWNS.length)
    const duel = createDuel((health, id) => {
      feedback.record(health, id)
      setHealth(health)
    }, battle.count, modules)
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

      loadAshfallAssets(loader).then(({ district, argus, roster, equipment, disposeAssets }) => {
        const steps = audio.current
        const motor = torso.current
        let previous = performance.now()

        if (active && steps && motor) {
          const tracks = { Dash: dash, Jump: jump, Landing: landing }
          const damage = createDamageVisuals(scene)
          const blitz = createBlitz(scene, setWave)
          let mission: Mission = '01'
          let elapsed = 0
          let healed = false
          const kit = createRepairKit(scene, duel)
          let stats = argusStats(BASIC_LOADOUT)
          let attempt: string | undefined
          let ending: ReturnType<typeof createBattleEnding> | undefined
          let { difficulty } = battle
          const { model } = argus
          const player = model.scene
          const rack = createModuleRack(player, equipment)
          const moduleEffects = createModuleEffects(scene, player, rack.emitter, modules, duel)
          const spawnSquad = () => createEnemySquad({
            difficulty, damage, scene, bounds, duel, district, play: playSound, effectsVolume, audible,
            roster: mission === '03' ? [roster[2], roster[1], roster[1]] : mission === '02' ? [roster[1]] : roster
          })
          let squad = spawnSquad()
          const sensor = player.getObjectByName('Sensor')
          const bindPlayer = () => {
            effects.current = sensor ? createArgusEffects({
              duel, targets: squad.members, ammo, scene, sensor, district, aim: camera,
              onPrimaryHit: stats.modules.includes('Satellite') ? moduleEffects.primaryHit : undefined,
              damage: duel.hitEnemy, onShot: rocket => feedback.shot(rocket, stats.weapon === 'Pulse'), play: playSound, effectsVolume, audible
            }) : undefined

            return createPlayerController({
              onModule: () => {
                if (speed.current > 0 && duel.over === false && modules.activate()) {
                  duel.start()
                }
              },
              scene, touch, dashSeconds: stats.dashSeconds, effects: effects.current,
              model: player, animations: model.animations, camera, canvas: current,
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
              }
            })
          }

          let controller = bindPlayer()
          const turn = createTurnSound(motor, playSound)

          const stopAudio = () => {
            squad.silence()
            turn.stop()
            effects.current?.silence()
            steps.pause()
            actionSound.current?.pause()
            actionSound.current = null
          }

          let savingSkirmish = false
          let nextSave = 0
          const save = () => {
            if (savingSkirmish) {
              const game = duel.over ? null : {
                difficulty,
                player: { x: player.position.x, z: player.position.z, yaw: 2 * Math.atan2(player.quaternion.y, player.quaternion.w) },
                enemies: squad.members.map(({ model: { position, quaternion } }) => ({
                  x: position.x, z: position.z, yaw: 2 * Math.atan2(quaternion.y, quaternion.w)
                })),
                health: { player: duel.playerHp, enemies: squad.members.map(({ hp }) => hp) },
                ammo: ammo.getSnapshot(), yaw, pitch, distance
              }

              if (storage.save(game) === false) {
                setStorageError(true)
              }
              savingSkirmish = game !== null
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
          restart.current = (nextBattle, saved, attemptId, loadout = BASIC_LOADOUT, selected = '01') => {
            mission = selected
            elapsed = 0
            healed = false
            stats = argusStats(loadout)
            setMaxHp(stats.maxHp)
            ending?.reset()
            ending = undefined
            attempt = attemptId
            setInCareer(Boolean(attempt))
            setSection(undefined)
            setOutcome(undefined)
            setKitAvailable(Boolean(attempt))
            kit.reset(Boolean(attempt))
            blitz.reset(mission === '02', stats.modules)
            stopAudio()
            controller.dispose()
            squad.dispose()
            damage.reset()
            player.visible = true
            difficulty = nextBattle.difficulty
            setBattle(nextBattle)
            setDamageEvent(0)
            duel.reset(saved?.health, nextBattle.count, stats.maxHp, attempt ? mission : undefined)
            modules.reset(stats.modules.find(id => id !== 'Capacitor'), stats.moduleCooldownFactor)
            moduleEffects.clear()
            hud.reset()
            feedback.reset(saved?.health, stats.maxHp)
            ammo.reset(saved?.ammo, stats.weapon)
            player.position.set(saved?.player.x ?? 0, GROUND_Y, saved?.player.z ?? 0)
            player.rotation.set(0, saved?.player.yaw ?? 0, 0)
            sun.target.position.copy(player.position).setY(0)
            sun.position.set(19, 34, 16).add(sun.target.position)
            yaw = saved?.yaw ?? Math.PI
            pitch = saved?.pitch ?? .2
            distance = saved?.distance ?? 8
            speed.current = 1
            syncMusic()
            previous = performance.now()
            setMenu(null)
            rack.detach()
            squad = spawnSquad()
            if (mission === '02') {
              squad.members[0]?.restore(0, 14, Math.PI)
            }
            rack.show(stats.modules, Boolean(attempt), attempt ? career.read()?.badges : undefined)
            if (saved) {
              saved.enemies.forEach(({ x, z, yaw }, id) => squad.members[id]?.restore(x, z, yaw))
              squad.update(player.position, 0)
            }
            controller = bindPlayer()
            savingSkirmish = attempt === undefined
            save()
            follow(player.position)
            current.focus({ preventScroll: true })
            if (touch === undefined) {
              void current.requestPointerLock?.()?.catch(() => current.focus())
            }
          }
          release = () => {
            window.removeEventListener('pagehide', save)
            document.removeEventListener('visibilitychange', onVisibility)
            touchAction.current = null
            checkpoint.current = null
            stopAudio()
            restart.current = null
            rack.dispose()
            moduleEffects.dispose()
            kit.dispose()
            blitz.dispose()
            damage.dispose()
            squad.dispose()
            effects.current = undefined
            silenceEnemy.current = null
            turnSound.current = null
            controller.dispose()
            disposeAssets()
          }
          player.position.y = GROUND_Y
          district.traverse(part => {
            part.castShadow = true
            part.receiveShadow = true
          })
          scene.add(district, player)
          follow(player.position)
          rack.show([], false)
          setAsset(model)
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
              modules.update(delta)
              if (attempt) {
                elapsed += delta
              }
            }
            displacement = controller.update(delta, speed.current === 0 || duel.defeated, blitz.walkFactor)

            previous = now
            if (speed.current > 0 && duel.over === false) {
              squad.separate(player.position, displacement, 2)
            }
            bounds.constrain(player.position, displacement)
            follow(player.position, controller.cameraOffset)
            if (speed.current > 0 && duel.defeated === false) {
              const turnSpeed = controller.turnTowardsAim(aimPoint, delta)

              if (touch || document.pointerLockElement === current || displacement.lengthSq() > 0) {
                duel.start()
              }
              squad.update(player.position, delta)
              if (duel.playerHp < playerHp) {
                setDamageEvent(value => value + 1)
                controller.reactToHit()
              }
              if (mission === '02' && (duel.active || duel.waiting)) {
                const spawn = blitz.update(player.position, delta, duel.waiting, duel.playerHp < playerHp)

                if (spawn !== undefined) {
                  effects.current?.clear()
                  duel.nextWave()
                  squad.replaceScout(spawn)
                }
              }
              if (attempt && kit.update(player.position, delta)) {
                healed = true
                setKitAvailable(false)
              }
              hud.update(player.position, squad.members, displacement.lengthSq() > 0, controller.dashTime)
              squad.updateLod(camera)
              if (stats.modules.length > 0) {
                moduleEffects.update(delta)
              }
              if (audible()) {
                turn.update(turnSpeed, delta, effectsVolume())
              }
            }
            if (savingSkirmish && speed.current > 0 && (duel.over || now >= nextSave)) {
              save()
            }
            if (duel.over && ending === undefined) {
              const victory = duel.defeated === false
              const mastered = victory && (mission === '03' ? !healed : mission === '02' ? blitz.mastered : duel.playerHp >= stats.maxHp * .7)
              const performance = { seconds: Math.max(.001, elapsed), mastered }
              const report = attempt && { id: attempt, victory, mission, performance }

              if (report) {
                career.finish(report.id, victory, performance)
              }
              if (duel.defeated) {
                player.position.y = GROUND_Y
                damage.destroy(player, argus.wreck)
              }
              speed.current = 0
              music.current?.pause()
              stopAudio()
              moduleEffects.clear()
              effects.current?.clear()
              for (const enemy of squad.members) {
                enemy.clearEffects()
              }
              if (document.pointerLockElement === current) {
                document.exitPointerLock()
              }
              ending = createBattleEnding(current, () => {
                if (report) {
                  setOutcome(report)
                  setSection('story')
                }
                setMenu('result')
              })
            }
            if (speed.current > 0 || ending?.active) {
              ending?.update(delta)
              damage.update(delta, player, duel.playerHp, 2.45, squad.members, stats.maxHp)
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
    <audio ref={audio} preload="auto" src={argusSoundUrl('steps')} />
    <audio ref={torso} loop preload="auto" src={argusSoundUrl('torso-turn')} />
    <audio ref={dash} preload="auto" src={argusSoundUrl('dash')} />
    <audio ref={jump} preload="auto" src={argusSoundUrl('jump')} />
    <audio ref={landing} preload="auto" src={argusSoundUrl('landing')} />
    {status && <div className="load-status" role="status">
      {status}
      <button onClick={onLeave}>На сайт</button>
    </div>}
    {status === '' && paused === false && over === false &&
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
    {status === '' && careerOpen && asset && <CareerMenu section={section} asset={asset} difficulty={battle.difficulty} outcome={outcome}
      onBack={outcome ? returnToMenu : () => setSection(undefined)}
      onStart={(difficulty, id, loadout, mission) => restart.current?.({ difficulty, count: CAMPAIGN[mission].count }, undefined, id, loadout, mission)} />}
    {status === '' && menu === 'result' && careerOpen === false && <header className="pause-menu">
      <strong>ASHFALL　/　СХВАТКА</strong>
      <h2 role="status">{health.player === 0 ? 'Поражение' : 'Победа'}</h2>
      <button className="resume" onClick={() => restart.current?.(battle)}>Начать заново</button>
      <button onClick={() => setMenu('main')}>В главное меню</button>
    </header>}
    {status === '' && asset && (!robotProfile || editingRobot) && <RobotSetup asset={asset} profile={robotProfile}
      onBack={robotProfile ? () => setEditingRobot(false) : onLeave}
      onSelect={selected => {
        setRobotProfile(selected)
        setEditingRobot(false)
      }} />}
    {status === '' && robotProfile && !editingRobot && paused && menu !== 'result' && careerOpen === false && <GameMenu
      robotName={robotProfile.name} onEditRobot={() => setEditingRobot(true)}
      onCareer={menu === 'pause' ? undefined : setSection}
      onLeave={onLeave} musicAvailable={Boolean(musicUrl)} canContinue={canContinue}
      onMainMenu={menu === 'pause' ? inCareer ? returnToMenu : () => setMenu('main') : undefined}
      onContinue={menu === 'start' ? () => restart.current?.(battle, saved ?? undefined) : resume}
      battle={battle} onNew={next => restart.current?.(next)} settings={settings} onSettings={changeSettings}>
      <span>{touch ? 'Джойстик слева · Свайп для прицела · Удерживай огонь и веди пальцем для стрельбы' : CONTROLS}</span>
      {soundError && <span role="alert">Не удалось воспроизвести звук</span>}
    </GameMenu>}
    {storageError && <div className="storage-error" role="alert">Не удалось сохранить данные в браузере</div>}
    <div className={touch ? 'viewport touch-mode' : 'viewport'}>
      {document.fullscreenEnabled && (paused || over === false) && <FullscreenButton />}
      {touch && status === '' && paused === false && over === false &&
        <TouchControls input={touch} onAction={(action, pressed) => touchAction.current?.(action, pressed)} />}
      <canvas tabIndex={0} ref={canvas} />
      {inCareer && showHud && menu === null && (objective || (kitAvailable && health.player < maxHp / 2)) &&
        <div className="career-hint" role="status">{objective}
          {kitAvailable && health.player < maxHp / 2 && <div>✚ Аптечка на западе · +{DUEL_MISSION.kit.hp} HP</div>}
        </div>}
      {inCareer && showHud && paused === false && <ModuleHud modules={modules} touch={Boolean(touch)}
        activate={() => touchAction.current?.('module', true)} />}
      {showHud && <ArgusHud ammo={ammo} active={paused === false && over === false} />}
      {status === '' && showHud && <DuelHud robotName={robotProfile?.name} health={health} maxHp={maxHp} damageEvent={damageEvent} />}
      <div ref={overlay} className="combat-hud" aria-hidden="true" hidden={Boolean(status) || paused || over} />
    </div>
  </>
}
