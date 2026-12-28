# Independent check of the Spy cards balance simulator

Checked versions:

- **`aa0d20b`** — the pushed `origin/feat/cards-sim` when I started (the pre-DECIDED simulator).
- **`2393ca1`** — `origin/feat/cards-sim` after the final `git fetch origin`; it moved while I was checking (`beb0e6c..2393ca1`, decided rules, follow-up results). I extracted this commit read-only to a scratch directory and checked it against `DECIDED.md` too, as instructed.

Sources used as truth:

- Real scoring: `app/Game/Scoring.php` (`score()`, `winners()`, `TARGETS`, `DEFAULT_TARGET`, `effectiveRuleset()`), `app/Models/Round.php` (`gameTotals()`, `lockAnswers()`, `closeIfDone()`, `result()`), `app/Http/Controllers/RoundController.php` (voters/asker per ruleset). `git show origin/v2:app/Game/Scoring.php` is **identical** to the branch's `Scoring.php` (`diff` empty; `origin/v2` at `c37c596`).
- Decided rules: `~/work/spy-cards-ref/DECIDED.md` (overrides `HANDOVER.md` and `cards.md` where it speaks); `HANDOVER.md` and `cards.md` otherwise; `mockup.html` read only to pin down mockup mechanics those files reference.

The simulator files in this worktree were not modified. Only this `CHECK.md` and the scripts in `check/` are committed (branch `feat/cards-sim-check`).

## Check scripts

Run from `tools/cards-sim/check/` (each script exits 0 for PASS; the proof scripts exit 1 when they find the stated disagreement; all scripts after the first two also accept `[path-to-tools/cards-sim]`):

```sh
node reference-scoring.mjs [simdir]     # PASS on aa0d20b and 2393ca1: scoring matches Scoring.php + mockup score()
node reference-effects.mjs [simdir]     # PASS on both: resolve/order matches mockup resolve()
node limits-and-voting.mjs              # PASS on aa0d20b: energy/draw/limits/roster/voting formulas
node all-mode.mjs                       # FAIL on aa0d20b: proves original finding 1 (all mode missing/wrong)
node target-selection.mjs               # FAIL on aa0d20b: proves original finding 2 (target fixed 5)
node results-claims.mjs                 # FAIL on aa0d20b: proves original findings 4 and 5
node peek-disguise.mjs [simdir]         # FAIL on both: proves Peek+Disguise bug persists
node decided-rules.mjs [simdir]         # FAIL on 2393ca1: DECIDED #3 Gag, #5 Swap preview, 2-player all fallback,
                                        #   Peek+Disguise, auto/all seed collision (PASSes #1, #2, #4, #6 and all>=3)
node win-delta-target.mjs [simdir]      # FAIL on 2393ca1: proves winDelta baseline target-5 vs target-10 confound
```

For the moved version I extracted `git archive origin/feat/cards-sim tools/cards-sim | tar -x -C /tmp/newsim` and ran the scripts with `/tmp/newsim/tools/cards-sim` as the argument. `node --test` in the extracted `2393ca1` tree passes **21/21** tests (RESULTS calls it 20 tests). I ran default simulations with 2–3 workers (within the 3-thread limit); `2393ca1`'s default 36-combo run took ~5 s and reproduced its RESULTS top tables, and its default `auto/all` numbers are deterministic.

---

## Proven findings on the moved version `2393ca1` (most important first)

### 1. DECIDED #3 (Gag word rule) is metadata only — the Gag vote effect is unchanged old model

**Source.** DECIDED #3: "Gag: exactly 5 words when the word limit is on, at most 3 when it is off." The real repo's default is word-limit **off** (`config/spy.php`, `resource/js/spy/words.ts`), and `cards.md` says with the limit on a 3-word answer cannot be AI, while with it off "a 3-word answer is just unusual".

**Simulator (`2393ca1`).** `rules.mjs:76` still uses `GAG_WEIGHT_MULT = 0.2`; `distributionFor()` (`rules.mjs:568-577`) applies that fixed human-looking penalty to every gagged answer with no word-limit input. `gagWordsLimitOn: 5` / `gagWordsLimitOff: 3` exist only as metadata (`rules.mjs:115-116`, comment "metadata; looks-human model fixed"); there are **zero** references to `gagWordsLimit*` in `cards-sim.mjs`, and no CLI flags or test for changing them. RESULTS.md itself admits "the abstract voter model still uses the same human-looking weight `GAG_WEIGHT_MULT` for any Gag".

