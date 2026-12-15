import { useEffect, useState } from 'react'
import { ArrowRight, Pause, Play, RotateCcw, Undo2 } from 'lucide-react'
import type { Street } from '../types'
import { act, BB, bbText, dealNextStreet, legalActions, POSITIONS, potTotal, rewindHand, STREETS, streetFrame, type HandAction, type HandState } from '../hand/engine'
import { chooseOpponentAction, opponentDistribution, seededRandom } from '../hand/opponents'
import { handResult, handScenario } from '../hand/display'
import { PokerTable } from './PokerTable'
import { StreetNavigator } from './StreetNavigator'
import { reviewSummary } from '../reviewSummary'
import { stageDecision, type DecisionFeedback, type PendingDecision } from '../hand/feedback'
import { HandDecisionFeedback } from './HandDecisionFeedback'
import { DetailSheet, ResponsiveDetails } from './ResponsiveDetails'
import { HandReveal } from './HandReveal'
import { finishAfterFold, nextSessionHand, sessionEnd, startSession, type SessionRule } from '../hand/session'
import { preflopReference } from '../hand/preflopReference'

function nodeRandom(state: HandState) {
  let seed = state.id * 104729
  for (const event of state.log) for (const char of event.text) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) | 0
  return seededRandom(seed)
}

function HandActions({ state, onAction }: { state: HandState; onAction: (action: HandAction) => void }) {
  const legal = legalActions(state)
  const chart = preflopReference(state)
  const facingPreflopRaise = state.street === 'Preflop' && state.currentBet > BB
  const chartRaiseTo = chart?.sizeMatches && !facingPreflopRaise ? chart.chart.raiseToBb * BB : null
  const fallback = state.street === 'Preflop' ? opponentDistribution(state).raiseTo : state.currentBet === 0 ? Math.round(potTotal(state) * 0.75) : state.currentBet * 3
  const suggested = facingPreflopRaise ? legal.minRaiseTo : Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, chartRaiseTo ?? fallback))
  const [size, setSize] = useState(bbText(suggested))
  const amount = Math.round(Number(size) * BB)
  const valid = size.trim() !== '' && Number.isFinite(amount) && amount >= legal.minRaiseTo && amount <= legal.maxRaiseTo
  const aggressive = state.currentBet === 0 ? 'bet' : 'raise'
  const pot = potTotal(state)
  const presets = [
    ...(state.street === 'Preflop'
      ? facingPreflopRaise ? [{ label: 'Min', amount: legal.minRaiseTo }] : [{ label: chartRaiseTo === null ? 'Suggested' : 'Chart', amount: suggested }, { label: 'Min', amount: legal.minRaiseTo }]
      : [{ label: 'Min', amount: legal.minRaiseTo }, ...[0.33, 0.5, 0.75, 1].map(fraction => ({ label: `${Math.round(fraction * 100)}% pot`, amount: state.currentBet + Math.round((pot + legal.toCall) * fraction) }))]),
    { label: 'All-in', amount: legal.maxRaiseTo },
  ].filter(preset => preset.amount >= legal.minRaiseTo && preset.amount <= legal.maxRaiseTo)
    .filter((preset, index, values) => values.findIndex(other => other.amount === preset.amount) === index)
  return <section className="action-panel">
    <div className="action-heading"><div><span className="turn-indicator"><i /> Your turn · {POSITIONS[state.hero]}</span>
      <h2>{legal.toCall > 0 ? `${bbText(legal.toCall)} BB to call` : `${state.street} · choose your action`}</h2></div></div>
    {legal.canRaise && <ResponsiveDetails title="Bet Size" label={`Size: ${valid ? bbText(amount) : '—'} BB`} alwaysCollapsible><div className="hand-sizing">
      <div className="bet-presets">{presets.map(preset => <button key={preset.amount} onClick={() => setSize(bbText(preset.amount))}>{preset.label}</button>)}</div>
      <label>{aggressive === 'raise' ? 'Raise to (total this street)' : 'Bet amount'}<span><input aria-label={aggressive === 'raise' ? 'Raise to in BB' : 'Bet amount in BB'} type="number" min={legal.minRaiseTo / BB} max={legal.maxRaiseTo / BB} step="0.01" value={size} onChange={event => setSize(event.target.value)} /> BB</span></label>
      {!valid && <p role="alert">Choose {bbText(legal.minRaiseTo)}–{bbText(legal.maxRaiseTo)} BB.</p>}
    </div></ResponsiveDetails>}
    <div className="action-buttons">
      {legal.canFold && <button className="action-button action-fold" onClick={() => onAction({ action: 'fold' })}>Fold</button>}
      {legal.canCheck ? <button className="action-button action-check" onClick={() => onAction({ action: 'check' })}>Check</button> : <button className="action-button action-call" onClick={() => onAction({ action: 'call' })}>{legal.toCall === state.players[state.hero].stack ? 'Call all-in' : 'Call'} <small>{bbText(legal.toCall)} BB</small></button>}
      {legal.canRaise && <button className={`action-button action-${aggressive}`} disabled={!valid} onClick={() => onAction({ action: aggressive, amount })}>{aggressive === 'raise' ? 'Raise to' : 'Bet'} <small>{valid ? bbText(amount) : '—'} BB</small></button>}
    </div>
  </section>
}

