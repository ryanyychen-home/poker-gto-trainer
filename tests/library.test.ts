import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { demoScenario } from '../src/demoScenario.ts'
import { validateSolvedDecision, type SolvedDecision } from '../src/solver/library.ts'

// Synthetic numbers for validation tests only; never published as training content.
function fixture(): SolvedDecision {
  return {
    scenario: {
      ...structuredClone(demoScenario), id: 'validation-fixture', source: 'solver',
      availableActions: [{ action: 'check', label: 'Check' }, { action: 'bet', label: 'Bet', amount: 3 }],
    },
    solution: {
      engine: 'TEST ONLY', treeId: 'test-tree', nodeId: 'root',
      ranges: { oop: 'AA', ip: 'JJ' }, treeConfig: 'test-only',
      rake: { rate: 0, capBb: 0 }, exploitabilityBb: 0.001, targetExploitabilityBb: 0.01,
      actions: [{ action: 'check', probability: 0.5, evBb: 3 }, { action: 'bet', amount: 3, probability: 0.5, evBb: 3 }],
    },
  }
}

test('accepts a complete, converged export without mutating it', () => {
  const entry = fixture()
  const before = structuredClone(entry)
  validateSolvedDecision(entry)
  assert.deepEqual(entry, before)
})

for (const [name, mutate] of Object.entries({
  'unconverged solutions': (entry: SolvedDecision) => { entry.solution.exploitabilityBb = 1 },
  'invented frequency mass': (entry: SolvedDecision) => { entry.solution.actions[0].probability = 0.9 },
  'duplicate cards': (entry: SolvedDecision) => { entry.scenario.board[0] = entry.scenario.seats.find(s => s.isHero)!.cards![0] },
  'missing ranges': (entry: SolvedDecision) => { entry.solution.ranges.oop = '' },
  'unavailable sizes': (entry: SolvedDecision) => { entry.solution.actions[1].amount = 4 },
  'nonfinite EV': (entry: SolvedDecision) => { entry.solution.actions[0].evBb = NaN },
  'estimated sources': (entry: SolvedDecision) => { entry.scenario.source = 'pokerbench' },
  'free-form sizing': (entry: SolvedDecision) => { entry.scenario.availableActions[1].min = 1 },
})) {
  test(`rejects ${name}`, () => {
    const entry = fixture()
    mutate(entry)
    assert.throws(() => validateSolvedDecision(entry))
  })
}

test('import publishes hashed batches and measures actual export size; invalid imports preserve the manifest', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rangelab-import-'))
  const input = join(dir, 'input.json')
  const output = join(dir, 'library')
  const entries = Array.from({ length: 251 }, (_, i) => {
    const entry = fixture()
    entry.scenario.id = `test-${i}`
    entry.solution.nodeId = `node-${i}`
    return entry
  })
  await writeFile(input, JSON.stringify(entries))
  const run = () => execFileSync(process.execPath, ['tools/import-solutions.ts', input, output], { encoding: 'utf8', stdio: 'pipe' })
  const report = JSON.parse(run())
  assert.equal(report.decisions, 251)
  assert.equal(report.trees, 1)
  assert.deepEqual(report.shards.map((shard: { count: number }) => shard.count), [250, 1])
  let size = 0
  for (const shard of report.shards) {
    const body = await readFile(join(output, shard.file))
    assert.equal(body.length, shard.bytes)
    size += body.length
  }
  assert.equal(size, report.bytes)
  const before = await readFile(join(output, 'manifest.json'), 'utf8')
  await writeFile(input, JSON.stringify([entries[0], entries[0]]))
  assert.throws(run)
  assert.equal(await readFile(join(output, 'manifest.json'), 'utf8'), before)
})