**Proof (`check/decided-rules.mjs`, run against `2393ca1`).** Running the same 120-game auto/all sensible simulation with an override `{rules:{gagWordsLimitOn:99,gagWordsLimitOff:99}}` leaves every `combos` and `cards` number byte-identical (only `meta.rules` echoes the values). So the decided Gag rule has no effect in the model.

**Noticeable?** Yes for Gag specifically: in the default run Gag is played ~3.04 times per game in both auto and all sensible with win deltas −0.030 auto / −0.029 all. Whether a Gag is a sure human (3 words, limit on), a possible AI length (5 words, limit on), or only "unusual" (limit off) changes that card's perceived-AI weight materially; none of these decided cases are represented, so Gag's balance number is for the pre-DECIDED rule (`GAG_WEIGHT_MULT=0.2`) only.

### 2. Per-card `winDelta` compares cards-on target 10 against cards-off target 5, mixing the target change into every card delta

**Source / DECIDED.** DECIDED #1: with cards on, 10 points to win; cards off, 5. The real scoring takes the room target (`Scoring.php:53,64-75`, `Round.php:169`).

**Simulator (`2393ca1`).** In `simulateGame()` (`cards-sim.mjs:444-448`) `target = cardsOn ? rules.targetCards : rules.targetNoCards` (10 vs 5). `aggregate()` computes each card's `winDelta` as its cards-on win rate (target 10) minus the cards-off baseline in `byKey.get(`${mode}|${n}|none`)` (`cards-sim.mjs:1075-1086`), which is a **target-5** game. Now `winDelta` measures card effect plus the target-10-vs-target-5 change, not the card alone.

**Proof (`check/win-delta-target.mjs`, run against `2393ca1`, 600 games per N/mode, auto+all sensible).** Simply setting `--target-no-cards=10` (same-target cards-off baseline) produces:

- cards-off best-guesser win rate shifts from `0.499 → 0.576` in auto and `0.480 → 0.564` in all (about +0.08);
- per-card deltas shift by up to **0.051** and several signs flip:
  - auto: second `-0.010 → +0.027`, swap `+0.009 → +0.035`, peek `-0.026 → -0.010`, frame `-0.016 → +0.001`, pickpocket `-0.018 → -0.002`;
  - all: second `-0.031 → +0.019`, swap `-0.000 → +0.030`, peek `-0.031 → -0.013`, frame `-0.014 → +0.005`, pickpocket `-0.018 → -0.000`;
  - disguise `+0.045 → +0.064` auto and `+0.039 → +0.059` all.
  These are much larger than the 600-game sampling noise (~±0.015) and the seed ranges claimed in RESULTS (≤0.01).

**Noticeable?** Yes: the decided-rules RESULTS threshold checks ("no card adds above +0.08", "Double only card above 2×", "Second/Swap/Frame/Peek negative or near zero") are computed from the confounded delta. A true card-only delta needs cards-on and cards-off at the *same* target (10 with cards-on rules, or compare within target-10 games).

### 3. DECIDED #5 (Swap preview) is metadata only — no effect and no "answer already there" gate

**Source.** DECIDED #5: "Swap: you see the other answer before you decide (human answers only, from the server; it needs an answer that is already there, like Peek)." `cards.md` also says Mirror against Swap does nothing and lets the swapper see the other answer.

**Simulator (`2393ca1`).** `swapPreview: true` is a metadata option at `rules.mjs:117` ("metadata; votes see no names in this model"); there are **zero** references to `swapPreview` in `cards-sim.mjs`. The strategy still chooses Swap by expected incoming writer weight `E[t]` (`cards-sim.mjs:364-375`) using hidden roster weights, and `legalPlays` has no "answer already exists" timing gate (Swap is legal from round start, same as Peek). RESULTS acknowledges metadata only.

**Proof (`check/decided-rules.mjs`).** Overriding `{rules:{swapPreview:false}}` against `true` leaves all `combos`/`cards` identical (only `meta.rules` changes). So the decided preview rule is not modelled at all.

