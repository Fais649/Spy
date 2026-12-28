# Spy cards — Disguise and Double or Nothing costs (decided rules, `auto` and `all`)

Follow-up after merging `origin/feat/cards-sim`. **Final numbers come from simulator commit
`2393ca1`** (the tip of `origin/feat/cards-sim`, which contains `db5a45b`; the later
commits only add skill-range/stronger-T rule options whose defaults do not change any
run). It was merged into this branch at merge commit `4ad30d8`; this branch adds only
reporting switches (`--exclude-cards`, `--record-games`) and the report/override files, not
simulation rules. The complete `db5a45b` final-cost set is included below as a comparison
and reproduces `RESULTS.md` §0 for seed 12345 exactly.

All runs: **2000 games per combination, seeds 12345 / 23456 / 34567, modes `auto` and
`all`, conditions `none` (cards off) and `sensible` (cards on), `--workers=3`**, sensible
strategy unless noted. Tables show the mean over the three seeds with the seed min–max in
parentheses; `luck` is `1/N` and `half luck` is `1/(2N)`, averaged over N=3..8
(`0.203` / `0.101`).

## Base and what was compared

**New base** as instructed: **starting costs with only Peek changed to 2, rare**:

| Card | Cost / rarity in base |
|---|---|
| peek | 2 / rare |
| second | 1 / common |
| shield | 1 / common |
| double | 2 / common |
| gag | 2 / rare |
| pickpocket | 2 / rare |
| swap | 3 / rare |
| mirror | 3 / rare |
| disguise | 4 / common |
| frame | 4 / rare |

Card variants on that base:

- **Disguise** (base 4 common): 4 rare, 3 rare, 5 (common).
- **Double or Nothing** (base 2 common): 3 (common), 4 (common).
- **Best pair together**: Disguise 4 rare + Double 4.
- **Complete final set of `db5a45b`** (`--setup=balanced`): peek 2/R, second 2/C, shield
  1/R, double 3/C, gag 2/R, pickpocket 2/R, swap 2/R, mirror 2/R, disguise 3/R, frame 2/R.

The new simulator's default preset is the decided rules (target 10 with cards, target 5
without; energy starts at 2; passive Shield/Mirror; Disguise from 4 players / one per round;
cards off in `one`; last-place draw 2 keep 1). No rule flags are needed; only `--setup` and
`--override-file` change the cards. `config/cards.php`, `DEFAULT_CARDS`, `GIVEN_CARDS` and
the other worker directories were not changed.

## Recommendation and direct answers

**Recommend the best pair: Disguise 4, rare; Double or Nothing 4, common.** Keep Peek at
2, rare and every other starting card at its starting cost/rarity.

Why this pair (both modes unless stated):

- **No card exceeds the +0.08 win-rate threshold** from `RESULTS.md`: Disguise `+0.063`
  auto / `+0.058` all, next Double `+0.029` / `+0.030`; the gap to the next card is
  `0.034` / `0.028`, down from `0.096` / `0.074` at base. Disguise is still the single
  highest card (the gap is larger than the seed spread), so the cost lever narrows the
  lead rather than fully equalising it; the complete final set gets it lower (`+0.043` /
  `+0.037`) but changes eight cards and leaves Double over 2× average use.
- **Every card is still played** in both modes: the lowest active plays/game in the pair
  is Swap `1.70` auto / `1.51` all, Disguise `2.29` / `2.18`, Double `4.22` / `4.45`, and
  Shield/Mirror trigger `3.05` / `1.07` (auto) and `3.11` / `1.14` (all) per game.
  Double's use ratio is `1.65` auto / `1.70` all, below the 2× threshold.
- **Best guesser still wins clearly most often**: `0.558` auto / `0.544` all vs luck
  `0.203`; per N, minimum `0.395` (N=8 auto) / `0.397` (N=8 all) vs luck `0.125`.
- **Last player at half time does not get worse on average**: LH `0.048` vs base `0.047`
  auto (`+0.0018`, seed range `+0.0004..+0.0026`), `0.053` vs `0.048` all (`+0.0048`,
  `+0.0020..+0.0071`). Both seed-paired ranges exclude 0. Per N it improves N=3–5 and is
  slightly lower at N=6–8 (see the per-N tables).
- **Smallest change that gets there**: base fails the standout threshold (Disguise
  `+0.111`/`+0.095`). Disguise 4 rare or 3 rare alone fixes the threshold but makes LH
  worse; Disguise 5 still exceeds `+0.08` and lowers LH; Double 3 or 4 alone leaves
  Disguise `+0.10`–`+0.12`. Disguise 4 rare + Double 3 still lowers LH (`-0.0046` auto,
  `-0.0015` all, every seed negative). Disguise 4 rare + Double 4 is the smallest passing
  pair (one rarity flip and one cost change; Disguise 3 rare + Double 4 also passes the
  criteria but changes Disguise cost as well and has a higher Disguise gain `+0.068` /
  `+0.066`).

### Direct questions

- **Does Disguise still stand out at 4 when only Peek has changed?** **Yes.** At 4 common
  its gain is `+0.111` (`0.110–0.111`) auto and `+0.095` (`0.094–0.096`) all, far above
  the next card (Swap `+0.015` auto, Double `+0.021` all) and above the `+0.08` threshold
  in both modes. Disguise at 5 is still above the threshold (`+0.098` / `+0.083`);
  flipping it to rare at cost 4 brings it to `+0.063` / `+0.058` and cost 3 rare gives
  `+0.071` / `+0.068` (the cheaper rare card is played more, so its raw gain is slightly
  higher than at 4 rare). Disguise stays the highest-gain card in every cost variant.
- **Is Double hardly played any more at 4?** **No.** A cost-4 Double (common, together with
  Peek 2 rare and the rest of the base) is still played `2.59` times per game in `auto`
  and `3.20` in `all` (compared with `4.25` / `4.60` at base cost 2 and `3.39` / `3.85` at
  cost 3). It is held in `59.8%` / `58.7%` of player-rounds, playable in `75.8%` / `75.5%`
  of held rounds, played in `15.9%` / `19.9%` of playable rounds, and used in
  `18,807` / `24,772` player-games (ratio to average use `1.29` / `1.49`). Its win-rate
  gain actually rises with cost in the standalone variant: `+0.014` → `+0.032` → `+0.057`
  (auto) and `+0.021` → `+0.033` → `+0.033` (all) at costs 2, 3, 4; in the best pair it is
  `+0.029` / `+0.030`. Its main side effect is longer games (`6.39` → `6.64` auto at
  Double 4 alone; in the pair `6.52`) and better last-at-half.
- **Complete final set of `db5a45b` (once, as comparison):** auto rounds `6.37` BG `0.548`
  LH `0.049` decided `44.7%`; all rounds `6.40`, BG `0.529`, LH `0.055`, decided `45.5%`.
  Disguise gain `+0.043` auto / `+0.037` all; Double `+0.014` / `+0.015`; Double plays
  `6.17` / `6.59` per game, ratio to average use `2.07` / `2.17` (still above 2×); every
  card is played. Its seed-12345 run reproduces `RESULTS.md` §0 exactly.

| Configuration | Mode | Disguise gain | Double gain | BG | LH | LH vs base | All gains < +0.08? | LH not worse? |
|---|---|---:|---:|---:|---:|---:|---|---|
| base (4C / 2C) | auto | 0.111 | 0.014 | 0.497 | 0.047 | — | no | baseline |
| Disguise 4 rare | auto | 0.063 | 0.020 | 0.545 | 0.035 | -0.0117 | yes | **no** |
| Disguise 3 rare | auto | 0.071 | 0.019 | 0.534 | 0.041 | -0.0057 | yes | **no** |
| Disguise 5 | auto | 0.098 | 0.017 | 0.522 | 0.043 | -0.0040 | no | **no** |
| Double 3 | auto | 0.118 | 0.032 | 0.491 | 0.054 | +0.0071 | no | yes |
| Double 4 | auto | 0.117 | 0.057 | 0.479 | 0.058 | +0.0114 | no | yes |
| **Best pair (D4R + Db4)** | auto | 0.063 | 0.029 | 0.558 | 0.048 | +0.0018 | **yes** | **yes** |
| Final set db5a45b | auto | 0.043 | 0.014 | 0.548 | 0.049 | +0.0028 | yes | yes |
| base (4C / 2C) | all | 0.095 | 0.021 | 0.491 | 0.048 | — | no | baseline |
| Disguise 4 rare | all | 0.058 | 0.022 | 0.534 | 0.041 | -0.0071 | yes | **no** |
| Disguise 3 rare | all | 0.068 | 0.020 | 0.522 | 0.044 | -0.0041 | yes | **no** |
| Disguise 5 | all | 0.083 | 0.021 | 0.519 | 0.043 | -0.0054 | no | **no** |
| Double 3 | all | 0.101 | 0.033 | 0.485 | 0.054 | +0.0052 | no | yes |
| Double 4 | all | 0.102 | 0.033 | 0.489 | 0.059 | +0.0117 | no | yes |
| **Best pair (D4R + Db4)** | all | 0.058 | 0.030 | 0.544 | 0.053 | +0.0048 | **yes** | **yes** |
| Final set db5a45b | all | 0.037 | 0.015 | 0.529 | 0.055 | +0.0064 | yes | yes |

C = common (draw weight 3), R = rare (draw weight 1). Every configuration plays all ten
cards and has the best guesser far above luck in both modes; see the detailed tables.

## Baseline checks

### Old decided-mix baseline still matches

After merging `origin/feat/cards-sim`, the previous study's baseline (decided rules with
the given/starting costs, i.e. `--setup=given` without any override) still gives the same
numbers in mode `auto`. Command:

```sh
node tools/cards-sim/cards-sim.mjs --games=2000 --setup=given --modes=auto \
  --conditions=none,sensible --workers=3 --seed=12345
```

Seed 12345: rounds `6.49`, BG `0.499`, LH `0.051`, decided `46.7%`; Disguise gain `+0.104`
(held `54.0%`, playable/held `65.2%`, played/playable `27.2%`, `3.37` plays/game, ratio
`1.55`); Double `+0.015`; Shield `-0.008` / Mirror `-0.038` (passive uses now get a
`winDelta` by default). The three-seed means match the pre-merge run exactly: rounds
`6.4856`, BG `0.4951`, LH `0.0499`, decided `46.44%`.

### New base reproduction

`--setup=given --override-file=tools/cards-sim/overrides/base-peek-2-rare.json` gives the
base in the tables below (starting costs + Peek 2 rare): auto rounds `6.39`, BG `0.497`,
LH `0.047`, decided `47.0%`; all rounds `6.45`, BG `0.491`, LH `0.048`, decided `46.5%`.
Cards-off per N is unchanged by card overrides (seed-12345 values): auto BG off `0.743,
0.635, 0.370, 0.504, 0.457, 0.287`, LH off `0.036, 0.037, 0.035, 0.021, 0.022, 0.014`;
all BG off `0.735, 0.634, 0.358, 0.486, 0.433, 0.263`, LH off `0.037, 0.039, 0.040,
0.028, 0.021, 0.014`.

## Commands to repeat

`--override-file` merges cards on top of `--setup` and works together with the decided
default preset; no new switch was needed for the variants. Files in
`tools/cards-sim/overrides/`:

| File | Contents (all also set Peek to cost 2, rare) |
|---|---|
| `base-peek-2-rare.json` | Peek 2, rare (base) |
| `disguise-4-rare.json` | Disguise 4, rare |
| `disguise-3-rare.json` | Disguise 3, rare |
| `disguise-5.json` | Disguise 5 (common) |
| `double-3.json` | Double 3 (common) |
| `double-4.json` | Double 4 (common) |
| `best-pair.json` | Disguise 4, rare; Double 4 (common) |

```sh
COMMON="--games=2000 --setup=given --modes=auto,all --conditions=none,sensible --workers=3"

for seed in 12345 23456 34567; do
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/base-peek-2-rare.json > /tmp/base-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-4-rare.json > /tmp/disguise4rare-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-3-rare.json > /tmp/disguise3rare-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-5.json > /tmp/disguise5-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/double-3.json > /tmp/double3-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/double-4.json > /tmp/double4-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/best-pair.json > /tmp/best-pair-$seed.json
  node tools/cards-sim/cards-sim.mjs --games=2000 --setup=balanced --modes=auto,all \
    --conditions=none,sensible --workers=3 --seed=$seed > /tmp/final-$seed.json
done
```

