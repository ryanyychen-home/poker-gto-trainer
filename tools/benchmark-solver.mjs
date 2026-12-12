import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'

// GTOpen solve-cli at the pinned revision in docs/solver-pipeline.md.
const [executable, casesFile, outputDirectory] = process.argv.slice(2)
if (!executable || !casesFile || !outputDirectory) {
  throw new Error('Usage: node tools/benchmark-solver.mjs <solve-cli.exe> <cases.json> <output-directory>')
}
const binary = resolve(executable)
const cases = JSON.parse(readFileSync(resolve(casesFile), 'utf8'))
const output = resolve(outputDirectory)
mkdirSync(output, { recursive: true })
const results = []
const targetPct = 0.5
for (const item of cases) {
  if (!/^[a-z0-9-]+$/.test(item.id)) throw new Error('Invalid benchmark id')
  const config = JSON.stringify(item.spot, null, 2)
  const configPath = join(output, `${item.id}.json`)
  writeFileSync(configPath, config)
  // Alternate run order to reduce a systematic cold-start advantage.
  for (const repeat of [1, 2]) {
    for (const engine of repeat === 1 ? ['cpu', 'gpu'] : ['gpu', 'cpu']) {
      console.log(`Starting ${item.id}, ${engine}, repeat ${repeat}`)
      const start = performance.now()
      const run = spawnSync(binary, [configPath, '1000', String(targetPct)], {
        cwd: output,
        env: {
          ...process.env, SOLVER_GPU: engine === 'gpu' ? '1' : '0',
          SOLVER_THREADS: '12', SOLVER_STORAGE: 'f32', SOLVER_ALGO: 'dcfr',
          SOLVER_ISO: '1', SOLVER_GPU_MAX_CARDS_PER_GROUP: 'auto',
          SOLVER_GPU_BUDGET_MB: '12000', GTOPEN_GPU_TURN: '1',
        },
        encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      })
      const elapsedSeconds = (performance.now() - start) / 1000
      const log = `${run.stdout ?? ''}\n${run.stderr ?? ''}`
      const logFile = `${item.id}-${engine}-${repeat}.log`
      writeFileSync(join(output, logFile), log)
      const match = log.match(/done: iter (\d+) exploitability ([\d.]+)% pot in ([\d.]+)s/)
      const exploitabilityPct = match ? Number(match[2]) : null
      const result = {
        id: item.id, engine, repeat,
        configSha256: createHash('sha256').update(config).digest('hex'),
        elapsedSeconds, iterations: match ? Number(match[1]) : null,
        reportedSolveSeconds: match ? Number(match[3]) : null,
        exploitabilityPct, targetPct,
        // Require the final displayed value to be strictly below the target;
        // a rounded equality cannot establish convergence.
        reachedTarget: run.status === 0 && exploitabilityPct !== null && exploitabilityPct < targetPct,
        exitCode: run.status, error: run.error?.message ?? null, logFile,
      }
      results.push(result)
      writeFileSync(join(output, 'results.json'), `${JSON.stringify({
        binary, binarySha256: createHash('sha256').update(readFileSync(binary)).digest('hex'),
        threads: 12, storage: 'f32', gpuBudgetMb: 12000, results,
      }, null, 2)}\n`)
      console.log(JSON.stringify(result))
      if (run.status !== 0) throw new Error(`Benchmark failed; see ${join(output, logFile)}`)
    }
  }
}
