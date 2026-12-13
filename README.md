# RangeLab — Poker GTO Trainer

A Hold'em practice app built with React, TypeScript, Vite and Tailwind CSS. Full
hand mode plays six-handed preflop through later streets against disclosed
simulated opponents. Solved spots mode serves real precomputed heads-up DCFR
strategies and action EVs. Both run entirely in the browser; offline solver
generation stays on the Windows PC.

## Roadmap

- **Full hand:** six-player preflop betting, variable callers and raises, all streets, showdown, side pots and all-ins. Starting street choices include Preflop, Flop, Turn and River; the hero can occupy any of the six positions. Opponent responses depend on cards, position and bet size and are explicitly simulated, without GTO grades or invented EVs.
- **Solved spots:** the street picker opens preflop chart drills or 9,678 real postflop training decisions from 72 converged solves. Postflop practice offers action frequencies and EV differences, street/position filters, first-attempt totals and retries. Preflop drills use the twenty published chart references, with frequency feedback rather than action EVs.
- **Landing page:** choose Simulated Play or Solved Spots. The latter offers Preflop, Flop, Turn and River; choosing a postflop street loads its matching library pool. The logo returns home and direct saved spot URLs still work.
- **Street review:** click an earlier street to view its board, pot, stacks and action state. Full hands retain genuine snapshots and pause while reviewing; a prior hero decision supports trying another line with the same deal. Solved studies reconstruct the known prior setup and action line, preserving the live decision and its feedback. Review headings summarize visible actions and pot/call context.
- **Replay:** solved spots animate the known preflop setup and recorded later actions to the exact live decision. Pause, restart or skip back to the decision; feedback stays intact. Historical bet sizes are rounded as recorded, while the final decision restores exact solver amounts. Preflop drills replay their opening sequence too.
- **Preflop charts:** the preflop holding panel opens twenty published 100 BB ART/GTO reference charts (five opens and fifteen single-open defenses), with mixed frequencies and the user's cards highlighted. Their raked assumptions differ from the full-hand simulation; they do not solve its arbitrary branches. See [sources and assumptions](docs/preflop-charts.md).
- **Session play:** player identities and stacks carry between hands. The button moves clockwise; UTG becomes BB, then SB, BTN, CO and HJ. Session rules can stop at the first bust or continue until hero busts or wins the table, with busted seats removed and correct heads-up blinds. New Session resets all stacks.
- **Decision feedback:** covered preflop decisions use published charts, with size mismatches and uncovered branches labeled. The feedback switch remembers its setting. Folding resolves the remaining bots immediately and reveals every hand on the table; the optional results popup shows hero and final-decision opponents. Undo restores the original cards, chips and prior decision across hands.
- **Compact play:** desktop places decisions beside the table and scrolls secondary history/context inside its panel. Phone keeps decisions below the table within one viewport. Feedback emphasizes action percentages; charts, outs, sizing, explanations and showdown details open in bounded panels on both.
- **Library:** three matchups, eight flop textures and independently re-solved reached turn/river subgames. Counts: 2,634 flop, 3,450 turn, 3,594 river decisions.
- **Next:** validated preflop/multiway solver coverage for full hands, saved sessions, missed-spot review, broader sizing menus and ranges. See [full-hand implementation and limits](docs/full-hand-training.md).

Starting ranges are authored study presets, not a solved preflop equilibrium. Results are conditional on those ranges and the configured betting tree. The initial corpus is rake-free, uses a 75%-pot bet menu plus all-in, 3x raises and a one-raise cap per street. It solves to at most 0.25%-of-pot tree exploitability. These are approximate equilibria of the configured heads-up games.

## Run locally

