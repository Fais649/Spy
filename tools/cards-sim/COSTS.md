# Spy cards — higher costs for Disguise and Double or nothing

Follow-up to `RESULTS.md` §6 on the **decided rules** with the **given costs**
(`--setup=given`: peek 1, second 1, shield 1, double 2, gag 2, pickpocket 2, swap 3,
mirror 3, disguise 4, frame 4; rare = gag, pickpocket, swap, mirror, frame).

Mode `auto`, sensible strategy, 3–8 players, cards on has target 10 and energy starts at
2 (`2, 3, 4, 5, 5`), passive Shield/Mirror, Disguise from 4 players on, one Disguise per
round per table, and cards off in `one`. All runs below: **2000 games per combination,
seeds 12345 / 23456 / 34567, `--workers=3`**. Tables show the mean over the three seeds
with the seed min–max in parentheses, plus `luck` (`1/N`) and `half luck` (`1/(2N)`)
averaged over N=3..8 (`0.203` and `0.101`).

Chosen cost/rarity changes, if any, are measured against the baseline:
**Disguise 4 (common), Double or nothing 2 (common)**.

## Recommendation

**Change nothing: keep Disguise at 4 and Double or nothing at 2, with the given rarities.**

- **Double at 2 is not one of the strongest cards** under the baseline metric: its win-rate
  gain is `+0.018` (seed range `0.015–0.019`), in the middle of the pack behind Disguise
  `+0.107` and level with Swap `+0.017` and Second guess `+0.014`. Raising its cost to 3
  did not lower it — its gain rose to `+0.030` (`0.027–0.034`), and it did not shorten
  games (rounds `6.49 → 6.57`). There is no basis for raising Double.
- **Disguise is still far ahead at cost 5** (`+0.102`, `0.099–0.105`) and even as a rare
  card it stays the highest gain (`+0.063` at cost 4, `+0.053` at cost 5) while the gap to
  the next card (`+0.021`) is still larger than the seed spread.
- **Every change that reduces Disguise also makes last-at-half worse** (or leaves it
  unchanged while not fixing the standout): Disguise 5 `-0.0033` LH, rare-4 `-0.0099`,
  rare-5 `-0.0138`. The two changes that improve LH (Double 3 `+0.0062`, both `+0.0021`)
  leave Disguise at `+0.111` / `+0.107` and increase Double's gain.
- No variant meets all four "good" criteria. This matches `RESULTS.md` §6: Disguise's
  lead is a per-play effect and the lower last-at-half win rate is driven by the skill
  roster, not by these costs. "Change nothing" is therefore the smallest valid answer.

| Variant | Cards changed | Disguise gain | Double gain | Rounds | BG | LH | Every card played | BG ≫ luck | LH not worse | Verdict |
|---|---|---:|---:|---:|---:|---:|---|---|---|---|
| baseline | none (Disguise 4 C, Double 2 C) | +0.107 | +0.018 | 6.49 | 0.495 | 0.050 | yes | yes | (baseline) | Disguise stands out |
| Disguise 5 | Disguise cost 5 | +0.102 | +0.020 | 6.47 | 0.518 | 0.047 | yes | yes | **no** (`-0.0033`) | no gain, LH worse |
| Double 3 | Double cost 3 | +0.111 | +0.030 | 6.57 | 0.489 | 0.056 | yes | yes | yes (`+0.0062`) | Disguise still ahead, Double worse |
| Both | Disguise 5 + Double 3 | +0.107 | +0.026 | 6.55 | 0.519 | 0.052 | yes | yes | yes (`+0.0021`) | Disguise still ahead, Double worse |
| Disguise rare 4 | Disguise cost 4, rare | +0.063 | +0.021 | 6.41 | 0.542 | 0.040 | yes | yes | **no** (`-0.0099`) | Disguise still highest, LH worse |
| Disguise rare 5 | Disguise cost 5, rare | +0.053 | +0.021 | 6.37 | 0.556 | 0.036 | yes | yes | **no** (`-0.0138`) | Disguise still highest, LH worse |

Common rarity = draw weight 3, rare = draw weight 1. Disguise gain is the active-use
`winDelta`; Shield/Mirror are passive under the decided rules and their gains are
trigger-inclusive (see "Per-card win-rate gain" below).

## Baseline reproduction

Command (the last command of `RESULTS.md` §7, restricted to `auto` sensible + cards off):

```sh
node tools/cards-sim/cards-sim.mjs --games=2000 --setup=given --energy-start=2 \
  --target-cards=10 --passive-defense=true --disguise-min=4 --disguise-once=true \
  --cards-in-one=false --modes=auto --conditions=none,sensible --workers=3 --seed=12345
```

Seed 12345 reproduces `RESULTS.md` §6 exactly:

