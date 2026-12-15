import { useState } from 'react'
import type { CardValue, Position } from '../types'
import data from '../data/preflop-charts.json'

const ranks = 'AKQJT98765432'
const handOrder = [...ranks].flatMap((a, row) => [...ranks].map((b, col) => row === col ? a + b : row < col ? a + b + 's' : b + a + 'o'))
export function PreflopChart({ cards, position, initialId, unmatched = false }: { cards: CardValue[]; position: Position; initialId?: string; unmatched?: boolean }) {
  const defaultId = position === 'BB' ? 'BB-vs-BTN' : `${position}-open`
  const [chartId, setChartId] = useState(initialId ?? defaultId)
  const [picked, setPicked] = useState<string | null>(null)
  const charts = data.charts.filter(chart => chart.hero === position)
  const chart = charts.find(chart => chart.id === chartId) ?? charts[0]
  const values = chart.hands as Record<string, number[]>
  const ordered = cards.map(card => card.rank === '10' ? 'T' : card.rank).sort((a, b) => ranks.indexOf(a) - ranks.indexOf(b))
  const heroHand = ordered[0] === ordered[1] ? ordered.join('') : ordered.join('') + (cards[0].suit === cards[1].suit ? 's' : 'o')
  const selected = picked ?? heroHand
  const frequencies = values[selected]
  const aggressive = `${chart.opener ? '3-Bet' : 'Raise'} to ${chart.raiseToBb} BB`
  const hasCalls = Object.values(values).some(frequencies => frequencies[1] > 0.0001)
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`
  return <div className="preflop-chart">
    <h3>GTO Preflop Chart</h3>
    <label>{position} chart<select value={chart.id} onChange={event => { setChartId(event.target.value); setPicked(null) }}>{charts.map(item => <option key={item.id} value={item.id}>{item.hero} · {item.opener ? `Facing ${item.opener} open` : 'Open first in'}</option>)}</select></label>
    {(unmatched || initialId && chart.id !== initialId) && <p className="chart-match-note">{unmatched ? 'No matching chart for this line. Study reference only.' : 'Study reference · different from the current spot.'}</p>}
    <p className="chart-assumptions">{data.assumptions}</p>
    <div className="chart-legend"><span><i className="raise" />{aggressive}</span><span><i className="call" />Call{!hasCalls && ' (0%)'}</span><span><i className="fold" />Fold</span></div>
    <div className="preflop-grid" aria-label="Preflop hand frequencies">{handOrder.map(hand => {
      const [raise, call, fold] = values[hand]
      return <button key={hand} className={`${hand === heroHand ? 'your-cards' : ''} ${hand === selected ? 'selected' : ''}`} aria-pressed={hand === selected} aria-label={`${hand}${hand === heroHand ? ', your hand' : ''}: ${aggressive} ${percent(raise)}, Call ${percent(call)}, Fold ${percent(fold)}`} onClick={() => setPicked(hand)} style={{ background: `linear-gradient(to right, #b45530 0% ${raise * 100}%, #317149 ${raise * 100}% ${(raise + call) * 100}%, #304151 ${(raise + call) * 100}% 100%)` }}>{hand}</button>
    })}</div>
    <div className="chart-hand-detail"><strong>{selected}{selected === heroHand ? ' · Your hand' : ''}</strong><span>{aggressive} {percent(frequencies[0])}</span><span>Call {percent(frequencies[1])}</span><span>Fold {percent(frequencies[2])}</span></div>
    <details className="chart-reading-notes"><summary>Reading This Chart · Source and Limits</summary>
    <p className="chart-note">Tap a hand for its frequencies. Your cards have a bright outline. This chart covers the selected opening or single-open spot; limps, callers, reraises and different bet sizes require other solutions.</p>
    <p className="chart-note"><a href={data.url} target="_blank" rel="noreferrer">Source: ART/GTO ↗</a> · Published solver reference. Its rake differs from this zero-rake simulation. Full-hand preflop feedback uses these charts for opening and single-open branches. Other branches and postflop feedback use simulation guidance.</p>
    </details>
  </div>
}
