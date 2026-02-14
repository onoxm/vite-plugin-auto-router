import '@/index.css'
import { createRoot } from 'react-dom/client'
import { RouterAutoProvider } from '@/router'

createRoot(document.getElementById('root')!).render(<RouterAutoProvider />)
