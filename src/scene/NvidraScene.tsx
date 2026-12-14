import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  MathUtils, DirectionalLight, Fog, HemisphereLight, Vector3,
  Group, PerspectiveCamera, Scene,
  WebGLRenderer
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { THIRD_PERSON } from '../player/thirdPersonCamera'
import { createActivity } from '../analytics/createActivity'
import { recordVisit } from '../analytics/recordVisit'
import { createCombatModules } from '../combat/createCombatModules'
import { createModuleEffects } from '../effects/createModuleEffects'
import { createModuleRack } from '../robots/argus/createModuleRack'
import { ModuleHud } from '../ui/ModuleHud'
import { createBattleEnding } from './createBattleEnding'
import { argusStats } from '../career/argusStats'
import { BASIC_LOADOUT, type Loadout } from '../career/loadout'
import { AIM_METERS } from '../robots/argus/weapons/primaryWeapons'
import { createOperation } from '../career/createOperation'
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
import { useRobotProfile } from '../storage/useRobotProfile'
import { GameMenu } from '../ui/GameMenu'
import { createGameStorage, type SaveGame, type Settings } from '../storage/createGameStorage'
import { createCombatHud } from '../ui/createCombatHud'
import { createCombatFeedback } from '../combat/createCombatFeedback'
import { createDamageVisuals } from '../effects/createDamageVisuals'
import { createDuel, ENEMY_MAX_HP, type Health, MAX_HP } from '../combat/createDuel'
import { GROUND_Y, SPAWNS } from '../maps/ashfall/ashfallLayout'
import { createEnemySquad } from '../ai/createEnemySquad'
import { DuelHud } from '../ui/DuelHud'
import { FullscreenButton } from '../ui/FullscreenButton'
import { DASH_SECONDS } from '../robots/argus/createArgusManeuver'
import { PRIMARY_WEAPONS } from '../robots/argus/weapons/primaryWeapons'
import { PvpTouchAmmo } from '../ui/PvpTouchAmmo'
import '../ui/pvpWeapons.css'
import { ArgusHud } from '../ui/ArgusHud'
import { createArgusAmmo } from '../robots/argus/weapons/createArgusAmmo'
import { createPlayerController } from '../player/createPlayerController'
import { createArgusEffects } from '../robots/argus/weapons/createArgusEffects'
import { createTurnSound } from '../audio/createTurnSound'
import { loadAshfallAssets } from '../maps/ashfall/loadAshfallAssets'
import { createCanyonSky } from '../maps/canyon/createCanyonSky'
import { createCanyonStream } from '../maps/canyon/createCanyonStream'
import { createPatrolSession } from '../combat/patrol/createPatrolSession'
import { hammerPhase } from '../combat/patrol/hammerPhase'
import { ROLES } from '../combat/patrol/canyonSquads'
import '../combat/patrol/tags.css'
import { createOutskirts } from '../maps/ashfall/createOutskirts'
import { createAshfallBounds } from '../maps/ashfall/createAshfallBounds'

const [musicUrl] = Object.values(import.meta.glob<string>('../audio/ashfall.ogg', {
  eager: true, query: '?url', import: 'default'
}))
const storage = createGameStorage(SPAWNS.length)

const CONTROLS = 'WASD · Shift — рывок · Space — прыжок · ЛКМ — пулемёт · ПКМ — ракета · Колесо — масштаб'

type SceneProps = { onLeave: () => void, touchMode: boolean, blocked: boolean }

