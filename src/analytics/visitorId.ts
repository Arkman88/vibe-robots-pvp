const STORAGE_KEY = 'vibe-robots-pvp.visitor.v1'

export const visitorId = (): string | undefined => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    const id = saved && /^[a-f0-9]{32}$/.test(saved)
      ? saved
      : crypto.randomUUID().replaceAll('-', '')

    if (id !== saved) {
      localStorage.setItem(STORAGE_KEY, id)
    }
    return id
  } catch {
    // Without persistent storage only the total can be measured.
    return undefined
  }
}
