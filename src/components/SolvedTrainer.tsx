import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Database, RefreshCw } from 'lucide-react'
import { allSpots, createLibraryClient, loadManifest, type LibraryFilter, type LibraryManifest } from '../data/solutions'
import { solvedResult, evaluateSolved } from '../solver/precomputed'
import type { SolvedDecision } from '../solver/library'
import type { Decision, Position, Street } from '../types'
import { ActionPanel } from './ActionPanel'
import { HandContext } from './HandContext'
import { PokerTable } from './PokerTable'
import { StreetNavigator } from './StreetNavigator'
import { studyReplay, studySnapshots } from '../hand/studyHistory'
import { reviewSummary } from '../reviewSummary'
import { useHandReplay } from '../hand/useHandReplay'
import { ReplayControls } from './ReplayControls'

type Client = ReturnType<typeof createLibraryClient>
function rememberSpot(id: string) {
  const url = new URL(window.location.href)
  url.searchParams.set('spot', id)
  window.history.replaceState(null, '', url)
}
export function SolvedTrainer({ onPreflop, initialStreet = 'All' }: { onPreflop?: () => void; initialStreet?: LibraryFilter['street'] }) {
  const [manifest, setManifest] = useState<LibraryManifest | null>(null)
  const [client, setClient] = useState<Client | null>(null)
  const [entry, setEntry] = useState<SolvedDecision | null>(null)
  const [filter, setFilter] = useState<LibraryFilter>({ ...allSpots, street: initialStreet })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [spotNumber, setSpotNumber] = useState(1)
  const [selectedStreet, setSelectedStreet] = useState<Street>('Flop')
  const [decisions, setDecisions] = useState(0)
  const [evLoss, setEvLoss] = useState(0)
  const counted = useRef(false)
  const request = useRef(0)
  const replayFrames = useMemo(() => entry ? studyReplay(entry.scenario) : [], [entry])
  const replay = useHandReplay(replayFrames)

  useEffect(() => {
    let cancelled = false
    loadManifest().then(async data => {
      const library = createLibraryClient(data)
      const saved = new URLSearchParams(window.location.search).get('spot')
      const first = saved ? await library.getById(saved) : await library.next({ ...allSpots, street: initialStreet })
      if (cancelled) return
      rememberSpot(first.scenario.id)
      setManifest(data); setClient(library); setEntry(first); setSelectedStreet(first.scenario.street)
      setFilter({ ...allSpots, street: saved ? first.scenario.street : initialStreet }); setError(null); setLoading(false)
    }).catch((reason: unknown) => {
      if (!cancelled) { setError(reason instanceof Error ? reason.message : 'The solved library could not load.'); setLoading(false) }
    })
    return () => { cancelled = true }
  }, [reload, initialStreet])

  async function next(nextFilter = filter) {
    replay.stop()
    if (!client) { setLoading(true); setReload(value => value + 1); return }
    const token = ++request.current
    setLoading(true); setError(null)
    try {
      const loaded = await client.next(nextFilter)
      if (token !== request.current) return
      rememberSpot(loaded.scenario.id)
      setEntry(loaded); setSelectedStreet(loaded.scenario.street); setSpotNumber(value => value + 1); counted.current = false
    } catch (reason) {
      if (token === request.current) setError(reason instanceof Error ? reason.message : 'The next spot could not load.')
    } finally { if (token === request.current) setLoading(false) }
  }
  function changeFilter(value: LibraryFilter) { setFilter(value); void next(value) }
  const scenario = entry ? { ...entry.scenario, handNumber: spotNumber } : null
  const snapshots = useMemo(() => entry ? studySnapshots(entry.scenario) : {}, [entry])
  const reviewing = replay.active || scenario !== null && selectedStreet !== scenario.street
  const snapshot = snapshots[selectedStreet]
  const shownScenario = replay.frame ?? (scenario && reviewing && snapshot ? { ...scenario, ...snapshot, effectiveStack: Math.min(...snapshot.seats.filter(seat => seat.status !== 'Folded').map(seat => seat.stack)), availableActions: [], currentWager: undefined } : scenario)
  const summary = shownScenario ? reviewSummary(shownScenario) : null
  const result = entry ? solvedResult(entry) : undefined
  function record(decision: Decision) {
    if (!result || !scenario || counted.current) return
    const evaluation = evaluateSolved(result, decision, scenario.pot)
    counted.current = true
    setDecisions(value => value + 1); setEvLoss(value => value + evaluation.evLoss)
  }

  return <div className="solved-trainer">
    <main id="trainer" className="practice-session mx-auto w-full max-w-[1500px] px-[clamp(18px,3vw,48px)] pb-12">
      <section className="library-toolbar" aria-label="Practice filters">
        <div><span className="eyebrow">Solved practice</span><h1>Heads-up postflop</h1><p>Practice the strategy for the supplied ranges and bet sizes.</p></div>
        <label>Street<select value={filter.street} disabled={!client || loading} onChange={event => event.target.value === 'Preflop' && onPreflop ? onPreflop() : changeFilter({ ...filter, street: event.target.value as LibraryFilter['street'] })}>
          {onPreflop && <option value="Preflop">Preflop charts</option>}
          {['All', 'Flop', 'Turn', 'River'].map(street => <option key={street} value={street}>{street === 'All' ? 'All streets' : street}</option>)}
        </select></label>
        <label>Your position<select value={filter.position} disabled={!client || loading} onChange={event => changeFilter({ ...filter, position: event.target.value as Position | 'All' })}>
          {['All', 'BTN', 'CO', 'SB', 'BB'].map(position => <option key={position} value={position}>{position === 'All' ? 'All positions' : position}</option>)}
        </select></label>
        <span className="library-count">{client ? `${client.count(filter).toLocaleString()} matching spots · ${manifest?.trees} trees` : 'Loading library…'}</span>
      </section>
      <div className="practice-stats"><span>Spot {spotNumber}</span><span>{decisions} first attempts</span><span>{evLoss.toFixed(3)} BB total EV loss</span><span>Progress lasts for this visit</span></div>
      {(loading || error) && <div className={`dataset-banner ${error ? 'error' : 'loading'}`} role={error ? 'alert' : 'status'}>
        <Database size={16} /><span>{error ?? 'Loading solved spot…'}</span>
        {error && <button className="secondary-button" onClick={() => void next()}><RefreshCw size={16} /> Retry</button>}
      </div>}
      {scenario && !loading && !error && <div className="session-workspace grid grid-cols-[minmax(0,1fr)_310px] gap-[clamp(20px,3vw,42px)] pt-[28px] max-[1040px]:grid-cols-1">
        <div className="table-column min-w-0">
          <StreetNavigator currentStreet={scenario.street} selectedStreet={replay.frame?.street ?? selectedStreet} onSelect={street => { replay.stop(); setSelectedStreet(street) }} availableStreets={[scenario.street, ...Object.keys(snapshots) as Street[]]} />
          <ReplayControls replay={replay} onStart={() => setSelectedStreet(scenario.street)} />
          {reviewing && !replay.active && <section className="history-review-panel"><div><span className="eyebrow">Reviewing {selectedStreet}</span><h2>{summary?.headline}</h2><p>{summary?.detail}</p>{summary?.contribution && <p className="review-contribution">{summary.contribution}</p>}<p className="review-aggressor">{summary?.aggressor}</p></div><button onClick={() => setSelectedStreet(scenario.street)}>Return to {scenario.street} decision <ArrowRight size={15} /></button></section>}
          <PokerTable scenario={shownScenario!} />
        </div>
        <div className="decision-rail">
          <div className="decision-slot" hidden={reviewing}><ActionPanel key={`${spotNumber}-${scenario.id}`} scenario={scenario} result={result} onDecision={record} onNext={() => void next()} /></div>
          {!reviewing && <button className="skip-spot" onClick={() => void next()}>Skip spot <ArrowRight size={14} /></button>}
        <HandContext scenario={shownScenario!} solution={entry!.solution} reviewing={reviewing} />
        </div>
      </div>}
    </main>
  </div>
}
