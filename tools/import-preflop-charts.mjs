import { writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const seats = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']
const sourceSeat = { UTG: 'UTG', HJ: 'MP', CO: 'CO', BTN: 'BU', SB: 'SB', BB: 'BB' }
const ranks = 'AKQJT98765432'
const hands = [...ranks].flatMap((a, row) => [...ranks].map((b, col) => row === col ? a + b : row < col ? a + b + 's' : b + a + 'o'))
const sources = []
function raiseToBb(hero, opener) {
  if (!opener) return hero === 'SB' ? 3 : 2
  if (hero === 'HJ' || hero === 'CO') return 6.5
  if (hero === 'BTN') return 7
  if (hero === 'SB') return opener === 'BTN' ? 8.5 : 9
  if (hero === 'BB') return opener === 'SB' ? 9 : opener === 'BTN' ? 9.5 : 10
  throw new Error(`Missing published raise size for ${hero} vs ${opener}`)
}
async function load(hero, file, optional = false) {
  const url = `https://artgto.com/try/ranges/${sourceSeat[hero].toLowerCase()}/${file}.txt`
  const response = await fetch(url)
  // The source viewer omits the call file for its raise-or-fold seats.
  if (response.status === 404 && optional) {
    sources.push({ url, absentAction: true })
    return Object.fromEntries(hands.map(hand => [hand, 0]))
  }
  if (!response.ok) throw new Error(`${response.status}: ${url}`)
  const text = await response.text()
  sources.push({ url, sha256: createHash('sha256').update(text).digest('hex') })
  const combos = new Map()
  function take(value, frequency) {
    for (const combo of value.split(',').map(value => value.trim()).filter(Boolean)) {
      if (!/^[AKQJT2-9][cdhs][AKQJT2-9][cdhs]$/.test(combo)) throw new Error(`Invalid combo ${combo}`)
      if (!Number.isFinite(frequency) || frequency < 0 || frequency > 1) throw new Error('Invalid frequency')
      if (combos.has(combo)) throw new Error(`Duplicate combo ${combo}`)
      combos.set(combo, frequency)
    }
  }
  const weighted = /\[([0-9.]+)\]([^\[]*)\[\/[0-9.]+\]/g
  for (const match of text.matchAll(weighted)) take(match[2], Number(match[1]) / 100)
  take(text.replace(weighted, ''), 1)
  const result = Object.fromEntries(hands.map(hand => [hand, 0]))
  for (const [combo, weight] of combos) {
    const a = combo[0], b = combo[2]
    const [high, low] = ranks.indexOf(a) < ranks.indexOf(b) ? [a, b] : [b, a]
    const hand = a === b ? a + b : high + low + (combo[1] === combo[3] ? 's' : 'o')
    result[hand] += weight / (hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12)
  }
  return result
}
const charts = []
for (let i = 0; i < seats.length; i++) {
  const hero = seats[i], actor = sourceSeat[hero]
  if (hero !== 'BB') {
    const raise = await load(hero, `${actor}_RFI`)
    charts.push({ id: `${hero}-open`, hero, opener: null, raiseToBb: raiseToBb(hero, null), hands: Object.fromEntries(hands.map(hand => [hand, [raise[hand], 0, 1 - raise[hand]]])) })
  }
  for (const opener of seats.slice(0, i)) {
    const [raise, call] = await Promise.all([load(hero, `${actor}_3bet_vs_${sourceSeat[opener]}_RFI`), load(hero, `${actor}_call_vs_${sourceSeat[opener]}_RFI`, true)])
    const values = Object.fromEntries(hands.map(hand => {
      if (raise[hand] + call[hand] > 1.001) throw new Error(`Excess frequency ${hero} ${opener} ${hand}`)
      return [hand, [raise[hand], call[hand], Math.max(0, 1 - raise[hand] - call[hand])]]
    }))
    charts.push({ id: `${hero}-vs-${opener}`, hero, opener, raiseToBb: raiseToBb(hero, opener), hands: values })
  }
}
const data = { source: 'ART/GTO', url: 'https://artgto.com/learn/ranges/', retrieved: new Date().toISOString(), assumptions: '6-max · 100 BB · 5% rake, 3 BB cap · 2 BB opens (SB 3 BB)', sources, charts }
await writeFile(new URL('../src/data/preflop-charts.json', import.meta.url), JSON.stringify(data))
console.log(`Imported ${charts.length} charts, ${sources.length} source files, 169 hands per chart`)