Live deployment: [poker.uuchen.dev](https://poker.uuchen.dev).
Full-hand mode is simulated, not GTO-solved. Only Solved spots uses the exported
heads-up strategies. The full-hand dealer can generate fresh hands continuously;
the 9,678 library entries are individual solved decisions, not complete hands.

```bash
npm ci
npm run dev
```

Build and lint:

```bash
npm run build
npm run lint
npm test
```

## Deployment

The GitHub Actions workflow verifies tests, lint, the production build and the
packaged static site, then publishes a commit-tagged GHCR image. It records that
version in `k8s/deployment.yaml`; Argo CD manages `k8s/` through the server repo's
`apps/poker-gto-trainer.yaml`. GHCR must allow anonymous pulls, as with the other
public apps. No solver or GPU runs on the VPS.

The nginx container runs without root, with a read-only filesystem and a small
temporary volume. HTML and the library manifest revalidate; hashed assets and
solution batches use immutable caching. JSON compression reduces library traffic.
The namespace is `poker-gto-trainer` and the ingress is `poker.uuchen.dev`.

## Monitoring

The official nginx Prometheus exporter exposes `/metrics` on the internal
`poker-gto-trainer-metrics.poker-gto-trainer.svc.cluster.local:9091` Service.
It reads nginx status over loopback (`127.0.0.1:8082/stub_status`). Neither raw
status nor metrics is exposed through the public web Service/Ingress.

Prometheus scrapes it every 60 seconds. The [RangeLab dashboard](https://grafana.uuchen.dev/d/poker-app)
combines exporter health/connections, Traefik origin request counts, HTTP errors,
latency/bandwidth, and cAdvisor/Kubernetes CPU, memory and restart metrics. The
dashboard is provisioned in the server repository's `manifests/grafana/poker-app.json`.

HTTP traffic means requests reaching the origin, including site assets and
solution batches. Cloudflare/browser cache hits do not reach the origin. Browser
hands, decisions, players and learning scores are not sent to this endpoint.
nginx's raw request counter includes probes/status scrapes; the dashboard uses
Traefik for user-facing traffic so those internal requests are excluded.

The exporter is pinned to 1.5.4 by digest, runs without root on a read-only
filesystem, and requests 5m CPU / 16 MiB memory with 50m / 64 MiB limits. CI checks
that real metrics advance and that the two internal paths stay private.

## Data architecture

### Offline solution library

Solutions are generated on Ryan's Windows PC (Ryzen 9 9900X, 12 cores,
32 GB RAM, RTX 5070 Ti with 16 GB VRAM). The initial library contains 47 batches
totalling 7,039,306 bytes (about 1,068,527 bytes if gzip transport is enabled).
The client checks batch SHA-256 hashes and loads only the requested batch, with
a two-batch cache. It avoids repeating spots within the filtered pool until
that pool is exhausted. Loading failures are shown explicitly.

Generate with a CUDA-capable GTOpen server executable:

```powershell
npm run solutions:generate -- path/to/gto-server.exe path/to/work-directory
npm run solutions:import -- path/to/work-directory/decisions.json
```

The generator starts its own loopback-only solver, enforces memory/time budgets,
records inputs and convergence data, and stops that process on exit. Place the
NVIDIA NVRTC DLL directory on PATH for the generation process. The app and VPS
do not need CUDA, Rust or the solver executable. See [the solver pipeline](docs/solver-pipeline.md)
for the pinned engine, setup, quality gates and limitations.

`npm run solutions:import -- path/to/decisions.json` validates an array of
`SolvedDecision` records defined in `src/solver/library.ts`, writes content-hashed
batches of at most 250 decisions to `public/data/solutions`, and publishes a manifest
last. It reports measured JSON and gzip sizes, distinct tree counts, street
coverage and projected storage for larger libraries. It rejects duplicate
decisions, invalid cards, mismatched action sizes, incomplete provenance and
solves that did not reach their declared convergence target. Validation checks
the export contract; it does not independently prove solver correctness.

Each record carries its ranges, tree configuration, rake and exploitability in
big blinds. Action EVs must share a baseline within a decision, so EV loss can
be computed by subtraction. Only fixed actions from the solved betting tree may
be offered. These are finite-tolerance solutions to that configured game.

The version-2 batch format stores shared ranges/tree context once per group;
each holding retains its own strategy, EVs and sampling measurements. Node.js
24+ runs the generator, importer and test runner. Synthetic test fixtures are
never training data. `generation-report.json` records every successful study.

The UI consumes `TrainingScenario` separately from its `SolverResult`. Solved
practice uses the real library via `src/solver/precomputed.ts`. The original
PokerBench sample and estimator remain as development references and are not
an automatic fallback for failed solver data. Earlier states in the initial study
presets are reconstructed from their known setup and recorded line. Historical
sizes use rounded export labels; live action EVs and sizes retain their saved
precision. The live action panel stays mounted during review, preserving its
feedback. Practice totals and full hands last for the current visit only.

`npm run data:build` downloads the official PokerBench test CSVs and regenerates `public/data/pokerbench-sample.json`. Attribution and licensing details are in `public/data/NOTICE.md`.
