import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, createHand, dealNextStreet, legalActions, potTotal, rewindHand, settlePots, streetFrame, type HandState } from '../src/hand/engine.ts'
import { chooseOpponentAction, createPracticeHand, opponentDistribution, seededRandom } from '../src/hand/opponents.ts'
import { evaluateHand } from '../src/hand/evaluator.ts'
import { parseCards } from '../tools/gtopen-export.ts'
import { handScenario } from '../src/hand/display.ts'

function checkMoney(state: HandState) {
  const initial = state.players.reduce((sum, p) => sum + p.initialStack, 0)
  const remaining = state.players.reduce((sum, p) => sum + p.stack, 0)
  assert.equal(remaining + (state.phase === 'complete' ? 0 : potTotal(state)), initial)
  assert.ok(state.players.every(p => p.stack >= 0 && Number.isInteger(p.stack) && p.committed >= 0))
  assert.equal(new Set([...state.players.flatMap(p => p.cards), ...state.board, ...state.deck].map(card => `${card.rank}:${card.suit}`)).size, 12 + state.board.length + state.deck.length)
}
function passive(state: HandState) { return act(state, { action: legalActions(state).canCheck ? 'check' : 'call' }) }

test('hand-end reveal includes folded opponents but earlier snapshots keep their cards hidden', () => {
  for (const showdown of [false, true]) {
    let state = createHand({ hero: 3, random: seededRandom(73) })
    const beginning = state.frames[0]
    while (state.phase === 'betting') state = act(state, state.actor === 3 ? { action: 'raise', amount: 250 } : showdown && state.actor === 5 ? { action: 'call' } : { action: 'fold' })
    while (state.phase !== 'complete') state = state.phase === 'deal' ? dealNextStreet(state) : passive(state)
    assert.equal(state.result, showdown ? 'showdown' : 'fold')
    assert.ok(state.players.some(player => player.folded))
    assert.ok(handScenario(state).seats.every(seat => seat.cards?.length === 2))
    assert.ok(handScenario(state, beginning).seats.every(seat => seat.isHero || !seat.cards))
  }
})

test('preflop acts UTG first and preserves the big blind option after six limps', () => {
  let state = createHand({ random: seededRandom(1) })
  assert.equal(state.actor, 0)
  for (let i = 0; i < 5; i++) state = passive(state)
  assert.equal(state.actor, 5)
  assert.equal(legalActions(state).canCheck, true)
  assert.equal(legalActions(state).canRaise, true)
  state = passive(state)
  assert.equal(state.phase, 'deal')
  assert.equal(potTotal(state), 600)
  const flop = dealNextStreet(state)
  assert.equal(flop.actor, 4)
  assert.equal(flop.board.length, 3)
  assert.equal(state.board.length, 0)
  checkMoney(flop)
})

test('raise-to amounts and minimum reraises use the last full increment', () => {
  let state = createHand()
  state = act(state, { action: 'raise', amount: 250 })
  assert.equal(state.currentBet, 250)
  assert.equal(legalActions(state).toCall, 250)
  assert.equal(legalActions(state).minRaiseTo, 400)
  assert.throws(() => act(state, { action: 'raise', amount: 399 }), /Invalid/)
  state = act(state, { action: 'raise', amount: 700 })
  assert.equal(legalActions(state).minRaiseTo, 1150)
  checkMoney(state)
})

test('a short all-in does not reopen raising; cumulative short raises can reopen it', () => {
  let state = createHand({ stacks: [10000, 10000, 150, 200, 10000, 10000] })
  state = passive(state) // UTG calls 100
  state = passive(state) // HJ calls 100
  state = act(state, { action: 'raise', amount: 150 })
  state = passive(state) // BTN calls 150
  state = act(state, { action: 'fold' })
  state = act(state, { action: 'fold' })
  assert.equal(state.actor, 0)
  assert.equal(legalActions(state).canRaise, false)
  assert.equal(legalActions(state).toCall, 50)

  let cumulative = createHand({ stacks: [10000, 10000, 150, 200, 10000, 10000] })
  cumulative = passive(cumulative); cumulative = passive(cumulative)
  cumulative = act(cumulative, { action: 'raise', amount: 150 })
  cumulative = act(cumulative, { action: 'raise', amount: 200 })
  cumulative = act(cumulative, { action: 'fold' }); cumulative = act(cumulative, { action: 'fold' })
  assert.equal(cumulative.actor, 0)
  assert.equal(legalActions(cumulative).canRaise, true)
  assert.equal(legalActions(cumulative).minRaiseTo, 300)
})

test('folds return uncalled overbets and conserve all chips', () => {
  let state = act(createHand(), { action: 'raise', amount: 10000 })
  while (state.phase === 'betting') state = act(state, { action: 'fold' })
  assert.equal(state.phase, 'complete')
  assert.equal(state.result, 'fold')
  assert.equal(state.players[0].stack, 10150)
  assert.ok(state.log.some(event => event.text.includes('uncalled')))
  checkMoney(state)
})

