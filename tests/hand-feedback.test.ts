import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, createHand, dealNextStreet, legalActions } from '../src/hand/engine.ts'
import { decisionFeedback, stageDecision } from '../src/hand/feedback.ts'
import { seededRandom } from '../src/hand/opponents.ts'

test('every legal preflop choice can be staged without advancing the live state', () => {
  const state = createHand({ hero: 0, random: seededRandom(91) })
  const original = structuredClone(state)
  for (const action of [{ action: 'fold' }, { action: 'call' }, { action: 'raise', amount: 250 }] as const) {
    const pending = stageDecision(state, action)
    assert.deepEqual(state, original)
    assert.equal(pending.before, state)
    assert.equal(pending.after.log.length, state.log.length + 1)
    assert.equal(pending.feedback.street, 'Preflop')
    assert.ok(pending.feedback.explanation.length > 0)
    assert.ok(Math.abs(pending.feedback.reference.reduce((sum, choice) => sum + choice.probability, 0) - 1) < 1e-9)
  }
  assert.throws(() => stageDecision(state, { action: 'check' }), /Cannot check/)
})

test('feedback does not inspect opponents’ hole cards or the future runout', () => {
  const state = createHand({ hero: 0, random: seededRandom(44) })
  const changed = structuredClone(state)
  changed.players[1].cards = state.players[2].cards
  changed.deck.reverse(); changed.runoutDeck.reverse()
  assert.deepEqual(decisionFeedback(state, { action: 'call' }), decisionFeedback(changed, { action: 'call' }))
})

test('call threshold accounts for side-pot eligibility for a short all-in caller', () => {
  const state = createHand({ hero: 0 })
  state.players.forEach(p => { p.contributed = 0; p.committed = 0 })
  state.players[0].contributed = 100; state.players[0].committed = 100; state.players[0].stack = 100
  state.players[1].contributed = 1000; state.players[1].committed = 1000
  state.players[2].contributed = 200; state.players[2].committed = 200
  state.currentBet = 1000
  const feedback = decisionFeedback(state, { action: 'call' })
  assert.equal(feedback.toCall, 100)
  assert.equal(feedback.requiredEquity, 100 / 600)
})

test('raise feedback distinguishes the total target from additional chips committed', () => {
  let state = createHand({ hero: 4 })
  while (state.actor !== 4) state = act(state, { action: 'fold' })
  const feedback = stageDecision(state, { action: 'raise', amount: 300 }).feedback
  assert.equal(feedback.chosen, 'Raise to 3.00 BB')
  assert.match(feedback.sizing!, /add 2.50 BB/)
})

test('a final river decision is reviewed before showdown is committed', () => {
  let state = createHand({ hero: 3, random: seededRandom(12) })
  for (let step = 0; step < 50; step++) {
    if (state.street === 'River' && state.actor === 3 && state.pending.length === 1) break
    state = state.phase === 'deal' ? dealNextStreet(state) : act(state, { action: legalActions(state).canCheck ? 'check' : 'call' })
  }
  assert.equal(state.street, 'River')
  const pending = stageDecision(state, { action: 'check' })
  assert.equal(pending.before.phase, 'betting')
  assert.equal(pending.before.result, undefined)
  assert.equal(pending.after.phase, 'complete')
  assert.equal(pending.after.result, 'showdown')
  assert.equal(pending.feedback.requiredEquity, null)
})
