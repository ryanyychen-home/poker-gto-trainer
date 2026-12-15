# Preflop chart references

The preflop toggle displays twenty published ART/GTO charts: five raise-first-in
ranges and fifteen responses to a single opening raise. It defaults to the hero's
opening position, or BB versus BTN for the big blind. The user can select another
chart and inspect any of the 169 hand classes. Suited hands are above the diagonal;
offsuit hands below it. The hero's actual holding has a bright outline. Every chart
also retains its published raise target: 2 BB opens (SB 3 BB) and position-specific
3-bets from 6.5 to 10 BB.

Source: https://artgto.com/learn/ranges/ and its linked weighted GTO+ range files.
The source identifies these as its own solver output for six-max, 100 BB, GGPoker
Rush & Cash rake (5%, 3 BB cap), with 2 BB opens except SB's 3 BB open. HJ maps to
MP and BTN to BU in the source files. This differs from the full-hand simulation's
zero rake and arbitrary legal bet sizes. These charts are selectable study
references, not live solutions for every branch or feedback grades.

`node tools/import-preflop-charts.mjs` imports the weighted combos and averages
them into 169 hand classes (6 pair, 4 suited, 12 offsuit combos). The committed JSON
includes source URLs and SHA-256 hashes. The source viewer treats absent call files
as raise-or-fold nodes; the importer records those absences explicitly. Frequencies
are not rounded in storage; the UI rounds percentages to one decimal place.

ART/GTO permits these ranges for personal study/play, not commercial use or paid
products without its written permission. This is Ryan's free personal study app;
retain attribution and obtain permission before any paid/commercial use. See the
notice on https://artgto.com/learn/ranges/mp/vs-utg-open/ .

The charts are externally published references; their convergence was not
independently measured here. They do not make six-handed full-hand play GTO-solved.

The landing page's Solved Spots → Preflop opens dedicated chart drills. Each drill
reconstructs the selected unopened/single-open state with the correct hero position,
2 BB open (SB 3 BB), folds before the hero and random hole cards. Sampling balances
continuing-range and folding-range examples for learning, rather than measuring a
natural-deal win rate. Feedback reports the chosen action's chart frequency; it
does not fabricate EVs or mark a valid minority-frequency action as wrong. The
drill goes directly to the decision and labels the chart's exact raise target. The
other three streets use the independently exported postflop library, not these
chart presets.
