import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { recordVisit } from './analytics/recordVisit'
import { GamePage } from './GamePage'
import './style.css'

const container = document.getElementById('app')

if (container !== null) {
  const root = createRoot(container)

  root.render(<StrictMode><GamePage /></StrictMode>)
  recordVisit('site')
  if (import.meta.hot) {
    import.meta.hot.dispose(() => root.unmount())
  }
}
