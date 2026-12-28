# Independent check of the Spy cards balance simulator

**Checked commit: `f326666`** — "Follow DECIDED rules: all mode, 10 points, energy 2, passive defense, comeback switches" (the coordinator-designated decided-rules commit). `origin/feat/cards-sim` currently also has later commits up to `2393ca1`; per the coordinator's message I extracted `f326666` read-only and checked that commit only; later commits (last-place/comeback options/results) are not part of this check.

Also checked earlier: **`aa0d20b`** — the original pre-DECIDED simulator I was first given (findings kept below for the record, with status in `f326666`).

Sources used as truth:

- Real scoring: `app/Game/Scoring.php` (`score()`, `winners()`, `TARGETS`, `DEFAULT_TARGET`, `effectiveRuleset()`), `app/Models/Round.php` (`gameTotals()`, `lockAnswers()`, `closeIfDone()`, `result()`), `app/Http/Controllers/RoundController.php` (voters/asker per ruleset). `git show origin/v2:app/Game/Scoring.php` is **identical** to the branch's `Scoring.php` (`diff` empty; `origin/v2` at `c37c596`).
- Decided rules: `~/work/spy-cards-ref/DECIDED.md` (overrides `HANDOVER.md` and `cards.md` where it speaks); `HANDOVER.md` and `cards.md` otherwise; `mockup.html` read only to pin down mockup mechanics those files reference.

The simulator files in this worktree are not modified. Only this `CHECK.md` and `check/` are committed (branch `feat/cards-sim-check`).

## Check scripts

Run from `tools/cards-sim/check/`. The first two and the proof scripts take an optional `[path-to-tools/cards-sim]`; default is the directory next to `check/` (this worktree, `aa0d20b`). To test `f326666` I extracted `git archive f326666 tools/cards-sim | tar -x -C /tmp/f326666` and passed `/tmp/f326666/tools/cards-sim`.

```sh
node reference-scoring.mjs [simdir]     # PASS on aa0d20b and f326666: scoring matches Scoring.php + mockup score()
node reference-effects.mjs [simdir]     # PASS on both: resolve/order matches mockup resolve()
node limits-and-voting.mjs              # PASS on aa0d20b: energy/draw/limits/roster/voting formulas
node all-mode.mjs                       # FAIL on aa0d20b: proves original finding 1 (all missing/wrong)
node target-selection.mjs               # FAIL on aa0d20b: proves original finding 2 (target fixed 5)
node results-claims.mjs                 # FAIL on aa0d20b: proves original findings 4 and 5
node peek-disguise.mjs [simdir]         # FAIL on both: proves Peek+Disguise bug persists in f326666
node decided-rules.mjs [simdir]         # FAIL on f326666: DECIDED #3 Gag, #5 Swap preview, passive-trigger
                                        #   accounting (4 checks), 2-player all fallback, Peek+Disguise,
                                        #   auto/all seed collision; PASSes #1, #2, #4 mechanics, #6, all>=3
node win-delta-target.mjs [simdir]      # FAIL on f326666: winDelta target-5 vs target-10 baseline confound
```

`node --test` in extracted `f326666` passes 20/20 tests. All scripts use at most 2 workers (3-thread task limit). Scripts exit 0 for PASS and 1 for the listed failures.

---

## Proven findings on `f326666` (most important first)

### 1. DECIDED #3 (Gag word rule) is metadata only — the Gag vote model is unchanged

**Source.** DECIDED #3: "Gag: exactly 5 words when the word limit is on, at most 3 when it is off." The repo's default is word-limit **off** (`config/spy.php`, `resources/js/spy/words.ts`); `cards.md` says with the limit on a 3-word answer cannot be AI, while with it off "a 3-word answer is just unusual".

**Simulator (`f326666`).** `rules.mjs:76` still has `GAG_WEIGHT_MULT = 0.2`; `distributionFor()` (`rules.mjs:548-558`) applies that fixed human-looking weight to every gagged answer with no word-limit input. `gagWordsLimitOn: 5` / `gagWordsLimitOff: 3` are metadata only (`rules.mjs:115-116`, comment "metadata; looks-human model fixed"); there are **zero** references to `gagWordsLimit*` in `cards-sim.mjs` and no CLI flags or behavioural test for them. `RESULTS.md:329` admits Gag word counts "not represented separately here".

