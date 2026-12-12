import { useEffect, useState } from 'react'

export const FullscreenButton = () => {
  const [fullscreen, setFullscreen] = useState(document.fullscreenElement !== null)
  const label = fullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'
  const toggle = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await document.documentElement.requestFullscreen()
      }
    } catch (error) {
      console.warn('Не удалось переключить полноэкранный режим', error)
    }
  }

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement !== null)

    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  return <button type="button" className="fullscreen-button" title={label} aria-label={label} onClick={toggle}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d={fullscreen
        ? 'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6'
        : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'} />
    </svg>
  </button>
}
