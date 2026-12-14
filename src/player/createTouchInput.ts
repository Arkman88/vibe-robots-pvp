export type TouchAction = 'stick' | 'look' | 'fire' | 'rocket' | 'jump' | 'dash' | 'module'

type Contact = {
  action: TouchAction
  x: number
  y: number
  radius: number
}

export const createTouchInput = () => {
  const contacts = new Map<number, Contact>()
  const held = new Set<TouchAction>()
  const input = {
    x: 0, forward: 0, yawDelta: 0, pitchDelta: 0,
    press(id: number, action: TouchAction, x: number, y: number, radius = 1) {
      if (held.has(action) === false && contacts.has(id) === false) {
        contacts.set(id, { action, x, y, radius })
        held.add(action)
        return true
      }
      return false
    },
    move(id: number, x: number, y: number) {
      const contact = contacts.get(id)

      if (contact) {
        const dx = x - contact.x
        const dy = y - contact.y
        const { action, radius } = contact

        if (action === 'stick') {
          const length = Math.hypot(dx, dy)
          const scale = length > radius * .12 ? 1 / Math.max(length, radius) : 0

          input.x = dx * scale
          input.forward = -dy * scale
          return true
        }
        if (action === 'look' || action === 'fire' || action === 'rocket') {
          input.yawDelta -= dx
          input.pitchDelta += dy
          contact.x = x
          contact.y = y
        }
      }
      return false
    },
    release(id: number) {
      const contact = contacts.get(id)

      if (contact) {
        const { action } = contact

        contacts.delete(id)
        held.delete(action)
        if (action === 'stick') {
          input.x = 0
          input.forward = 0
        }
        return action
      }
    },
    reset() {
      contacts.clear()
      held.clear()
      input.x = 0
      input.forward = 0
      input.yawDelta = 0
      input.pitchDelta = 0
    }
  }

  return input
}

export type TouchInput = ReturnType<typeof createTouchInput>