Fair paired check (`--exclude-cards` and `--record-games` are the new reporting switches;
same base):

```sh
FAIR="--games=2000 --setup=given --modes=auto,all --conditions=none,sensible --workers=3 \
  --record-games=true \
  --override-file=tools/cards-sim/overrides/base-peek-2-rare.json"

mkdir -p /tmp/costs-fair
for seed in 12345 23456 34567; do
  node tools/cards-sim/cards-sim.mjs $FAIR --seed=$seed > /tmp/costs-fair/full-$seed.json
  node tools/cards-sim/cards-sim.mjs $FAIR --seed=$seed --exclude-cards=disguise \
    > /tmp/costs-fair/excl-disguise-$seed.json
  node tools/cards-sim/cards-sim.mjs $FAIR --seed=$seed --exclude-cards=double \
    > /tmp/costs-fair/excl-double-$seed.json
done

node tools/cards-sim/fair-compare.mjs --dir=/tmp/costs-fair --card=disguise
node tools/cards-sim/fair-compare.mjs --dir=/tmp/costs-fair --card=double
```

Tests: `node --test tools/cards-sim/` (23 tests pass).

---

## Detailed results

The next section is the generated tables for both modes: headline (rounds, BG/LH next to
luck, tie, cards-off), paired differences vs base, win-rate gain for all ten cards and its
difference from base paired by seed, Disguise/Double held–playable–played detail, all-card
plays/game and passive triggers, per-N outcomes and per-N paired differences. "Final set
db5a45b" is the complete final cost set reproduced once as a comparison.

### MODE auto

#### Headline (mean over seeds, seed range)
| Variant | rounds | BG | luck | LH | half luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | 6.39 (6.39–6.39) | 0.497 (0.494–0.499) | 0.203 | 0.047 (0.045–0.048) | 0.101 | 47.0% (46.5–47.3%) | 11.2% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Disguise 4 rare | 6.32 (6.32–6.32) | 0.545 (0.540–0.547) | 0.203 | 0.035 (0.034–0.035) | 0.101 | 40.5% (40.2–40.7%) | 11.9% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Disguise 3 rare | 6.29 (6.29–6.29) | 0.534 (0.528–0.539) | 0.203 | 0.041 (0.039–0.043) | 0.101 | 39.9% (39.8–40.0%) | 11.7% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Disguise 5 | 6.39 (6.38–6.40) | 0.522 (0.519–0.525) | 0.203 | 0.043 (0.041–0.044) | 0.101 | 43.9% (43.6–44.2%) | 11.9% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Double 3 | 6.50 (6.49–6.51) | 0.491 (0.486–0.498) | 0.203 | 0.054 (0.052–0.055) | 0.101 | 46.8% (46.7–46.8%) | 10.9% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Double 4 | 6.64 (6.62–6.65) | 0.479 (0.473–0.485) | 0.203 | 0.058 (0.054–0.062) | 0.101 | 48.6% (48.3–49.2%) | 11.1% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Best pair: Disguise 4 rare + Double 4 | 6.52 (6.51–6.53) | 0.558 (0.557–0.559) | 0.203 | 0.048 (0.047–0.050) | 0.101 | 43.5% (42.8–44.0%) | 12.0% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| Final set db5a45b | 6.37 (6.36–6.39) | 0.548 (0.547–0.550) | 0.203 | 0.049 (0.048–0.051) | 0.101 | 44.7% (43.9–45.5%) | 12.8% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |

#### Paired differences vs base
| Variant - base | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| Disguise 4 rare | -0.069 (-0.073–-0.064) | 0.048 (0.043–0.053) | -0.0117 (-0.0129–-0.0108) | -0.065 (-0.071–-0.059) |
| Disguise 3 rare | -0.100 (-0.106–-0.093) | 0.038 (0.030–0.045) | -0.0057 (-0.0089–-0.0035) | -0.070 (-0.073–-0.067) |
| Disguise 5 | -0.001 (-0.011–0.006) | 0.026 (0.022–0.029) | -0.0040 (-0.0059–-0.0028) | -0.030 (-0.037–-0.025) |
| Double 3 | 0.110 (0.103–0.120) | -0.006 (-0.012–0.000) | 0.0071 (0.0049–0.0097) | -0.002 (-0.004–0.002) |
| Double 4 | 0.247 (0.237–0.255) | -0.018 (-0.021–-0.014) | 0.0114 (0.0087–0.0156) | 0.017 (0.012–0.019) |
| Best pair: Disguise 4 rare + Double 4 | 0.127 (0.122–0.134) | 0.061 (0.058–0.063) | 0.0018 (0.0004–0.0026) | -0.034 (-0.045–-0.028) |
| Final set db5a45b | -0.019 (-0.027–-0.009) | 0.051 (0.048–0.053) | 0.0028 (0.0012–0.0058) | -0.022 (-0.032–-0.018) |

#### Card win-rate gain (all ten)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | -0.023 (-0.027–-0.020) | 0.014 (0.012–0.018) | -0.004 (-0.006–-0.002) | 0.014 (0.013–0.015) | -0.026 (-0.026–-0.024) | -0.021 (-0.021–-0.021) | 0.015 (0.011–0.020) | -0.045 (-0.053–-0.038) | 0.111 (0.110–0.111) | -0.011 (-0.014–-0.008) |
| Disguise 4 rare | -0.030 (-0.033–-0.027) | -0.008 (-0.010–-0.006) | -0.003 (-0.007–-0.001) | 0.020 (0.018–0.022) | -0.030 (-0.032–-0.029) | -0.024 (-0.027–-0.022) | 0.002 (0.001–0.002) | -0.022 (-0.024–-0.021) | 0.063 (0.060–0.065) | -0.031 (-0.033–-0.028) |
| Disguise 3 rare | -0.032 (-0.033–-0.031) | -0.003 (-0.005–-0.000) | -0.007 (-0.012–-0.004) | 0.019 (0.016–0.023) | -0.031 (-0.032–-0.031) | -0.026 (-0.029–-0.022) | -0.002 (-0.004–-0.001) | -0.027 (-0.031–-0.024) | 0.071 (0.071–0.072) | -0.031 (-0.034–-0.027) |
| Disguise 5 | -0.027 (-0.028–-0.025) | 0.004 (0.002–0.007) | -0.007 (-0.012–-0.004) | 0.017 (0.015–0.019) | -0.025 (-0.025–-0.024) | -0.022 (-0.024–-0.021) | 0.003 (0.001–0.004) | -0.024 (-0.031–-0.021) | 0.098 (0.096–0.101) | -0.015 (-0.017–-0.013) |
| Double 3 | -0.019 (-0.020–-0.017) | 0.021 (0.019–0.022) | -0.007 (-0.009–-0.005) | 0.032 (0.030–0.035) | -0.022 (-0.026–-0.019) | -0.016 (-0.021–-0.011) | 0.014 (0.012–0.016) | -0.058 (-0.060–-0.057) | 0.118 (0.116–0.122) | -0.006 (-0.010–-0.002) |
| Double 4 | -0.021 (-0.025–-0.019) | 0.023 (0.021–0.028) | -0.009 (-0.012–-0.006) | 0.057 (0.054–0.059) | -0.020 (-0.022–-0.019) | -0.017 (-0.019–-0.015) | 0.016 (0.013–0.020) | -0.054 (-0.060–-0.046) | 0.117 (0.115–0.118) | -0.008 (-0.010–-0.008) |
| Best pair: Disguise 4 rare + Double 4 | -0.027 (-0.029–-0.027) | -0.007 (-0.008–-0.006) | -0.008 (-0.011–-0.005) | 0.029 (0.024–0.032) | -0.028 (-0.029–-0.027) | -0.024 (-0.027–-0.021) | 0.004 (0.002–0.006) | -0.034 (-0.034–-0.033) | 0.063 (0.059–0.066) | -0.034 (-0.037–-0.033) |
| Final set db5a45b | -0.027 (-0.030–-0.025) | -0.012 (-0.016–-0.009) | -0.014 (-0.018–-0.011) | 0.014 (0.013–0.016) | -0.027 (-0.030–-0.024) | -0.018 (-0.020–-0.014) | 0.005 (0.004–0.006) | -0.014 (-0.016–-0.012) | 0.043 (0.042–0.043) | -0.014 (-0.015–-0.012) |

#### Card gain differences vs base (paired by seed)
| Variant - base | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Disguise 4 rare | -0.007 (-0.009–-0.004) | -0.022 (-0.025–-0.018) | 0.000 (-0.000–0.001) | 0.006 (0.004–0.007) | -0.005 (-0.006–-0.003) | -0.004 (-0.006–-0.001) | -0.013 (-0.018–-0.010) | 0.022 (0.017–0.029) | -0.048 (-0.050–-0.046) | -0.020 (-0.023–-0.018) |
| Disguise 3 rare | -0.009 (-0.012–-0.006) | -0.017 (-0.018–-0.015) | -0.004 (-0.006–-0.003) | 0.005 (0.003–0.007) | -0.006 (-0.007–-0.004) | -0.005 (-0.008–-0.001) | -0.017 (-0.024–-0.013) | 0.018 (0.007–0.025) | -0.039 (-0.040–-0.038) | -0.020 (-0.024–-0.017) |
| Disguise 5 | -0.003 (-0.006–-0.002) | -0.010 (-0.011–-0.010) | -0.004 (-0.005–-0.002) | 0.003 (0.002–0.004) | 0.001 (-0.001–0.002) | -0.001 (-0.004–0.000) | -0.012 (-0.017–-0.007) | 0.021 (0.017–0.023) | -0.013 (-0.014–-0.010) | -0.004 (-0.007–-0.002) |
| Double 3 | 0.005 (0.003–0.007) | 0.006 (0.004–0.008) | -0.003 (-0.007–0.001) | 0.018 (0.016–0.019) | 0.004 (0.000–0.007) | 0.005 (0.000–0.010) | -0.001 (-0.004–0.002) | -0.013 (-0.022–-0.004) | 0.008 (0.005–0.012) | 0.004 (0.000–0.009) |
| Double 4 | 0.002 (-0.005–0.006) | 0.009 (0.009–0.010) | -0.006 (-0.009–-0.004) | 0.043 (0.041–0.044) | 0.005 (0.004–0.007) | 0.004 (0.002–0.006) | 0.001 (-0.005–0.007) | -0.009 (-0.018–-0.003) | 0.006 (0.005–0.007) | 0.002 (-0.000–0.006) |
| Best pair: Disguise 4 rare + Double 4 | -0.004 (-0.007–-0.000) | -0.021 (-0.024–-0.019) | -0.004 (-0.005–-0.003) | 0.015 (0.012–0.017) | -0.003 (-0.004–-0.001) | -0.003 (-0.007–0.000) | -0.011 (-0.018–-0.008) | 0.011 (0.004–0.020) | -0.048 (-0.051–-0.045) | -0.024 (-0.029–-0.019) |
| Final set db5a45b | -0.004 (-0.006–-0.001) | -0.026 (-0.033–-0.022) | -0.011 (-0.011–-0.009) | 0.000 (-0.000–0.001) | -0.001 (-0.003–0.000) | 0.003 (0.000–0.007) | -0.009 (-0.015–-0.006) | 0.031 (0.026–0.039) | -0.068 (-0.069–-0.067) | -0.003 (-0.007–-0.001) |

