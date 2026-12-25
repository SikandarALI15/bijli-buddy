import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AppProvider } from './context/AppContext'
import './index.css'

// After an update, a tab that was already open asks for page files that no longer exist. Load the new version once.
addEventListener('vite:preloadError', () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('reloaded-at') ?? 0) < 30_000) return
    sessionStorage.setItem('reloaded-at', String(Date.now()))
    location.reload()
  } catch {
    // Without session storage a reload could repeat forever, so the page shows its retry button instead.
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
)
