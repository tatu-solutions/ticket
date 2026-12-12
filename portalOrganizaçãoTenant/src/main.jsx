import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './i18n'
import 'react-quill/dist/quill.snow.css'
import { useThemeStore } from './store/themeStore'

useThemeStore.getState().initTheme()

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