export const NvidraScene = ({ onLeave, touchMode, blocked }: SceneProps) => {
  const [health, setHealth] = useState<Health>(() => ({ player: MAX_HP, enemies: SPAWNS.map(() => ENEMY_MAX_HP) }))
  const { robotProfile, select, synced } = useRobotProfile()
  const [editingRobot, setEditingRobot] = useState(false)
  const [assets, setAssets] = useState<Awaited<ReturnType<typeof loadAshfallAssets>>>()
  const [maxHp, setMaxHp] = useState(MAX_HP)
  const [damageEvent, setDamageEvent] = useState(0)
  const [wave, setWave] = useState('')
  const [activeMission, setActiveMission] = useState<Mission>()
  const inCareer = activeMission !== undefined
  const guards = health.enemies.slice(1).filter(hp => hp > 0).length
  const objective = activeMission === '03'
    ? guards ? 'Восточный штаб · Разведчиков ' + guards : 'Щит снят · Уничтожь Коменданта'
    : wave
  const over = health.player === 0 || (!health.waiting && health.enemies.every(hp => hp === 0))
  const restart = useRef<((battle: Battle, saved?: SaveGame, attemptId?: string, loadout?: Loadout, mission?: Mission, retry?: boolean) => void) | null>(null)
  const checkpoint = useRef<(() => void) | null>(null)
  const [touch] = useState(() => touchMode ? createTouchInput() : undefined)
  const touchAction = useRef<((action: TouchAction, pressed: boolean) => void) | null>(null)
  const [saved, setSaved] = useState(storage.load)
  const [careerOpen, setCareerOpen] = useState(false)
  const [outcome, setOutcome] = useState<CareerOutcome>()
  const labels = useRef<HTMLDivElement>(null)
  const retryPoint = useRef<(() => void) | null>(null)
  const [bossHp, setBossHp] = useState<number>()
  const [kitAvailable, setKitAvailable] = useState(false)
  const [battle, setBattle] = useState<Battle>(() => ({
    count: saved?.enemies.length ?? SPAWNS.length,
    difficulty: saved?.difficulty ?? DEFAULT_DIFFICULTY
  }))
  const [menu, setMenu] = useState<'start' | 'pause' | 'main' | 'checkpoint' | 'result' | null>('start')
  const returnToMenu = () => {
    const game = storage.load()

    setSaved(game)
    setBattle({ count: game?.enemies.length ?? SPAWNS.length, difficulty: game?.difficulty ?? DEFAULT_DIFFICULTY })
    setMenu('start')
    setActiveMission(undefined)
    setCareerOpen(false)
    setOutcome(undefined)
  }
  const paused = menu !== null
  const showHud = over === false && (menu === null || menu === 'pause')
  const [storageError, setStorageError] = useState(false)
  const [settings, setSettings] = useState(storage.settings)
  const preferences = useRef(settings)
  const [modules] = useState(createCombatModules)
  const [dashTenths, setDashTenths] = useState(0)
  const [dashDuration, setDashDuration] = useState(DASH_SECONDS)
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

  const [activity] = useState(createActivity)
  const watching = synced && status === '' && blocked === false

  useEffect(() => {
    if (watching) {
      return activity.watch()
    }
  }, [activity, watching])

  const entryRecorded = useRef(false)

  useEffect(() => {
    if (status === '' && blocked === false && entryRecorded.current === false) {
      entryRecorded.current = true
      recordVisit('game')
    }
  }, [status, blocked])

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
    const arena = createAshfallBounds()
    const campaignBounds = createAshfallBounds(true)
    let canyonBounds: ReturnType<typeof createAshfallBounds> | undefined
    const bounds = { ...arena }
    const target = new Vector3()
    const aimPoint = new Vector3()
    const viewDirection = new Vector3()
    const loader = new GLTFLoader()
    let active = true
    let release = () => {}

    const tags = labels.current

    if (current && overlay.current && tags) {
      const hud = createCombatHud(overlay.current, camera, feedback, bounds, Boolean(touch), setDashTenths)
      const lightMode = navigator.hardwareConcurrency <= 4 || (Boolean(touch) && devicePixelRatio >= 2)
      const renderer = new WebGLRenderer({ canvas: current, antialias: !lightMode })
      let yaw = Math.PI
      let pitch = THIRD_PERSON.pitch
      let distance = THIRD_PERSON.distance
      let touchScale = 0
      let locked = false
      const lockChanged = () => {
        const captured = document.pointerLockElement === current

        if (locked && captured === false) {
          pause()
        }
        locked = captured
      }
      const escape = (event: KeyboardEvent) => {
        const { code, repeat } = event

        if (code === 'Escape' && repeat === false) {
          event.preventDefault()
          pause()
        }
      }
      const look = ({ movementX, movementY }: MouseEvent) => {
        if (document.pointerLockElement === current && speed.current > 0) {
          yaw -= movementX * THIRD_PERSON.radiansPerPixel * preferences.current.sensitivity
          pitch = MathUtils.clamp(pitch + movementY * THIRD_PERSON.radiansPerPixel * preferences.current.sensitivity, THIRD_PERSON.minPitch, THIRD_PERSON.maxPitch)
        }
      }
      const zoom = (event: WheelEvent) => {
        event.preventDefault()
        distance = MathUtils.clamp(distance * Math.exp(event.deltaY * THIRD_PERSON.wheelScale), THIRD_PERSON.minDistance, THIRD_PERSON.maxDistance)
      }
      const follow = (position: Vector3, offset = 0) => {
        target.copy(position)
        target.y += THIRD_PERSON.pivotHeight + offset
        camera.rotation.set(-pitch + feedback.recoil, yaw, 0, 'YXZ')
        camera.position.set(THIRD_PERSON.shoulderOffset, THIRD_PERSON.lift, distance)
          .applyQuaternion(camera.quaternion).add(target)
        camera.position.y = Math.max(.35 + bounds.elevation(camera.position.z), camera.position.y)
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

      renderer.setPixelRatio(Math.min(devicePixelRatio, lightMode ? 1 : 2))
      renderer.setClearColor(0x839399)
      renderer.shadowMap.enabled = !lightMode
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

      loadAshfallAssets(loader).then(loaded => {
        const { district, roster, equipment, disposeAssets } = loaded
        const steps = audio.current
        const motor = torso.current
        let previous = performance.now()

        if (active && steps && motor) {
          const tracks = { Dash: dash, Jump: jump, Landing: landing }
          const damage = createDamageVisuals(scene)
          const world = new Group()
          const sky = createCanyonSky(scene)
          const stream = createCanyonStream(world)
          let canyon = false
          let patrol: ReturnType<typeof createPatrolSession> | undefined
          const combat = () => patrol?.battle ?? duel
          const playerHealth = () => patrol?.battle.hp ?? duel.playerHp
          const outskirts = createOutskirts()
          const operation = createOperation(scene, setWave)
          let mission: Mission = '01'
          let elapsed = 0
          let healed = false
          const kit = createRepairKit(scene, duel)
          let stats = argusStats(BASIC_LOADOUT)
          let attempt: string | undefined
          let ending: ReturnType<typeof createBattleEnding> | undefined
          let { difficulty } = battle
          const entry = roster[2]
          const player = entry.model
          const rack = createModuleRack(player, equipment)
          const moduleEffects = createModuleEffects(scene, player, rack.emitter, modules, {
            enemyHp: id => combat().enemyHp(id),
            hitEnemy: (attack, id) => combat().hitEnemy(attack, id)
          })
          const spawnSquad = () => createEnemySquad({
            mission: attempt ? mission : undefined,
            difficulty, damage, scene, bounds, duel, district: world, play: playSound, effectsVolume, audible,
            roster: canyon ? []
              : mission === '03' ? [roster[2], roster[1], roster[1]] : mission === '02' ? [roster[1]] : roster
          })
          let squad = spawnSquad()
          const sensor = player.getObjectByName('Sensor')
          const bindPlayer = () => {
            const { robot, animations } = entry

            effects.current = sensor ? createArgusEffects({
              duel: combat(), targets: patrol?.battle.targets ?? squad.members, ammo, scene, sensor, robot, district: world, aim: camera,
              onPrimaryHit: stats.modules.includes('Satellite') ? moduleEffects.primaryHit : undefined,
              damage: combat().hitEnemy, onShot: rocket => feedback.shot(rocket, stats.weapon === 'Pulse'), play: playSound, effectsVolume, audible
            }) : undefined

            return createPlayerController({
              onModule: () => {
                if (speed.current > 0 && combat().over === false) {
                  const activated = modules.activate()

                  if (activated && !patrol) {
                    duel.start()
                  }
                }
              },
              scene, touch, dashSeconds: stats.dashSeconds, effects: effects.current,
              model: player, animations, robot, camera, canvas: current,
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
                matchId: activity.matchId,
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
          restart.current = (nextBattle, saved, attemptId, loadout = BASIC_LOADOUT, selected = '01', retry = false) => {
            mission = selected
            if (retry === false) {
              elapsed = 0
              patrol?.dispose()
              patrol = undefined
            }
            retryPoint.current = null
            setBossHp(undefined)
            healed = false
            stats = argusStats(loadout)
            setMaxHp(stats.maxHp)
            setDashDuration(stats.dashSeconds)
            ending?.reset()
            ending = undefined
            attempt = attemptId
            setActiveMission(attempt ? mission : undefined)
            setCareerOpen(false)
            setOutcome(undefined)
            canyon = Boolean(attempt) && mission === '01'
            const hasKit = Boolean(attempt) && !canyon

            setKitAvailable(hasKit)
            kit.reset(hasKit)
            operation.reset(attempt ? mission : undefined, stats.modules)
            stream.clear()
            sky.show(canyon)
            sun.color.setHex(canyon ? 0xffcf94 : 0xffe4ba)
            outskirts.mesh.removeFromParent()
            if (canyon) {
              canyonBounds ??= createAshfallBounds('canyon')
              Object.assign(bounds, canyonBounds)
              district.removeFromParent()
            } else {
              Object.assign(bounds, attempt ? campaignBounds : arena)
              world.add(district)
              if (attempt) {
                district.add(outskirts.mesh)
              }
            }
            stopAudio()
            controller.dispose()
            squad.dispose()
            damage.reset()
            player.visible = true
            scene.add(player)
            difficulty = nextBattle.difficulty
            setBattle(nextBattle)
            setDamageEvent(0)
            duel.reset(saved?.health, nextBattle.count, stats.maxHp, attempt ? mission : undefined)
            modules.reset(stats.modules.find(id => id !== 'Capacitor'), stats.moduleCooldownFactor)
            moduleEffects.clear()
            hud.reset()
            feedback.reset(saved?.health, stats.maxHp)
            ammo.reset(saved?.ammo, stats.weapon)
            if (canyon && sensor) {
              if (retry && patrol) {
                patrol.battle.respawn(false)
              } else {
                patrol = createPatrolSession({
                  scene, camera, bounds, terrain: world, labels: tags, sensor,
                  campaign: { ammo, difficulty, recordHit: feedback.recordHit, maxHp: stats.maxHp, absorb: modules.absorb },
                  report: (message, hp, boss) => {
                    const encounter = patrol?.battle

                    setWave(message)
                    setBossHp(boss)
                    if (encounter) {
                      const enemies = encounter.targets.map(unit => encounter.victory ? 0 : unit.hp)

                      setHealth(previous => previous.player === hp && previous.enemies.length === enemies.length &&
                        enemies.every((value, id) => previous.enemies[id] === value) ? previous : { player: hp, enemies })
                    }
                  }
                })
              }
              retryPoint.current = () => restart.current?.(nextBattle, undefined, attemptId, loadout, selected, true)
            }
            const spawn = patrol?.battle.checkpoint ?? saved?.player
            const z = spawn?.z ?? 0

            player.position.set(spawn?.x ?? 0, GROUND_Y + bounds.elevation(z), z)
            if (canyon) {
              stream.update(z)
            }
            player.rotation.set(0, saved?.player.yaw ?? 0, 0)
            sun.target.position.copy(player.position).setY(0)
            if (canyon) {
              sun.position.set(11, 18, 34)
            } else {
              sun.position.set(19, 34, 16)
            }
            sun.position.add(sun.target.position)
            yaw = saved?.yaw ?? Math.PI
            pitch = saved?.pitch ?? THIRD_PERSON.pitch
            distance = saved?.distance ?? THIRD_PERSON.distance
            speed.current = 1
            syncMusic()
            previous = performance.now()
            setMenu(null)
            rack.detach()
            squad = spawnSquad()
            rack.show(stats.modules, Boolean(attempt), attempt ? career.read()?.badges : undefined)
            if (saved) {
              saved.enemies.forEach(({ x, z, yaw }, id) => squad.members[id]?.restore(x, z, yaw))
              squad.update(player.position, 0)
            }
            controller = bindPlayer()
            activity.start(Boolean(attempt), saved?.matchId)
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
            retryPoint.current = null
            patrol?.dispose()
            kit.dispose()
            operation.dispose()
            sky.dispose()
            stream.dispose()
            outskirts.dispose()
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
          world.add(district)
          scene.add(world, player)
          follow(player.position)
          rack.show([], false)
          setAssets(loaded)
          setStatus('')
          renderer.setAnimationLoop(now => {
            const delta = Math.max(0, Math.min((now - previous) / 1000, 0.1))
            const playerHp = playerHealth()
            let displacement: Vector3

            if (speed.current > 0) {
              if (touch && (touch.yawDelta !== 0 || touch.pitchDelta !== 0)) {
                const scale = preferences.current.touchSensitivity * touchScale

                yaw += touch.yawDelta * scale
                pitch = MathUtils.clamp(pitch + touch.pitchDelta * scale, THIRD_PERSON.minPitch, THIRD_PERSON.maxPitch)
                touch.yawDelta = 0
                touch.pitchDelta = 0
              }
              activity.advance(delta)
              feedback.update(delta)
              modules.update(delta)
              if (attempt) {
                elapsed += delta
              }
            }
            displacement = controller.update(delta, speed.current === 0 || playerHp === 0, operation.walkFactor)

            previous = now
            if (speed.current > 0 && combat().over === false) {
              if (patrol) {
                patrol.battle.separate(player.position, displacement)
              } else {
                squad.separate(player.position, displacement, 2)
              }
            }
            bounds.constrain(player.position, displacement)
            if (canyon) {
              stream.update(player.position.z)
            }
            follow(player.position, controller.cameraOffset)
            if (speed.current > 0 && playerHp > 0) {
              const turnSpeed = controller.turnTowardsAim(aimPoint, delta)

              if (!patrol && (touch || document.pointerLockElement === current || displacement.lengthSq() > 0)) {
                duel.start()
              }
              if (patrol) {
                patrol.update(player.position, delta)
              } else {
                squad.update(player.position, delta)
              }
              if (playerHealth() < playerHp) {
                setDamageEvent(value => value + 1)
                controller.reactToHit()
              }
              if (attempt && mission === '02' && (duel.active || duel.waiting)) {
                const spawn = operation.update(player.position, delta, duel.waiting, duel.playerHp < playerHp, yaw)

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
            if (speed.current > 0 && combat().over && ending === undefined) {
              const victory = combat().victory
              const retry = patrol && !victory
              const mastered = victory && (mission === '03' ? !healed : mission === '02' ? operation.mastered : playerHealth() >= stats.maxHp * .7)
              const performance = { seconds: Math.max(.001, elapsed), mastered }
              const report = !retry && attempt && { id: attempt, victory, mission, performance }

              activity.finish(victory)
              if (report) {
                career.finish(report.id, victory, performance)
              }
              if (duel.defeated) {
                player.position.y = GROUND_Y + bounds.elevation(player.position.z)
                damage.destroy(player, entry.wreck.clone())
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
                  setCareerOpen(true)
                }
                setMenu(retry ? 'checkpoint' : 'result')
              })
            }
            if (speed.current > 0 || ending?.active) {
              ending?.update(delta)
              damage.update(delta, player, playerHealth(), 2.45, squad.members, stats.maxHp)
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
    {status === '' && careerOpen && assets && <CareerMenu asset={assets.argus.model} difficulty={settings.difficulty} outcome={outcome}
      onBack={outcome ? returnToMenu : () => setCareerOpen(false)}
      onStart={(difficulty, id, loadout, mission) => restart.current?.({ difficulty, count: CAMPAIGN[mission].count }, undefined, id, loadout, mission)} />}
    {menu === 'checkpoint' && <header className="pause-menu">
      <h2 role="status">Аргус уничтожен</h2>
      <button className="resume" onClick={() => retryPoint.current?.()}>С контрольной точки</button>
      <button onClick={returnToMenu}>В главное меню</button>
    </header>}
    {status === '' && menu === 'result' && careerOpen === false && <header className="pause-menu">
      <strong>ASHFALL　/　СХВАТКА</strong>
      <h2 role="status">{health.player === 0 ? 'Поражение' : 'Победа'}</h2>
      <button className="resume" onClick={() => restart.current?.({ ...battle, difficulty: settings.difficulty })}>Начать заново</button>
      <button onClick={() => setMenu('main')}>В главное меню</button>
    </header>}
    {status === '' && assets && (!robotProfile || editingRobot) && <RobotSetup profile={robotProfile} synced={synced}
      onBack={robotProfile ? () => setEditingRobot(false) : onLeave}
      onSelect={(selected, saved) => {
        select(selected, saved)
        setEditingRobot(false)
      }} />}
    {status === '' && robotProfile && !editingRobot && paused && menu !== 'checkpoint' && menu !== 'result' && careerOpen === false && <GameMenu
      missionTitle={activeMission && CAMPAIGN[activeMission].title} robotName={robotProfile.name} onEditRobot={() => setEditingRobot(true)}
      onCareer={menu === 'pause' ? undefined : () => setCareerOpen(true)}
      onLeave={onLeave} musicAvailable={Boolean(musicUrl)}
      onMainMenu={menu === 'pause' ? inCareer ? returnToMenu : () => setMenu('main') : undefined}
      onContinue={resume}
      battle={battle} settings={settings} onSettings={changeSettings}>
      <span>{touch ? 'Джойстик слева · Свайп для прицела · Удерживай огонь и веди пальцем для стрельбы' : CONTROLS}</span>
      {soundError && <span role="alert">Не удалось воспроизвести звук</span>}
    </GameMenu>}
    {storageError && <div className="storage-error" role="alert">Не удалось сохранить данные в браузере</div>}
    <div className={touch ? 'viewport combat-panel touch-mode' : 'viewport combat-panel'}>
      {document.fullscreenEnabled && (paused || over === false) && <FullscreenButton />}
      {touch && status === '' && paused === false && over === false &&
        <TouchControls input={touch} fireLabel={PRIMARY_WEAPONS[ammo.weapon].name}
          fireMeter={<PvpTouchAmmo hud={{ ammo }} />}
          secondaryMeter={<PvpTouchAmmo hud={{ ammo }} secondaryDelay={0} />}
          onAction={(action, pressed) => touchAction.current?.(action, pressed)} />}
      <canvas tabIndex={0} ref={canvas} />
      <div className="patrol-tags" ref={labels} hidden={!inCareer || paused || over} />
      {inCareer && showHud && menu === null && (objective || (kitAvailable && health.player < maxHp / 2)) &&
        <div className="career-hint" role="status">{objective}
          {bossHp !== undefined && <div>Молот · Фаза {hammerPhase(bossHp)} · {bossHp} / {ROLES.hammer.hp} HP</div>}
          {kitAvailable && health.player < maxHp / 2 && <div>✚ Аптечка на западе · +{DUEL_MISSION.kit.hp} HP</div>}
        </div>}
      {showHud && touch === undefined && <ArgusHud ammo={ammo} />}
      {status === '' && showHud && <DuelHud robotName={robotProfile?.name} health={health} maxHp={maxHp} damageEvent={damageEvent}>
        <div className="pvp-ability">
          <div className="pvp-ability-title">
            {touch === undefined && <kbd>Shift</kbd>}
            Рывок
            <strong>{dashTenths > 0 ? (dashTenths / 10).toFixed(1) + ' с' : 'Готов'}</strong>
          </div>
          <progress aria-label="Готовность рывка" max={dashDuration} value={Math.max(0, dashDuration - dashTenths / 10)} />
          {touch === undefined && <small>Пробел · Прыжок</small>}
        </div>
        {inCareer && paused === false && <ModuleHud modules={modules} touch={Boolean(touch)}
          activate={() => touchAction.current?.('module', true)} />}
      </DuelHud>}
      <div ref={overlay} className="combat-hud" aria-hidden="true" hidden={Boolean(status) || paused || over} />
    </div>
  </>
}
