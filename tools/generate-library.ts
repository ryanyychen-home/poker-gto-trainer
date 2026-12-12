import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { actionFrequencies, continuationSpot, exportNode, treeId, REVISION, type NodeView, type PathStep, type SolveStatus, type SpotRequest, type StudyContext } from './gtopen-export.ts'
import { validateSolvedDecision, type SolvedDecision } from '../src/solver/library.ts'

const [binaryArg, directoryArg, limitArg] = process.argv.slice(2)
if (!binaryArg || !directoryArg) throw new Error('Usage: node tools/generate-library.ts <gto-server.exe> <work-directory> [flop-jobs=24]')
const binary = resolve(binaryArg)
const directory = resolve(directoryArg)
const limit = Number(limitArg ?? 24)
if (!Number.isInteger(limit) || limit < 1 || limit > 24) throw new Error('flop-jobs must be 1..24')
await mkdir(directory, { recursive: true })
const binaryHash = createHash('sha256').update(await readFile(binary)).digest('hex')
const port = await new Promise<number>((resolvePort, reject) => {
  const probe = createServer()
  probe.on('error', reject)
  probe.listen(0, '127.0.0.1', () => { const address = probe.address(); if (!address || typeof address === 'string') return reject(new Error('No local port')); probe.close(() => resolvePort(address.port)) })
})
const log = createWriteStream(resolve(directory, 'solver-server.log'), { flags: 'a' })
const child = spawn(binary, [], {
  cwd: directory, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: String(port), GTOPEN_HOST: '127.0.0.1', SOLVER_THREADS: '12', SOLVER_COMPRESS: '0', SOLVER_GPU: '1', SOLVER_GPU_MEM_MB: '12000', SOLVER_MEM_MB: '18000' },
})
child.stdout.pipe(log); child.stderr.pipe(log)
let spawnError: Error | undefined
child.on('error', error => { spawnError = error })
let cancelled = false
process.on('SIGINT', () => { cancelled = true })
process.on('SIGTERM', () => { cancelled = true })
const endpoint = `http://127.0.0.1:${port}`
async function api<T>(route: string, body?: unknown): Promise<T> {
  if (cancelled) throw new Error('Generation cancelled')
  const response = await fetch(`${endpoint}/api/${route}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(180000) })
  if (!response.ok) throw new Error(`${route}: ${response.status} ${await response.text()}`)
  return response.json() as Promise<T>
}
const profiles: { positions: SpotRequest['positions']; label: string; ranges: [string, string]; pot: number; stack: number; history: string[] }[] = [
  { positions: ['BB', 'BTN'], label: 'BB vs BTN · Single-raised pot · 100 BB start', pot: 5.5, stack: 97.5,
    ranges: ['JJ-22,AQs-A2s,AQo-AJo,KTs+,QTs+,JTs,T9s,98s,87s,76s,65s,54s,KQo', '22+,A2s+,K9s+,Q9s+,J9s+,T8s+,98s,87s,76s,65s,A9o+,KTo+,QTo+,JTo'], history: ['BTN raises to 2.5 BB', 'SB folds', 'BB calls'] },
  { positions: ['BB', 'CO'], label: 'BB vs CO · Single-raised pot · 40 BB start', pot: 5.5, stack: 37.5,
    ranges: ['TT-22,AJs-A2s,AQo-ATo,KTs+,QTs+,JTs,T9s,98s,87s,76s,KQo', '55+,A5s+,KTs+,QTs+,JTs,T9s,98s,ATo+,KJo+,QJo'], history: ['CO raises to 2.5 BB', 'BTN and SB fold', 'BB calls'] },
  { positions: ['SB', 'BTN'], label: 'SB vs BTN · 3-bet pot · 100 BB start', pot: 21, stack: 90,
    ranges: ['TT+,AQs+,AKo,A5s-A4s,KQs', 'QQ-55,AQs-AJs,AKo-AQo,KQs,QJs,JTs,T9s,98s'], history: ['BTN raises to 2.5 BB', 'SB raises to 10 BB', 'BB folds', 'BTN calls'] },
]
const boards = [
  { flop: 'Kh7d2c', turn: '9s', river: '3h', texture: 'High dry rainbow' },
  { flop: 'As8s3d', turn: '6h', river: 'Ts', texture: 'Ace-high two-tone' },
  { flop: 'QhJh4h', turn: '2c', river: '9d', texture: 'Monotone' },
  { flop: '9s8d7s', turn: '2h', river: 'Ac', texture: 'Connected two-tone' },
  { flop: 'KdKc5h', turn: '8s', river: '2d', texture: 'Paired high' },
  { flop: '6c5d2h', turn: 'Js', river: '4c', texture: 'Low connected' },
  { flop: 'AcQdTs', turn: '3h', river: '7c', texture: 'Broadway rainbow' },
  { flop: '7c7d2s', turn: 'Qh', river: '9c', texture: 'Paired low' },
]
const report: { revision: string; binarySha256: string; jobs: unknown[]; decisions: number; failures: unknown[] } = { revision: REVISION, binarySha256: binaryHash, jobs: [], decisions: 0, failures: [] }
const decisions: SolvedDecision[] = []
const size = { bet: '75', raise: '3x', donk: '75' }

async function solve(spot: SpotRequest, context: StudyContext): Promise<{ root: NodeView; status: SolveStatus; entries: SolvedDecision[] }> {
  const id = treeId(spot)
  const cache = resolve(directory, `${id}.json`)
  await api('spot', spot)
  await api('solve', { max_iterations: 4000, target_exploit_pct: 0.25, check_every: 20, algorithm: 'dcfr' })
  const started = Date.now()
  let status: SolveStatus
  do {
    if (Date.now() - started > 180000) { await api('stop', {}); throw new Error(`Solve timed out: ${id}`) }
    await delay(300)
    status = await api<SolveStatus>('status')
  } while (status.state === 'running')
  if (status.error || status.state !== 'done' || !Number.isFinite(status.exploit_pct) || status.exploit_pct > 0.25) throw new Error(`Solve failed accuracy gate: ${JSON.stringify(status)}`)
  const root = await api<NodeView>('node', { path: [] })
  const rootValues = root.players.map(player => {
    const mass = player.hands.reduce((sum, hand) => sum + hand.reach * hand.valid, 0)
    return player.hands.reduce((sum, hand) => sum + hand.reach * hand.valid * (hand.ev ?? 0), 0) / mass
  })
  if (spot.rake_pct === 0 && Math.abs(rootValues[0] + rootValues[1] - root.pot) > Math.max(0.0001, root.pot * 0.00001)) throw new Error('Solver export failed the pot-share EV conservation check')
  const nodes: { path: PathStep[]; node: NodeView }[] = [{ path: [], node: root }]
  const frequencies = actionFrequencies(root)
  for (const [index, action] of root.actions.entries()) {
    if (action.kind === 'fold' || action.kind === 'call' || frequencies[index] < 0.05) continue
    const path: PathStep[] = [{ type: 'action', index }]
    const node = await api<NodeView>('node', { path })
    if (node.node_type === 'action') nodes.push({ path, node })
  }
  await writeFile(cache, JSON.stringify({ binarySha256: binaryHash, spot, context, status, root, nodes }))
  const entries = nodes.flatMap(({ node, path }) => exportNode(spot, context, status, root, node, path))
  report.jobs.push({ treeId: id, board: spot.board, context: context.label, engine: status.gpu ? 'gpu' : 'cpu', iteration: status.iteration, exploitabilityBb: status.exploit_chips, targetExploitabilityBb: spot.starting_pot * 0.0025, seconds: status.elapsed_secs, decisions: entries.length })
  console.log(JSON.stringify(report.jobs.at(-1)))
  return { root, status, entries }
}

async function nextStreet(spot: SpotRequest, context: StudyContext, root: NodeView, card: string): Promise<ReturnType<typeof continuationSpot> | null> {
  // Find a commonly reached non-all-in line to the next street. No low-reach branch exports.
  const queue: { node: NodeView; path: PathStep[]; probability: number }[] = [{ node: root, path: [], probability: 1 }]
  let visits = 0
  while (queue.length && visits++ < 18) {
    queue.sort((a, b) => b.probability - a.probability)
    const item = queue.shift()!
    if (item.node.node_type === 'chance') {
      if (!item.node.available_cards?.includes(card)) continue
      const path: PathStep[] = [...item.path, { type: 'card', card }]
      const node = await api<NodeView>('node', { path })
      if (node.node_type === 'action' && spot.effective_stack - (node.put[0] - spot.starting_pot / 2) >= 1) return continuationSpot(spot, context, node, path)
      continue
    }
    if (item.node.node_type !== 'action' || item.path.length >= 5) continue
    const frequencies = actionFrequencies(item.node)
    const options = item.node.actions.map((action, index) => ({ action, index, probability: item.probability * frequencies[index] }))
      .filter(option => option.action.kind !== 'fold' && option.probability >= 0.05).sort((a, b) => b.probability - a.probability)
    for (const option of options.slice(0, 3)) {
      const path: PathStep[] = [...item.path, { type: 'action', index: option.index }]
      queue.push({ node: await api<NodeView>('node', { path }), path, probability: option.probability })
    }
  }
  return null
}

try {
  let ready = false
  for (let i = 0; i < 100; i++) {
    if (spawnError || child.exitCode !== null) throw spawnError ?? new Error('Solver server exited; inspect its log')
    try { await api('status'); ready = true; break } catch { await delay(200) }
  }
  if (!ready) throw new Error('Solver server did not become ready')
  let completed = 0
  outer: for (const board of boards) for (const profile of profiles) {
    if (completed++ >= limit) break outer
    let spot: SpotRequest = { board: board.flop, range_oop: profile.ranges[0], range_ip: profile.ranges[1], starting_pot: profile.pot, effective_stack: profile.stack, rake_pct: 0, rake_cap: 0, allin_threshold: 67, add_allin: true, max_raises: 1, oop: [size, size, size], ip: [size, size, size], positions: profile.positions }
    let context: StudyContext = { label: `${profile.label} · ${board.texture}`, positions: profile.positions, history: [...profile.history, `Flop ${board.flop}`], rangeSource: 'Authored study presets; not a solved preflop equilibrium.' }
    try {
      for (let street = 0; street < 3; street++) {
        const result = await solve(spot, context)
        decisions.push(...result.entries)
        report.decisions = decisions.length
        await writeFile(resolve(directory, 'generation-report.json'), JSON.stringify(report, null, 2))
        if (street === 2) break
        const next = await nextStreet(spot, context, result.root, street === 0 ? board.turn : board.river)
        if (!next) break
        spot = next.spot; context = next.context
      }
    } catch (error) {
      if (cancelled) throw error
      report.failures.push({ board: spot.board, context: context.label, error: String(error) })
      console.error(`Skipping failed study: ${String(error)}`)
    }
  }
  if (!decisions.length) throw new Error('No decisions passed the generation gates')
  for (const entry of decisions) validateSolvedDecision(entry)
  const file = resolve(directory, 'decisions.json')
  await writeFile(`${file}.tmp`, JSON.stringify(decisions))
  await rename(`${file}.tmp`, file)
  await writeFile(resolve(directory, 'generation-report.json'), JSON.stringify(report, null, 2))
  console.log(`Generated ${decisions.length} decisions from ${report.jobs.length} solves; ${report.failures.length} failed studies. ${file}`)
} finally {
  child.kill()
  log.end()
}
