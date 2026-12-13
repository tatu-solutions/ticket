import React from 'react'
import ReactDOM from 'react-dom/client'
import './utils/suppressWarnings'
import App from './App.jsx'
import './index.css'
import 'react-quill/dist/quill.snow.css'
import { useThemeStore } from './store/themeStore'

useThemeStore.getState().initTheme()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
