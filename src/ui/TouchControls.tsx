import { type PointerEvent, type ReactNode, useEffect, useRef } from 'react'

import { type TouchAction, type TouchInput } from '../player/createTouchInput'
import './touchControls.css'

type TouchProps = {
  fireMeter?: ReactNode
  secondaryMeter?: ReactNode
  fireLabel?: string
  secondaryName?: string
  secondaryIcon?: string
  jump?: boolean
  dash?: string
  input: TouchInput
  onAction: (action: TouchAction, pressed: boolean) => void
}

const BUTTONS = [
  ['dash', 'Рывок', 'M3 5l7 7-7 7m10-14 7 7-7 7'],
  ['jump', 'Прыжок', 'M4 12l8-8 8 8M12 5v14M5 21h14'],
  ['rocket', 'Ракета', 'M6 14l7-9 8-2-2 8-9 7-4-4ZM9 10H4l-2 5 4-1m8 1v5l-5 2 1-4m-5-1-3 4m12-12 1 1'],
  ['fire', 'Пулемёт', 'M12 2v5m0 10v5M2 12h5m10 0h5M12 4a8 8 0 1 0 .01 0M12 11v2']
] as const

export const TouchControls = ({ input, onAction, fireMeter, secondaryMeter, fireLabel = 'Пулемёт', secondaryName, secondaryIcon, jump = true, dash = 'Рывок' }: TouchProps) => {
  const knob = useRef<HTMLSpanElement>(null)
  const move = ({ pointerId, clientX, clientY }: PointerEvent) => {
    if (input.move(pointerId, clientX, clientY) && knob.current) {
      knob.current.style.transform = `translate(${input.x * 75}%, ${-input.forward * 75}%)`
    }
  }
  const press = (event: PointerEvent, action: TouchAction) => {
    const { currentTarget, pointerId, clientX, clientY } = event
    const rect = action === 'stick' ? currentTarget.getBoundingClientRect() : undefined
    const x = rect ? rect.left + rect.width / 2 : clientX
    const y = rect ? rect.top + rect.height / 2 : clientY

    event.stopPropagation()
    event.preventDefault()
    if (input.press(pointerId, action, x, y, rect ? rect.width * .3 : 1)) {
      currentTarget.setPointerCapture(pointerId)
      move(event)
      onAction(action, true)
    }
  }
  const release = ({ pointerId }: PointerEvent) => {
    const action = input.release(pointerId)

    if (action) {
      if (action === 'stick' && knob.current) {
        knob.current.style.transform = ''
      }
      onAction(action, false)
    }
  }

  useEffect(() => {
    const reset = () => {
      input.reset()
      if (knob.current) {
        knob.current.style.transform = ''
      }
    }

    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('blur', reset)
      reset()
    }
  }, [input])

  return <div className="touch-controls" onPointerDown={event => press(event, 'look')}
    onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    onLostPointerCapture={release} onContextMenu={event => event.preventDefault()}>
    <button className="touch-stick" aria-label="Движение" onPointerDown={event => press(event, 'stick')}>
      <span ref={knob} />
    </button>
    {BUTTONS.map(([action, label, path]) =>
      ((action !== 'jump' || jump) && (action !== 'dash' || dash)) &&
      <button key={action} className={`touch-${action}`} aria-label={action === 'dash' ? dash : action === 'fire' ? fireLabel : action === 'rocket' ? secondaryName ?? label : label}
        onPointerDown={event => press(event, action)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={action === 'rocket' && secondaryIcon ? secondaryIcon : action === 'dash' && dash === 'Броня' ? 'M12 2 3 6v6q1 7 9 10 8-3 9-10V6Z' : path} /></svg>
        {action === 'fire' && fireMeter}
        {action === 'rocket' && secondaryMeter}
      </button>
    )}
  </div>
}