**Noticeable?** Probably smaller than Gag, but the rule is unimplemented and the legality/timing/decision effect of seeing the answer cannot be assessed from these numbers. Swap is played 2.36 times/game auto / 2.24 all sensible (delta +0.004 / 0.000) in the default run; under the decided rule a player could choose whether to Swap after seeing a human answer, which the simulator never does.

### 4. Peek on a disguised player still turns two anonymous twin copies into a certain AI pick (both `aa0d20b` and `2393ca1`)

**Source.** `cards.md` under Peek: "Peek must show **human answers only** ... and come from the server." `HANDOVER.md:43, traps`: card replies must not leak an order or an author, "e.g. a Peek reply must not carry an answer id or slot"; `Round::lockAnswers()` / `overview()` (`app/Models/Round.php:83-108,213-226`) show answers as anonymous shuffled slots. `mockup.html:791-793`: peeking a disguised player shows "No answer of their own this round (Peek shows people's answers only)", not a slot. `cards.md` Disguise: two identical answers; voters see one of the two is the AI (a 2-copy problem).

**Simulator (`2393ca1`).** `rules.mjs:531-548` (`distributionFor`) is identical to `aa0d20b`: it removes the peeked answer from `pickable` **before** building the disguise group (`lines 532-538`). If the peeked player is disguised, their copy is removed from the AI-text group, leaving `K=1` and `P_AI=1`. Under the rules the peeker learns the target has no human answer but the two identical texts remain two anonymous slots, so `P_AI` should stay `P_AI(g,2)=0.5+0.5g`, with the other copy at `0.5-0.5g`.

**Proof (`check/peek-disguise.mjs`, run against both versions).** Four-player auto, player 2 disguised, voter 0 with `g=0.10`:
- baseline (no Peek): simulator AI `0.550`, player 2 `0.450` (correct `P_AI(g,2)`);
- Peek on player 2: simulator AI **`1.000`**, player 2 absent; rules give `0.550` / `0.450`;
- control Peek on a human (M=3): `0.400`, correct; control disguised voter 2: `1`, correct.

**Noticeable?** Shifts one voter's probability from 0.55 (0.95 at g=0.9) to certainty in that round. It only occurs when the same voter Peeked and targeted a player who played Disguise in that round. In the new default auto sensible run, Peek is played 2.79 times/game and Disguise 2.88 times/game (all: 2.61 / 2.77), so rough co-occurrence is a few percent of games; I did not instrument the simulator to measure the exact rate, so I expect a small but real aggregate shift, not a huge one. It is a definite rule/logic error and persisted from `aa0d20b`.

### 5. Real `Scoring::effectiveRuleset` fallback is missing: `all` with 2 players does not fall back to `one`

**Source.** `app/Game/Scoring.php:43-47`: `all` needs 3 players, otherwise it falls back to `one`; `auto` works from 2. `RoundController.php:58-67` applies that effective ruleset to `asker_id`, `voters`, and question handling. DECIDED #6 says cards are off in `one`.

**Simulator (`2393ca1`).** `simulateGame()`/`runCombo()` (`cards-sim.mjs:477-480,812-813`) treat `mode === 'all'` as an all game for any N; `cardsOn = condition !== 'none' && !(mode === 'one' && !rules.cardsInOne)` so `all` with 2 players keeps cards on and uses target 10 (`targetCards`). It does not call/implement `effectiveRuleset`; default players 3..8 hides this, but CLI `--players=2` is accepted.

**Proof (`check/decided-rules.mjs`).** `--players=2 --modes=one,all --conditions=sensible`: `one|2|sensible` is cards-off (plays/card/game 0), while `all|2|sensible` is a 7.15-round game with **0.79 card plays/card/game** and target 10. Real `all` with 2 players should be `one` (asker only votes) and, per DECIDED #6, cards off/target 5.

**Noticeable?** Not in the default N=3..8 tables, but wrong for any 2-player `all` configuration and a direct mismatch with `Scoring::effectiveRuleset`.

### 6. Minor random-numbers bug: `modeIdx` gives `auto` and `all` identical per-game seeds