- Decided-mix row: rounds `6.49 / 6.50`, energy ≥4/≥5 `100% / 100%`, BG `0.499`,
  LH `0.051`, decided last card `47%`, active-use delta range `−0.027..0.104` (Disguise;
  Double `+0.015`), max active ratio `2.37` (Peek `2.09` trigger-inclusive). The new
  trigger-inclusive Shield/Mirror gains for seed 12345 are `−0.008` / `−0.038` (their
  trigger counts and all other fields match §6).
- Per-N: rounds `6.82, 7.00, 6.67, 6.38, 6.13, 5.95`; BG `0.761, 0.552, 0.512,
  0.454, 0.387, 0.329`; LH `0.066, 0.066, 0.050, 0.042, 0.041, 0.040`; decided
  `17%, 41%, 50%, 54%, 56%, 62%`.
- Card detail: Disguise held `54.0%`, playable/held `65%`, played/playable `27%`,
  `3.37` plays/game, ratio `1.55`; Frame `21.9% / 75% / 24% / 1.41 / 0.65`;
  Shield/Mirror triggers `2.12` and `0.80` per game (`2.92` sum).

The baseline table it does match is the "decided mix" row in §6, not the older balanced
costs in §1–5. The three-seed means used below differ from the single-seed numbers by
less than the seed spread.

## Commands to repeat

`--override-file` works together with `--setup=given` and the rule flags: the setup is
applied first, then the override file merges per-card values, then CLI rule flags override
file rules. No new switch was needed for the cost/rarity variants. The override files in
`tools/cards-sim/overrides/` are:

| File | Contents |
|---|---|
| `disguise-cost-5.json` | `{ "cards": { "disguise": { "cost": 5 } } }` |
| `double-cost-3.json` | `{ "cards": { "double": { "cost": 3 } } }` |
| `disguise-cost-5-double-cost-3.json` | both of the above |
| `disguise-rare-cost-4.json` | `{ "cards": { "disguise": { "cost": 4, "rare": true } } }` |
| `disguise-rare-cost-5.json` | `{ "cards": { "disguise": { "cost": 5, "rare": true } } }` |

```sh
COMMON="--games=2000 --setup=given --energy-start=2 --target-cards=10 \
  --passive-defense=true --disguise-min=4 --disguise-once=true --cards-in-one=false \
  --modes=auto --conditions=none,sensible --workers=3"

for seed in 12345 23456 34567; do
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed > /tmp/baseline-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-cost-5.json > /tmp/disguise5-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/double-cost-3.json > /tmp/double3-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-cost-5-double-cost-3.json > /tmp/both-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-rare-cost-4.json > /tmp/disguise-rare-4-$seed.json
  node tools/cards-sim/cards-sim.mjs $COMMON --seed=$seed \
    --override-file=tools/cards-sim/overrides/disguise-rare-cost-5.json > /tmp/disguise-rare-5-$seed.json
done
```

Per-card `winDelta` is `cards["auto|sensible"].cards[].winDelta`. For passive
Shield/Mirror, whose active `winDelta` is null, the table uses
`triggerInclusiveWinDelta` (see "Simulator changes"). Headline/per-N metrics are in
`combos` (`condition = sensible` and `none`).

Fair comparison (`--exclude-cards` and `--record-games` are new, see below):

