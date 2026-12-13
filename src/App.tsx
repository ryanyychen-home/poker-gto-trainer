import { useState } from 'react'
import { ArrowLeft, ArrowRight, Diamond, Layers, Play } from 'lucide-react'
import { SolvedTrainer } from './components/SolvedTrainer'
import { FullHandTrainer } from './components/FullHandTrainer'
import { PreflopTrainer } from './components/PreflopTrainer'
import type { Street } from './types'

type Mode = 'home' | 'study' | 'hand' | 'spots' | 'preflop'
const streets: Street[] = ['Preflop', 'Flop', 'Turn', 'River']

export default function App() {
  const query = new URLSearchParams(window.location.search)
  const [mode, setMode] = useState<Mode>(() => {
    const value = query.get('mode')
    return value === 'hand' || value === 'preflop' || value === 'study' ? value : value === 'spots' || query.has('spot') ? 'spots' : 'home'
  })
  const [street, setStreet] = useState<Exclude<Street, 'Preflop'> | 'All'>(() => {
    const value = query.get('street')
    return value === 'Flop' || value === 'Turn' || value === 'River' ? value : 'All'
  })
  function navigate(next: Mode, selected?: Street) {
    const url = new URL(window.location.href)
    if (next === 'home') url.searchParams.delete('mode'); else url.searchParams.set('mode', next)
    url.searchParams.delete('spot'); url.searchParams.delete('street'); url.hash = ''
    if (selected && selected !== 'Preflop') { setStreet(selected); url.searchParams.set('street', selected) }
    window.history.replaceState(null, '', url)
    setMode(next)
    window.scrollTo({ top: 0 })
  }
  const studying = mode === 'study' || mode === 'spots' || mode === 'preflop'
  return <div className={`app-root ${mode === 'home' || mode === 'study' ? 'selection-screen' : 'session-screen'}`}>
    <header className="trainer-header"><a className="trainer-brand" href="/" aria-label="RangeLab home" onClick={event => { event.preventDefault(); navigate('home') }}><span><Diamond size={20} fill="currentColor" /></span><span className="brand-text">Range<span className="brand-lab">Lab</span></span></a>
      {mode !== 'home' && mode !== 'study' && <><span className="mobile-session-label">{mode === 'hand' ? 'Simulated Play' : mode === 'preflop' ? 'Preflop Practice' : 'Solved Spots'}</span><button className="mobile-home-button" onClick={() => navigate('home')}><ArrowLeft size={14} /> Mode Selection</button></>}
      {mode !== 'home' && <nav className="mode-switch" aria-label="Training mode"><button aria-label="Simulated Play" title="Simulated Play" aria-pressed={mode === 'hand'} onClick={() => navigate('hand')}>Play</button><button aria-label="Solved Spots" title="Solved Spots" aria-pressed={studying} onClick={() => navigate('study')}>Solved Spots</button></nav>}
      {mode === 'home' && <span className="home-tagline">Learn. Practice. Play.</span>}
    </header>
    {mode !== 'home' && mode !== 'study' && <div className="session-navigation"><button className="home-back" onClick={() => navigate('home')}><ArrowLeft size={15} /> Back to Mode Selection</button></div>}
    {mode === 'home' || mode === 'study' ? <main id="trainer" className="practice-home">
      {mode === 'study' && <button className="home-back" onClick={() => navigate('home')}><ArrowLeft size={15} /> Choose a Mode</button>}
      <div className="home-intro"><span className="eyebrow">RangeLab · Poker Practice</span><h1>{mode === 'home' ? 'How do you want to practice?' : 'Choose your street.'}</h1><p>{mode === 'home' ? 'Learn a strategy, test a decision, or settle in for a hand.' : 'Make your decision, then compare it with the reference strategy.'}</p></div>
      {mode === 'home' ? <div className="mode-cards">
        <button className="practice-card" onClick={() => navigate('hand')}><Play size={25} /><span className="eyebrow">Play Through a Hand</span><h2>Simulated Play</h2><p>Start six-handed, choose your bet sizes, and play through to showdown.</p><span className="mode-disclosure">Simulated opponents and guidance · Not GTO-solved</span><strong>Play a Hand <ArrowRight size={17} /></strong></button>
        <button className="practice-card" onClick={() => navigate('study')}><Layers size={25} /><span className="eyebrow">Learn the Strategy</span><h2>Solved Spots</h2><p>Practice preflop charts or postflop decisions with solver-backed reference feedback.</p><span className="mode-disclosure">Published preflop charts · Heads-up postflop solves</span><strong>Choose a Street <ArrowRight size={17} /></strong></button>
      </div> : <div className="street-cards">{streets.map((value, index) => <button className="practice-card" key={value} onClick={() => navigate(value === 'Preflop' ? 'preflop' : 'spots', value)}><span className="street-card-number">0{index + 1}</span><h2>{value}</h2><p>{value === 'Preflop' ? 'Opening and defense decisions from 20 published 100 BB charts.' : `${value} decisions from the heads-up solver library, with action frequencies and EV feedback.`}</p><strong>Practice {value} <ArrowRight size={17} /></strong></button>)}</div>}
      <p className="home-footnote">GTO strategies depend on ranges, stacks, bet sizes and rake. Each study shows its assumptions.</p>
    </main> : mode === 'hand' ? <FullHandTrainer /> : mode === 'preflop' ? <PreflopTrainer /> : <SolvedTrainer key={street} initialStreet={street} onPreflop={() => navigate('preflop')} />}
  </div>
}