export function FullHandTrainer() {
  const [startStreet, setStartStreet] = useState<Street>('Preflop')
  const [hero, setHero] = useState(-1)
  const [state, setState] = useState(() => startSession('Preflop'))
  const [sessionRule, setSessionRule] = useState<SessionRule>('first-bust')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [selected, setSelected] = useState<Street | 'live'>('live')
  const [paused, setPaused] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingDecision | null>(null)
  const [feedbackHistory, setFeedbackHistory] = useState<DecisionFeedback[]>([])
  const [undoSteps, setUndoSteps] = useState<{ state: HandState; feedback: DecisionFeedback[] }[]>([])
  const [lastHand, setLastHand] = useState<HandState | null>(null)
  const [lastHandOpen, setLastHandOpen] = useState(false)
  const [feedbackEnabled, setFeedbackEnabled] = useState(() => {
    try { return localStorage.getItem('rangelab.decisionFeedback') !== 'off' } catch { return true }
  })
  const folded = state.players[state.hero].folded
  const reviewing = selected !== 'live'
  const historical = reviewing ? streetFrame(state, selected) : undefined
  const visibleState = pending?.after.players[state.hero].folded ? pending.after : state
  const frame = historical ?? visibleState
  const scenario = handScenario(reviewing ? state : visibleState, frame)
  const ended = sessionEnd(visibleState, sessionRule)
  const summary = reviewSummary(scenario)
  const available = [...new Set(state.frames.map(item => item.street))]
  const isHeroTurn = state.phase === 'betting' && state.actor === state.hero

  useEffect(() => {
    if (pending || paused || reviewing || lastHandOpen || settingsOpen || folded || state.phase === 'complete' || isHeroTurn) return
    const timer = window.setTimeout(() => {
      setState(current => current !== state ? current : current.phase === 'deal' ? dealNextStreet(current) : act(current, chooseOpponentAction(current, nodeRandom(current))))
    }, state.phase === 'deal' ? 850 : 600)
    return () => window.clearTimeout(timer)
  }, [state, pending, paused, reviewing, lastHandOpen, settingsOpen, folded, isHeroTurn])

  function newHand(completed = state, preserveUndo = true) {
    try { const next = nextSessionHand(completed, { street: startStreet, rule: sessionRule }); setLastHand(completed); setLastHandOpen(false); setState(next); setSelected('live'); setPaused(false); setPending(null); setFeedbackHistory([]); setError(null); if (!preserveUndo) setUndoSteps([]) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create a hand') }
  }
  function newSession() {
    try { setState(startSession(startStreet, hero)); setPending(null); setSelected('live'); setPaused(false); setFeedbackHistory([]); setUndoSteps([]); setLastHand(null); setLastHandOpen(false); setSettingsOpen(false); setError(null) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not start a session') }
  }
  function submit(action: HandAction) {
    try {
      if (pending || !isHeroTurn) return
      const staged = stageDecision(state, action)
      const decision = staged.after.players[state.hero].folded ? { ...staged, after: finishAfterFold(staged.after, nodeRandom(staged.after)) } : staged
      if (decision.after.players[state.hero].folded || decision.after.phase === 'complete') setLastHand(decision.after)
      setUndoSteps(steps => [...steps, { state, feedback: feedbackHistory }])
      setFeedbackHistory(history => [...history, decision.feedback]); setError(null)
      if (feedbackEnabled) setPending(decision)
      else { setState(decision.after); setPaused(false) }
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Action is unavailable') }
  }
  function continueHand() {
    if (!pending) return
    if (pending.after.players[pending.after.hero].folded && !sessionEnd(pending.after, sessionRule)) { newHand(pending.after, true); return }
    setState(pending.after); setPending(null); setSelected('live'); setPaused(false)
  }
  function undoAction() {
    const previous = undoSteps.at(-1)
    if (!previous) return
    setState(previous.state); setFeedbackHistory(previous.feedback); setUndoSteps(steps => steps.slice(0, -1))
    if (lastHand?.id === previous.state.id) { setLastHand(null); setLastHandOpen(false) }
    setPending(null); setSelected('live'); setPaused(false); setError(null)
  }
  return <main id="trainer" className={`practice-session full-hand-session ${!reviewing && visibleState.phase === 'complete' ? 'hand-ended' : ''} mx-auto w-full max-w-[1500px] px-[clamp(18px,3vw,48px)] pb-12`}>
    <section className="library-toolbar session-toolbar" aria-label="Hand setup">
      <div><span className="eyebrow">Simulated Play</span><h1>Hold’em Session</h1><p>Published preflop charts where covered · simulated opponents.</p></div>
      <span className="session-hand-number">Hand {state.id} · {state.players.filter(player => player.initialStack > 0).length} players</span><button className="secondary-button" onClick={() => setSettingsOpen(true)}>Session</button>
    </section>
    <DetailSheet title="Session" open={settingsOpen} onClose={() => setSettingsOpen(false)} footer={<button className="next-button" onClick={newSession}><RotateCcw size={15} /> New Session · 100 BB</button>}><div className="session-settings"><label>Stop playing<select value={sessionRule} onChange={event => setSessionRule(event.target.value as SessionRule)}><option value="first-bust">When any player busts</option><option value="last-opponent">When you bust or win the table</option></select></label><label>Starting street<select value={startStreet} onChange={event => setStartStreet(event.target.value as Street)}>{STREETS.map(street => <option key={street} value={street}>{street}</option>)}</select></label><label>Initial position<select value={hero} onChange={event => setHero(Number(event.target.value))}><option value={-1}>Random</option>{POSITIONS.map((position, index) => <option key={position} value={index}>{position}</option>)}</select></label><p>Stacks carry over. BTN → SB → BB clockwise. New Session resets all stacks.</p></div></DetailSheet>
    <div className="play-options"><button type="button" className="feedback-toggle" role="switch" aria-label="Decision Feedback" aria-checked={feedbackEnabled} onClick={() => {
      const enabled = !feedbackEnabled
      setFeedbackEnabled(enabled)
      try { localStorage.setItem('rangelab.decisionFeedback', enabled ? 'on' : 'off') } catch { /* Storage is optional. */ }
      if (!enabled && pending) continueHand()
    }}><span className="switch-track" aria-hidden="true"><span /></span><span>Feedback</span><strong aria-hidden="true">{feedbackEnabled ? 'On' : 'Off'}</strong></button><div className="play-option-actions"><button className="undo-action" disabled={!undoSteps.length} onClick={undoAction}><Undo2 size={14} /> Undo Action</button>{lastHand && <button className="undo-action" onClick={() => setLastHandOpen(true)}>Last Hand</button>}</div></div>
    {lastHand && <DetailSheet title="Last Hand" open={lastHandOpen} onClose={() => setLastHandOpen(false)}><HandReveal state={lastHand} /></DetailSheet>}
    <div className="practice-stats"><span>Hand {state.id}</span><span>{state.players.filter(player => !player.folded).length} players remain</span><span>0.5 / 1 BB · 100 BB buy-in</span><span>Zero rake</span></div>
    {error && <p role="alert" className="dataset-banner error">{error}</p>}
    <div className="session-workspace grid grid-cols-[minmax(0,1fr)_310px] gap-[clamp(20px,3vw,42px)] pt-[20px] max-[1040px]:grid-cols-1">
      <div className="table-column min-w-0">
        {state.street !== 'Preflop' && <StreetNavigator currentStreet={state.street} selectedStreet={selected === 'live' ? state.street : selected} availableStreets={available} onSelect={street => setSelected(street === state.street ? 'live' : street)} />}
        {reviewing && <section className="history-review-panel"><div><span className="eyebrow">Hand paused · reviewing {frame.street}</span><h2>{summary.headline}</h2><p>{summary.detail}</p><p className="review-contribution">{summary.contribution}</p><p className="review-aggressor">{summary.aggressor}</p></div><div className="review-actions">
          <button onClick={() => setSelected('live')}>Return to live {state.street} <ArrowRight size={15} /></button>
          {historical?.actor === state.hero && historical.phase === 'betting' && <button onClick={() => { setState(rewindHand(state, historical)); setSelected('live'); setPaused(false); setPending(null); setFeedbackHistory(history => history.filter(item => item.logIndex < historical.logLength)); setUndoSteps([]) }}>Try another line · same deal</button>}
        </div></section>}
        <PokerTable scenario={scenario} />
      </div>
      <div className="decision-rail">
        {!reviewing && (pending ? <HandDecisionFeedback feedback={pending.feedback} onContinue={continueHand} nextLabel={pending.after.players[pending.after.hero].folded ? ended ? 'Session Result' : 'Next Hand' : pending.after.phase === 'complete' ? pending.after.result === 'showdown' ? 'Showdown' : 'Hand Result' : 'Next Decision'} /> : folded || state.phase === 'complete' ? <section className="action-panel hand-result"><span className="eyebrow">{ended ? 'Session complete' : state.result === 'showdown' ? 'Showdown' : 'Hand complete'}</span><h2>{ended ?? handResult(state)}</h2>
          {state.phase === 'complete' && <ResponsiveDetails title={state.result === 'showdown' ? 'Showdown' : 'Hand Results'} label="Hand Details" alwaysCollapsible footer={<button className="next-button" onClick={() => ended ? newSession() : newHand()}>{ended ? 'New Session' : 'Next Hand'} <ArrowRight size={16} /></button>}>
          <HandReveal state={state} />
          </ResponsiveDetails>}
          {ended && <button className="details-button" onClick={() => setSettingsOpen(true)}>Session Rules</button>}<button className="next-button" onClick={() => ended ? newSession() : newHand()}>{ended ? 'New Session' : 'Next Hand'} <ArrowRight size={16} /></button></section>
          : isHeroTurn ? <HandActions key={`${state.id}-${state.log.length}`} state={state} onAction={submit} />
            : <section className="action-panel opponent-turn" role="status"><div><span className="eyebrow">{paused ? 'Hand paused' : state.phase === 'deal' ? 'Betting round complete' : 'Opponent action'}</span><h2>{state.phase === 'deal' ? `Dealing ${STREETS[STREETS.indexOf(state.street) + 1]}…` : `${state.actor === null ? '' : state.players[state.actor].position} to act`}</h2></div><button className="secondary-button" onClick={() => setPaused(value => !value)}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? 'Resume' : 'Pause'}</button></section>)}
      <aside className="hand-history-panel">
        <span className="eyebrow">{reviewing ? `${frame.street} snapshot` : 'Live hand'}</span><h2>Hand history</h2>
        {startStreet !== 'Preflop' && <p className="hand-note">Earlier streets were simulated.</p>}
        <p className="hand-note">Opponents adapt to cards, position and bet size.</p>
        <ol className="action-history">{scenario.actionHistory.map((text, index) => <li className={index === scenario.actionHistory.length - 1 ? 'current' : ''} key={index}><span>{index + 1}</span>{text}</li>)}</ol>
        {feedbackHistory.length > 0 && <details className="decision-history"><summary>Your decision feedback ({feedbackHistory.length})</summary>{feedbackHistory.filter(item => !reviewing || item.logIndex < (historical?.logLength ?? 0)).map((item, index) => <div key={`${item.logIndex}-${index}`}><strong>{item.street} · {item.chosen}</strong><p>{item.headline}</p></div>)}</details>}
      </aside>
      </div>
    </div>
  </main>
}