#### Disguise and Double: held/playable/played
| Variant | Card | held% | playable/held | played/playable | plays/game | uses/game | ratioUses | gain | used games |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | disguise | 58.4% (58.3–58.5%) | 65.2% (65.2–65.3%) | 25.4% (25.3–25.4%) | 3.34 (3.34–3.35) | 3.34 (3.34–3.35) | 1.53 (1.52–1.53) | 0.111 (0.110–0.111) | 25753 |
| base (Disguise 4C, Double 2C) | double | 38.3% (38.2–38.4%) | 100.0% (100.0–100.0%) | 32.1% (32.0–32.2%) | 4.25 (4.24–4.26) | 4.25 (4.24–4.26) | 1.94 (1.93–1.95) | 0.014 (0.013–0.015) | 30149 |
| Disguise 4 rare | disguise | 24.8% (24.7–24.9%) | 62.2% (62.1–62.5%) | 40.0% (39.9–40.1%) | 2.12 (2.11–2.13) | 2.12 (2.11–2.13) | 0.77 (0.77–0.78) | 0.063 (0.060–0.065) | 20664 |
| Disguise 4 rare | double | 43.8% (43.6–43.9%) | 100.0% (100.0–100.0%) | 35.7% (35.5–35.8%) | 5.36 (5.34–5.37) | 5.36 (5.34–5.37) | 1.96 (1.95–1.96) | 0.020 (0.018–0.022) | 34394 |
| Disguise 3 rare | disguise | 20.6% (20.5–20.6%) | 71.7% (71.4–72.0%) | 45.2% (45.1–45.3%) | 2.27 (2.26–2.28) | 2.27 (2.26–2.28) | 0.81 (0.81–0.81) | 0.071 (0.071–0.072) | 22006 |
| Disguise 3 rare | double | 43.5% (43.4–43.7%) | 100.0% (100.0–100.0%) | 38.3% (38.2–38.4%) | 5.69 (5.67–5.71) | 5.69 (5.67–5.71) | 2.02 (2.02–2.02) | 0.019 (0.016–0.023) | 37315 |
| Disguise 5 | disguise | 62.4% (62.4–62.5%) | 52.9% (52.8–53.1%) | 21.1% (21.1–21.2%) | 2.42 (2.41–2.43) | 2.42 (2.41–2.43) | 1.06 (1.05–1.06) | 0.098 (0.096–0.101) | 19641 |
| Disguise 5 | double | 37.6% (37.5–37.9%) | 100.0% (100.0–100.0%) | 34.8% (34.7–34.8%) | 4.53 (4.52–4.56) | 4.53 (4.52–4.56) | 1.98 (1.98–1.99) | 0.017 (0.015–0.019) | 31415 |
| Double 3 | disguise | 58.1% (58.0–58.2%) | 65.9% (65.8–66.0%) | 25.7% (25.7–25.8%) | 3.47 (3.46–3.49) | 3.47 (3.46–3.49) | 1.68 (1.68–1.69) | 0.118 (0.116–0.122) | 26229 |
| Double 3 | double | 49.6% (49.5–49.7%) | 86.8% (86.7–86.8%) | 22.3% (22.2–22.4%) | 3.39 (3.38–3.39) | 3.39 (3.38–3.39) | 1.64 (1.64–1.65) | 0.032 (0.030–0.035) | 25290 |
| Double 4 | disguise | 57.0% (56.8–57.2%) | 66.2% (66.2–66.2%) | 26.6% (26.5–26.7%) | 3.62 (3.61–3.63) | 3.62 (3.61–3.63) | 1.80 (1.80–1.81) | 0.117 (0.115–0.118) | 27315 |
| Double 4 | double | 59.8% (59.7–59.8%) | 75.8% (75.7–75.8%) | 15.9% (15.8–16.0%) | 2.59 (2.58–2.60) | 2.59 (2.58–2.60) | 1.29 (1.29–1.30) | 0.057 (0.054–0.059) | 18807 |
| Best pair: Disguise 4 rare + Double 4 | disguise | 23.5% (23.3–23.6%) | 62.2% (62.0–62.4%) | 44.2% (44.1–44.2%) | 2.29 (2.28–2.30) | 2.29 (2.28–2.30) | 0.89 (0.89–0.90) | 0.063 (0.059–0.066) | 22178 |
| Best pair: Disguise 4 rare + Double 4 | double | 61.9% (61.6–62.0%) | 74.0% (74.0–74.1%) | 26.0% (25.8–26.1%) | 4.22 (4.20–4.26) | 4.22 (4.20–4.26) | 1.65 (1.64–1.65) | 0.029 (0.024–0.032) | 28862 |
| Final set db5a45b | disguise | 22.0% (21.8–22.1%) | 70.9% (70.8–71.1%) | 53.2% (53.1–53.2%) | 2.87 (2.87–2.88) | 2.87 (2.87–2.88) | 0.97 (0.96–0.97) | 0.043 (0.042–0.043) | 26711 |
| Final set db5a45b | double | 60.3% (60.1–60.4%) | 86.5% (86.4–86.5%) | 34.1% (34.1–34.2%) | 6.17 (6.16–6.18) | 6.17 (6.16–6.18) | 2.07 (2.07–2.08) | 0.014 (0.013–0.016) | 35801 |

#### All-card plays/game (active; shield/mirror use triggers)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame | shield trig | mirror trig |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | 1.93 | 2.47 | 0.00 | 4.25 | 2.11 | 2.08 | 1.28 | 0.00 | 3.34 | 1.36 | 2.23 (2.21–2.23) | 0.86 (0.85–0.87) |
| Disguise 4 rare | 2.61 | 3.15 | 0.00 | 5.36 | 2.75 | 2.73 | 1.86 | 0.00 | 2.12 | 2.33 | 3.24 (3.23–3.24) | 1.22 (1.22–1.22) |
| Disguise 3 rare | 2.62 | 3.16 | 0.00 | 5.69 | 2.79 | 2.77 | 1.87 | 0.00 | 2.27 | 2.46 | 3.28 (3.27–3.30) | 1.24 (1.24–1.25) |
| Disguise 5 | 2.12 | 2.59 | 0.00 | 4.53 | 2.26 | 2.21 | 1.52 | 0.00 | 2.42 | 1.83 | 2.42 (2.40–2.43) | 0.93 (0.92–0.94) |
| Double 3 | 1.84 | 2.49 | 0.00 | 3.39 | 2.03 | 1.99 | 1.11 | 0.00 | 3.47 | 1.40 | 2.13 (2.13–2.14) | 0.77 (0.76–0.78) |
| Double 4 | 1.82 | 2.53 | 0.00 | 2.59 | 2.05 | 1.99 | 1.20 | 0.00 | 3.62 | 1.46 | 2.08 (2.06–2.10) | 0.73 (0.72–0.74) |
| Best pair: Disguise 4 rare + Double 4 | 2.40 | 3.19 | 0.00 | 4.22 | 2.66 | 2.62 | 1.70 | 0.00 | 2.29 | 2.39 | 3.05 (3.02–3.08) | 1.07 (1.06–1.08) |
| Final set db5a45b | 2.78 | 3.99 | 0.00 | 6.17 | 3.01 | 2.98 | 2.34 | 0.00 | 2.87 | 3.02 | 1.23 (1.22–1.24) | 1.34 (1.33–1.35) |

#### Per N outcomes
| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | 3 | 6.65 (6.63–6.67) | 0.776 (0.772–0.782) | 0.333 | 0.052 (0.051–0.054) | 0.167 | 17.7% (17.2–18.1%) |
| base (Disguise 4C, Double 2C) | 4 | 6.86 (6.84–6.91) | 0.563 (0.557–0.571) | 0.250 | 0.065 (0.056–0.072) | 0.125 | 43.1% (41.5–45.0%) |
| base (Disguise 4C, Double 2C) | 5 | 6.58 (6.55–6.60) | 0.491 (0.486–0.493) | 0.200 | 0.045 (0.044–0.047) | 0.100 | 48.1% (47.9–48.3%) |
| base (Disguise 4C, Double 2C) | 6 | 6.32 (6.30–6.34) | 0.452 (0.446–0.462) | 0.167 | 0.040 (0.040–0.041) | 0.083 | 52.7% (51.3–53.6%) |
| base (Disguise 4C, Double 2C) | 7 | 6.05 (6.03–6.06) | 0.386 (0.374–0.406) | 0.143 | 0.040 (0.038–0.042) | 0.071 | 57.7% (56.3–59.7%) |
| base (Disguise 4C, Double 2C) | 8 | 5.88 (5.87–5.90) | 0.311 (0.307–0.314) | 0.125 | 0.036 (0.034–0.040) | 0.063 | 62.4% (61.0–63.9%) |
| Disguise 4 rare | 3 | 6.58 (6.58–6.60) | 0.774 (0.770–0.777) | 0.333 | 0.059 (0.058–0.060) | 0.167 | 20.0% (19.0–20.5%) |
| Disguise 4 rare | 4 | 6.69 (6.67–6.71) | 0.602 (0.601–0.604) | 0.250 | 0.052 (0.050–0.057) | 0.125 | 34.8% (34.4–35.0%) |
| Disguise 4 rare | 5 | 6.47 (6.46–6.48) | 0.537 (0.533–0.542) | 0.200 | 0.033 (0.030–0.036) | 0.100 | 40.2% (39.6–40.6%) |
| Disguise 4 rare | 6 | 6.23 (6.21–6.27) | 0.518 (0.507–0.526) | 0.167 | 0.026 (0.024–0.027) | 0.083 | 44.4% (44.0–44.9%) |
| Disguise 4 rare | 7 | 6.03 (6.02–6.03) | 0.447 (0.443–0.450) | 0.143 | 0.020 (0.019–0.021) | 0.071 | 48.3% (47.2–49.1%) |
| Disguise 4 rare | 8 | 5.93 (5.90–5.95) | 0.389 (0.380–0.394) | 0.125 | 0.019 (0.016–0.021) | 0.063 | 55.0% (53.9–56.4%) |
| Disguise 3 rare | 3 | 6.58 (6.57–6.61) | 0.779 (0.773–0.783) | 0.333 | 0.060 (0.059–0.062) | 0.167 | 20.1% (18.9–21.1%) |
| Disguise 3 rare | 4 | 6.68 (6.63–6.70) | 0.593 (0.577–0.603) | 0.250 | 0.061 (0.055–0.071) | 0.125 | 34.1% (33.0–35.0%) |
| Disguise 3 rare | 5 | 6.42 (6.39–6.43) | 0.530 (0.528–0.535) | 0.200 | 0.043 (0.037–0.046) | 0.100 | 40.6% (40.5–40.8%) |
| Disguise 3 rare | 6 | 6.21 (6.19–6.24) | 0.506 (0.496–0.519) | 0.167 | 0.030 (0.028–0.032) | 0.083 | 44.2% (42.7–45.9%) |
| Disguise 3 rare | 7 | 5.99 (5.98–6.00) | 0.423 (0.419–0.427) | 0.143 | 0.026 (0.023–0.029) | 0.071 | 47.0% (45.2–48.1%) |
| Disguise 3 rare | 8 | 5.86 (5.84–5.89) | 0.375 (0.364–0.384) | 0.125 | 0.025 (0.022–0.029) | 0.063 | 53.5% (52.5–54.1%) |
| Disguise 5 | 3 | 6.65 (6.64–6.66) | 0.779 (0.773–0.783) | 0.333 | 0.051 (0.047–0.057) | 0.167 | 17.6% (16.4–18.8%) |
| Disguise 5 | 4 | 6.82 (6.81–6.84) | 0.610 (0.597–0.622) | 0.250 | 0.061 (0.055–0.066) | 0.125 | 38.6% (38.0–39.6%) |
| Disguise 5 | 5 | 6.62 (6.60–6.64) | 0.494 (0.487–0.499) | 0.200 | 0.043 (0.041–0.044) | 0.100 | 45.6% (45.1–46.2%) |
| Disguise 5 | 6 | 6.28 (6.26–6.30) | 0.485 (0.480–0.487) | 0.167 | 0.035 (0.034–0.035) | 0.083 | 48.8% (48.5–49.1%) |
| Disguise 5 | 7 | 6.06 (6.05–6.07) | 0.440 (0.435–0.447) | 0.143 | 0.030 (0.027–0.032) | 0.071 | 53.4% (52.5–55.2%) |
| Disguise 5 | 8 | 5.92 (5.90–5.93) | 0.328 (0.324–0.331) | 0.125 | 0.035 (0.033–0.037) | 0.063 | 59.6% (59.1–60.2%) |
| Double 3 | 3 | 6.68 (6.66–6.70) | 0.782 (0.769–0.789) | 0.333 | 0.060 (0.053–0.064) | 0.167 | 18.1% (17.1–19.0%) |
| Double 3 | 4 | 6.98 (6.96–7.01) | 0.575 (0.560–0.590) | 0.250 | 0.072 (0.069–0.075) | 0.125 | 41.0% (40.8–41.4%) |
| Double 3 | 5 | 6.70 (6.68–6.74) | 0.489 (0.473–0.503) | 0.200 | 0.055 (0.051–0.056) | 0.100 | 48.9% (48.6–49.3%) |
| Double 3 | 6 | 6.42 (6.41–6.43) | 0.459 (0.452–0.472) | 0.167 | 0.047 (0.044–0.051) | 0.083 | 53.0% (52.2–53.8%) |
| Double 3 | 7 | 6.22 (6.19–6.27) | 0.353 (0.338–0.363) | 0.143 | 0.043 (0.039–0.050) | 0.071 | 58.0% (56.1–59.8%) |
| Double 3 | 8 | 5.99 (5.97–6.00) | 0.286 (0.279–0.291) | 0.125 | 0.045 (0.044–0.046) | 0.063 | 61.6% (60.7–62.5%) |
| Double 4 | 3 | 6.70 (6.68–6.71) | 0.786 (0.778–0.791) | 0.333 | 0.068 (0.063–0.075) | 0.167 | 20.9% (20.5–21.3%) |
| Double 4 | 4 | 7.07 (7.04–7.12) | 0.602 (0.582–0.628) | 0.250 | 0.074 (0.059–0.086) | 0.125 | 43.1% (42.9–43.5%) |
| Double 4 | 5 | 6.93 (6.92–6.94) | 0.468 (0.450–0.487) | 0.200 | 0.059 (0.054–0.064) | 0.100 | 51.0% (50.1–52.7%) |
| Double 4 | 6 | 6.64 (6.64–6.64) | 0.402 (0.388–0.420) | 0.167 | 0.054 (0.052–0.057) | 0.083 | 54.4% (52.4–56.3%) |
| Double 4 | 7 | 6.35 (6.33–6.37) | 0.338 (0.336–0.340) | 0.143 | 0.045 (0.045–0.046) | 0.071 | 59.6% (58.9–60.2%) |
| Double 4 | 8 | 6.14 (6.11–6.15) | 0.278 (0.278–0.279) | 0.125 | 0.047 (0.045–0.048) | 0.063 | 62.9% (62.4–63.8%) |
| Best pair: Disguise 4 rare + Double 4 | 3 | 6.66 (6.64–6.68) | 0.795 (0.785–0.810) | 0.333 | 0.075 (0.071–0.079) | 0.167 | 23.8% (22.1–24.8%) |
| Best pair: Disguise 4 rare + Double 4 | 4 | 6.83 (6.82–6.84) | 0.636 (0.614–0.652) | 0.250 | 0.071 (0.065–0.079) | 0.125 | 38.7% (38.1–39.3%) |
| Best pair: Disguise 4 rare + Double 4 | 5 | 6.71 (6.67–6.73) | 0.540 (0.527–0.552) | 0.200 | 0.049 (0.043–0.055) | 0.100 | 44.0% (43.8–44.5%) |
| Best pair: Disguise 4 rare + Double 4 | 6 | 6.48 (6.45–6.52) | 0.528 (0.521–0.533) | 0.167 | 0.035 (0.033–0.041) | 0.083 | 46.3% (45.3–46.8%) |
| Best pair: Disguise 4 rare + Double 4 | 7 | 6.27 (6.25–6.29) | 0.452 (0.442–0.460) | 0.143 | 0.029 (0.028–0.030) | 0.071 | 52.1% (50.9–52.6%) |
| Best pair: Disguise 4 rare + Double 4 | 8 | 6.16 (6.15–6.17) | 0.395 (0.389–0.406) | 0.125 | 0.031 (0.029–0.034) | 0.063 | 56.2% (55.4–57.3%) |
| Final set db5a45b | 3 | 6.57 (6.56–6.58) | 0.783 (0.771–0.797) | 0.333 | 0.072 (0.068–0.075) | 0.167 | 25.0% (24.1–25.7%) |
| Final set db5a45b | 4 | 6.72 (6.70–6.76) | 0.602 (0.585–0.616) | 0.250 | 0.079 (0.069–0.085) | 0.125 | 40.8% (39.4–42.4%) |
| Final set db5a45b | 5 | 6.47 (6.45–6.49) | 0.579 (0.568–0.587) | 0.200 | 0.050 (0.046–0.053) | 0.100 | 44.8% (42.7–47.9%) |
| Final set db5a45b | 6 | 6.35 (6.33–6.38) | 0.501 (0.485–0.510) | 0.167 | 0.041 (0.037–0.044) | 0.083 | 49.7% (49.1–50.4%) |
| Final set db5a45b | 7 | 6.10 (6.08–6.13) | 0.412 (0.396–0.428) | 0.143 | 0.028 (0.025–0.029) | 0.071 | 51.4% (51.0–51.6%) |
| Final set db5a45b | 8 | 6.03 (6.02–6.04) | 0.411 (0.411–0.411) | 0.125 | 0.028 (0.026–0.030) | 0.063 | 56.8% (56.0–57.3%) |

