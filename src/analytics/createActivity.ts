type Match = { id: string, kind: 'quick' | 'campaign' }

export const createActivity = () => {
  const enabled = import.meta.env.PROD && location.origin === 'https://viberobots.ru'
  const id = enabled ? crypto.randomUUID() : ''
  let seconds = 0
  let match: Match | undefined
  const send = (event: object) => {
    if (enabled) {
      void fetch('/api/profile/activity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event), keepalive: true
      }).catch(() => undefined)
    }
  }
  const pulse = () => send({ kind: 'presence', id, seconds: Math.floor(seconds) })

  return {
    watch() {
      if (enabled) {
        const timer = window.setInterval(() => {
          if (document.visibilityState === 'visible') {
            pulse()
          }
        }, 30000)

        pulse()
        if (match) {
          send({ ...match, victory: null })
        }
        document.addEventListener('visibilitychange', pulse)
        return () => {
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', pulse)
          pulse()
        }
      }
    },
    advance(delta: number) {
      seconds += delta
    },
    get matchId() {
      return match?.id
    },
    start(campaign: boolean, savedId?: string) {
      if (enabled) {
        const previous = typeof savedId === 'string' && /^[0-9a-f-]{36}$/.test(savedId) ? savedId : undefined

        match = { id: previous ?? crypto.randomUUID(), kind: campaign ? 'campaign' : 'quick' }
        send({ ...match, victory: null })
      }
    },
    finish(victory: boolean) {
      if (match) {
        send({ ...match, victory })
        pulse()
        match = undefined
      }
    }
  }
}
