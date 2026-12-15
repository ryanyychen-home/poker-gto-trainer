import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from '../src/data/preflop-charts.json' with { type: 'json' }
import { act, createHand } from '../src/hand/engine.ts'
import { decisionFeedback } from '../src/hand/feedback.ts'
import { preflopClass, preflopPracticeSpot } from '../src/hand/preflopPractice.ts'
import { preflopReference } from '../src/hand/preflopReference.ts'
import { handScenario } from '../src/hand/display.ts'
import { seededRandom } from '../src/hand/opponents.ts'

test('simulated preflop feedback reproduces all 20 published charts exactly', () => {
  for (const [index, chart] of data.charts.entries()) {
    const state = preflopPracticeSpot(chart, index + 1, seededRandom(index + 22))
    const expected = (chart.hands as Record<string, number[]>)[preflopClass(state.players[state.hero].cards)]
    const feedback = decisionFeedback(state, { action: 'fold' })
    assert.equal(feedback.source, 'chart')
    assert.equal(feedback.chartId, chart.id)
    assert.equal(feedback.chartSizeMatches, true)
    assert.deepEqual(feedback.reference.map(item => item.probability), [expected[2], expected[1], expected[0]])
    assert.equal(handScenario(state).preflopChartId, chart.id)
    assert.equal(feedback.reference[2].amount, chart.raiseToBb * 100)
  }
})

test('published chart sizing is part of preflop raise feedback', () => {
  const chart = data.charts.find(item => item.id === 'BB-vs-BTN')!
  const state = preflopPracticeSpot(chart, 30, seededRandom(52))
  const matched = decisionFeedback(state, { action: 'raise', amount: chart.raiseToBb * 100 })
  const mismatched = decisionFeedback(state, { action: 'raise', amount: 600 })
  assert.equal(matched.chartSizeMatches, true)
  assert.equal(mismatched.chartSizeMatches, false)
  assert.match(mismatched.headline, /9.5 BB/)
  assert.match(mismatched.sizing!, /target is 9.5 BB/)
})

test('different opening sizes retain chart frequencies with an explicit mismatch', () => {
  let state = createHand({ hero: 1, random: seededRandom(15) })
  state = act(state, { action: 'raise', amount: 450 })
  const feedback = decisionFeedback(state, { action: 'raise', amount: 1000 })
  const chart = data.charts.find(item => item.id === 'HJ-vs-UTG')!
  const expected = (chart.hands as Record<string, number[]>)[preflopClass(state.players[1].cards)]
  assert.equal(feedback.source, 'chart')
  assert.equal(feedback.chartSizeMatches, false)
  assert.match(feedback.sourceNote, /actual opening size differs/)
  assert.deepEqual(feedback.reference.map(item => item.probability), [expected[2], expected[1], expected[0]])
  assert.doesNotMatch(feedback.sizing!, /model/)
})

test('chart follows the hero seat and known opener while opponents are still acting', () => {
  let state = createHand({ hero: 3 })
  assert.equal(handScenario(state).preflopChartId, 'BTN-open')
  state = act(state, { action: 'raise', amount: 200 })
  assert.equal(handScenario(state).preflopChartId, 'BTN-vs-UTG')
  state = act(state, { action: 'call' })
  assert.equal(handScenario(state).preflopChartId, undefined)
  assert.equal(handScenario(state).preflopChartUnavailable, true)
})

test('limps, callers, reraises, prior hero actions and all-ins do not claim chart coverage', () => {
  let limped = act(createHand({ hero: 1 }), { action: 'call' })
  assert.equal(preflopReference(limped), null)
  let called = act(createHand({ hero: 2 }), { action: 'raise', amount: 200 })
  called = act(called, { action: 'call' })
  let reraised = act(createHand({ hero: 2 }), { action: 'raise', amount: 200 })
  reraised = act(reraised, { action: 'raise', amount: 700 })
  let returning = act(createHand({ hero: 0 }), { action: 'raise', amount: 200 })
  returning = act(returning, { action: 'raise', amount: 700 })
  while (returning.actor !== 0) returning = act(returning, { action: 'fold' })
  const allIn = act(createHand({ hero: 1 }), { action: 'raise', amount: 10000 })
  const short = createHand({ hero: 0, stacks: [5000, 10000, 10000, 10000, 10000, 10000] })
  for (const state of [limped, called, reraised, returning, allIn, short]) {
    assert.equal(preflopReference(state), null)
    const feedback = decisionFeedback(state, { action: 'fold' })
    assert.equal(feedback.source, 'simulation')
    assert.match(feedback.sourceNote, /No published chart/)
  }
  limped = act(limped, { action: 'fold' })
  assert.equal(preflopReference(limped), null)
})