#### Per-N paired diffs vs base
| Variant | N | BG diff | LH diff | rounds diff |
|---|---:|---:|---:|---:|
| Disguise 4 rare | 3 | -0.002 (-0.012–0.005) | 0.0071 (0.0056–0.0098) | -0.069 (-0.084–-0.055) |
| Disguise 4 rare | 4 | 0.039 (0.030–0.046) | -0.0124 (-0.0164–-0.0061) | -0.169 (-0.200–-0.137) |
| Disguise 4 rare | 5 | 0.047 (0.040–0.056) | -0.0124 (-0.0150–-0.0077) | -0.118 (-0.139–-0.090) |
| Disguise 4 rare | 6 | 0.066 (0.061–0.073) | -0.0148 (-0.0167–-0.0137) | -0.083 (-0.088–-0.075) |
| Disguise 4 rare | 7 | 0.061 (0.037–0.075) | -0.0204 (-0.0227–-0.0193) | -0.020 (-0.042–-0.002) |
| Disguise 4 rare | 8 | 0.078 (0.073–0.080) | -0.0176 (-0.0238–-0.0141) | 0.042 (0.034–0.048) |
| Disguise 3 rare | 3 | 0.003 (-0.009–0.011) | 0.0080 (0.0069–0.0092) | -0.070 (-0.095–-0.053) |
| Disguise 3 rare | 4 | 0.030 (0.015–0.045) | -0.0039 (-0.0170–0.0039) | -0.186 (-0.216–-0.139) |
| Disguise 3 rare | 5 | 0.040 (0.035–0.049) | -0.0027 (-0.0077–0.0014) | -0.164 (-0.171–-0.151) |
| Disguise 3 rare | 6 | 0.054 (0.043–0.070) | -0.0102 (-0.0126–-0.0090) | -0.105 (-0.114–-0.099) |
| Disguise 3 rare | 7 | 0.037 (0.013–0.053) | -0.0141 (-0.0190–-0.0093) | -0.058 (-0.080–-0.042) |
| Disguise 3 rare | 8 | 0.064 (0.057–0.070) | -0.0110 (-0.0144–-0.0049) | -0.019 (-0.033–0.007) |
| Disguise 5 | 3 | 0.003 (0.001–0.006) | -0.0008 (-0.0034–0.0034) | -0.007 (-0.013–0.003) |
| Disguise 5 | 4 | 0.047 (0.035–0.053) | -0.0038 (-0.0117–0.0061) | -0.041 (-0.102–-0.003) |
| Disguise 5 | 5 | 0.003 (0.001–0.007) | -0.0027 (-0.0066–0.0002) | 0.036 (0.010–0.057) |
| Disguise 5 | 6 | 0.033 (0.019–0.040) | -0.0054 (-0.0066–-0.0048) | -0.040 (-0.040–-0.039) |
| Disguise 5 | 7 | 0.053 (0.029–0.068) | -0.0102 (-0.0148–-0.0065) | 0.010 (0.003–0.021) |
| Disguise 5 | 8 | 0.017 (0.010–0.023) | -0.0010 (-0.0065–0.0037) | 0.032 (0.030–0.036) |
| Double 3 | 3 | 0.006 (-0.005–0.015) | 0.0075 (0.0027–0.0102) | 0.031 (0.030–0.032) |
| Double 3 | 4 | 0.012 (-0.010–0.028) | 0.0069 (0.0021–0.0154) | 0.120 (0.100–0.133) |
| Double 3 | 5 | -0.002 (-0.013–0.010) | 0.0093 (0.0038–0.0125) | 0.117 (0.078–0.137) |
| Double 3 | 6 | 0.007 (0.003–0.010) | 0.0066 (0.0038–0.0103) | 0.106 (0.091–0.119) |
| Double 3 | 7 | -0.033 (-0.043–-0.015) | 0.0033 (-0.0024–0.0102) | 0.178 (0.150–0.212) |
| Double 3 | 8 | -0.025 (-0.034–-0.016) | 0.0087 (0.0048–0.0128) | 0.106 (0.092–0.119) |
| Double 4 | 3 | 0.010 (0.006–0.016) | 0.0163 (0.0094–0.0248) | 0.046 (0.018–0.081) |
| Double 4 | 4 | 0.038 (0.024–0.067) | 0.0094 (0.0035–0.0189) | 0.204 (0.196–0.210) |
| Double 4 | 5 | -0.023 (-0.036–-0.005) | 0.0141 (0.0104–0.0167) | 0.344 (0.320–0.374) |
| Double 4 | 6 | -0.050 (-0.058–-0.042) | 0.0133 (0.0119–0.0157) | 0.324 (0.294–0.341) |
| Double 4 | 7 | -0.048 (-0.070–-0.034) | 0.0052 (0.0030–0.0077) | 0.309 (0.295–0.319) |
| Double 4 | 8 | -0.033 (-0.036–-0.028) | 0.0103 (0.0067–0.0146) | 0.252 (0.244–0.258) |
| Best pair: Disguise 4 rare + Double 4 | 3 | 0.019 (0.003–0.036) | 0.0228 (0.0187–0.0254) | 0.005 (-0.022–0.042) |
| Best pair: Disguise 4 rare + Double 4 | 4 | 0.073 (0.056–0.082) | 0.0061 (-0.0019–0.0136) | -0.033 (-0.083–0.001) |
| Best pair: Disguise 4 rare + Double 4 | 5 | 0.050 (0.035–0.066) | 0.0035 (-0.0039–0.0109) | 0.124 (0.113–0.130) |
| Best pair: Disguise 4 rare + Double 4 | 6 | 0.076 (0.060–0.084) | -0.0052 (-0.0076–-0.0006) | 0.167 (0.143–0.183) |
| Best pair: Disguise 4 rare + Double 4 | 7 | 0.065 (0.054–0.079) | -0.0107 (-0.0139–-0.0088) | 0.220 (0.192–0.248) |
| Best pair: Disguise 4 rare + Double 4 | 8 | 0.083 (0.075–0.093) | -0.0057 (-0.0106–-0.0000) | 0.276 (0.269–0.284) |
| Final set db5a45b | 3 | 0.007 (-0.001–0.015) | 0.0196 (0.0139–0.0242) | -0.088 (-0.109–-0.054) |
| Final set db5a45b | 4 | 0.039 (0.014–0.054) | 0.0137 (0.0024–0.0291) | -0.142 (-0.152–-0.134) |
| Final set db5a45b | 5 | 0.088 (0.082–0.093) | 0.0045 (0.0023–0.0080) | -0.118 (-0.144–-0.095) |
| Final set db5a45b | 6 | 0.048 (0.039–0.057) | 0.0001 (-0.0029–0.0037) | 0.029 (-0.010–0.072) |
| Final set db5a45b | 7 | 0.026 (0.022–0.034) | -0.0124 (-0.0129–-0.0117) | 0.057 (0.035–0.090) |
| Final set db5a45b | 8 | 0.099 (0.097–0.104) | -0.0087 (-0.0096–-0.0077) | 0.146 (0.130–0.155) |

