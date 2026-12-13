# Full-hand training

Confirmed with Ryan on 2026-12-12. The app now has a playable full-hand mode and
a separate solver-backed spot mode. Full-hand opponents are simulated; this
implementation does not add six-player equilibrium strategies or action EVs.

## Implemented

`src/hand/engine.ts` is a pure six-player betting engine with integer hundredths
of a BB, blinds, full/short raises and reopening, uncalled wager returns, all-in
runouts, side pots, odd-chip splits and showdown settlement. The evaluator finds
the best five of up to seven cards, including ace-low straights and tied boards.
Randomized hand tests check legal termination and chip conservation.

`src/hand/opponents.ts` defines an explicitly simulated policy using only the
acting player's cards and public board/betting state. Continuation probabilities
change with the price, and opponents can fold, call or raise. It does not inspect
other hole cards or the future deck. Responses are reproducible for the same
hand/action path; they are not precomputed equilibrium strategy nodes.

Full hands can start on any street, with the hero in any position. Later starts
simulate earlier betting until the hero remains active at the requested street.
Those are conditional practice setups, not samples of a solved game. Stakes are
0.5/1 BB, session buy-ins 100 BB, zero rake. Stacks and player identities carry
over. After a hero fold, remaining bots finish instantly and pots settle before
the next deal. The button moves clockwise to the next funded player; positions
follow UTG → BB → SB → BTN → CO → HJ. Heads-up, BTN is also SB and acts first
preflop; BB acts first postflop. Session rules stop at the first bust or continue
until hero is out or owns every chip. Only New Session resets bankrolls.

Every action and street transition records a table snapshot. Clicking a prior
street pauses play and shows that street's last hero decision (or its last saved
state). Future community cards and opponent hole cards remain hidden. Returning
restores the live hand. "Try another line" rewinds to that saved decision with
the same hole cards and remaining deck; users who have already seen the runout
can use it for analysis, not as a fresh-deal performance test.

Solved spots reconstruct earlier street-end states from the three known authored
preflop setups and their recorded postflop actions. Historical amounts use the
rounded history labels, while live solve values remain unchanged. All 202 distinct
tree/node contexts are checked for available prior states, board prefixes and
pot consistency. Historical review is identified as recorded state and does not
display the current street's ranges as though they solved an earlier street.

The review banner summarizes visible action, for example "BB checked · HJ
checked", followed by pot, remaining players and call amount. It does not use
the generic "At your earlier decision" heading.

