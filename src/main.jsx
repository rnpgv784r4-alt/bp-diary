import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import './index.css'
import App from './App.jsx'

/** If anything on a screen breaks, show a calm message (and the error, for Lee) instead of a blank white page. */
class SafetyNet extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) {
    try { localStorage.setItem('bpdiary.lastError', `${new Date().toISOString()} ${error?.stack || error}\n${info?.componentStack || ''}`.slice(0, 4000)) } catch { /* ignore */ }
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div style={{ padding: '2rem 1.25rem', fontFamily: 'system-ui, sans-serif', fontSize: 20, lineHeight: 1.45, color: '#2a2a2a', background: '#f7f3eb', minHeight: '100dvh' }}>
        <h1 style={{ fontSize: 28, margin: '0 0 .5rem' }}>Something went wrong</h1>
        <p style={{ margin: '0 0 1rem' }}>Your readings are safe on this device. Please tap Reload.</p>
        <button type="button" onClick={() => location.reload()}
          style={{ minHeight: 56, width: '100%', borderRadius: 16, border: 0, background: '#c46a4a', color: '#fff', fontSize: 22, fontWeight: 700 }}>Reload</button>
        <p style={{ margin: '1.5rem 0 .25rem', fontSize: 16, color: '#46413b' }}>For Lee (take a screenshot):</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, background: '#fff', padding: 12, borderRadius: 12, color: '#2a2a2a' }}>{String(this.state.error?.stack || this.state.error).slice(0, 900)}</pre>
      </div>
    )
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SafetyNet>
      <App />
    </SafetyNet>
  </StrictMode>,
)

// Offline support + reminder notifications (only in the built app, not during `npm run dev`).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

// Ask the browser not to clear this app's saved readings.
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {})