#### Max per-N seed spread
base (Disguise 4C, Double 2C): BG 0.0315 LH 0.0161 rounds 0.075 decided 3.5%
Disguise 4 rare: BG 0.0190 LH 0.0076 rounds 0.052 decided 2.5%
Disguise 3 rare: BG 0.0255 LH 0.0156 rounds 0.064 decided 3.2%
Disguise 5: BG 0.0245 LH 0.0112 rounds 0.042 decided 2.7%
Double 3: BG 0.0300 LH 0.0109 rounds 0.080 decided 3.6%
Double 4: BG 0.0465 LH 0.0262 rounds 0.084 decided 3.8%
Best pair: Disguise 4 rare + Double 4: BG 0.0385 LH 0.0137 rounds 0.079 decided 2.6%
Final set db5a45b: BG 0.0330 LH 0.0159 rounds 0.063 decided 5.1%

### MODE all

#### Headline (mean over seeds, seed range)
| Variant | rounds | BG | luck | LH | half luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | 6.45 (6.44–6.46) | 0.491 (0.490–0.492) | 0.203 | 0.048 (0.048–0.049) | 0.101 | 46.5% (46.0–47.0%) | 12.1% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Disguise 4 rare | 6.37 (6.36–6.38) | 0.534 (0.531–0.536) | 0.203 | 0.041 (0.039–0.043) | 0.101 | 41.1% (40.8–41.3%) | 12.6% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Disguise 3 rare | 6.33 (6.32–6.33) | 0.522 (0.519–0.523) | 0.203 | 0.044 (0.043–0.046) | 0.101 | 40.5% (39.8–41.3%) | 12.3% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Disguise 5 | 6.45 (6.44–6.45) | 0.519 (0.517–0.522) | 0.203 | 0.043 (0.042–0.044) | 0.101 | 42.4% (42.3–42.5%) | 12.2% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Double 3 | 6.54 (6.54–6.55) | 0.485 (0.483–0.487) | 0.203 | 0.054 (0.053–0.054) | 0.101 | 47.2% (47.0–47.5%) | 12.1% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Double 4 | 6.68 (6.66–6.69) | 0.489 (0.486–0.491) | 0.203 | 0.060 (0.059–0.061) | 0.101 | 48.2% (47.9–48.5%) | 12.0% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Best pair: Disguise 4 rare + Double 4 | 6.58 (6.57–6.58) | 0.544 (0.542–0.548) | 0.203 | 0.053 (0.050–0.055) | 0.101 | 44.1% (43.5–45.0%) | 12.3% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |
| Final set db5a45b | 6.40 (6.40–6.41) | 0.529 (0.527–0.531) | 0.203 | 0.055 (0.054–0.056) | 0.101 | 45.5% (44.8–45.9%) | 13.4% | 0.485 (0.481–0.490) | 0.031 (0.030–0.032) |

#### Paired differences vs base
| Variant - base | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| Disguise 4 rare | -0.082 (-0.086–-0.078) | 0.043 (0.040–0.046) | -0.0071 (-0.0088–-0.0058) | -0.054 (-0.058–-0.048) |
| Disguise 3 rare | -0.122 (-0.134–-0.113) | 0.031 (0.027–0.033) | -0.0041 (-0.0049–-0.0026) | -0.060 (-0.066–-0.052) |
| Disguise 5 | -0.004 (-0.014–0.010) | 0.028 (0.026–0.031) | -0.0054 (-0.0065–-0.0046) | -0.041 (-0.046–-0.037) |
| Double 3 | 0.092 (0.084–0.099) | -0.006 (-0.008–-0.004) | 0.0052 (0.0050–0.0054) | 0.007 (0.005–0.011) |
| Double 4 | 0.225 (0.209–0.245) | -0.002 (-0.004–-0.000) | 0.0117 (0.0104–0.0124) | 0.016 (0.015–0.019) |
| Best pair: Disguise 4 rare + Double 4 | 0.128 (0.121–0.135) | 0.053 (0.051–0.057) | 0.0048 (0.0020–0.0071) | -0.025 (-0.029–-0.020) |
| Final set db5a45b | -0.046 (-0.053–-0.042) | 0.038 (0.036–0.039) | 0.0064 (0.0054–0.0072) | -0.010 (-0.018–-0.002) |

#### Card win-rate gain (all ten)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | -0.025 (-0.029–-0.021) | -0.000 (-0.001–0.001) | -0.001 (-0.002–-0.000) | 0.021 (0.019–0.023) | -0.028 (-0.030–-0.026) | -0.022 (-0.025–-0.016) | 0.019 (0.016–0.025) | -0.044 (-0.047–-0.042) | 0.095 (0.094–0.096) | -0.021 (-0.023–-0.020) |
| Disguise 4 rare | -0.029 (-0.029–-0.028) | -0.020 (-0.023–-0.018) | -0.003 (-0.006–-0.000) | 0.022 (0.020–0.024) | -0.030 (-0.033–-0.027) | -0.027 (-0.031–-0.025) | 0.003 (-0.000–0.007) | -0.022 (-0.023–-0.021) | 0.058 (0.053–0.062) | -0.029 (-0.030–-0.027) |
| Disguise 3 rare | -0.031 (-0.031–-0.031) | -0.018 (-0.021–-0.017) | -0.005 (-0.008–-0.002) | 0.020 (0.020–0.021) | -0.032 (-0.033–-0.030) | -0.028 (-0.031–-0.027) | -0.002 (-0.006–0.001) | -0.025 (-0.026–-0.024) | 0.068 (0.065–0.071) | -0.030 (-0.031–-0.028) |
| Disguise 5 | -0.025 (-0.028–-0.021) | -0.012 (-0.013–-0.011) | -0.002 (-0.003–-0.001) | 0.021 (0.020–0.023) | -0.028 (-0.029–-0.026) | -0.023 (-0.025–-0.020) | 0.007 (0.006–0.008) | -0.023 (-0.026–-0.019) | 0.083 (0.083–0.084) | -0.013 (-0.017–-0.010) |
| Double 3 | -0.017 (-0.022–-0.013) | 0.003 (0.001–0.005) | -0.006 (-0.006–-0.005) | 0.033 (0.030–0.037) | -0.022 (-0.022–-0.021) | -0.015 (-0.015–-0.015) | 0.017 (0.013–0.021) | -0.056 (-0.060–-0.052) | 0.101 (0.100–0.104) | -0.019 (-0.021–-0.017) |
| Double 4 | -0.024 (-0.028–-0.022) | 0.004 (0.001–0.007) | -0.010 (-0.013–-0.005) | 0.033 (0.032–0.034) | -0.023 (-0.025–-0.021) | -0.018 (-0.021–-0.016) | 0.018 (0.017–0.021) | -0.051 (-0.053–-0.048) | 0.102 (0.100–0.104) | -0.020 (-0.022–-0.019) |
| Best pair: Disguise 4 rare + Double 4 | -0.027 (-0.029–-0.024) | -0.021 (-0.023–-0.020) | -0.007 (-0.008–-0.004) | 0.030 (0.028–0.032) | -0.028 (-0.028–-0.027) | -0.025 (-0.027–-0.022) | 0.002 (-0.001–0.004) | -0.035 (-0.036–-0.034) | 0.058 (0.054–0.061) | -0.032 (-0.032–-0.031) |
| Final set db5a45b | -0.028 (-0.030–-0.025) | -0.028 (-0.029–-0.027) | -0.016 (-0.019–-0.012) | 0.015 (0.013–0.017) | -0.027 (-0.029–-0.026) | -0.018 (-0.020–-0.015) | 0.002 (0.000–0.003) | -0.014 (-0.016–-0.012) | 0.037 (0.036–0.037) | -0.011 (-0.012–-0.011) |

#### Card gain differences vs base (paired by seed)
| Variant - base | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Disguise 4 rare | -0.004 (-0.007–0.000) | -0.020 (-0.022–-0.017) | -0.002 (-0.006–0.002) | 0.001 (-0.003–0.003) | -0.002 (-0.008–0.003) | -0.006 (-0.009–-0.002) | -0.016 (-0.026–-0.010) | 0.021 (0.019–0.026) | -0.037 (-0.042–-0.034) | -0.008 (-0.010–-0.006) |
| Disguise 3 rare | -0.006 (-0.010–-0.002) | -0.018 (-0.020–-0.016) | -0.004 (-0.008–0.000) | -0.001 (-0.004–0.002) | -0.004 (-0.008–-0.000) | -0.007 (-0.011–-0.003) | -0.021 (-0.025–-0.015) | 0.019 (0.016–0.023) | -0.027 (-0.028–-0.025) | -0.009 (-0.010–-0.007) |
| Disguise 5 | 0.000 (-0.000–0.001) | -0.012 (-0.013–-0.010) | -0.001 (-0.002–0.002) | 0.001 (-0.002–0.002) | 0.000 (-0.001–0.001) | -0.001 (-0.004–0.001) | -0.013 (-0.017–-0.010) | 0.021 (0.016–0.028) | -0.012 (-0.013–-0.010) | 0.008 (0.006–0.009) |
| Double 3 | 0.008 (0.003–0.011) | 0.004 (0.001–0.006) | -0.005 (-0.006–-0.003) | 0.012 (0.006–0.016) | 0.006 (0.003–0.008) | 0.007 (0.002–0.010) | -0.002 (-0.008–0.005) | -0.013 (-0.015–-0.010) | 0.007 (0.005–0.008) | 0.002 (0.000–0.003) |
| Double 4 | 0.001 (-0.007–0.007) | 0.005 (0.002–0.008) | -0.009 (-0.011–-0.005) | 0.012 (0.011–0.014) | 0.005 (0.004–0.006) | 0.003 (0.000–0.008) | -0.001 (-0.009–0.004) | -0.007 (-0.011–-0.001) | 0.007 (0.004–0.011) | 0.001 (-0.002–0.003) |
| Best pair: Disguise 4 rare + Double 4 | -0.002 (-0.008–0.005) | -0.021 (-0.022–-0.020) | -0.006 (-0.008–-0.004) | 0.009 (0.005–0.013) | 0.000 (-0.002–0.002) | -0.003 (-0.011–0.001) | -0.017 (-0.022–-0.012) | 0.008 (0.006–0.011) | -0.037 (-0.041–-0.035) | -0.011 (-0.013–-0.007) |
| Final set db5a45b | -0.003 (-0.004–-0.000) | -0.028 (-0.028–-0.027) | -0.015 (-0.019–-0.010) | -0.006 (-0.009–-0.004) | 0.001 (-0.000–0.001) | 0.004 (0.001–0.006) | -0.017 (-0.025–-0.014) | 0.029 (0.026–0.035) | -0.058 (-0.060–-0.057) | 0.010 (0.008–0.011) |

