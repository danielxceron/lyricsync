import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles/base.css'
import './styles/layout.css'
import './styles/timeline.css'
import './styles/karaoke.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<App />)
}
