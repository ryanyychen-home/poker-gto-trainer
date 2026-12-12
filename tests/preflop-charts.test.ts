import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { preflopClass, preflopPracticeSpot } from '../src/hand/preflopPractice.ts'
import { seededRandom } from '../src/hand/opponents.ts'
import { legalActions, POSITIONS } from '../src/hand/engine.ts'

const data = JSON.parse(readFileSync(new URL('../src/data/preflop-charts.json', import.meta.url), 'utf8'))
test('published preflop charts cover five openings and all fifteen single-open responses', () => {
  assert.equal(data.charts.length, 20)
  assert.equal(data.charts.filter((chart: { opener: string | null }) => !chart.opener).length, 5)
  for (const chart of data.charts) {
    assert.equal(Object.keys(chart.hands).length, 169)
    for (const frequencies of Object.values(chart.hands) as number[][]) {
      assert.ok(frequencies.every(value => Number.isFinite(value) && value >= 0 && value <= 1.001))
      assert.ok(Math.abs(frequencies.reduce((sum, value) => sum + value, 0) - 1) < 0.001)
    }
    assert.ok(chart.hands.AA[0] > 0.99)
  }
})
test('preflop frequencies preserve published UTG opening and HJ raise-or-fold reference', () => {
  const utg = data.charts.find((chart: { id: string }) => chart.id === 'UTG-open')
  const hj = data.charts.find((chart: { id: string }) => chart.id === 'HJ-vs-UTG')
  const share = Object.entries(utg.hands).reduce((sum, [hand, frequency]) => sum + (frequency as number[])[0] * (hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12), 0) / 1326
  assert.ok(Math.abs(share - 0.199) < 0.002)
  assert.ok((Object.values(hj.hands) as number[][]).every(frequency => frequency[1] === 0))
  assert.equal(data.sources.length, 35)
  assert.ok(data.sources.every((source: { url: string; sha256?: string; absentAction?: boolean }) => source.url.startsWith('https://artgto.com/try/ranges/') && (source.absentAction || /^[a-f0-9]{64}$/.test(source.sha256 ?? ''))))
})

test('all preflop drill charts reach the right actor with the published opening size and unrevealed opponents', () => {
  for (const [index, chart] of data.charts.entries()) {
    const state = preflopPracticeSpot(chart, index + 1, seededRandom(index + 77))
    assert.equal(POSITIONS[state.actor!], chart.hero)
    assert.equal(state.phase, 'betting')
    assert.equal(state.street, 'Preflop')
    assert.equal(state.currentBet, chart.opener ? chart.opener === 'SB' ? 300 : 200 : 100)
    assert.ok(state.players.slice(0, state.hero).every(player => player.position === chart.opener || player.folded))
    assert.ok(legalActions(state).canRaise)
    assert.ok(chart.hands[preflopClass(state.players[state.hero].cards)])
    assert.equal(state.board.length, 0)
    assert.equal(state.frames[0].logLength, 1)
  }
})
