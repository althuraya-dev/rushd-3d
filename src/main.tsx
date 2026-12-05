import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-r5.css'
import './styles-r6.css'
import './styles-r8.css'
import './styles-r9.css'
import './styles-r10.css'
import './styles-r13.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