`cards-sim.mjs:842` has `const modeIdx = mode === 'one' ? 0 : 1;`, so `auto` and `all` both use `modeIdx=1` in `hashSeed(seed, n, modeIdx, condIdx, g)` (`:845`). Same N/condition/game therefore gets exactly the same RNG stream for all and auto. Each run's marginal numbers are still valid, but the two modes' samples (and seed-spread comparisons) are not independent; `MODE_ORDER` already exists and could be used. This does not bias a single mode's mean, but it is an unneeded correlation between modes and a collision in the seeding scheme.

### 7. Stale / legacy text in `2393ca1` RESULTS.md

- Line 5 says "`node --test tools/cards-sim/` (20 tests) passes"; the tree has **21** tests (all 21 pass).
- The older pre-DECIDED report is copied into the same file and still contains the two false statements proved below (one-mode "non-negative" deltas at old line 452; "real spec selects lowest score" at old line 209). They are labelled pre-DECIDED, but the text is still wrong on its own terms.

---

## Findings on the original `aa0d20b` (for the record; status in `2393ca1`)

These are the findings from the initial checkout; the scripts `all-mode.mjs`, `target-selection.mjs`, `results-claims.mjs` target `aa0d20b`. I include status in the moved version so the coordinator can see what changed.

1. **Real ruleset `all` was not simulated; `--modes=all` silently ran a hybrid (`aa0d20b`).** Default modes were `['one', 'auto']`. `simulateGame()` (`cards-sim.mjs:429-433`) set `askerId = null` for any non-`one` mode, `answerers = all` (because mode !== auto? old code used auto check: `answerers = mode === 'auto' ? players.slice() : players.filter(p => p !== askerId)`; with askerId null for all -> all players answer), `voters = all`. Cards off `--modes=all` was byte-identical to `auto` (check/all-mode.mjs: N=3 both rounds=3.533 BG=0.758; N=4 both 3.500/0.600) instead of real `all` (N=3 answerers have M=2 vs simulator M=3, P_AI for g=.1 is .550 vs .400). Cards on sensible `--modes=all` had zero Peek/Second/Double plays (because `isVoter = mode === 'auto' || playerId === askerId` was false for everyone with askerId null). **Fixed in `2393ca1`:** `all` is implemented (default modes auto/all; asker does not answer, all vote; our distribution check confirms asker M=N and answerers M=N-1; all != auto cards off). Only the 2-player fallback in finding 5 above remains.
2. **Game target hard-coded 5; host targets 3/5/7/10/15 not modelled; `--target` silently ignored (`aa0d20b`).** `rules.mjs:64` `NUMBERS.TARGET=5`; `cards-sim.mjs:591` `winnersOf(totals, NUMBERS.TARGET)`; `check/target-selection.mjs` showed `--target=10`/`--target=3` output byte-identical to default (80 games auto N=3: rounds=3.525 both). **Fixed/improved in `2393ca1`:** `targetCards=10`, `targetNoCards=5`, CLI `--target-cards`/`--target-no-cards`; all default numbers use the decided defaults. The host-choice values 3/7/15 are supported by flags but not reported in tables.
3. **Peek on disguised player = certainty (`aa0d20b`).** Proven in finding 4 above; **same bug persists in `2393ca1`** (`rules.mjs:531-548`).
4. **`RESULTS.md` §4 said one-mode win deltas are "non-negative: 0.001–0.043", but Gag is negative.** Recomputed default one-mode sensible/none (`check/results-claims.mjs`): `gag winDelta = -0.00033123709703036797` (`winUsed 0.182118`, `winBase 0.182450`); the old Table 2 itself prints `−0.000`, and seed spread shows `−0.001–0.000`. Balance numbers unaffected; **legacy text persists in `2393ca1`** (same copied report).
5. **`RESULTS.md` said "the real spec selects lowest score" for the asker; actual `GameStore.pickAsker()` (`resources/js/stores/GameStore.svelte.ts:619-634`) rotates round-robin in id order (skipping away).** The simulator's round-robin actually matches the app better than the doc; the only difference is a random starting offset (`askerOffset`) vs id-order start. No balance number affected; **legacy text persists in `2393ca1`**.

---

## What matched and passes (verified, not just trusted from tests)

