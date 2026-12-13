type GameNavigator = Navigator & {
  keyboard?: {
    lock: (keys: string[]) => Promise<void>
    unlock: () => void
  }
}

export const lockFullscreenEscape = () => {
  const { keyboard }: GameNavigator = navigator
  let requested = false

  if (keyboard?.lock) {
    const release = () => {
      if (requested) {
        requested = false
        keyboard.unlock()
      }
    }
    const sync = () => {
      if (document.fullscreenElement) {
        if (requested === false) {
          requested = true
          void keyboard.lock(['Escape']).catch(() => {
            // The browser keeps its own Escape shortcut if permission is denied.
          })
        }
      } else {
        release()
      }
    }

    document.addEventListener('fullscreenchange', sync)
    sync()
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      release()
    }
  }
}