```sh
FAIR="--games=2000 --setup=given --energy-start=2 --target-cards=10 \
  --passive-defense=true --disguise-min=4 --disguise-once=true --cards-in-one=false \
  --modes=auto --conditions=none,sensible --workers=3 --record-games=true"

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

Tests:

```sh
node --test tools/cards-sim/
```

All 20 tests pass. A baseline seed-12345 run before and after the simulator changes is
identical apart from the newly added fields (`meta.rules.excludeCards`, and
`triggerInclusive*` card fields).

## Headline results (sensible, average over N=3..8)

`BG` = best-guesser win rate, `LH` = last-at-half win rate. `BG off` / `LH off` are the
cards-off values (same for every variant since cards-off is unaffected by card costs).
`decided` = share of games where removing cards in the last round changes the winner set.

| Variant | rounds | BG | luck | LH | half luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 6.49 (6.47–6.49) | 0.495 (0.493–0.499) | 0.203 | 0.050 (0.049–0.051) | 0.101 | 46.4% (45.9–46.7%) | 12.0% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| disguise5 | 6.47 (6.47–6.48) | 0.518 (0.516–0.520) | 0.203 | 0.047 (0.045–0.048) | 0.101 | 43.4% (43.0–43.6%) | 12.3% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| double3 | 6.57 (6.56–6.59) | 0.489 (0.485–0.491) | 0.203 | 0.056 (0.055–0.057) | 0.101 | 46.9% (46.9–47.0%) | 11.5% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| both | 6.55 (6.55–6.55) | 0.519 (0.512–0.524) | 0.203 | 0.052 (0.051–0.053) | 0.101 | 43.9% (43.7–44.1%) | 11.8% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| disguise-rare-4 | 6.41 (6.39–6.42) | 0.542 (0.539–0.546) | 0.203 | 0.040 (0.040–0.040) | 0.101 | 39.0% (38.9–39.2%) | 12.0% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |
| disguise-rare-5 | 6.37 (6.35–6.39) | 0.556 (0.550–0.561) | 0.203 | 0.036 (0.036–0.036) | 0.101 | 36.8% (36.6–37.1%) | 11.5% | 0.492 (0.487–0.499) | 0.027 (0.025–0.028) |

### Difference from baseline, paired by seed (`variant − baseline`)

Ranges are the min–max of the three per-seed differences. A range that does not cross 0
is larger than the seed spread (all aggregate-level differences below are).

| Variant − baseline | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| disguise5 | -0.011 (-0.015–-0.006) | 0.023 (0.019–0.027) | -0.0033 (-0.0050–-0.0012) | -0.031 (-0.037–-0.024) |
| double3 | 0.087 (0.063–0.099) | -0.006 (-0.008–-0.002) | 0.0062 (0.0041–0.0074) | 0.005 (0.002–0.010) |
| both | 0.061 (0.054–0.073) | 0.024 (0.019–0.028) | 0.0021 (0.0016–0.0028) | -0.026 (-0.030–-0.017) |
| disguise-rare-4 | -0.075 (-0.102–-0.049) | 0.047 (0.040–0.052) | -0.0099 (-0.0111–-0.0090) | -0.075 (-0.079–-0.067) |
| disguise-rare-5 | -0.115 (-0.138–-0.085) | 0.061 (0.051–0.069) | -0.0138 (-0.0152–-0.0128) | -0.096 (-0.099–-0.093) |

All headline changes are larger than the seed spread. Double 3 and Both improve LH
slightly; Disguise 5, rare-4 and rare-5 make LH worse. BG remains far above luck in every
variant and at every N (minimum: `double3` N=8 `0.298` vs luck `0.125`).

### Per number of players (mean over seeds, seed range)

Cards-off per N is the same for every variant: BG off `0.738, 0.632, 0.348, 0.503,
0.459, 0.272`; LH off `0.035, 0.034, 0.036, 0.021, 0.019, 0.014` for N=3..8.

| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| baseline | 3 | 6.80 (6.74–6.83) | 0.755 (0.750–0.761) | 0.333 | 0.066 (0.063–0.068) | 0.167 | 17.4% (17.0–17.8%) |
| baseline | 4 | 6.98 (6.97–7.00) | 0.540 (0.527–0.552) | 0.250 | 0.067 (0.066–0.068) | 0.125 | 41.6% (40.8–42.7%) |
| baseline | 5 | 6.67 (6.67–6.68) | 0.507 (0.502–0.512) | 0.200 | 0.048 (0.043–0.051) | 0.100 | 47.4% (45.8–49.9%) |
| baseline | 6 | 6.38 (6.36–6.40) | 0.457 (0.451–0.466) | 0.167 | 0.043 (0.042–0.045) | 0.083 | 53.1% (52.1–54.1%) |
| baseline | 7 | 6.13 (6.12–6.14) | 0.387 (0.378–0.395) | 0.143 | 0.037 (0.032–0.041) | 0.071 | 57.3% (56.1–58.1%) |
| baseline | 8 | 5.95 (5.94–5.97) | 0.326 (0.321–0.329) | 0.125 | 0.039 (0.036–0.040) | 0.063 | 61.9% (61.0–62.9%) |
| disguise5 | 3 | 6.80 (6.75–6.83) | 0.755 (0.748–0.767) | 0.333 | 0.066 (0.062–0.069) | 0.167 | 17.3% (17.3–17.4%) |
| disguise5 | 4 | 6.93 (6.89–6.95) | 0.586 (0.578–0.595) | 0.250 | 0.067 (0.054–0.075) | 0.125 | 37.9% (37.0–38.5%) |
| disguise5 | 5 | 6.69 (6.68–6.69) | 0.487 (0.482–0.494) | 0.200 | 0.042 (0.040–0.045) | 0.100 | 44.9% (44.4–45.8%) |
| disguise5 | 6 | 6.35 (6.34–6.36) | 0.499 (0.490–0.511) | 0.167 | 0.040 (0.034–0.045) | 0.083 | 48.8% (47.6–49.4%) |
| disguise5 | 7 | 6.11 (6.09–6.14) | 0.442 (0.428–0.456) | 0.143 | 0.030 (0.028–0.032) | 0.071 | 52.7% (52.1–53.5%) |
| disguise5 | 8 | 5.97 (5.96–5.98) | 0.340 (0.328–0.347) | 0.125 | 0.034 (0.030–0.035) | 0.063 | 58.6% (57.6–59.7%) |
| double3 | 3 | 6.85 (6.83–6.86) | 0.759 (0.753–0.763) | 0.333 | 0.075 (0.074–0.075) | 0.167 | 18.2% (17.5–19.3%) |
| double3 | 4 | 7.06 (7.03–7.10) | 0.545 (0.537–0.555) | 0.250 | 0.080 (0.075–0.089) | 0.125 | 41.6% (40.8–42.5%) |
| double3 | 5 | 6.76 (6.75–6.77) | 0.508 (0.484–0.525) | 0.200 | 0.051 (0.049–0.052) | 0.100 | 48.3% (47.2–49.1%) |
| double3 | 6 | 6.47 (6.45–6.49) | 0.461 (0.455–0.467) | 0.167 | 0.048 (0.044–0.050) | 0.083 | 52.7% (51.9–53.6%) |
| double3 | 7 | 6.24 (6.20–6.27) | 0.364 (0.363–0.365) | 0.143 | 0.042 (0.039–0.045) | 0.071 | 58.9% (57.8–60.3%) |
| double3 | 8 | 6.06 (6.02–6.08) | 0.298 (0.290–0.311) | 0.125 | 0.040 (0.038–0.043) | 0.063 | 61.9% (60.7–62.6%) |
| both | 3 | 6.84 (6.83–6.86) | 0.758 (0.750–0.763) | 0.333 | 0.076 (0.074–0.078) | 0.167 | 18.1% (17.6–19.0%) |
| both | 4 | 7.00 (6.97–7.02) | 0.591 (0.580–0.598) | 0.250 | 0.070 (0.067–0.072) | 0.125 | 39.0% (37.1–41.3%) |
| both | 5 | 6.77 (6.75–6.78) | 0.494 (0.487–0.501) | 0.200 | 0.050 (0.046–0.057) | 0.100 | 44.3% (43.7–45.3%) |
| both | 6 | 6.42 (6.39–6.44) | 0.507 (0.490–0.522) | 0.167 | 0.044 (0.041–0.048) | 0.083 | 49.5% (48.5–50.8%) |
| both | 7 | 6.18 (6.17–6.19) | 0.437 (0.434–0.439) | 0.143 | 0.033 (0.032–0.034) | 0.071 | 53.5% (52.3–54.1%) |
| both | 8 | 6.07 (6.06–6.08) | 0.327 (0.315–0.337) | 0.125 | 0.038 (0.033–0.041) | 0.063 | 58.8% (57.9–59.3%) |
| disguise-rare-4 | 3 | 6.74 (6.70–6.77) | 0.757 (0.752–0.761) | 0.333 | 0.067 (0.058–0.078) | 0.167 | 20.0% (19.5–20.5%) |
| disguise-rare-4 | 4 | 6.85 (6.85–6.86) | 0.566 (0.564–0.569) | 0.250 | 0.064 (0.059–0.071) | 0.125 | 34.6% (34.0–35.2%) |
| disguise-rare-4 | 5 | 6.53 (6.52–6.54) | 0.549 (0.536–0.560) | 0.200 | 0.037 (0.035–0.041) | 0.100 | 38.4% (36.5–39.7%) |
| disguise-rare-4 | 6 | 6.29 (6.26–6.32) | 0.531 (0.517–0.549) | 0.167 | 0.028 (0.026–0.029) | 0.083 | 43.5% (41.3–45.3%) |
| disguise-rare-4 | 7 | 6.06 (6.04–6.07) | 0.446 (0.436–0.465) | 0.143 | 0.022 (0.021–0.023) | 0.071 | 46.3% (45.8–47.0%) |
| disguise-rare-4 | 8 | 6.00 (5.98–6.01) | 0.403 (0.398–0.407) | 0.125 | 0.021 (0.018–0.024) | 0.063 | 51.1% (49.6–51.9%) |
| disguise-rare-5 | 3 | 6.74 (6.70–6.76) | 0.756 (0.750–0.761) | 0.333 | 0.068 (0.059–0.079) | 0.167 | 19.9% (19.6–20.4%) |
| disguise-rare-5 | 4 | 6.80 (6.79–6.81) | 0.591 (0.578–0.606) | 0.250 | 0.057 (0.053–0.063) | 0.125 | 32.9% (32.0–34.4%) |
| disguise-rare-5 | 5 | 6.53 (6.52–6.54) | 0.529 (0.514–0.539) | 0.200 | 0.036 (0.033–0.040) | 0.100 | 36.2% (35.9–36.4%) |
| disguise-rare-5 | 6 | 6.21 (6.18–6.25) | 0.562 (0.558–0.569) | 0.167 | 0.021 (0.019–0.023) | 0.083 | 39.7% (38.5–41.9%) |
| disguise-rare-5 | 7 | 6.01 (5.99–6.02) | 0.483 (0.472–0.490) | 0.143 | 0.018 (0.017–0.020) | 0.071 | 43.9% (43.4–44.6%) |
| disguise-rare-5 | 8 | 5.93 (5.92–5.95) | 0.413 (0.403–0.423) | 0.125 | 0.016 (0.014–0.017) | 0.063 | 48.4% (47.3–49.4%) |

Per-N seed ranges are wider than the aggregate ones: across all variants and N, the widest
per-N seed spread is about `0.04` for BG, `0.02` for LH, `0.07` for rounds and `4%` for
decided. Per-N differences smaller than that are within seed noise. The direction is
consistent at every N regardless of significance: Disguise is highest in every variant;
rare variants raise BG and lower LH at N≥4; Double 3 and Both raise LH at most/many N;
N=3 has no Disguise plays (Disguise needs 4+ players), so cost changes barely move N=3.

## Per-card win-rate gain (all ten cards, sensible, N=3..8)

Gain = win rate of player-games that used the card in cards-on games minus the same
player's win rate in cards-off games (same mode/N, same skill). Values are mean (seed
range) over three seeds. Shield/Mirror are passive under the decided rules, so their gain
counts passive triggers as use (`triggerInclusiveWinDelta`); the eight active cards use
`winDelta`. `—` never appears now; all ten cards have a gain under this definition.

| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | -0.015 (-0.016–-0.014) | 0.014 (0.011–0.017) | -0.009 (-0.010–-0.008) | 0.018 (0.015–0.019) | -0.025 (-0.027–-0.022) | -0.020 (-0.021–-0.018) | 0.017 (0.016–0.018) | -0.041 (-0.042–-0.038) | 0.107 (0.104–0.110) | -0.015 (-0.017–-0.013) |
| disguise5 | -0.015 (-0.017–-0.014) | 0.006 (0.004–0.007) | -0.007 (-0.009–-0.003) | 0.020 (0.016–0.021) | -0.028 (-0.029–-0.026) | -0.021 (-0.023–-0.017) | 0.006 (0.004–0.008) | -0.023 (-0.028–-0.015) | 0.102 (0.099–0.105) | -0.013 (-0.014–-0.012) |
| double3 | -0.014 (-0.015–-0.013) | 0.018 (0.016–0.021) | -0.011 (-0.015–-0.008) | 0.030 (0.027–0.034) | -0.024 (-0.026–-0.023) | -0.019 (-0.021–-0.017) | 0.016 (0.014–0.019) | -0.057 (-0.060–-0.055) | 0.111 (0.111–0.112) | -0.013 (-0.018–-0.011) |
| both | -0.016 (-0.017–-0.015) | 0.006 (0.005–0.008) | -0.013 (-0.017–-0.009) | 0.026 (0.025–0.028) | -0.024 (-0.027–-0.021) | -0.018 (-0.019–-0.017) | 0.008 (0.006–0.009) | -0.032 (-0.039–-0.026) | 0.107 (0.103–0.110) | -0.016 (-0.016–-0.015) |
| disguise-rare-4 | -0.018 (-0.019–-0.017) | -0.007 (-0.011–-0.002) | -0.007 (-0.010–-0.004) | 0.021 (0.020–0.022) | -0.031 (-0.032–-0.031) | -0.025 (-0.027–-0.023) | 0.003 (0.002–0.003) | -0.026 (-0.030–-0.021) | 0.063 (0.060–0.065) | -0.031 (-0.032–-0.030) |
| disguise-rare-5 | -0.017 (-0.018–-0.016) | -0.012 (-0.014–-0.008) | -0.005 (-0.008–-0.002) | 0.021 (0.020–0.021) | -0.030 (-0.032–-0.027) | -0.024 (-0.026–-0.022) | -0.000 (-0.003–0.001) | -0.012 (-0.015–-0.010) | 0.053 (0.049–0.057) | -0.022 (-0.025–-0.020) |

### Card gain difference from baseline, paired by seed

| Variant − baseline | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| disguise5 | -0.000 (-0.002–0.002) | -0.008 (-0.010–-0.005) | 0.002 (-0.001–0.005) | 0.002 (0.001–0.003) | -0.003 (-0.004–-0.002) | -0.001 (-0.002–0.000) | -0.011 (-0.012–-0.010) | 0.017 (0.009–0.027) | -0.005 (-0.006–-0.004) | 0.002 (0.001–0.003) |
| double3 | 0.001 (-0.000–0.002) | 0.005 (0.003–0.007) | -0.002 (-0.005–0.000) | 0.012 (0.010–0.015) | 0.001 (-0.000–0.002) | 0.000 (-0.003–0.003) | -0.001 (-0.004–0.003) | -0.017 (-0.023–-0.013) | 0.005 (0.002–0.007) | 0.002 (-0.005–0.006) |
| both | -0.001 (-0.002–0.000) | -0.008 (-0.011–-0.003) | -0.004 (-0.006–-0.001) | 0.009 (0.008–0.009) | 0.001 (0.000–0.001) | 0.001 (0.001–0.002) | -0.009 (-0.012–-0.007) | 0.009 (-0.002–0.016) | 0.001 (-0.001–0.004) | -0.000 (-0.003–0.002) |
| disguise-rare-4 | -0.003 (-0.004–-0.002) | -0.021 (-0.024–-0.019) | 0.002 (-0.001–0.004) | 0.004 (0.003–0.005) | -0.006 (-0.009–-0.003) | -0.005 (-0.009–-0.002) | -0.014 (-0.015–-0.013) | 0.014 (0.012–0.016) | -0.044 (-0.045–-0.043) | -0.015 (-0.019–-0.013) |
| disguise-rare-5 | -0.003 (-0.003–-0.002) | -0.025 (-0.028–-0.023) | 0.004 (0.002–0.006) | 0.003 (0.002–0.004) | -0.005 (-0.007–-0.003) | -0.004 (-0.006–-0.002) | -0.017 (-0.019–-0.016) | 0.028 (0.022–0.032) | -0.054 (-0.057–-0.047) | -0.006 (-0.012–-0.004) |

Larger than the seed spread (paired range excludes 0): Disguise 5 reduces Disguise gain
only `0.005`, while depressing Second/Swap and raising Mirror; Double 3 raises Double
`+0.012` and Disguise `+0.005`; Both raises Double `+0.009` but Disguise change is within
seed noise (`-0.001..+0.004`); the rare variants reduce Disguise by `0.044` / `0.054` but
also push Second, Swap and Frame down. Among the main cards, only Both's Disguise gain
change (`+0.001`, `−0.001..+0.004`) stays within seed noise; every other highlighted
change above is larger than the seed spread.

### Disguise and Double: held, playable, played

| Variant | Card | held % | playable / held | played / playable | plays / game | gain (seed range) | used player-games |
|---|---|---:|---:|---:|---:|---:|---:|
| baseline | disguise | 54.0% (53.9–54.0%) | 65.3% (65.2–65.3%) | 27.2% (27.1–27.3%) | 3.37 (3.36–3.37) | 0.107 (0.104–0.110) | 26,430 |
| baseline | double | 36.1% (36.0–36.2%) | 100.0% (100.0–100.0%) | 31.9% (31.9–32.0%) | 4.05 (4.04–4.07) | 0.018 (0.015–0.019) | 29,581 |
| disguise5 | disguise | 58.3% (58.3–58.4%) | 53.4% (53.3–53.5%) | 21.9% (21.8–22.0%) | 2.39 (2.38–2.40) | 0.102 (0.099–0.105) | 19,618 |
| disguise5 | double | 35.4% (35.4–35.5%) | 100.0% (100.0–100.0%) | 34.4% (34.3–34.5%) | 4.28 (4.26–4.29) | 0.020 (0.016–0.021) | 30,772 |
| double3 | disguise | 53.7% (53.5–53.8%) | 65.7% (65.6–65.7%) | 27.6% (27.5–27.7%) | 3.46 (3.45–3.47) | 0.111 (0.111–0.112) | 26,884 |
| double3 | double | 45.6% (45.6–45.8%) | 87.0% (86.9–87.1%) | 23.6% (23.5–23.7%) | 3.33 (3.31–3.36) | 0.030 (0.027–0.034) | 25,444 |
| both | disguise | 58.1% (58.0–58.2%) | 54.0% (53.9–54.0%) | 22.5% (22.5–22.6%) | 2.51 (2.50–2.51) | 0.107 (0.103–0.110) | 20,306 |
| both | double | 44.0% (43.9–44.2%) | 86.5% (86.4–86.5%) | 27.7% (27.5–27.8%) | 3.73 (3.71–3.74) | 0.026 (0.025–0.028) | 27,868 |
| disguise-rare-4 | disguise | 21.9% (21.8–22.0%) | 61.5% (61.3–61.6%) | 43.1% (43.0–43.2%) | 2.01 (2.00–2.02) | 0.063 (0.060–0.065) | 19,907 |
| disguise-rare-4 | double | 40.4% (40.2–40.5%) | 100.0% (100.0–100.0%) | 35.5% (35.5–35.5%) | 4.98 (4.95–5.01) | 0.021 (0.020–0.022) | 33,530 |
| disguise-rare-5 | disguise | 26.3% (26.2–26.4%) | 52.7% (52.6–52.8%) | 26.4% (26.3–26.5%) | 1.26 (1.26–1.26) | 0.053 (0.049–0.057) | 12,628 |
| disguise-rare-5 | double | 40.1% (39.9–40.2%) | 100.0% (100.0–100.0%) | 36.1% (36.1–36.1%) | 4.99 (4.96–5.02) | 0.021 (0.020–0.021) | 33,600 |

Cost 5 makes Disguise less playable (65% → 53% at baseline/common; 62% → 53% when rare)
and the one-per-round cap limits plays to ~1.3–2.4 per game, but the per-use gain of the
card barely moves (`+0.107 → +0.102`). Making it rare cuts held/plays sharply and lowers
the raw gain, but not by changing the per-play effect.

### Every card still gets played (active plays/game, plus passive triggers/game)

| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame | shield trig | mirror trig |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 5.15 | 2.39 | 0.00 | 4.05 | 2.02 | 2.00 | 1.28 | 0.00 | 3.37 | 1.40 | 2.11 (2.11–2.12) | 0.79 (0.78–0.80) |
| disguise5 | 5.43 | 2.49 | 0.00 | 4.28 | 2.16 | 2.11 | 1.49 | 0.00 | 2.39 | 1.79 | 2.24 (2.23–2.25) | 0.84 (0.84–0.85) |
| double3 | 5.13 | 2.40 | 0.00 | 3.33 | 1.94 | 1.93 | 1.16 | 0.00 | 3.46 | 1.44 | 2.05 (2.04–2.06) | 0.72 (0.72–0.73) |
| both | 5.41 | 2.51 | 0.00 | 3.73 | 2.07 | 2.03 | 1.36 | 0.00 | 2.51 | 1.81 | 2.18 (2.17–2.18) | 0.78 (0.78–0.78) |
| disguise-rare-4 | 6.52 | 2.98 | 0.00 | 4.98 | 2.57 | 2.55 | 1.79 | 0.00 | 2.01 | 2.23 | 2.93 (2.92–2.96) | 1.09 (1.08–1.09) |
| disguise-rare-5 | 6.53 | 2.98 | 0.00 | 4.99 | 2.58 | 2.56 | 1.83 | 0.00 | 1.26 | 2.31 | 2.91 (2.90–2.92) | 1.09 (1.09–1.10) |

Every card is used in every variant. Shield and Mirror are passive under the decided rules
so they have no active plays; their usage is the trigger count. The largest seed spread
on plays/game is below `0.07` (rare-5 disguise); the lowest active plays/game of any card
in any variant is `1.26` (rare-5 disguise).

## Fairer check: same games with and without one card

The gain above compares players who used a card in cards-on games to the **same player in
cards-off games**. That is not a clean counterfactual:

- cards-off uses target 5, not target 10, so cards-off games are much shorter (~3 rounds
  vs ~6.5) with different energy reach and no other cards;
- the players who get to hold/play a card are selected by energy and draw luck (and the
  last-place extra draw), and the sensible strategy only plays some cards in certain
  spots (e.g. Double only when the estimated spot chance is above 1/2);
- "being ahead" / the score position affects which cards are worth playing and who wins.

To measure the distortion, the same controlled change was run with the **same seeds and
same games** in two worlds: all cards vs. the deck with that one card removed
(`--exclude-cards=<card>`, so it is never drawn or played). For every player-game where
that player used the card in the full run, the analysis compares their win in the full
run with their win in the same seeded game index when the card is removed
(`tools/cards-sim/fair-compare.mjs`). This still conditions on the full-run choice to
play the card and the trajectory diverges once the deck differs, so it is a paired
comparison, not a perfect counterfactual; but it removes the cards-off differences and
the change of the other nine cards.

Pooled over N=3..8, three seeds (mean, seed range):

| Card | used player-games | wUsed full | wUsed removed | wUsed cards-off | old delta | fair delta (full − removed) | non-user delta (full − removed) | overall player win-rate delta |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Disguise | 26,430 | 0.3248 (0.3230–0.3277) | 0.1880 (0.1879–0.1883) | 0.2182 (0.2180–0.2186) | 0.1066 (0.1043–0.1097) | **0.1368 (0.1350–0.1394)** | −0.0846 (−0.0864–−0.0836) | +0.0041 (+0.0040–+0.0041) |
| Double | 29,581 | 0.3322 (0.3310–0.3330) | 0.2678 (0.2659–0.2698) | 0.3145 (0.3137–0.3159) | 0.0177 (0.0151–0.0193) | **0.0644 (0.0632–0.0652)** | −0.0558 (−0.0573–−0.0544) | −0.0019 (−0.0027–−0.0016) |

So the raw metric **understates** the user gain for both cards: Disguise by `0.030`
(+0.137 vs +0.107), Double by `0.047` (+0.064 vs +0.018). Both cards mainly redistribute
wins from non-users to users: the user gain and non-user loss nearly cancel in the overall
player win rate (`+0.004` and `−0.002`, against a 0.203 luck baseline). In particular,
Double is not a weak card despite its raw `+0.018`; among the two cards fair-checked it
has the second-largest user gain (`+0.064`, after Disguise), and its raw delta was low
partly because cards-off is a different (short) game. This is the main distortion in the
`winDelta` metric; the fair check still shows Disguise is far ahead, and confirms the
direction of the comparison for these two cards.

Per N fair delta (mean over seeds, seed range):

| Card | N | used | old delta | fair delta | non-user delta | overall delta |
|---|---:|---:|---:|---:|---:|---:|
| Disguise | 3 | 0 | — | — | 0.001 (0.001–0.001) | 0.001 (0.001–0.001) |
| Disguise | 4 | 4,946 | 0.043 (0.041–0.048) | 0.071 (0.070–0.072) | −0.094 (−0.105–−0.087) | 0.008 (0.003–0.011) |
| Disguise | 5 | 5,339 | 0.068 (0.064–0.071) | 0.106 (0.100–0.109) | −0.106 (−0.112–−0.096) | 0.007 (0.006–0.008) |
| Disguise | 6 | 5,406 | 0.111 (0.107–0.117) | 0.142 (0.134–0.148) | −0.106 (−0.115–−0.097) | 0.006 (0.004–0.007) |
| Disguise | 7 | 5,369 | 0.138 (0.133–0.145) | 0.166 (0.163–0.170) | −0.097 (−0.097–−0.096) | 0.004 (0.002–0.006) |
| Disguise | 8 | 5,371 | 0.168 (0.162–0.172) | 0.194 (0.192–0.197) | −0.098 (−0.099–−0.096) | 0.000 (0.000–0.001) |
| Double | 3 | 3,421 | 0.021 (0.019–0.024) | 0.032 (0.030–0.036) | −0.057 (−0.062–−0.052) | −0.006 (−0.009–−0.005) |
| Double | 4 | 4,468 | 0.038 (0.033–0.040) | 0.056 (0.055–0.057) | −0.105 (−0.112–−0.101) | −0.015 (−0.018–−0.012) |
| Double | 5 | 4,363 | 0.033 (0.020–0.046) | 0.091 (0.084–0.099) | −0.074 (−0.080–−0.071) | −0.002 (−0.004–−0.001) |
| Double | 6 | 5,421 | 0.016 (0.005–0.028) | 0.071 (0.067–0.074) | −0.059 (−0.064–−0.054) | −0.001 (−0.002–0.001) |
| Double | 7 | 5,394 | 0.025 (0.020–0.027) | 0.066 (0.063–0.070) | −0.041 (−0.044–−0.039) | 0.000 (−0.001–0.001) |
| Double | 8 | 6,514 | −0.012 (−0.015–−0.008) | 0.063 (0.061–0.066) | −0.038 (−0.041–−0.036) | 0.003 (0.003–0.004) |

Outcome of removing the card from the deck (average over N; full / removed):

| Card | rounds | BG | LH | decided | tie |
|---|---|---|---:|---:|---:|---:|
| Disguise | 6.49 / 6.26 | 0.495 / 0.580 | 0.050 / 0.032 | 46.4% / 30.9% | 12.0% / 10.5% |
| Double | 6.49 / 7.22 | 0.495 / 0.414 | 0.050 / 0.067 | 46.4% / 46.5% | 12.0% / 12.5% |

Removing Disguise makes the best guesser dominate (BG 0.495 → 0.580) and hurts the last
player at half (LH 0.050 → 0.032); removing Double lengthens games (6.49 → 7.22 rounds and
an extra card play per round) and lowers BG. This is exactly why reducing Disguise's
frequency hurts LH in the rare variants, and why Double's cost increase lengthens games
and lowers BG slightly.

## Simulator changes and tests

- `--override-file=<path>` already worked with `--setup=given` and all rule flags; the
  card variants use it and no new switch was needed for them.
- `--exclude-cards=<comma list>` (rule option `excludeCards`, default `[]`) removes cards
  from `makeDrawPool` and makes them illegal in `legalPlays`. Used for the fair check.
  Tested in `rules.test.mjs` ("excluded cards are not drawn and cannot be played").
- `--record-games=true` adds per-game `gameRecords` to each combo summary:
  `{ used, triggered, win }` bitmasks per player (cards used, passive triggers, winners).
  This is what `fair-compare.mjs` pairs. Tested in `cards-sim.test.mjs`.
- Card report rows got `triggerInclusiveUsedGames`, `triggerInclusiveWinUsed`,
  `triggerInclusiveWinBaseSameSkill`, `triggerInclusiveWinDelta`, counting a passive
  Shield/Mirror trigger as a use so all ten cards have a gain. Active cards' existing
  `winDelta` and all game outcomes are unchanged (baseline seed-12345 output is identical
  apart from the new fields). Tested in `cards-sim.test.mjs`.
- `tools/cards-sim/fair-compare.mjs` is the small analysis script for the paired
  full-vs-removed check.

`node --test tools/cards-sim/` passes (20 tests). `DEFAULT_CARDS`, `GIVEN_CARDS`,
`config/cards.php` and the other worker directories were not touched.
