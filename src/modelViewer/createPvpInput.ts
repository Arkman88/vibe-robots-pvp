import { MathUtils } from 'three'

import { type TouchAction, type TouchInput } from '../player/createTouchInput'
import { THIRD_PERSON } from '../player/thirdPersonCamera'
import { createTrainingGun } from '../combat/pvp/createTrainingGun'

export type PvpInputMode = 'free' | 'captured' | 'menu' | 'limited' | 'touch' | 'finished'

export const createPvpInput = (
  canvas: HTMLCanvasElement, sensitivity: number, change: (mode: PvpInputMode) => void, interval?: number,
  touch?: TouchInput, touchSensitivity = 1
) => {
  const actions = new Set<'jump' | 'dash' | 'rocket'>()
  const context = (event: MouseEvent) => event.preventDefault()
  const keys = new Set<string>()
  const gun = createTrainingGun(interval)
  let mode: PvpInputMode = 'free'
  let pending = false
  let disposed = false
  let yaw = 0
  let pitch = THIRD_PERSON.pitch
  let distance = THIRD_PERSON.distance
  let slot = 0

  const reset = () => {
    touch?.reset()
    actions.clear()
    keys.clear()
    slot = 0
    gun.cancel()
  }
  const switchTo = (next: PvpInputMode) => {
    if (mode !== next) {
      reset()
      mode = next
      change(mode)
    }
  }
  const unlock = () => {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock()
    }
  }
  const open = () => {
    if (mode !== 'finished') {
      switchTo('menu')
      unlock()
    }
  }
  const sync = () => {
    pending = false
    if (document.pointerLockElement === canvas) {
      if (mode === 'menu' || mode === 'finished' || disposed) {
        unlock()
      } else {
        switchTo('captured')
      }
    } else if (mode === 'captured') {
      open()
    }
  }
  const denied = () => {
    pending = false
    if (disposed === false && mode === 'free') {
      switchTo('limited')
    }
  }
  const resume = () => {
    if (touch && mode !== 'finished') {
      switchTo('touch')
    } else if (mode !== 'finished' && pending === false) {
      switchTo('free')
      pending = true
      try {
        const request = canvas.requestPointerLock()

        request?.then(sync, denied)
      } catch {
        denied()
      }
    }
  }
  const playing = () => mode === 'captured' || mode === 'limited' || mode === 'touch'
  const select = (number: number) => {
    if (playing() && number >= 1 && number <= 4) {
      slot = number
    }
  }
  const down = (event: KeyboardEvent) => {
    const { code, repeat } = event

    if (code === 'Escape' && repeat === false && mode !== 'finished') {
      event.preventDefault()
      if (mode === 'menu') {
        resume()
      } else {
        open()
      }
    } else if (playing()) {
      keys.add(code)
      if (code === 'Space') {
        event.preventDefault()
      }
      if (repeat === false) {
        if (code === 'Space') {
          actions.add('jump')
        } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
          actions.add('dash')
        }
      }
      if (repeat === false && code.startsWith('Digit')) {
        select(Number(code.slice(5)))
      }
    }
  }
  const up = ({ code }: KeyboardEvent) => keys.delete(code)
  const press = ({ button }: MouseEvent) => {
    if (button === 0) {
      if (mode === 'free') {
        resume()
      } else if (mode === 'captured' || mode === 'limited') {
        gun.press()
      }
    } else if (button === 2 && playing()) {
      actions.add('rocket')
    }
  }
  const release = ({ button }: MouseEvent) => {
    if (button === 0) {
      gun.release()
    }
  }
  const look = ({ movementX, movementY, target }: MouseEvent) => {
    if (mode === 'captured' || (mode === 'limited' && target === canvas)) {
      yaw -= movementX * THIRD_PERSON.radiansPerPixel * sensitivity
      pitch = MathUtils.clamp(pitch + movementY * THIRD_PERSON.radiansPerPixel * sensitivity, THIRD_PERSON.minPitch, THIRD_PERSON.maxPitch)
    }
  }
  const zoom = (event: WheelEvent) => {
    if (mode === 'captured' || mode === 'limited') {
      event.preventDefault()
      distance = MathUtils.clamp(distance * Math.exp(event.deltaY * THIRD_PERSON.wheelScale), THIRD_PERSON.minDistance, THIRD_PERSON.maxDistance)
    }
  }

  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', open)
  window.addEventListener('mouseup', release)
  document.addEventListener('pointerlockchange', sync)
  document.addEventListener('pointerlockerror', denied)
  document.addEventListener('mousemove', look)
  canvas.addEventListener('contextmenu', context)
  canvas.addEventListener('mousedown', press)
  canvas.addEventListener('wheel', zoom, { passive: false })

  return {
    actions, keys, gun, open, resume, select, touch,
    get dashHeld() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('TouchDash')
    },
    touchAction(action: TouchAction, pressed: boolean) {
      if (mode === 'touch') {
        if (action === 'dash') {
          if (pressed) {
            keys.add('TouchDash')
            actions.add('dash')
          } else {
            keys.delete('TouchDash')
          }
        } else if (action === 'fire') {
          if (pressed) {
            gun.press()
          } else {
            gun.release()
          }
        } else if (pressed && (action === 'rocket' || action === 'jump')) {
          actions.add(action)
        }
      }
    },
    updateLook() {
      if (touch && (touch.yawDelta !== 0 || touch.pitchDelta !== 0)) {
        const scale = touchSensitivity * 2 / Math.max(1, canvas.clientHeight)

        yaw += touch.yawDelta * scale
        pitch = MathUtils.clamp(pitch + touch.pitchDelta * scale, THIRD_PERSON.minPitch, THIRD_PERSON.maxPitch)
        touch.yawDelta = 0
        touch.pitchDelta = 0
      }
    },
    get yaw() {
      return yaw
    },
    get pitch() {
      return pitch
    },
    get distance() {
      return distance
    },
    get menu() {
      return mode === 'menu'
    },
    takeSlot() {
      const selected = slot

      slot = 0
      return selected
    },
    finish() {
      switchTo('finished')
      unlock()
    },
    dispose() {
      disposed = true
      reset()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', open)
      window.removeEventListener('mouseup', release)
      document.removeEventListener('pointerlockchange', sync)
      document.removeEventListener('pointerlockerror', denied)
      document.removeEventListener('mousemove', look)
      canvas.removeEventListener('contextmenu', context)
      canvas.removeEventListener('mousedown', press)
      canvas.removeEventListener('wheel', zoom)
      unlock()
    }
  }
}
