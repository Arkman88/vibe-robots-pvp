type GameOrientation = ScreenOrientation & {
  lock?: (direction: 'landscape') => Promise<void>
}

export const watchGameOrientation = (portrait: MediaQueryList, onChange: (blocked: boolean) => void) => {
  const orientation: GameOrientation | undefined = window.screen.orientation
  let requested = false

  const sync = () => onChange(portrait.matches)
  const release = () => {
    if (requested) {
      requested = false
      try {
        orientation?.unlock?.()
      } catch {
        // The document may already have lost fullscreen access.
      }
    }
  }
  const fullscreen = async () => {
    if (document.fullscreenElement) {
      if (orientation?.lock && requested === false) {
        requested = true
        try {
          await orientation.lock('landscape')
        } catch {
          // The portrait prompt remains available without a native lock.
        }
      }
    } else {
      release()
    }
  }

  portrait.addEventListener('change', sync)
  document.addEventListener('fullscreenchange', fullscreen)
  sync()
  void fullscreen()
  return () => {
    portrait.removeEventListener('change', sync)
    document.removeEventListener('fullscreenchange', fullscreen)
    release()
  }
}
