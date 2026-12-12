import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { NvidraScene } from './scene/NvidraScene'
import './style.css'

const container = document.getElementById('app')

if (container !== null) {
  const root = createRoot(container)

  root.render(<StrictMode><NvidraScene /></StrictMode>)
  if (import.meta.hot) {
    import.meta.hot.dispose(() => root.unmount())
  }
}
