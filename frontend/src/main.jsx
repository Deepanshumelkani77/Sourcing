import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import {BrowserRouter} from 'react-router-dom'
import AppContextProvider from './context/AppContext.jsx'
import { installInputGuard, setInputGuardTranslator } from './utils/inputGuard'
import { tx } from './utils/portalText'

// Number, phone and email rules for every form on the site (messages follow the site language)
setInputGuardTranslator(tx)
installInputGuard()

createRoot(document.getElementById('root')).render(
 <BrowserRouter>
 <AppContextProvider>

  <App />

 </AppContextProvider>
  </BrowserRouter>,
)
