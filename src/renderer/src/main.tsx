import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Dropping a file anywhere outside a drop zone must not navigate the window.
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => e.preventDefault())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
