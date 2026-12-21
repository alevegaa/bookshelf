import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { FloatingTimer } from './study/FloatingTimer'
import './styles.css'
import './profile/profile.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{window.studyFloat ? <FloatingTimer api={window.studyFloat}/> : <App/>}</React.StrictMode>
)