Betting/reopening behavior follows the full-raise principle in the
[Poker TDA rules](https://www.pokertda.com/view-poker-tda-rules/). This app models
gameplay, not live-room procedures such as verbal declarations or chip handling.

## Experience

Feedback is optional. Covered preflop decisions use published chart mixes;
uncovered decisions use disclosed simulation guidance without invented GTO EVs.
After a fold, the resolved hand and cards are visible immediately, while enabled
decision feedback remains available before dealing again.

The current hero holding is named on every street in both modes, using only the
visible board when reviewing history. A toggle opens next-card improving outs on
the flop/turn, with the unseen-card denominator and individual cards. These are
made-category improvements (or higher straight/flush high cards), not equity or
guaranteed winning outs. Kicker-only improvements are excluded.

Hand completion reveals every funded player's cards on the table: below the
top row and above the bottom row. Winners have a crown and highlight. The results
popup includes hero and players present just before the final decision (including
the last folder), with ranked hands and pot awards. Mobile hides text history.

- Allow a hand to start six-handed preflop, or at an existing flop, turn or river
  situation. Continue to showdown or the user's fold, rather than ending after
  one decision.
- Every supported bet size chooses a different branch of the hand's decision
  tree. Each opponent can fold, call or raise based on their strategy at that
  node. The player count must follow those responses; do not script all hands
  to reach the flop heads-up or assign a fixed caller count to a bet size.
- Preserve the user's hole cards, opponent identities, board, pot, stacks,
  street commitments and complete action history across decisions. Deal future
  cards only when betting ends. Keep unrevealed cards hidden.
- Display the last actor and wager at the relevant seat, the amount required
  to call, remaining stacks and current pot. A raise is labeled as a total
  street commitment. Display all-ins and side pots explicitly.
- Let the user choose an action before revealing feedback. Support continuing
  the hand and reviewing its decisions together afterward.

## Required state and exports

The application needs a legal six-player betting engine, including blinds,
action order, the big blind's option, full and short all-in raises, action
reopening, betting-round completion, folds, uncalled bet returns, all-in
runouts, side pots and split-pot showdown evaluation. Gameplay state must be
independent of whether a node has stored training feedback.

Replace isolated spot exports with linked hand trees. Each decision node needs
an actor, legal sized actions, transitions, strategy/EV provenance where
available and a consistent state snapshot. Chance nodes deal legal cards;
terminal nodes settle the pot. Opponent hole cards and random responses must
respect joint card compatibility and conditional reach throughout the hand.

Start with a finite bet-size menu. Arbitrary size input would require further
solves or a separately disclosed approximation; do not score an unsolved size
using the nearest solved size as though it had been solved exactly.

## Solver coverage

Simulated play uses the published ART/GTO frequencies for covered 100 BB
preflop opening and single-open decisions, selecting the chart from the actual
action history and hero position. Different open sizes retain the chart mix
with a visible size-mismatch label, rather than pretending to solve that size.
Limps, callers, reraises, all-ins and nonstandard starting stacks fall back to
explicitly labeled simulation guidance. Chart assumptions (including rake)
and sizing limits are available under Why?. Opponent play remains simulated.

Decision Feedback defaults on and can be switched off for uninterrupted play;
the browser remembers this preference. With feedback on, Next Decision resumes
the hand automatically. A fold instantly resolves the bots and reveals cards;
Next Hand carries the settled bankrolls forward. With feedback off, actions
commit immediately and hand-end results appear without a feedback pause.
Undo Action restores the previous hero decision, including its exact deal,
pot, stacks and prior feedback, even after intervening opponent actions or an
new deal following a fold. New Session clears undo history. Solved drills offer
Undo to retry their current spot.

Phone sessions use the available viewport for the table and decision controls.
Action percentages stay visible; charts, outs, bet sizing, explanations and
showdown results open in bounded dialogs. Longer optional details scroll
inside the dialog rather than extending the play screen.
Desktop sessions also fit the viewport: the table stays beside a decision rail,
with secondary history/context scrolling within its remaining space. Compact
headers and street controls replace the stacked layout. Hero cards remain in
the holding bar, and charts, outs and bet sizing use dialogs on desktop too.
The feedback control is an accessible sliding On/Off switch. Phone player
panels emphasize positions, stacks and bet badges, with all action choices on
one row. Earlier-street summaries show the hero's contribution on that street
and in the whole hand, plus the latest aggressor and wager at that snapshot.
Those figures use stored state, including blinds and uncalled-bet refunds,
rather than estimating contributions from text history.
Showdown panels repeat all five board cards and identify every pot winner
with a crown, a highlighted hand and a winner banner, including split pots.
Session settings choose the initial position; subsequent positions rotate
clockwise with the button. The chart picker lists only
charts for the hero's position and follows the current opening/single-open
line. Uncovered branches explicitly label the panel as a study reference.
At hand completion, every player's hole cards are revealed, including folded
opponents. Last Hand retains the completed deal after moving on. Its popup shows
only hero and final-decision opponents; its board is the bots' actual completed
runout after a hero fold. Viewing it pauses new action.

The existing 9,678 decisions and 72 solves cover heads-up postflop games only.
Their authored preflop starting ranges are not solved six-player preflop
strategies. Six-player preflop feedback and multiway postflop feedback therefore
need new validated data sources; the current library cannot be stitched into
complete six-player hand trees.

Do not invent action EVs, force opponents to fold to fit the heads-up library,
or label uncovered multiway nodes as solver-backed. Any initial mode with
partial solver coverage must identify that coverage and distinguish opponent
simulation from equilibrium feedback. A fold/call/raise branch is not reliable
merely because it exists in a root solve; reach and accuracy checks remain
necessary, especially after unusual user actions.

## Current wager clarity fix

The reported example is now reproducible through its saved spot URL. The UI
highlights SB with a 39.38 BB river bet badge, shows the 91.88 BB current pot
and labels the 39.38 BB call at the decision controls. The large wager banner
was removed at Ryan's request; stacks remain labeled as BB behind.
Current-library sizing uses the precise saved call
amount, with two-decimal display, rather than inferring it from rounded history.