#### Disguise and Double: held/playable/played
| Variant | Card | held% | playable/held | played/playable | plays/game | uses/game | ratioUses | gain | used games |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | disguise | 59.2% (59.0–59.3%) | 54.8% (54.8–54.9%) | 28.6% (28.5–28.7%) | 3.23 (3.23–3.24) | 3.23 (3.23–3.24) | 1.40 (1.40–1.40) | 0.095 (0.094–0.096) | 26465 |
| base (Disguise 4C, Double 2C) | double | 37.4% (37.4–37.6%) | 100.0% (100.0–100.0%) | 35.2% (35.1–35.3%) | 4.60 (4.57–4.61) | 4.60 (4.57–4.61) | 1.99 (1.98–2.00) | 0.021 (0.019–0.023) | 32292 |
| Disguise 4 rare | disguise | 25.8% (25.6–26.0%) | 53.2% (53.2–53.3%) | 42.3% (42.2–42.4%) | 2.00 (1.98–2.02) | 2.00 (1.98–2.02) | 0.72 (0.71–0.73) | 0.058 (0.053–0.062) | 19967 |
| Disguise 4 rare | double | 43.0% (42.8–43.2%) | 100.0% (100.0–100.0%) | 38.0% (37.9–38.1%) | 5.64 (5.61–5.66) | 5.64 (5.61–5.66) | 2.03 (2.02–2.04) | 0.022 (0.020–0.024) | 36313 |
| Disguise 3 rare | disguise | 21.7% (21.5–21.8%) | 61.3% (61.1–61.5%) | 47.9% (47.7–48.1%) | 2.18 (2.16–2.19) | 2.18 (2.16–2.19) | 0.76 (0.76–0.77) | 0.068 (0.065–0.071) | 21369 |
| Disguise 3 rare | double | 42.7% (42.6–42.9%) | 100.0% (100.0–100.0%) | 40.6% (40.6–40.7%) | 5.95 (5.91–5.98) | 5.95 (5.91–5.98) | 2.09 (2.08–2.10) | 0.020 (0.020–0.021) | 39175 |
| Disguise 5 | disguise | 63.0% (62.9–63.0%) | 44.4% (44.2–44.5%) | 23.2% (23.1–23.3%) | 2.26 (2.25–2.27) | 2.26 (2.25–2.27) | 0.96 (0.95–0.96) | 0.083 (0.083–0.084) | 19678 |
| Disguise 5 | double | 36.9% (36.8–37.0%) | 100.0% (100.0–100.0%) | 37.3% (37.3–37.3%) | 4.80 (4.78–4.82) | 4.80 (4.78–4.82) | 2.04 (2.03–2.04) | 0.021 (0.020–0.023) | 33166 |
| Double 3 | disguise | 58.8% (58.7–58.8%) | 55.3% (55.3–55.3%) | 29.2% (29.2–29.2%) | 3.36 (3.36–3.36) | 3.36 (3.36–3.36) | 1.54 (1.53–1.54) | 0.101 (0.100–0.104) | 27061 |
| Double 3 | double | 48.7% (48.6–48.7%) | 86.6% (86.6–86.6%) | 25.8% (25.7–25.9%) | 3.85 (3.84–3.87) | 3.85 (3.84–3.87) | 1.76 (1.76–1.77) | 0.033 (0.030–0.037) | 28594 |
| Double 4 | disguise | 57.7% (57.6–57.8%) | 55.6% (55.5–55.7%) | 30.2% (30.1–30.3%) | 3.51 (3.51–3.52) | 3.51 (3.51–3.52) | 1.64 (1.64–1.65) | 0.102 (0.100–0.104) | 28046 |
| Double 4 | double | 58.7% (58.7–58.8%) | 75.5% (75.3–75.6%) | 19.9% (19.8–20.0%) | 3.20 (3.16–3.22) | 3.20 (3.16–3.22) | 1.49 (1.48–1.50) | 0.033 (0.032–0.034) | 24772 |
| Best pair: Disguise 4 rare + Double 4 | disguise | 24.4% (24.2–24.5%) | 53.3% (53.1–53.4%) | 47.1% (47.0–47.1%) | 2.18 (2.18–2.19) | 2.18 (2.18–2.19) | 0.84 (0.83–0.84) | 0.058 (0.054–0.061) | 21567 |
| Best pair: Disguise 4 rare + Double 4 | double | 61.8% (61.7–61.8%) | 74.1% (74.0–74.2%) | 27.2% (27.0–27.3%) | 4.45 (4.42–4.47) | 4.45 (4.42–4.47) | 1.70 (1.70–1.71) | 0.030 (0.028–0.032) | 30953 |
| Final set db5a45b | disguise | 23.1% (22.9–23.2%) | 60.8% (60.7–60.9%) | 56.8% (56.7–57.0%) | 2.77 (2.76–2.79) | 2.77 (2.76–2.79) | 0.91 (0.91–0.92) | 0.037 (0.036–0.037) | 26285 |
| Final set db5a45b | double | 59.6% (59.5–59.6%) | 86.4% (86.3–86.4%) | 36.8% (36.7–36.9%) | 6.59 (6.57–6.60) | 6.59 (6.57–6.60) | 2.17 (2.16–2.18) | 0.015 (0.013–0.017) | 38556 |

#### All-card plays/game (active; shield/mirror use triggers)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame | shield trig | mirror trig |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | 1.82 | 2.81 | 0.00 | 4.60 | 2.26 | 2.16 | 1.11 | 0.00 | 3.23 | 1.78 | 2.39 (2.38–2.40) | 0.95 (0.94–0.95) |
| Disguise 4 rare | 2.46 | 3.48 | 0.00 | 5.64 | 2.78 | 2.73 | 1.64 | 0.00 | 2.00 | 2.46 | 3.31 (3.30–3.33) | 1.29 (1.28–1.30) |
| Disguise 3 rare | 2.48 | 3.49 | 0.00 | 5.95 | 2.80 | 2.77 | 1.64 | 0.00 | 2.18 | 2.53 | 3.35 (3.35–3.36) | 1.30 (1.29–1.31) |
| Disguise 5 | 2.00 | 2.92 | 0.00 | 4.80 | 2.35 | 2.26 | 1.35 | 0.00 | 2.26 | 2.08 | 2.51 (2.51–2.52) | 1.01 (1.00–1.03) |
| Double 3 | 1.73 | 2.82 | 0.00 | 3.85 | 2.16 | 2.05 | 0.96 | 0.00 | 3.36 | 1.81 | 2.28 (2.28–2.28) | 0.85 (0.84–0.86) |
| Double 4 | 1.69 | 2.84 | 0.00 | 3.20 | 2.17 | 2.06 | 1.02 | 0.00 | 3.51 | 1.90 | 2.21 (2.21–2.22) | 0.80 (0.80–0.81) |
| Best pair: Disguise 4 rare + Double 4 | 2.26 | 3.52 | 0.00 | 4.45 | 2.70 | 2.63 | 1.51 | 0.00 | 2.18 | 2.59 | 3.11 (3.10–3.14) | 1.14 (1.13–1.15) |
| Final set db5a45b | 2.63 | 4.37 | 0.00 | 6.59 | 3.04 | 3.01 | 2.22 | 0.00 | 2.77 | 3.05 | 1.28 (1.27–1.29) | 1.42 (1.41–1.43) |

#### Per N outcomes
| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (Disguise 4C, Double 2C) | 3 | 6.86 (6.83–6.88) | 0.759 (0.755–0.762) | 0.333 | 0.075 (0.070–0.079) | 0.167 | 20.5% (19.8–20.9%) |
| base (Disguise 4C, Double 2C) | 4 | 6.87 (6.83–6.90) | 0.566 (0.561–0.571) | 0.250 | 0.061 (0.058–0.066) | 0.125 | 39.8% (38.4–40.5%) |
| base (Disguise 4C, Double 2C) | 5 | 6.59 (6.57–6.60) | 0.509 (0.503–0.518) | 0.200 | 0.038 (0.036–0.040) | 0.100 | 46.9% (46.0–48.2%) |
| base (Disguise 4C, Double 2C) | 6 | 6.37 (6.36–6.39) | 0.418 (0.406–0.428) | 0.167 | 0.040 (0.036–0.044) | 0.083 | 53.6% (52.6–54.3%) |
| base (Disguise 4C, Double 2C) | 7 | 6.10 (6.06–6.13) | 0.379 (0.367–0.385) | 0.143 | 0.037 (0.035–0.040) | 0.071 | 56.8% (56.2–57.5%) |
| base (Disguise 4C, Double 2C) | 8 | 5.92 (5.89–5.95) | 0.317 (0.310–0.325) | 0.125 | 0.038 (0.031–0.047) | 0.063 | 61.7% (61.0–63.0%) |
| Disguise 4 rare | 3 | 6.73 (6.71–6.77) | 0.750 (0.747–0.753) | 0.333 | 0.086 (0.080–0.091) | 0.167 | 24.0% (22.9–24.8%) |
| Disguise 4 rare | 4 | 6.72 (6.70–6.75) | 0.604 (0.600–0.609) | 0.250 | 0.061 (0.057–0.064) | 0.125 | 35.9% (35.3–36.6%) |
| Disguise 4 rare | 5 | 6.47 (6.46–6.48) | 0.545 (0.535–0.554) | 0.200 | 0.032 (0.028–0.036) | 0.100 | 40.3% (39.4–41.5%) |
| Disguise 4 rare | 6 | 6.29 (6.26–6.30) | 0.472 (0.468–0.477) | 0.167 | 0.026 (0.024–0.028) | 0.083 | 44.0% (43.4–44.4%) |
| Disguise 4 rare | 7 | 6.06 (6.03–6.10) | 0.428 (0.419–0.433) | 0.143 | 0.021 (0.018–0.023) | 0.071 | 48.5% (47.9–49.0%) |
| Disguise 4 rare | 8 | 5.94 (5.91–5.96) | 0.404 (0.402–0.407) | 0.125 | 0.021 (0.018–0.023) | 0.063 | 53.8% (53.3–54.3%) |
| Disguise 3 rare | 3 | 6.73 (6.71–6.76) | 0.751 (0.748–0.754) | 0.333 | 0.084 (0.080–0.090) | 0.167 | 23.8% (22.2–25.1%) |
| Disguise 3 rare | 4 | 6.68 (6.67–6.70) | 0.605 (0.603–0.609) | 0.250 | 0.062 (0.054–0.067) | 0.125 | 34.7% (33.4–36.5%) |
| Disguise 3 rare | 5 | 6.42 (6.42–6.43) | 0.534 (0.505–0.548) | 0.200 | 0.039 (0.035–0.045) | 0.100 | 39.9% (38.6–41.1%) |
| Disguise 3 rare | 6 | 6.24 (6.22–6.26) | 0.454 (0.452–0.456) | 0.167 | 0.031 (0.030–0.032) | 0.083 | 43.6% (42.7–44.1%) |
| Disguise 3 rare | 7 | 6.01 (5.99–6.04) | 0.401 (0.398–0.405) | 0.143 | 0.024 (0.023–0.026) | 0.071 | 48.2% (47.9–48.7%) |
| Disguise 3 rare | 8 | 5.88 (5.88–5.89) | 0.385 (0.382–0.389) | 0.125 | 0.025 (0.024–0.026) | 0.063 | 53.0% (52.8–53.3%) |
| Disguise 5 | 3 | 6.86 (6.85–6.88) | 0.760 (0.755–0.763) | 0.333 | 0.074 (0.072–0.077) | 0.167 | 20.0% (19.1–20.7%) |
| Disguise 5 | 4 | 6.82 (6.78–6.85) | 0.606 (0.592–0.617) | 0.250 | 0.052 (0.052–0.053) | 0.125 | 34.6% (33.8–35.3%) |
| Disguise 5 | 5 | 6.62 (6.59–6.65) | 0.507 (0.493–0.522) | 0.200 | 0.037 (0.034–0.040) | 0.100 | 42.3% (40.9–43.8%) |
| Disguise 5 | 6 | 6.35 (6.33–6.36) | 0.485 (0.480–0.492) | 0.167 | 0.036 (0.035–0.036) | 0.083 | 47.8% (46.5–48.6%) |
| Disguise 5 | 7 | 6.10 (6.08–6.12) | 0.412 (0.400–0.431) | 0.143 | 0.026 (0.022–0.031) | 0.071 | 52.4% (51.3–54.1%) |
| Disguise 5 | 8 | 5.93 (5.92–5.95) | 0.342 (0.335–0.351) | 0.125 | 0.033 (0.032–0.034) | 0.063 | 57.6% (56.0–59.6%) |
| Double 3 | 3 | 6.89 (6.87–6.90) | 0.749 (0.743–0.755) | 0.333 | 0.079 (0.077–0.080) | 0.167 | 22.7% (21.8–23.4%) |
| Double 3 | 4 | 6.96 (6.94–6.99) | 0.576 (0.571–0.579) | 0.250 | 0.065 (0.060–0.068) | 0.125 | 40.5% (39.6–41.4%) |
| Double 3 | 5 | 6.71 (6.67–6.74) | 0.503 (0.499–0.508) | 0.200 | 0.043 (0.040–0.047) | 0.100 | 47.7% (46.9–49.1%) |
| Double 3 | 6 | 6.49 (6.47–6.51) | 0.432 (0.426–0.436) | 0.167 | 0.046 (0.045–0.047) | 0.083 | 52.7% (52.2–53.0%) |
| Double 3 | 7 | 6.20 (6.19–6.21) | 0.356 (0.350–0.362) | 0.143 | 0.044 (0.040–0.046) | 0.071 | 57.3% (56.6–58.1%) |
| Double 3 | 8 | 6.01 (6.01–6.02) | 0.296 (0.281–0.309) | 0.125 | 0.044 (0.043–0.046) | 0.063 | 62.3% (61.9–62.6%) |
| Double 4 | 3 | 6.91 (6.88–6.93) | 0.761 (0.747–0.777) | 0.333 | 0.092 (0.089–0.094) | 0.167 | 24.4% (23.9–24.9%) |
| Double 4 | 4 | 7.09 (7.08–7.12) | 0.602 (0.599–0.608) | 0.250 | 0.075 (0.073–0.079) | 0.125 | 41.3% (40.8–42.0%) |
| Double 4 | 5 | 6.86 (6.86–6.87) | 0.511 (0.508–0.513) | 0.200 | 0.051 (0.049–0.052) | 0.100 | 49.2% (48.2–50.4%) |
| Double 4 | 6 | 6.67 (6.66–6.68) | 0.400 (0.382–0.413) | 0.167 | 0.053 (0.048–0.056) | 0.083 | 54.8% (54.4–55.0%) |
| Double 4 | 7 | 6.36 (6.35–6.39) | 0.359 (0.351–0.374) | 0.143 | 0.044 (0.039–0.047) | 0.071 | 57.8% (56.1–59.3%) |
| Double 4 | 8 | 6.16 (6.12–6.18) | 0.298 (0.291–0.306) | 0.125 | 0.045 (0.044–0.046) | 0.063 | 61.5% (60.2–63.4%) |
| Best pair: Disguise 4 rare + Double 4 | 3 | 6.86 (6.84–6.87) | 0.781 (0.776–0.789) | 0.333 | 0.099 (0.087–0.111) | 0.167 | 28.5% (27.1–30.4%) |
| Best pair: Disguise 4 rare + Double 4 | 4 | 6.90 (6.89–6.91) | 0.626 (0.625–0.627) | 0.250 | 0.077 (0.071–0.083) | 0.125 | 37.7% (36.4–39.5%) |
| Best pair: Disguise 4 rare + Double 4 | 5 | 6.70 (6.69–6.72) | 0.545 (0.532–0.567) | 0.200 | 0.044 (0.043–0.044) | 0.100 | 43.8% (42.7–45.5%) |
| Best pair: Disguise 4 rare + Double 4 | 6 | 6.53 (6.51–6.55) | 0.485 (0.479–0.492) | 0.167 | 0.039 (0.035–0.041) | 0.083 | 47.8% (46.7–48.4%) |
| Best pair: Disguise 4 rare + Double 4 | 7 | 6.31 (6.30–6.31) | 0.430 (0.417–0.444) | 0.143 | 0.031 (0.029–0.032) | 0.071 | 51.3% (50.8–51.9%) |
| Best pair: Disguise 4 rare + Double 4 | 8 | 6.17 (6.14–6.19) | 0.397 (0.387–0.407) | 0.125 | 0.030 (0.028–0.033) | 0.063 | 55.3% (54.5–55.9%) |
| Final set db5a45b | 3 | 6.73 (6.70–6.75) | 0.749 (0.739–0.760) | 0.333 | 0.102 (0.097–0.105) | 0.167 | 31.6% (31.1–32.1%) |
| Final set db5a45b | 4 | 6.69 (6.65–6.71) | 0.584 (0.575–0.597) | 0.250 | 0.080 (0.075–0.086) | 0.125 | 39.0% (38.8–39.4%) |
| Final set db5a45b | 5 | 6.44 (6.42–6.45) | 0.573 (0.559–0.588) | 0.200 | 0.045 (0.045–0.047) | 0.100 | 44.0% (43.0–45.5%) |
| Final set db5a45b | 6 | 6.36 (6.33–6.38) | 0.465 (0.462–0.468) | 0.167 | 0.042 (0.041–0.043) | 0.083 | 48.5% (47.6–50.2%) |
| Final set db5a45b | 7 | 6.15 (6.13–6.18) | 0.400 (0.395–0.403) | 0.143 | 0.030 (0.029–0.032) | 0.071 | 53.3% (52.1–54.5%) |
| Final set db5a45b | 8 | 6.06 (6.02–6.09) | 0.405 (0.398–0.409) | 0.125 | 0.029 (0.026–0.032) | 0.063 | 56.5% (55.5–58.1%) |

