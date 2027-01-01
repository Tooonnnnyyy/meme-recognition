import React, { Component, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css'
import './breadboard.css'
import { Front } from './Front.jsx'
import { pageOf } from './route.js'
import { LangToggle, useT } from '../i18n/react.jsx'

// The 3D part is large and not needed for the first screen.
const Puzzle = lazy(() => import('./Puzzle.jsx').then(m => ({ default: m.Puzzle })))
const Check = lazy(() => import('./Check.jsx').then(m => ({ default: m.Check })))

// One Hole Off. See route.js for the pages.
const route = () => pageOf(location.hash)
const go = to => { location.hash = to }

// A part of the page did not arrive, or broke: say so, instead of leaving it empty.
class Safe extends Component {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() { return this.state.broken ? <Broken head={this.props.head} /> : this.props.children }
}

function Broken({ head }) {
  const t = useT()
  return <div className="front check"><div className="sample" /><section className="note"><div className="say" role="alert"><h1>{t('breadboard.broken.title')}</h1><p>{t('breadboard.broken.hint')}</p></div><div className="actions"><button className="main" onClick={() => location.reload()}>{t('breadboard.broken.reload')}</button></div><footer>{head}</footer></section></div>
}

function App() {
  const t = useT(), [at, setAt] = useState(route)
  useEffect(() => { const turn = () => setAt(route()); addEventListener('hashchange', turn); return () => removeEventListener('hashchange', turn) }, [])
  useEffect(() => { document.title = t('breadboard.title') }, [t])
  const head = <header className="top"><a href="#">{t('breadboard.title')}</a><LangToggle /></header>
  if (at === 'front') { return <main className="desk"><Front head={head} onOwn={() => go('check')} onMore={() => go('practice')} /></main> }
  return <main className="desk"><Safe key={at} head={head}><Suspense fallback={null}>{at === 'check' ? <Check head={head} /> : <Puzzle head={head} onOwn={() => go('check')} />}</Suspense></Safe></main>
}

createRoot(document.getElementById('root')).render(<App />)
