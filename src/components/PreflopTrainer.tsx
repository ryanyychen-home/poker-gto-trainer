import { useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import charts from '../data/preflop-charts.json'
import { preflopClass, preflopPracticeSpot } from '../hand/preflopPractice'
import { handScenario } from '../hand/display'
import { PokerTable } from './PokerTable'
import { useHandReplay } from '../hand/useHandReplay'
import { ReplayControls } from './ReplayControls'
import { ResponsiveDetails } from './ResponsiveDetails'
import { PracticeStreetSwitch } from './PracticeStreetSwitch'
import type { Street } from '../types'

export function PreflopTrainer({ onStreetChange }: { onStreetChange?: (street: Street) => void }) {
  const [filter, setFilter] = useState('All')
  const [spot, setSpot] = useState(() => {
    const chart = charts.charts[Math.floor(Math.random() * charts.charts.length)]
    return { chart, state: preflopPracticeSpot(chart) }
  })
  const [choice, setChoice] = useState<number | null>(null)
  const [attempts, setAttempts] = useState(0)
  const replayFrames = useMemo(() => spot.state.frames.map(frame => handScenario(spot.state, frame)), [spot.state])
  const replay = useHandReplay(replayFrames)
  const hand = preflopClass(spot.state.players[spot.state.hero].cards)
  const frequencies = (spot.chart.hands as Record<string, number[]>)[hand]
  const labels = [spot.chart.opener ? '3-Bet' : 'Raise', spot.chart.opener ? 'Call' : 'Limp', 'Fold']
  const scenario = { ...handScenario(spot.state), preflopChartId: spot.chart.id }
  function next(value = filter) {
    replay.stop()
    const pool = charts.charts.filter(chart => value === 'All' || chart.id === value)
    const chart = pool[Math.floor(Math.random() * pool.length)]
    setSpot({ chart, state: preflopPracticeSpot(chart, spot.state.id + 1) }); setChoice(null)
  }
  function decide(index: number) { if (choice === null) { setChoice(index); setAttempts(value => value + 1) } }
  return <main id="trainer" className="practice-session preflop-practice">
    <section className="library-toolbar"><div><span className="eyebrow">Solved Spots · Preflop</span><h1>Preflop Practice</h1><p>Choose an action, then learn the published chart frequencies.</p></div>
      <PracticeStreetSwitch street="Preflop" onChange={street => onStreetChange?.(street)} />
      <label>Spot<select value={filter} onChange={event => { setFilter(event.target.value); next(event.target.value) }}><option value="All">All 20 charts</option>{charts.charts.map(chart => <option value={chart.id} key={chart.id}>{chart.hero} · {chart.opener ? `vs ${chart.opener} open` : 'Open first in'}</option>)}</select></label>
    </section>
    <div className="practice-stats"><span>Spot {spot.state.id}</span><span>{attempts} decisions this visit</span><span>Published chart reference · no action EVs</span></div>
    <div className="session-workspace"><div className="table-column">
    <p className="preflop-spot-title">{spot.chart.hero} · {spot.chart.opener ? `Facing ${spot.chart.opener}'s ${spot.chart.opener === 'SB' ? '3' : '2'} BB open` : 'Action folded to you'}</p>
    <ReplayControls replay={replay} />
    <PokerTable scenario={replay.frame ?? scenario} />
    </div><div className="decision-rail">
    <section className="action-panel preflop-decision" aria-label="Preflop decision" hidden={replay.active}>
      {choice === null ? <><span className="turn-indicator">Your turn · {spot.chart.hero}</span><h2>{spot.chart.opener ? 'Fold, call, or 3-bet?' : 'Open or fold?'}</h2><div className="action-buttons"><button className="action-button action-fold" onClick={() => decide(2)}>Fold</button>{spot.chart.opener && <button className="action-button action-call" onClick={() => decide(1)}>Call</button>}<button className="action-button action-raise" onClick={() => decide(0)}>{labels[0]}</button></div></> : <>
        <span className="eyebrow">Chart Mix · {hand}</span><p className="feedback-choice">Your choice: <strong>{labels[choice]}</strong></p>
        <div className="feedback-reference">{labels.map((label, index) => <div key={label}><span>{label}</span><strong>{(frequencies[index] * 100).toFixed(1)}%</strong><div className="reference-track"><span style={{ width: `${frequencies[index] * 100}%` }} /></div></div>)}</div>
        <div className="preflop-feedback-actions"><ResponsiveDetails title="Preflop Feedback" label="Why?" alwaysCollapsible><p>{labels[choice]} appears {(frequencies[choice] * 100).toFixed(1)}% of the time with {hand}. A mixed strategy includes every action with a positive frequency. These are chart frequencies, not action EVs or a solution for other bet sizes.</p><p>{charts.assumptions}. <a href={charts.url} target="_blank" rel="noreferrer">ART/GTO reference charts ↗</a></p></ResponsiveDetails><button className="details-button" onClick={() => setChoice(null)}>Undo</button><button className="next-button" onClick={() => next()}>Next Spot <ArrowRight size={16} /></button></div>
      </>}
      <p className="preflop-source"><span className="preflop-source-full">{charts.assumptions}. </span><span className="preflop-source-short">100 BB · 5% rake · </span><a href={charts.url} target="_blank" rel="noreferrer">Source: ART/GTO ↗</a></p>
    </section>
    {choice === null && !replay.active && <button className="skip-spot" onClick={() => next()}>Skip Spot <ArrowRight size={14} /></button>}
    </div></div>
  </main>
}
