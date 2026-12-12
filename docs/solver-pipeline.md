# Offline solver pipeline

## Hardware and engine

Generate training data on the Windows PC: Ryzen 9 9900X (12 physical cores),
32 GB system RAM and RTX 5070 Ti (16 GB VRAM). Production only serves exported
decisions. No solver service is required on the VPS.

The initial benchmark uses [GTOpen](https://github.com/MatthewPDingle/GTOpen),
revision `3785ce5a18b1c297ad34aab61665f13f6755731b`, built with:

```powershell
cargo build --release -p solver --bin solve-cli --features gpu --locked
```

This engine now supplies the trainer's initial real-solution library. The upstream
license is Apache-2.0. The benchmark's GPU correctness check is
`gpu_converges_and_matches_cpu` from `crates/solver/tests/gpu.rs`; it downloads
GPU strategies and checks their exploitability using CPU evaluation.

The current chat's temporary toolchain lives under `../tmp/rangelab-tools/`.
Rust, Windows SDK packages and NVIDIA NVRTC were installed there without
modifying the system PATH. Visual Studio's existing C++ compiler is used.
These local tool paths are specific to this checkout and are not deployment
dependencies. No upstream source changes were made.

## Reproduce the initial comparison

With the built executable and CUDA runtime compiler DLL directory on PATH:

```powershell
node tools/benchmark-solver.mjs path/to/solve-cli.exe tools/solver-benchmark-cases.json path/to/output
```

The runner compares two CPU and two GPU processes per case, alternating order.
It uses 12 CPU workers, f32 storage, DCFR, suit isomorphism, a 0.5%-of-pot
exploitability target and at most 1,000 iterations. Each process has a
three-minute time limit. GPU layout planning has a 12 GB budget. Timings include
process startup, tree construction, CUDA compilation and final synchronization.
The first GPU process may pay an additional driver compilation cost.

It writes exact input configurations, their SHA-256 hashes, executable hash,
individual logs and `results.json`. A process completing successfully without
reaching the target is marked `reachedTarget: false`. Displayed accuracy is
rounded by the upstream CLI; the runner conservatively rejects equality with
the requested target. Reported GPU staging/arena memory is not a measured
whole-process RAM or peak-VRAM value.

The three initial cases share one artificial pair of ranges, one pot/stack
configuration and a deliberately restricted size menu. The ranges on later
streets are benchmark inputs, not ranges derived by playing the earlier street.
This tests execution cost, not strategic coverage. Do not extrapolate a release
ETA from it. Wider sizing menus, different ranges, deeper stacks and tighter
accuracy targets can change both the speedup and memory requirement.

### Initial results, 2026-12-12

End-to-end seconds from two runs each:

| Case | CPU | GPU |
| --- | --- | --- |
| River | 0.049 / 0.022 | 1.087 / 0.169 |
| Turn | 0.411 / 0.399 | 0.270 / 0.269 |
| Flop | 34.922 / 33.708 | 6.213 / 5.387 |

All runs reached the requested accuracy. The first GPU river includes initial
driver compilation overhead. The first CPU flop overlapped part of compilation
of the correctness test; the second CPU flop ran after that test completed.
The flop tree has 744,729 nodes and 172/288 private holdings; the GPU reports
2,652.1 MB staging plus arenas. Its final exploitability is 0.499% of pot versus
0.464% on CPU. These are different solutions meeting the same tolerance, not
identical strategies. The GPU correctness test passed.

[Machine-readable results and raw logs](benchmarks/2026-12-12/results.json)
retain the executable/configuration hashes and measurement limitations. These
results support selecting engines per workload: the tested flop is about six
times faster on GPU end to end, the turn gains less, and the tiny river is
faster on CPU. CPU compressed storage has not yet been compared.

## Export contract

`src/solver/library.ts` defines a `SolvedDecision`. Each decision has a complete
six-seat display scenario and a solution with fixed action sizes, per-action
frequencies and EVs, the tree/node identity, both ranges, tree configuration,
rake and convergence measurements. Amounts and EVs use big blinds. A call's
amount is the extra amount to call; bets and raises use street-total amounts.
Action EVs within a decision must share one baseline.

```powershell
npm run solutions:import -- path/to/decisions.json
```

The importer validates all entries before publishing. It rejects duplicate
scenario IDs and duplicate tree/node/holding records, then writes batches of
250 decisions. Filenames contain the full SHA-256 content hash. The manifest
is published last so existing readers can continue using old batches. Old
content-hashed batches are retained; reported sizes describe only the current
manifest, not every retained file on disk. Clean up obsolete batches only after
old readers and releases no longer need them.

The report measures JSON bytes, potential gzip transport bytes and projections
for larger decision counts. There are no synthetic training records in the
published library. Test fixtures deliberately use made-up values and remain
under `tests/`.

## Generation and sampling

`tools/generate-library.ts` owns a private loopback server for each run and stops
it on exit. Arguments are the pinned GTOpen executable, an external work directory,
and an optional count of initial flop jobs (1..24, default 24). Put NVIDIA's
NVRTC DLL directory on the process PATH. The server has a 12 GB GPU budget,
18 GB solver/tree RAM budget, 12 CPU threads and a three-minute solve deadline.
Generation snapshots and raw node views go to the work directory, not the app.

The first library was generated on 2026-12-12: 24 flop studies, each followed by
a reached turn and river subgame, for 72 converged solves and 9,678 decisions.
The three study presets are BB vs BTN at 100 BB, BB vs CO at 40 BB, and SB vs
BTN in a three-bet pot at 100 BB. Eight flop textures include dry high cards,
two-tone, monotone, connected, paired and broadway boards. The starting ranges
are authored study assumptions. They are not represented as preflop equilibrium
ranges. The initial bet menu is 75% pot plus all-in, raises to 3x and a one-raise
cap per street, with zero rake.

Each solve must finish at or below 0.25% of the starting pot in tree exploitability.
Generation checks that rake-free root EVs, weighted by joint compatible reach,
sum to the pot and that a hand's average EV matches its strategy-weighted action
EVs. Root and sufficiently reached first-action responses can contribute spots.
The sampler requires at least 1% branch reach, 1% hero conditional reach and 1%
opponent reach relative to that subgame's root. Per-hand regret against the
current solved continuation must be no more than max(0.01 BB, 2% of root pot).
These gates reject poorly learned examples; they do not prove every individual
action EV is within the tree's exploitability tolerance.

Up to 48 holdings are selected per node by deterministic, reach-weighted sampling,
interleaved across dominant actions. This emphasizes learning variety; the corpus
is not sampled in real-game deal frequencies. Practice EV totals are exercise
statistics, not an estimate of a player's win rate.

For a later street, the generator finds a non-fold line with at least 5% aggregate
conditional action reach, deals the configured runout card, extracts both players'
conditional reach ranges, and independently solves the resulting subgame. Relative
combo weights below 1e-6 are pruned and remaining weights rescaled. Starting
remaining stacks must be at least 1 BB. Parent tree IDs and action/card paths
preserve lineage. This is re-solving a selected continuation under its inherited
ranges; it does not add new bet sizes to the earlier street's solved game.

## Client and deployment data

Version-2 batches share the immutable tree/node context across holdings. Packing
was checked losslessly against all 9,678 original decision records. The 47 batches
occupy 7,039,306 bytes; independently gzipped batches total 1,068,527 bytes. Actual
transport compression depends on the web server. The manifest's street/hero-position
metadata supports filtering without downloading the entire library. The client
verifies SHA-256 hashes, counts, metadata and decision quality before use, and
keeps at most two fetched batches cached. It never silently substitutes PokerBench
estimates on a solver-library error.

The web app now uses those saved frequencies and action EV differences directly.
Only solved action sizes are offered. Calls show the extra amount to call, while
bets and raises use street-total amounts. First-attempt totals exclude retries.
Past streets without saved visual snapshots are disabled; the recorded action
history remains visible. No backend or native solver is required for serving.

## Remaining release work

Expand starting ranges, stack depths, rake settings, board sampling and practical
betting menus. Compare compressed CPU storage where useful. Add saved sessions,
missed-spot review, container/CI/Kubernetes deployment and production verification.
