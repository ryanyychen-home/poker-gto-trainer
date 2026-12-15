import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import charts from '../data/preflop-charts.json'
import { preflopClass, preflopPracticeSpot } from '../hand/preflopPractice'
import { handScenario } from '../hand/display'
import { BB, bbText, legalActions } from '../hand/engine'
import { PokerTable } from './PokerTable'
import { ResponsiveDetails } from './ResponsiveDetails'
import { PracticeStreetSwitch } from './PracticeStreetSwitch'
import type { Street } from '../types'

function startingRaiseSize(chart: (typeof charts.charts)[number], state: ReturnType<typeof preflopPracticeSpot>) {
  return chart.opener ? legalActions(state).minRaiseTo / BB : chart.raiseToBb
}

export function PreflopTrainer({ onStreetChange }: { onStreetChange?: (street: Street) => void }) {
  const [filter, setFilter] = useState('All')
  const [spot, setSpot] = useState(() => {
    const chart = charts.charts[Math.floor(Math.random() * charts.charts.length)]
    return { chart, state: preflopPracticeSpot(chart) }
  })
  const [choice, setChoice] = useState<number | null>(null)
  const [raiseSize, setRaiseSize] = useState(() => String(startingRaiseSize(spot.chart, spot.state)))
  const [chosenRaiseSize, setChosenRaiseSize] = useState<number | null>(null)
  const [attempts, setAttempts] = useState(0)
  const hand = preflopClass(spot.state.players[spot.state.hero].cards)
  const frequencies = (spot.chart.hands as Record<string, number[]>)[hand]
  const aggressive = spot.chart.opener ? '3-Bet' : 'Raise'
  const labels = [`${aggressive} to ${spot.chart.raiseToBb} BB`, spot.chart.opener ? 'Call' : 'Limp', 'Fold']
  const scenario = { ...handScenario(spot.state), preflopChartId: spot.chart.id }
  const legal = legalActions(spot.state)
  const raiseAmount = Math.round(Number(raiseSize) * BB)
  const validRaise = raiseSize.trim() !== '' && Number.isFinite(raiseAmount) && raiseAmount >= legal.minRaiseTo && raiseAmount <= legal.maxRaiseTo
  const selectedRaiseBb = validRaise ? raiseAmount / BB : null
  const chosenLabel = choice === 0 && chosenRaiseSize !== null ? `${aggressive} to ${chosenRaiseSize} BB` : choice === null ? '' : labels[choice]
  function next(value = filter) {
    const pool = charts.charts.filter(chart => value === 'All' || chart.id === value)
    const chart = pool[Math.floor(Math.random() * pool.length)]
    const state = preflopPracticeSpot(chart, spot.state.id + 1)
    setSpot({ chart, state }); setRaiseSize(String(startingRaiseSize(chart, state))); setChoice(null); setChosenRaiseSize(null)
  }
  function decide(index: number) {
    if (choice !== null || index === 0 && !validRaise) return
    setChoice(index); setChosenRaiseSize(index === 0 ? selectedRaiseBb : null); setAttempts(value => value + 1)
  }
  return <main id="trainer" className="practice-session preflop-practice">
    <section className="library-toolbar"><div><span className="eyebrow">Solved Spots · Preflop</span><h1>Preflop Practice</h1><p>Choose an action, then learn the published chart frequencies.</p></div>
      <PracticeStreetSwitch street="Preflop" onChange={street => onStreetChange?.(street)} />
      <label>Spot<select value={filter} onChange={event => { setFilter(event.target.value); next(event.target.value) }}><option value="All">All 20 charts</option>{charts.charts.map(chart => <option value={chart.id} key={chart.id}>{chart.hero} · {chart.opener ? `vs ${chart.opener} open` : 'Open first in'}</option>)}</select></label>
    </section>
    <div className="practice-stats"><span>Spot {spot.state.id}</span><span>{attempts} decisions this visit</span><span>Published chart reference · no action EVs</span></div>
    <div className="session-workspace"><div className="table-column">
    <p className="preflop-spot-title">{spot.chart.hero} · {spot.chart.opener ? `Facing ${spot.chart.opener}'s ${spot.chart.opener === 'SB' ? '3' : '2'} BB open` : 'Action folded to you'}</p>
    <PokerTable scenario={scenario} />
    </div><div className="decision-rail">
    <section className="action-panel preflop-decision" aria-label="Preflop decision">
      {choice === null ? <><span className="turn-indicator">Your turn · {spot.chart.hero}</span><h2>{spot.chart.opener ? 'Fold, call, or 3-bet?' : 'Open or fold?'}</h2>
        <ResponsiveDetails title={`${aggressive} Size`} label={`Size: ${selectedRaiseBb ?? '—'} BB`} alwaysCollapsible><div className="hand-sizing">
          <div className="bet-presets">{!spot.chart.opener && <button onClick={() => setRaiseSize(String(spot.chart.raiseToBb))}>Chart · {spot.chart.raiseToBb} BB</button>}<button onClick={() => setRaiseSize(bbText(legal.minRaiseTo))}>Min</button><button onClick={() => setRaiseSize(bbText(legal.maxRaiseTo))}>All-in</button></div>
          <label>{aggressive} to (total)<span><input aria-label={`${aggressive} to in BB`} type="number" min={legal.minRaiseTo / BB} max={legal.maxRaiseTo / BB} step="0.5" value={raiseSize} onChange={event => setRaiseSize(event.target.value)} /> BB</span></label>
          {!validRaise && <p role="alert">Choose {bbText(legal.minRaiseTo)}–{bbText(legal.maxRaiseTo)} BB.</p>}
          <p className="chart-size-note">{spot.chart.opener ? 'Choose the 3-bet size yourself. The chart target is revealed after you act.' : <>Published opening target: <strong>{spot.chart.raiseToBb} BB</strong>.</>}</p>
        </div></ResponsiveDetails>
        <div className="action-buttons"><button className="action-button action-fold" onClick={() => decide(2)}>Fold</button>{spot.chart.opener && <button className="action-button action-call" onClick={() => decide(1)}>Call</button>}<button className="action-button action-raise" disabled={!validRaise} onClick={() => decide(0)}>{aggressive} <small>{selectedRaiseBb ?? '—'} BB</small></button></div></> : <>
        <span className="eyebrow">Chart Mix · {hand}</span><p className="feedback-choice">Your choice: <strong>{chosenLabel}</strong></p>
        {choice === 0 && <p className={`chart-size-result ${chosenRaiseSize === spot.chart.raiseToBb ? 'match' : 'mismatch'}`}>{chosenRaiseSize === spot.chart.raiseToBb ? `You matched the chart’s ${spot.chart.raiseToBb} BB target.` : `This chart uses ${spot.chart.raiseToBb} BB after the displayed action. Your ${chosenRaiseSize} BB size is not graded by this chart.`}</p>}
        <div className="feedback-reference">{labels.map((label, index) => <div key={label}><span>{label}</span><strong>{(frequencies[index] * 100).toFixed(1)}%</strong><div className="reference-track"><span style={{ width: `${frequencies[index] * 100}%` }} /></div></div>)}</div>
        <div className="preflop-feedback-actions"><ResponsiveDetails title="Preflop Feedback" label="Why?" alwaysCollapsible><p>{labels[choice]} appears {(frequencies[choice] * 100).toFixed(1)}% of the time with {hand}. A mixed strategy includes every action with a positive frequency. The raise frequency belongs to the displayed chart size; other sizes do not receive invented EVs.</p><p>{charts.assumptions}. <a href={charts.url} target="_blank" rel="noreferrer">ART/GTO reference charts ↗</a></p></ResponsiveDetails><button className="details-button" onClick={() => setChoice(null)}>Undo</button><button className="next-button" onClick={() => next()}>Next Spot <ArrowRight size={16} /></button></div>
      </>}
      <p className="preflop-source"><span className="preflop-source-full">{charts.assumptions}. </span><span className="preflop-source-short">100 BB · 5% rake · </span><a href={charts.url} target="_blank" rel="noreferrer">Source: ART/GTO ↗</a></p>
    </section>
    {choice === null && <button className="skip-spot" onClick={() => next()}>Skip Spot <ArrowRight size={14} /></button>}
    </div></div>
  </main>
}
