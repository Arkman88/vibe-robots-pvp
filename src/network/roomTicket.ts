const KEY = 'vibe-pvp.room'
let memory: string | undefined

export const roomTicket = {
  read() {
    try {
      return sessionStorage.getItem(KEY) ?? memory
    } catch {
      return memory
    }
  },
  save(value?: string) {
    memory = value
    try {
      if (value) {
        sessionStorage.setItem(KEY, value)
      } else {
        sessionStorage.removeItem(KEY)
      }
    } catch {
      // Private browsing can disable session storage.
    }
  }
}
