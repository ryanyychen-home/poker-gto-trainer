import { useState } from 'react'
import { Diamond } from 'lucide-react'
import { SolvedTrainer } from './components/SolvedTrainer'
import { FullHandTrainer } from './components/FullHandTrainer'

export default function App() {
  const [mode, setMode] = useState<'hand' | 'spots'>(() => {
    const query = new URLSearchParams(window.location.search)
    return query.get('mode') === 'hand' ? 'hand' : query.has('spot') || query.get('mode') === 'spots' ? 'spots' : 'hand'
  })
  function selectMode(next: 'hand' | 'spots') {
    const url = new URL(window.location.href)
    url.searchParams.set('mode', next)
    if (next === 'hand') url.searchParams.delete('spot')
    window.history.replaceState(null, '', url)
    setMode(next)
  }
  return <div className="min-h-screen">
    <header className="trainer-header"><a className="trainer-brand" href="#trainer" aria-label="RangeLab home"><span><Diamond size={20} fill="currentColor" /></span>Range<span className="brand-lab">Lab</span></a>
      <nav className="mode-switch" aria-label="Training mode"><button aria-pressed={mode === 'hand'} onClick={() => selectMode('hand')}>Full hand</button><button aria-pressed={mode === 'spots'} onClick={() => selectMode('spots')}>Solved spots</button></nav>
    </header>
    {mode === 'hand' ? <FullHandTrainer /> : <SolvedTrainer onPreflop={() => selectMode('hand')} />}
  </div>
}
