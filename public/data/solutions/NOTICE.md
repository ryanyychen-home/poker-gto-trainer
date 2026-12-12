# RangeLab solved study library

Generated locally on 2026-12-12 with GTOpen DCFR, revision
`3785ce5a18b1c297ad34aab61665f13f6755731b`.

- Engine: https://github.com/MatthewPDingle/GTOpen
- Engine source license: Apache-2.0
- Counts: 9,678 decisions from 72 heads-up postflop solves.
- Target: at most 0.25% of starting pot in tree exploitability.
- Starting ranges: authored study presets, not solved preflop equilibria.
- Later streets: independently re-solved using conditional parent ranges.
- Rake: zero. Bet menu: 75% pot plus all-in; 3x raises; one raise per street.

These data are locally generated solver outputs, not PokerBench labels and not
synthetic test fixtures. See `generation-report.json` for the engine binary hash,
tree IDs, convergence measurements and counts. Configuration, ranges, branch
quality measurements and lineage accompany each exported decision.

Strategies are approximate equilibria for the supplied heads-up games and bet
menus. The exercises emphasize variety rather than real-game deal frequencies.