- **Real base scoring and `Scoring::winners` (`reference-scoring.mjs`, both versions).** Independent transcription of `Scoring::score()` and card layer from `mockup.html score()` agrees with `scoreRound()` on fixed cases and 3000 random cases: AI pick +1 voter, human pick +1 writer (stacking), own vote/no guess no point, Double +2/−1 with writer still +1, Swap names, Frame after Swap, no point if final scorer is voter; `winnersOf()` agrees with `Scoring::winners()` on target gating, highest-total-only, shared wins, empty totals. `origin/v2` scoring identical to branch.
- **Card resolution/order (`reference-effects.mjs`, both versions).** Agrees with an independent transcription of `mockup.html resolve()` on fixed cases and 4000 random plays: card order `mirror, shield, peek, gag, disguise, swap, frame, second, double, pickpocket`, seat tie-break, Mirror before Shield, bounce/stop/never re-bounce, one Swap per player, Frame first per target, Disguise/Gag sets, legacy active Shield/Mirror. In `2393ca1`, the new passive Shield/Mirror logic also checked: active play blocked and switch false works; Mirror before Shield; energy paid from remaining energy; not enough energy means no trigger and card stays; cards used up; bounced attack stopped by attacker's Shield; never re-bounced (`decided-rules.mjs`).
- **DECIDED #1, #2, #4, #6 and `all` >=3 on `2393ca1` (`decided-rules.mjs`).** Defaults `targetCards=10`, `targetNoCards=5`, energy `2,3,4,5,5`; Disguise only from 4 players; once-per-round implemented (cheap-disguise probe: 5.36 → 4.62 plays/game when switch off→on); passive Shield/Mirror checks above; cards off in `one` (default `one|sensible` plays/card/game 0, held sum 0) and `--cards-in-one=true` restores cards (2.39 plays/card/game); default modes auto,all; `all` distribution gives asker M=N, answerer M=N−1 and differs from auto cards off.
- **Old `aa0d20b` basics (`limits-and-voting.mjs`).** Energy min(round,5); common 3 : rare 1 draw pool; legal asker/target/lastHit/one-per-target/duplicate/cost rules; roster g spacing/permutation; P_AI/weight/Gag formula; Disguise K rules; Second-guess majority/tie/count>0; all pass.
- **`aa0d20b` RESULTS numbers.** Default 2000-game run reproduced byte-identically twice; Table 1 (BG/LH), Table 2 card numbers, Table 3 rounds/decided/ties, energy 4/5, the "before" override table, seed 23456/34567 BG/LH ranges all match to shown digits. Metric implementations match their definitions in `aggregate()`.
- **`2393ca1` RESULTS top tables.** Default 2000-game run (~5 s, 3 workers) reproduced auto/all final rounds/median, energy rates, BG/LH, decided-last-card and the card table values (e.g. auto|3 sensible rounds 6.56/7.00 BG .771 LH .075; all|3 6.70/7.00 BG .760 LH .105; auto|8 6.03/6.00 BG .411 LH .027; card uses/triggers/deltas match as printed). New tests 21/21 pass.

---

## Doubts and source conflicts (not counted as proven mistakes)