#### Per-N paired diffs vs base
| Variant | N | BG diff | LH diff | rounds diff |
|---|---:|---:|---:|---:|
| Disguise 4 rare | 3 | -0.009 (-0.011–-0.008) | 0.0111 (0.0096–0.0123) | -0.130 (-0.169–-0.109) |
| Disguise 4 rare | 4 | 0.039 (0.038–0.040) | -0.0007 (-0.0014–0.0002) | -0.151 (-0.175–-0.128) |
| Disguise 4 rare | 5 | 0.037 (0.017–0.051) | -0.0062 (-0.0119–-0.0007) | -0.115 (-0.123–-0.101) |
| Disguise 4 rare | 6 | 0.054 (0.040–0.071) | -0.0140 (-0.0195–-0.0104) | -0.085 (-0.106–-0.058) |
| Disguise 4 rare | 7 | 0.049 (0.036–0.064) | -0.0165 (-0.0190–-0.0137) | -0.034 (-0.047–-0.022) |
| Disguise 4 rare | 8 | 0.087 (0.077–0.093) | -0.0166 (-0.0233–-0.0096) | 0.020 (0.016–0.023) |
| Disguise 3 rare | 3 | -0.008 (-0.011–-0.005) | 0.0092 (0.0075–0.0106) | -0.136 (-0.165–-0.118) |
| Disguise 3 rare | 4 | 0.040 (0.038–0.042) | 0.0007 (-0.0035–0.0042) | -0.185 (-0.205–-0.150) |
| Disguise 3 rare | 5 | 0.026 (-0.013–0.045) | 0.0007 (-0.0054–0.0089) | -0.162 (-0.180–-0.140) |
| Disguise 3 rare | 6 | 0.036 (0.025–0.049) | -0.0091 (-0.0132–-0.0049) | -0.131 (-0.136–-0.121) |
| Disguise 3 rare | 7 | 0.023 (0.013–0.037) | -0.0135 (-0.0148–-0.0112) | -0.082 (-0.093–-0.064) |
| Disguise 3 rare | 8 | 0.068 (0.060–0.072) | -0.0123 (-0.0209–-0.0067) | -0.035 (-0.062–-0.006) |
| Disguise 5 | 3 | 0.001 (0.000–0.002) | -0.0008 (-0.0036–0.0028) | -0.000 (-0.016–0.018) |
| Disguise 5 | 4 | 0.041 (0.030–0.052) | -0.0091 (-0.0142–-0.0057) | -0.049 (-0.054–-0.045) |
| Disguise 5 | 5 | -0.001 (-0.011–0.004) | -0.0019 (-0.0064–0.0004) | 0.031 (-0.003–0.052) |
| Disguise 5 | 6 | 0.067 (0.061–0.076) | -0.0044 (-0.0072–-0.0016) | -0.025 (-0.063–-0.006) |
| Disguise 5 | 7 | 0.033 (0.020–0.048) | -0.0110 (-0.0142–-0.0061) | 0.005 (-0.013–0.021) |
| Disguise 5 | 8 | 0.025 (0.018–0.031) | -0.0052 (-0.0149–0.0011) | 0.013 (-0.019–0.064) |
| Double 3 | 3 | -0.009 (-0.012–-0.007) | 0.0042 (0.0012–0.0095) | 0.023 (-0.006–0.071) |
| Double 3 | 4 | 0.010 (0.008–0.013) | 0.0039 (0.0016–0.0077) | 0.097 (0.081–0.119) |
| Double 3 | 5 | -0.006 (-0.010–-0.002) | 0.0047 (-0.0004–0.0109) | 0.119 (0.104–0.144) |
| Double 3 | 6 | 0.014 (0.008–0.020) | 0.0056 (0.0036–0.0085) | 0.113 (0.107–0.116) |
| Double 3 | 7 | -0.023 (-0.031–-0.017) | 0.0063 (-0.0002–0.0117) | 0.106 (0.069–0.135) |
| Double 3 | 8 | -0.021 (-0.029–-0.016) | 0.0065 (-0.0033–0.0152) | 0.095 (0.066–0.122) |
| Double 4 | 3 | 0.002 (-0.015–0.018) | 0.0169 (0.0096–0.0221) | 0.044 (0.001–0.081) |
| Double 4 | 4 | 0.037 (0.029–0.043) | 0.0140 (0.0076–0.0183) | 0.227 (0.176–0.252) |
| Double 4 | 5 | 0.002 (-0.008–0.009) | 0.0123 (0.0120–0.0126) | 0.278 (0.262–0.301) |
| Double 4 | 6 | -0.018 (-0.046–0.007) | 0.0125 (0.0103–0.0155) | 0.296 (0.272–0.316) |
| Double 4 | 7 | -0.019 (-0.033–-0.009) | 0.0068 (0.0048–0.0094) | 0.269 (0.253–0.296) |
| Double 4 | 8 | -0.019 (-0.027–-0.004) | 0.0076 (-0.0022–0.0154) | 0.238 (0.176–0.283) |
| Best pair: Disguise 4 rare + Double 4 | 3 | 0.023 (0.017–0.027) | 0.0241 (0.0163–0.0356) | -0.008 (-0.040–0.023) |
| Best pair: Disguise 4 rare + Double 4 | 4 | 0.060 (0.055–0.063) | 0.0154 (0.0129–0.0176) | 0.035 (0.009–0.068) |
| Best pair: Disguise 4 rare + Double 4 | 5 | 0.037 (0.018–0.063) | 0.0053 (0.0043–0.0068) | 0.115 (0.094–0.130) |
| Best pair: Disguise 4 rare + Double 4 | 6 | 0.068 (0.057–0.073) | -0.0011 (-0.0049–0.0040) | 0.161 (0.147–0.186) |
| Best pair: Disguise 4 rare + Double 4 | 7 | 0.052 (0.033–0.062) | -0.0066 (-0.0112–-0.0031) | 0.212 (0.175–0.255) |
| Best pair: Disguise 4 rare + Double 4 | 8 | 0.080 (0.077–0.082) | -0.0081 (-0.0136–-0.0033) | 0.251 (0.245–0.256) |
| Final set db5a45b | 3 | -0.010 (-0.016–-0.002) | 0.0275 (0.0260–0.0299) | -0.132 (-0.186–-0.084) |
| Final set db5a45b | 4 | 0.018 (0.009–0.032) | 0.0185 (0.0148–0.0207) | -0.175 (-0.220–-0.117) |
| Final set db5a45b | 5 | 0.064 (0.055–0.070) | 0.0068 (0.0056–0.0083) | -0.151 (-0.162–-0.140) |
| Final set db5a45b | 6 | 0.047 (0.038–0.056) | 0.0015 (-0.0029–0.0061) | -0.014 (-0.032–0.001) |
| Final set db5a45b | 7 | 0.021 (0.017–0.027) | -0.0069 (-0.0102–-0.0023) | 0.053 (0.000–0.121) |
| Final set db5a45b | 8 | 0.088 (0.084–0.091) | -0.0091 (-0.0152–-0.0052) | 0.141 (0.131–0.149) |

#### Max per-N seed spread
base (Disguise 4C, Double 2C): BG 0.0220 LH 0.0157 rounds 0.077 decided 2.2%
Disguise 4 rare: BG 0.0185 LH 0.0107 rounds 0.068 decided 2.1%
Disguise 3 rare: BG 0.0430 LH 0.0127 rounds 0.054 decided 3.1%
Disguise 5: BG 0.0315 LH 0.0090 rounds 0.074 decided 3.6%
Double 3: BG 0.0275 LH 0.0080 rounds 0.069 decided 2.3%
Double 4: BG 0.0310 LH 0.0078 rounds 0.051 decided 3.2%
Best pair: Disguise 4 rare + Double 4: BG 0.0345 LH 0.0242 rounds 0.050 decided 3.3%
Final set db5a45b: BG 0.0285 LH 0.0111 rounds 0.073 decided 2.6%
---

## Fairer check: same games with and without one card

A card's gain above compares players who used it in cards-on games to the **same player in
cards-off games**. That conflates several things: cards-off has target 5 (games of ~3)
instead of target 10 (~6.5), different energy reach, none of the other cards, and the
players who choose/are able to play a card are selected by energy, draw luck, the
last-place draw 2 rule and score position (the sensible strategy only plays some cards in
some spots, e.g. Double when the estimated spot chance is above 1/2).

