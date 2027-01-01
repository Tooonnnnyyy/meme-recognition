import React, { Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css'
import './breadboard.css'
import { Front } from './Front.jsx'
import { LangToggle, useT } from '../i18n/react.jsx'

// The 3D part is large and not needed for the first screen.
const Puzzle = lazy(() => import('./Puzzle.jsx').then(m => ({ default: m.Puzzle })))
const Check = lazy(() => import('./Check.jsx').then(m => ({ default: m.Check })))

// One Hole Off. Hash routes: #/ two photos one hole apart, #/practice faults to find in
// 3D, #/check reads the person's own board.
const route = () => (location.hash.startsWith('#/check') ? 'check' : location.hash.startsWith('#/practice') ? 'practice' : 'front')
const go = to => { location.hash = `#/${to}` }

function App() {
  const t = useT(), [at, setAt] = useState(route)
  useEffect(() => { const turn = () => setAt(route()); addEventListener('hashchange', turn); return () => removeEventListener('hashchange', turn) }, [])
  useEffect(() => { document.title = t('breadboard.title') }, [t])
  const head = <header className="top"><a href="#/">{t('breadboard.title')}</a><LangToggle /></header>
  if (at === 'front') { return <main className="desk"><Front head={head} onOwn={() => go('check')} onMore={() => go('practice')} /></main> }
  return <main className="desk"><Suspense fallback={null}>{at === 'check' ? <Check head={head} /> : <Puzzle head={head} onOwn={() => go('check')} />}</Suspense></main>
}

createRoot(document.getElementById('root')).render(<App />)
