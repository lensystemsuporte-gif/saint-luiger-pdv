import '@fontsource-variable/nunito'
import '@fontsource/fredoka/500.css'
import '@fontsource/fredoka/700.css'
import './estilo.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { aplicarTema, temaAtual } from './tema'

aplicarTema(temaAtual())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