- **Swap vs Shield/Mirror.** `cards.md:98-101` says "**Mirror against Swap does nothing:** a swap is the same both ways" and lists "let Mirror and Shield stop it" as a proposed change (DECIDED #5 only decides preview). `mockup.html:292,471-494` puts `swap` in `ATTACKS`: a target Shield stops Swap, a Mirror bounces it (consuming the Mirror), an attacker Shield stops a bounced Swap. `aa0d20b` and `2393ca1` follow the mockup code; in `2393ca1` passive Shield/Mirror also trigger on Swap. Sources conflict; settle which rule is authoritative for the real build.
- **`2393ca1` second Disguise refund / ordering.** DECIDED #2 says the second Disguise gets the card and energy back, and server picks who played first. `cards-sim.mjs:582-599` picks first by random **seat order** (not play timing) and returns the card to hand; global `energyRemaining` does not charge the rejected card (RESULTS says "no energy lost in this model"), but the player's other chosen cards were picked against an energy budget that already subtracted that Disguise's cost, so they cannot use the "energy back" to choose another card this round. Returned card does not exceed hand limit. This is a modeling limitation; no exact rule text says whether a replacement card can be chosen.
- **Gag / Swap preview in `aa0d20b` vs `2393ca1`.** On `aa0d20b` they were base gaps/assumptions; on `2393ca1` DECIDED makes them explicit findings 1 and 3.
- **Answer-timing / clocks / disconnects.** `mockup.html:451,454` requires Peek target to have written and blocks Gag after target answered; `cards.md` says Peek needs an answer already there and Gag is too late after answering (and suggests 30 s return). `RoundController.php` has 60 s answer / 45 s or 600 s vote, `Round::allGuessed/closeIfDone`, absent players. Neither simulator has answer timing, timeouts, disconnects, late joins/reconnects or missing votes; all answers/votes always arrive. DECIDED #5's "needs an answer that is already there" is therefore also not gated (finding 3).
- **Starting hand 2 / overflow discard / pickpocket discard.** `START_HAND=2` comes from mockup bots (`rules.mjs:72`); `mockup.html:352-354` gives human 3 and bots 2; HANDOVER says only draw 1/round and hand limit 4. Sensible discard drops lowest-cost after draw and pickpocket; random drops random; mockup drops lowest on draw and oldest on pickpocket. Choice affects card availability and win rates; rule text only sets limit.
- **Random seat order & asker start / deck.** `seatOrder` is shuffled per game in both versions; mockup uses fixed player order and real uses the table from host; ties between same-card attacks and first Disguise depend on this unstated order. Asker first index is random (`askerOffset`) vs app id-order rotation. Draw is with replacement from a fixed weighted pool (mockup `drawRandom` too); no finite deck depletion.
- **Second-guess edge cases.** `applySecondGuesses` requires `bestCount > 0` and keeps first vote otherwise; mockup `applyBotSeconds` can pick a zero-count first slot; rules are silent. A second-guesser who also played Peek can be made to switch to the known-human peeked answer (simulator doesn't consult peek info); rules silent. Rare.
- **Voting/roster assumptions (both versions; `2393ca1` adds configurable skill range follow-ups but default is same).** `P_AI(g,M)=1/M+g(1-1/M)` and human weight `1+2w` are invented models, not in sources; mockup uses `r()<skill` and 85% twin restriction. Skills spread 0.1..0.9 evenly with a fixed w permutation; `2393ca1` repeats the same fixed-roster assumption for skill-range follow-ups (default full range). Disguise keeps skill-weighted `P_AI(g,K)` within twins instead of mockup coin flip. Gag `0.2` weight is invented (and now conflicts with DECIDED #3). These assumptions drive best-guesser/last-at-half and card deltas (e.g. Disguise delta +0.042/+0.037; last-at-half remains below half-luck mostly because of the wide roster).
- **Strategy heuristics (both).** Sensible greedy value/energy with ad-hoc `SHIELD_VALUE=0.2`, `MIRROR_VALUE=0.45`, `PICKPOCKET_VALUE=0.3`, `ASKER_THREAT_FACTOR=0.25`; target by expected incoming; Double threshold `2p-1>0` ignoring 0-floor; reserve cheapest held defensive cost in `2393ca1`; last-place keep higher cost; discard lowest cost; duplicate Double/Second skipped by sensible only; random picks uniformly among card copies then targets (not uniform over legal card-target pairs), plays until energy exhausted, does not reserve for passive defense; `2393ca1` explicitly notes random bots don't reserve. None of these behaviours is in the rules; the balance numbers are conditional on this heuristic, not human data.
- **Statistics / benchmarks.** 2000 games gives roughly ±1% noise; `2393ca1` uses 600-game spreads in my finding 2 (still much larger than noise). "Half luck = 1/(2N)" is an arbitrary benchmark; no confidence intervals; `2393ca1` RESULTS says 20 tests while there are 21. Skills follow-up tables depend on chosen skill ranges and equal-skill no-best-guesser handling.

---

## Final `git fetch origin` / DECIDED status

At the initial check, `origin/feat/cards-sim` was `aa0d20b`; at the final fetch it had moved to **`2393ca1`** (commits `beb0e6c` … `2393ca1`), which I checked read-only against `DECIDED.md` and the real scoring. DECIDED #1, #2, #4, #6 and `all` for 3+ players are implemented; DECIDED #3 (Gag words) and #5 (Swap preview) are metadata-only and not modelled; the Peek+Disguise bug persists; the per-card win delta baseline mixes target 10 and 5; 2-player `all` fallback and auto/all seed collision remain. I did not wait for any further push; any later `feat/cards-sim` commit is unchecked.