**Proof (`check/decided-rules.mjs` against `f326666`).** With 120 games/auto+all sensible, overriding `{rules:{gagWordsLimitOn:99,gagWordsLimitOff:99}}` leaves all `combos` and `cards` numbers byte-identical (only `meta.rules` echoes the values). So the decided Gag rule has no effect in the model.

**Noticeable?** Yes for Gag: in a 200-game/N auto+all sensible run on `f326666`, Gag is played 2.78 times/game auto and 2.75 all, with win deltas −0.025 auto / −0.020 all. The exact decided cases (5 words with limit on = inside the AI's 5–10 word range; at most 3 with limit off = only "unusual") are not modelled; Gag's balance number is for the pre-DECIDED `0.2` assumption only.

### 2. Per-card `winDelta` compares cards-on target 10 against cards-off target 5

**Source / DECIDED.** DECIDED #1: with cards on, 10 points to win; cards off, 5. Real scoring takes room target (`Scoring.php:52-55,64-75`, `Round.php:169,184`).

**Simulator (`f326666`).** `simulateGame()` (`cards-sim.mjs:443-447`) sets `target = cardsOn ? rules.targetCards : rules.targetNoCards` (10 vs 5). `aggregate()` computes each card's `winDelta` as its cards-on win rate (target 10) minus the cards-off baseline in `byKey.get(`${mode}|${n}|none`)` (`cards-sim.mjs:1030-1042`), which is a **target-5** game. So `winDelta` mixes card effect with the target change.

**Proof (`check/win-delta-target.mjs` against `f326666`; 600 games per N/mode, auto+all sensible).** Setting `--target-no-cards=10` (same-target cards-off baseline):

- cards-off best-guesser win rate shifts `0.499 → 0.576` auto and `0.480 → 0.564` all (about +0.08);
- per-card deltas shift by up to **0.051**, signs flip:
  - auto: second `-0.003 → +0.035`, swap `+0.010 → +0.035`, peek `-0.026 → -0.009`, frame `-0.015 → +0.002`, pickpocket `-0.016 → +0.001`, gag `-0.031 → -0.014`;
  - all: second `-0.023 → +0.028`, swap `+0.005 → +0.035`, peek `-0.019 → -0.001`, frame `-0.006 → +0.012`, pickpocket `-0.017 → +0.001`, gag `-0.026 → -0.008`;
  - disguise `+0.047 → +0.065` auto, `+0.041 → +0.062` all.
  Shift is up to 5× the old seed spread claim (≤0.01) and well above 600-game noise (~±0.015).

**Noticeable?** Yes: `RESULTS.md:408-416` (option comparison / decided mix) uses win-delta ranges and threshold claims computed from this confounded delta; those conclusions combine card effect and target-10-vs-5 effect. A true card-only delta needs cards-on and cards-off at the same target.

### 3. Passive Shield/Mirror triggers are not counted as card uses in `usedGames`/`winDelta` (`f326666`)

**Source.** DECIDED #4: Shield and Mirror stay in hand and work by themselves when attacked, paying energy, used up when they work. Metric definition (`RESULTS.md`: "Win-rate delta: player-games where that player used the card at least once"). A passive trigger is a card use (and the card is consumed).

**Simulator (`f326666`).** `resolveRound` returns `passiveTriggers`; `simulateGame()` increments `acc.cardPassiveTriggers[CARD_INDEX[tr.card]]++` (`cards-sim.mjs:611-615`), **but does not set `usedMatrix[tr.by][idx] = true`** (the only `usedMatrix` write is for active plays at `cards-sim.mjs:594`). At game end `cardUsedGames`/`cardUsedWins` are filled only from `usedMatrix` (`cards-sim.mjs:779-787`), and `aggregate()` computes `usedGames`/`winDelta` from those (`cards-sim.mjs:1033-1058`).

**Proof (`check/decided-rules.mjs` against `f326666`).** In 120-game auto+all sensible runs (players 3,4), with `--conditions=none,sensible`:
- auto shield: `passiveTriggersPerGame=0.792`, `usedGames=0`, `winDelta=null`;
- auto mirror: `passiveTriggersPerGame=0.929`, `usedGames=0`, `winDelta=null`;
- all shield: `0.800` triggers, `usedGames=0`, `winDelta=null`;
- all mirror: `1.038` triggers, `usedGames=0`, `winDelta=null`.
In a 200-game/N run (players 3–8): shield triggers 1.06 auto / 1.07 all, mirror 1.17 / 1.23, both `usedGames=0` and `winDelta=null` in both modes. (Active-play cards, e.g. Gag/Frame, correctly get `usedGames > 0`.)

**Noticeable?** Yes for Shield/Mirror stats and the "decided mix"/"all5" threshold checks: Shield/Mirror are silently absent from used player-games and win-delta ranges despite triggering ~1–1.2 times/game, so their card balance is not measured against the same baseline as other cards; the `decided mix` win-delta range `−0.027..+0.104` in `RESULTS.md:415` excludes them. (Note: I observed this is fixed in later commit `2393ca1`, which marks passive triggers in `usedMatrix`; per instruction the later commit is excluded from this check.)

### 4. DECIDED #5 (Swap preview) is metadata only — no effect and no "answer already there" gate

**Source.** DECIDED #5: "Swap: you see the other answer before you decide (human answers only, from the server; it needs an answer that is already there, like Peek)." `cards.md` also says Mirror against Swap does nothing/details.

**Simulator (`f326666`).** `swapPreview: true` is metadata (`rules.mjs:117`, "metadata; votes see no names in this model"); there are **zero** references to `swapPreview` in `cards-sim.mjs`. Swap strategy still uses expected incoming writer weight `E[t]` (`cards-sim.mjs:363-375`) from hidden roster weights, and `legalPlays` has no answer-timing gate (Swap legal from round start, same as Peek). `RESULTS.md:329` admits Swap preview is not represented separately.

**Proof (`check/decided-rules.mjs`).** Overriding `{rules:{swapPreview:false}}` vs `true` leaves all `combos`/`cards` identical (only `meta.rules` changes). No answer-exists gating exists.

**Noticeable?** Probably smaller than Gag, but the rule is unimplemented: Swap is played 2.11 times/game auto / 1.99 all in the 200-game `f326666` run (sensible N=3–8, win delta +0.010/+0.007); the preview and "needs an answer already there" decision/legality are absent.

### 5. Peek on a disguised player becomes certainty instead of two anonymous twin copies (`aa0d20b` and `f326666`)

**Source.** `cards.md` Peek: "Peek must show **human answers only** ... and come from the server." `HANDOVER.md:43` and traps: card replies must not leak an order or an author, "e.g. a Peek reply must not carry an answer id or slot." `Round::lockAnswers()`/`overview()` (`app/Models/Round.php:83-108,213-226`) show random anonymous slots. `mockup.html:791-793`: peeking a disguised player shows "No answer of their own this round (Peek shows people's answers only)", not a slot. `cards.md` Disguise: two identical answers; voters see one of the two is the AI (2-copy problem).

**Simulator (`f326666`).** `rules.mjs:504-528` (`distributionFor`) removes the peeked answer from `pickable` before building the disguise group (`rules.mjs:511-526`). If the peeked player is disguised, their copy is removed from the AI-text group, leaving `K=1` and `P_AI=1`. The rules keep two anonymous identical slots; the peeker learns the target has no human answer but not which slot is the target's copy, so `P_AI` should stay `P_AI(g,2)=0.5+0.5g`, other copy `0.5-0.5g`.

**Proof (`check/peek-disguise.mjs`, both versions).** 4-player auto, player 2 disguised, voter 0 `g=0.10`:
- baseline (no Peek): AI `0.550`, player 2 `0.450` (correct `P_AI(g,2)`);
- Peek on player 2: AI **`1.000`**, player 2 absent; expected `0.550` / `0.450`;
- control Peek on a human (M=3): `0.400`, correct; control disguised voter 2: `1`, correct.

**Noticeable?** Only when the same voter played Peek and targeted someone who played Disguise that round; in the 200-game `f326666` run Peek ~7/game and Disguise ~2.6/game (auto/all sensible), so a small but real fraction of games; not instrumented for exact co-occurrence rate. Definite logic error.

### 6. Real `Scoring::effectiveRuleset` fallback missing: `all` with 2 players does not fall back to `one`

**Source.** `app/Game/Scoring.php:43-47`: `all` needs 3 players, otherwise it falls back to `one`; `auto` works from 2. `RoundController.php:58-67` applies the effective ruleset. DECIDED #6: cards off in `one`.

**Simulator (`f326666`).** `simulateGame()`/`runCombo()` (`cards-sim.mjs:476-479,796-797`) treat any non-`one`/non-`auto` mode as `all`; with `mode='all', n=2` it runs an all-style game and keeps cards on/target 10 (`targetCards`). No `effectiveRuleset` fallback. Default players 3..8 hides this; CLI `--players=2` is accepted.

**Proof (`check/decided-rules.mjs` against `f326666`).** `--players=2 --modes=one,all --conditions=sensible`: `one|2|sensible` cards off (0 plays/card/game), while `all|2|sensible` is a 7.25-round game with 0.69 card plays/card/game (target 10). Real `all` with 2 players should be `one` and, per DECIDED #6, cards off/target 5.

**Noticeable?** Not in default N=3..8 tables; direct mismatch with `Scoring::effectiveRuleset` for 2-player `all`.

### 7. Minor random-numbers collision: `auto` and `all` get identical per-game seeds

`cards-sim.mjs:826` `const modeIdx = mode === 'one' ? 0 : 1;` sends both `auto` and `all` through `modeIdx=1` in `hashSeed(seed, n, modeIdx, condIdx, g)` (`:829`). Same N/condition/game therefore has the exact same RNG stream in auto and all. Each mode's marginal means remain valid, but the two modes' samples and any auto-vs-all seed-spread comparison are correlated, not independent. (Not a bias in a single mode's expectation, but an unintended seed collision.)

### 8. `f326666` RESULTS.md was not regenerated for the new defaults (stale top report)

At `f326666` the default CLI is `modes: ['auto','all']`, `setup: 'balanced'`, `preset: 'decided'`, `workers: <=3` (`cards-sim.mjs:853-864`), i.e. target 10 cards-on, energy start 2, passive defense. But `RESULTS.md:3` still says the default run is "modes `one` and `auto`", target 5 ("Game end ... >= 5"), 4 workers, pre-DECIDED tables; and `RESULTS.md:322` says "The earlier §1–5 tables ... are still reproduced by the default command" — they are not at `f326666`, because the default command now runs decided rules/auto+all/target 10. The old false statements `RESULTS.md:16` ("real spec selects lowest score") and `RESULTS.md:259` ("one-mode win-rate deltas ... non-negative: 0.001–0.043", while old Gag is −0.000331) are also still in the copied pre-DECIDED report. (These are reporting errors, not code changes; later commits after `f326666` update the RESULTS top and are excluded from this check.)

---

## Findings on the original `aa0d20b` (historical; status in `f326666`)

Scripts `all-mode.mjs`, `target-selection.mjs`, `results-claims.mjs` target `aa0d20b`.

1. **Real ruleset `all` was not simulated; `--modes=all` silently ran a hybrid (`aa0d20b`).** Default `modes: ['one','auto']`; old `simulateGame()` set `askerId=null` for non-`one` and `answerers=all` for non-`auto`, so cards-off `--modes=all` was byte-identical to `auto` (`check/all-mode.mjs`: N=3 both rounds=3.533 BG=0.758; N=4 both 3.500/0.600) instead of real `all` (N=3 answerer M=2 vs simulator M=3; P_AI g=.1 .550 vs .400); cards-on sensible `--modes=all` had zero Peek/Second/Double plays due to `isVoter = mode==='auto' || playerId===askerId` false with askerId null. **Fixed in `f326666`:** `all` implemented (default modes auto/all, asker does not answer, everyone votes; distribution check confirms asker M=N / answerer M=N−1; all differs from auto cards off). Only the 2-player fallback (finding 6 above) remains.
2. **Game target hard-coded 5; host targets 3/5/7/10/15 ignored (`aa0d20b`).** `rules.mjs:67` `TARGET:5`; `cards-sim.mjs` `winnersOf(totals, NUMBERS.TARGET)`; `check/target-selection.mjs` showed `--target=10`/`--target=3` byte-identical to default (80 games auto N=3 rounds 3.525 both). **Fixed/improved in `f326666`:** `targetCards=10`, `targetNoCards=5`, CLI `--target-cards`/`--target-no-cards`.
3. **Peek on disguised player = certainty (`aa0d20b`).** Detail in finding 5 above; **persists in `f326666`**.
4. **`RESULTS.md` false one-mode non-negative claim (`aa0d20b`).** Recomputed via `check/results-claims.mjs`: one-mode sensible/default `gag winDelta = -0.00033123709703036797` (`winUsed 0.182118`, `winBase 0.182450`); old table itself shows `−0.000`, seed spread `−0.001–0.000`. **Still present in `f326666` legacy copy (line 259).**
5. **`RESULTS.md` false asker claim (`aa0d20b`).** "The real spec selects lowest score" contradicts `GameStore.pickAsker()` (`resources/js/stores/GameStore.svelte.ts:619-634`), which rotates round-robin in id order skipping away; simulator round-robin actually matches app (only random starting offset differs). **Still present in `f326666` legacy copy (line 16).**

---

## What matched and passes (verified, not just trusted from tests)

- **Real base scoring and `Scoring::winners` (`reference-scoring.mjs`, `aa0d20b` and `f326666`).** Independent transcription of `Scoring::score()` and card layer from `mockup.html score()` agrees with `scoreRound()` on fixed cases and 3000 random cases: AI pick +1 voter, human pick +1 writer (stacking), own vote/no guess no point, Double +2/−1 with writer still +1, Swap names, Frame after Swap, no point if final scorer is voter; `winnersOf()` agrees with `Scoring::winners()` on target gating, highest-total-only, shared wins, empty totals. `origin/v2` scoring identical to branch.
- **Card resolution/order (`reference-effects.mjs`, `aa0d20b` and `f326666`).** Agrees with independent transcription of `mockup.html resolve()` on fixed cases and 4000 random plays: order `mirror, shield, peek, gag, disguise, swap, frame, second, double, pickpocket`, seat tie-break, Mirror before Shield, bounce/stop/never re-bounce, one Swap per player, Frame first per target, Disguise/Gag sets, legacy active Shield/Mirror. `f326666` passive Shield/Mirror mechanics checked in `decided-rules.mjs`: active play blocked and switch false works; Mirror before Shield; energy paid from remaining energy; insufficient energy means no trigger and card stays; used up; bounced attack stopped by attacker's Shield; never re-bounced.
- **DECIDED #1, #2, #4 mechanics, #6, `all` >=3 on `f326666` (`decided-rules.mjs`).** Defaults `targetCards=10`, `targetNoCards=5`, energy `2,3,4,5,5`; Disguise only from 4 players; once-per-round implemented (`disguiseOncePerRound` used in `simulateGame`, cheap-disguise probe on this logic: plays/game drops when on); passive trigger mechanics above; cards off in `one` (`one|sensible` plays/card/game 0, held sum 0) and `--cards-in-one=true` restores cards (2.27 plays/card/game); default modes auto,all; `all` distribution asker M=N / answerer M=N−1 and differs from auto cards off.
- **Old `aa0d20b` basics (`limits-and-voting.mjs`).** Energy min(round,5); common 3 : rare 1 draw pool; legal asker/target/lastHit/one-per-target/duplicate/cost rules; roster g spacing/permutation; P_AI/weight/Gag formula; Disguise K rules; Second-guess majority/tie/count>0; all pass.
- **`aa0d20b` RESULTS numbers.** Default 2000-game run reproduced byte-identically twice; Tables 1–3, energy 4/5, "before" override table, seed 23456/34567 BG/LH ranges match to shown digits. Metric implementations match their definitions at that commit.
- **`f326666` tests.** `node --test` passes 20/20 tests.

---

## Doubts and source conflicts (not counted as proven mistakes)

- **Swap vs Shield/Mirror.** `cards.md:98-101` says "**Mirror against Swap does nothing:** a swap is the same both ways" and lists "let Mirror and Shield stop it" as a proposed change (DECIDED #5 only decides preview). `mockup.html:292,471-494` puts `swap` in `ATTACKS`: target Shield stops Swap, Mirror bounces it (consuming Mirror), attacker Shield stops a bounced Swap. `aa0d20b` and `f326666` follow mockup code; in `f326666` passive Shield/Mirror also trigger on Swap. Sources conflict.
- **`f326666` second-Disguise refund / order and once-per-round winner.** DECIDED #2: server decides by who played first; second gets card and energy back. `cards-sim.mjs:571-587` picks first by random **seat order** (not play timing) and pushes the second card back to hand; global `energyRemaining` is not charged for the rejected card, but the player's other cards were chosen against an energy budget that already subtracted its cost, so the "energy back" cannot fund a different card choice that round. RESULTS says "no energy charged in this model". No exact rule text says whether a replacement card can be chosen; modelling limitation.
- **Answer-timing / clocks / disconnects.** `mockup.html:451,454` requires Peek target to have written and blocks Gag after target answered; `cards.md` says Peek needs an answer already there and Gag is too late after answering (suggests 30 s return). `RoundController.php` has 60 s answer / 45 s or 600 s vote, `Round::allGuessed/closeIfDone`, absent players. Neither simulator models answer timing, timeouts, disconnects, late joins/reconnects, or missing votes; all answers/votes always arrive. DECIDED #5's "needs an answer that is already there" is not gated (finding 4).
- **Starting hand / overflow discard / pickpocket discard.** `START_HAND=2` (`rules.mjs:72`) from mockup bots; `mockup.html:352-354` gives human 3 and bots 2; HANDOVER says only draw 1/round and hand limit 4. Sensible discards lowest-cost after draw/pickpocket, random random; mockup drops lowest on draw and oldest on pickpocket. No rule text for discard choice.
- **Random seat order / asker start / deck.** `seatOrder` shuffled per game; mockup fixed order, real table from host; same-card attack conflicts and first Disguise depend on this unstated order. `askerOffset` random first asker vs app id-order rotation. Draw is with replacement from a fixed weighted pool (mockup same); no finite deck depletion.
- **Second-guess edge cases.** `applySecondGuesses` requires `bestCount > 0` and otherwise keeps first vote; mockup `applyBotSeconds` can pick a zero-count first slot; rules silent. A second-guesser who also played Peek can switch to the known-human peeked answer (simulator doesn't consult peek info); rules silent. Rare.
- **Voting/roster assumptions (`f326666` defaults).** `P_AI(g,M)=1/M+g(1-1/M)` and human weight `1+2w` are invented models; mockup uses `r()<skill` and 85% twin restriction. Skills spread 0.1..0.9 evenly with a fixed w permutation; skill range/equal options arrive after `f326666` (excluded here). Disguise uses skill-weighted `P_AI(g,K)` within twins rather than mockup coin flip; Gag `0.2` weight invented (and conflicts with DECIDED #3). These drive best-guesser / last-at-half and card deltas (Disguise +0.049 auto / +0.044 all in the 200-game `f326666` run).
- **Strategy heuristics.** Sensible greedy value/energy with ad-hoc `SHIELD_VALUE=0.2`, `MIRROR_VALUE=0.45`, `PICKPOCKET_VALUE=0.3`, `ASKER_THREAT_FACTOR=0.25`; expected-incoming targeting; Double threshold `2p-1>0` ignoring 0-floor; reserve cheapest held defensive cost; keep higher cost for last place; discard lowest cost; skip duplicate Double/Second only sensible; random picks uniformly among card copies then targets (not uniform over card-target pairs), plays until no legal/energy, does not reserve for passive defense; passive triggers absent from used-game metric (finding 3). Balance numbers are conditional on this heuristic, not human data.
- **Statistics / benchmarks.** 2000 games gives ~±1% noise; "half luck = 1/(2N)" is an arbitrary benchmark; no confidence intervals; `RESULTS.md` option tables at `f326666` use given costs for §6 and still head with the pre-DECIDED §1–5 report.

---

## Final fetch / commit status

Final `git fetch origin` showed `origin/feat/cards-sim` at `2393ca1` (later commits `db5a45b`, `96aa116`, `d90cbae`, `2393ca1` after the decided-rules commit). Per the coordinator's message, this check names and covers **`f326666`** only; the later commits were not used for findings. The `f326666` code implements DECIDED #1, #2, #4 mechanics, #6 and `all` for 3+ players; DECIDED #3 (Gag words) and #5 (Swap preview) are metadata only, passive Shield/Mirror triggers are missing from `usedGames`/`winDelta`, `winDelta` mixes target 10 and 5, the Peek+Disguise bug persists, 2-player `all` fallback is missing, auto/all share seeds, and its RESULTS.md top still describes the pre-DECIDED default.