To measure the distortion, the same seeds/game indices were run with all cards versus the
deck with that one card removed (`--exclude-cards=<card>`, removed from the draw pool and
not playable). For every player-game where the player used the card in the full run, the
paired check compares that player's win in the full run with their win in the same seeded
game index when the card is removed. This still conditions on the full-run choice to play
the card and the trajectories diverge once the deck differs, so it is a paired comparison,
not a perfect counterfactual; it does remove the cards-off differences and the loss of the
other nine cards. The raw metrics and fair deltas agree in direction and almost all
pairing ranges are far larger than the seed spread.

Main numbers, base configuration:

- **Auto / Disguise**: old delta `+0.1106` → fair delta **`+0.1389`** (range
  `0.1370–0.1405`), understated by `0.028`. Users win `0.3295` with Disguise, `0.2190` in
  cards-off and `0.1906` in the same games with Disguise removed. Non-users lose `0.0861`
  in the paired games; overall player win rate moves only `+0.0017`.
- **All / Disguise**: `+0.0948` → **`+0.1230`** (`0.1221–0.1240`), understated by
  `0.028`. Users `0.3102` vs `0.2154` cards-off vs `0.1872` removed; non-users `-0.0783`;
  overall `+0.0024`.
- **Auto / Double**: `+0.0140` → **`+0.0636`** (`0.0620–0.0657`), understated by `0.050`.
  Users `0.3301` vs `0.3161` cards-off vs `0.2665` removed; non-users `-0.0573`; overall
  `-0.0021`.
- **All / Double**: `+0.0208` → **`+0.0619`** (`0.0597–0.0640`), understated by `0.041`.
  Users `0.3230` vs `0.3022` cards-off vs `0.2611` removed; non-users `-0.0627`; overall
  `-0.0018`.

So the raw metric **understates** both cards' user gain by `0.028–0.050` in this model.
Both cards mainly redistribute wins from non-users to users: the user gain and non-user
loss nearly cancel in the overall average win rate (`+0.002` for Disguise, `-0.002` for
Double). This does not overturn the variants: Disguise still has by far the largest
per-use effect, and Double has a real substantial user effect even though its raw gain is
small. Removing Disguise makes the best guesser dominate (`BG 0.497 → 0.596` auto,
`0.491 → 0.574` all), shortens games (`6.39 → 6.15`, `6.45 → 6.20`) and hurts last-at-half
(`0.047 → 0.028`, `0.048 → 0.036`); removing Double lengthens games
(`6.39 → 7.15`, `6.45 → 7.28`), lowers BG (`0.497 → 0.415`, `0.491 → 0.416`) and helps
last-at-half (`0.047 → 0.066`, `0.048 → 0.063`). That is why Disguise cost/rarity changes
that reduce its presence hurt LH, while Double's cost increase lengthens games and
improves LH.

### Fair comparison tables

#### Mode auto
| Card | used player-games | wUsed full | wUsed removed | cards-off | old delta | fair delta | non-user delta | overall delta |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| disguise | 25753 | 0.3295 (0.3280–0.3307) | 0.1906 (0.1893–0.1916) | 0.2190 (0.2180–0.2198) | 0.1106 (0.1100–0.1109) | **0.1389 (0.1370–0.1405)** | -0.0861 (-0.0868–-0.0852) | 0.0017 (0.0011–0.0025) |
| double | 30149 | 0.3301 (0.3297–0.3304) | 0.2665 (0.2644–0.2678) | 0.3161 (0.3144–0.3177) | 0.0140 (0.0127–0.0154) | **0.0636 (0.0620–0.0657)** | -0.0573 (-0.0583–-0.0566) | -0.0021 (-0.0034–-0.0007) |

| Card | N | used | old delta | fair delta | non-user delta | overall delta |
|---|---:|---:|---:|---:|---:|---:|
| disguise | 3 | 0 | — | — | 0.0022 (0.0018–0.0028) | 0.0022 (0.0018–0.0028) |
| disguise | 4 | 4877 | 0.0443 (0.0377–0.0482) | 0.0719 (0.0652–0.0757) | -0.0925 (-0.0964–-0.0877) | 0.0078 (0.0046–0.0109) |
| disguise | 5 | 5220 | 0.0682 (0.0670–0.0699) | 0.1092 (0.1057–0.1143) | -0.1115 (-0.1182–-0.1065) | 0.0037 (0.0020–0.0048) |
| disguise | 6 | 5262 | 0.1155 (0.1136–0.1165) | 0.1391 (0.1327–0.1475) | -0.1049 (-0.1145–-0.0980) | 0.0021 (0.0007–0.0034) |
| disguise | 7 | 5205 | 0.1482 (0.1421–0.1580) | 0.1763 (0.1693–0.1858) | -0.1029 (-0.1081–-0.0967) | 0.0009 (0.0000–0.0019) |
| disguise | 8 | 5189 | 0.1727 (0.1644–0.1781) | 0.1939 (0.1881–0.2005) | -0.0965 (-0.0977–-0.0950) | -0.0023 (-0.0046–-0.0012) |
| double | 3 | 3357 | 0.0165 (0.0146–0.0192) | 0.0279 (0.0232–0.0326) | -0.0445 (-0.0472–-0.0393) | -0.0040 (-0.0053–-0.0023) |
| double | 4 | 4518 | 0.0384 (0.0367–0.0402) | 0.0621 (0.0522–0.0674) | -0.1079 (-0.1173–-0.0987) | -0.0119 (-0.0211–-0.0054) |
| double | 5 | 4465 | 0.0287 (0.0203–0.0384) | 0.0894 (0.0868–0.0934) | -0.0824 (-0.0833–-0.0820) | -0.0057 (-0.0073–-0.0035) |
| double | 6 | 5589 | 0.0158 (0.0128–0.0215) | 0.0648 (0.0618–0.0679) | -0.0596 (-0.0611–-0.0573) | -0.0017 (-0.0023–-0.0008) |
| double | 7 | 5562 | 0.0150 (0.0143–0.0159) | 0.0676 (0.0632–0.0710) | -0.0439 (-0.0476–-0.0418) | 0.0004 (-0.0009–0.0019) |
| double | 8 | 6659 | -0.0160 (-0.0209–-0.0122) | 0.0612 (0.0563–0.0684) | -0.0378 (-0.0410–-0.0341) | 0.0034 (0.0018–0.0044) |

| Card | rounds full / removed | BG full / removed | LH full / removed | decided full / removed | tie full / removed |
|---|---|---|---|---|---|
| disguise | 6.39 / 6.15 | 0.4967 / 0.5960 | 0.0465 / 0.0284 | 47.0% / 31.6% | 11.2% / 10.6% |
| double | 6.39 / 7.15 | 0.4967 / 0.4152 | 0.0465 / 0.0662 | 47.0% / 46.8% | 11.2% / 11.7% |

#### Mode all
| Card | used player-games | wUsed full | wUsed removed | cards-off | old delta | fair delta | non-user delta | overall delta |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| disguise | 26465 | 0.3102 (0.3083–0.3129) | 0.1872 (0.1843–0.1909) | 0.2154 (0.2138–0.2167) | 0.0948 (0.0936–0.0963) | **0.1230 (0.1221–0.1240)** | -0.0783 (-0.0793–-0.0776) | 0.0024 (0.0014–0.0031) |
| double | 32292 | 0.3230 (0.3213–0.3255) | 0.2611 (0.2602–0.2616) | 0.3022 (0.3008–0.3036) | 0.0208 (0.0185–0.0233) | **0.0619 (0.0597–0.0640)** | -0.0627 (-0.0640–-0.0610) | -0.0018 (-0.0019–-0.0016) |

| Card | N | used | old delta | fair delta | non-user delta | overall delta |
|---|---:|---:|---:|---:|---:|---:|
| disguise | 3 | 0 | — | — | -0.0041 (-0.0070–-0.0018) | -0.0041 (-0.0070–-0.0018) |
| disguise | 4 | 4855 | 0.0316 (0.0277–0.0352) | 0.0618 (0.0579–0.0643) | -0.0749 (-0.0754–-0.0744) | 0.0081 (0.0050–0.0100) |
| disguise | 5 | 5326 | 0.0535 (0.0489–0.0570) | 0.0916 (0.0880–0.0966) | -0.0924 (-0.0933–-0.0919) | 0.0056 (0.0032–0.0087) |
| disguise | 6 | 5483 | 0.0928 (0.0890–0.0949) | 0.1241 (0.1180–0.1302) | -0.0976 (-0.1033–-0.0935) | 0.0037 (0.0033–0.0039) |
| disguise | 7 | 5459 | 0.1301 (0.1292–0.1320) | 0.1503 (0.1461–0.1536) | -0.0947 (-0.0967–-0.0911) | 0.0008 (-0.0024–0.0039) |
| disguise | 8 | 5342 | 0.1595 (0.1575–0.1616) | 0.1811 (0.1769–0.1851) | -0.0898 (-0.0909–-0.0884) | 0.0006 (-0.0011–0.0027) |
| double | 3 | 4520 | 0.0103 (0.0038–0.0161) | 0.0230 (0.0141–0.0317) | -0.1009 (-0.1134–-0.0910) | -0.0077 (-0.0133–-0.0045) |
| double | 4 | 4777 | 0.0398 (0.0368–0.0424) | 0.0573 (0.0557–0.0583) | -0.1131 (-0.1186–-0.1085) | -0.0114 (-0.0131–-0.0101) |
| double | 5 | 4665 | 0.0426 (0.0381–0.0486) | 0.0818 (0.0711–0.0881) | -0.0823 (-0.0850–-0.0795) | -0.0058 (-0.0117–-0.0021) |
| double | 6 | 5836 | 0.0179 (0.0153–0.0202) | 0.0686 (0.0656–0.0707) | -0.0654 (-0.0673–-0.0617) | -0.0002 (-0.0010–0.0005) |
| double | 7 | 5671 | 0.0335 (0.0285–0.0386) | 0.0721 (0.0677–0.0775) | -0.0469 (-0.0474–-0.0461) | 0.0013 (-0.0006–0.0034) |
| double | 8 | 6823 | -0.0084 (-0.0126–-0.0052) | 0.0629 (0.0580–0.0717) | -0.0400 (-0.0422–-0.0358) | 0.0039 (0.0007–0.0064) |

| Card | rounds full / removed | BG full / removed | LH full / removed | decided full / removed | tie full / removed |
|---|---|---|---|---|---|
| disguise | 6.45 / 6.20 | 0.4911 / 0.5741 | 0.0483 / 0.0356 | 46.5% / 33.5% | 12.1% / 11.3% |
| double | 6.45 / 7.28 | 0.4911 / 0.4163 | 0.0483 / 0.0627 | 46.5% / 45.1% | 12.1% / 12.5% |

## Simulator changes and tests

- Merged `origin/feat/cards-sim` (`2393ca1`, with `db5a45b` decided-rule defaults and the
  new `all` mode) into `feat/cards-sim-costs` at `4ad30d8`. All upstream changes —
  decided-rule defaults, `all` mode, last-place/comeback switches, skill-range options,
  passive triggers counted as card uses in `winDelta`/`usesPerGame`, `ratioToAvgUses` — are
  kept.
- `--override-file=<path>` already worked with `--setup` and the rule flags (and the new
  default preset); all card variants use it. No new switch was needed for the variants.
- `--exclude-cards=<comma list>` (rule option `excludeCards`, default `[]`) removes cards
  from `makeDrawPool` and makes them illegal in `legalPlays`; used for the fair check.
  Tested in `rules.test.mjs` ("excluded cards are not drawn and cannot be played").
- `--record-games=true` adds per-game `gameRecords` (`{ used, win }` bitmasks per player)
  to each combo summary; this is what `fair-compare.mjs` pairs. Tested in
  `cards-sim.test.mjs`.
- `tools/cards-sim/fair-compare.mjs` handles both `auto` and `all` modes (keyed by
  `mode|N|condition`) and reports the pooled, per-N and outcome comparisons.
- `COSTS.md`, the override files, `fair-compare.mjs`, `cards-sim.test.mjs` and the small
  `--exclude-cards`/`--record-games` hooks are the only additions on this branch beyond
  the merge. `config/cards.php`, `DEFAULT_CARDS`, `GIVEN_CARDS` and the other worker
  directories were not touched.

`node --test tools/cards-sim/` passes **23 tests**. Default baseline outputs before and
after the reporting additions are identical in all simulation metrics (old decided-mix
baseline check above; old three-seed numbers match exactly).