test('all-in matched betting runs through the board without extra decisions', () => {
  let state = createHand({ stacks: Array(6).fill(100) })
  while (state.phase === 'betting') state = passive(state)
  for (let street = 0; street < 3; street++) { assert.equal(state.phase, 'deal'); state = dealNextStreet(state) }
  assert.equal(state.board.length, 5)
  assert.equal(state.phase, 'complete')
  checkMoney(state)
})

test('side pots restrict eligibility and split ties with odd chips left of the button', () => {
  const state = createHand()
  const players = state.players
  players.forEach(p => { p.folded = true; p.contributed = 0 })
  players[0] = { ...players[0], folded: false, contributed: 100, cards: parseCards('AhAd') }
  players[1] = { ...players[1], folded: false, contributed: 200, cards: parseCards('KhKd') }
  players[2] = { ...players[2], folded: false, contributed: 200, cards: parseCards('QhQd') }
  const awards = settlePots(players, parseCards('2c3c7s8s9d'))
  assert.equal(awards[0].amount, 300); assert.deepEqual(awards[0].winners, [0])
  assert.equal(awards[1].amount, 200); assert.deepEqual(awards[1].winners, [1])
  players[2].folded = true
  assert.deepEqual(settlePots(players, parseCards('TsJsQsKsAs'))[0].winners, [0, 1])
})

test('seven-card evaluator handles wheel straights, board ties and full-house kickers', () => {
  assert.equal(evaluateHand(parseCards('Ac2d3h4s5cKdQh')).category, 4)
  assert.ok(evaluateHand(parseCards('2c3d4h5s6cKdQh')).score > evaluateHand(parseCards('Ac2d3h4s5cKdQh')).score)
  assert.equal(evaluateHand(parseCards('AsKsQsJsTs2d3h')).category, 8)
  assert.equal(evaluateHand(parseCards('AhAdAcKhKd2s3s')).category, 6)
  assert.ok(evaluateHand(parseCards('AhAdAcKhKd2s3s')).score > evaluateHand(parseCards('KhKdKcAhAd2s3s')).score)
})

test('opponent continuation changes with price and does not read hidden hands or future cards', () => {
  const base = createHand()
  base.players[1].cards = parseCards('QcJd')
  const small = act(base, { action: 'raise', amount: 250 })
  const large = act(base, { action: 'raise', amount: 2500 })
  assert.ok(opponentDistribution(large).fold > opponentDistribution(small).fold)
  const changed = structuredClone(small)
  changed.players[0].cards = parseCards('AhAd'); changed.deck.reverse()
  assert.deepEqual(opponentDistribution(changed), opponentDistribution(small))
})

test('random six-player hands terminate legally and conserve chips through branches', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const random = seededRandom(seed)
    let state = createHand({ random, stacks: [2500, 5000, 7500, 10000, 15000, 20000] })
    for (let step = 0; step < 300 && state.phase !== 'complete'; step++) {
      checkMoney(state)
      state = state.phase === 'deal' ? dealNextStreet(state) : act(state, chooseOpponentAction(state, random))
    }
    assert.equal(state.phase, 'complete', `seed ${seed}`)
    checkMoney(state)
  }
})

test('later-street starts retain real earlier frames and can replay the same deal', () => {
  const state = createPracticeHand({ street: 'Turn', hero: 3, random: seededRandom(28) })
  assert.equal(state.street, 'Turn')
  assert.equal(state.board.length, 4)
  const preflop = streetFrame(state, 'Preflop')!
  assert.equal(preflop.board.length, 0)
  assert.equal(preflop.actor, state.hero)
  const rewound = rewindHand(state, preflop)
  assert.equal(rewound.street, 'Preflop')
  assert.equal(rewound.actor, state.hero)
  assert.deepEqual(rewound.players[state.hero].cards, state.players[state.hero].cards)
  assert.equal(rewound.deck.length, 40)
  checkMoney(rewound)
  const view = handScenario(state, preflop)
  assert.equal(view.board.length, 0)
  assert.ok(view.seats.every(seat => !seat.cards || seat.isHero))
  assert.ok(!view.actionHistory.some(text => text.startsWith('Turn dealt')))
})

test('all starting street options create a playable six-player deal with genuine prior states', () => {
  for (const [index, street] of ['Preflop', 'Flop', 'Turn', 'River'].entries()) {
    const state = createPracticeHand({ street: street as HandState['street'], hero: index, random: seededRandom(45 + index) })
    assert.equal(state.street, street)
    assert.equal(state.players.length, 6)
    assert.equal(state.players[index].folded, false)
    assert.equal(state.board.length, [0, 3, 4, 5][index])
    checkMoney(state)
  }
})

test('normal heads-up pot with dead blind money is one pot, not artificial side pots', () => {
  const state = createHand()
  state.players.forEach(p => { p.folded = true; p.contributed = 0 })
  state.players[0] = { ...state.players[0], folded: false, contributed: 250, cards: parseCards('AhAd') }
  state.players[1] = { ...state.players[1], folded: false, contributed: 250, cards: parseCards('KhKd') }
  state.players[4].contributed = 50
  const awards = settlePots(state.players, parseCards('2c3d7h8h9s'))
  assert.equal(awards.length, 1)
  assert.equal(awards[0].amount, 550)
})
