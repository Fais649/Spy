# Spy cards — Disguise and Double or Nothing costs, second run (decided rules + last-third comeback, `auto` and `all`)

**Final numbers come from `origin/feat/cards-sim` commit `2393ca1`** (which contains
`db5a45b`; the later commits only add skill-range / stronger-T options whose defaults do
not change any run) plus the new `--disguise-no-own-point` scoring switch added on this
branch (default off, so `2393ca1` runs are unchanged). The `2393ca1` history was merged
earlier at `4ad30d8`.

All runs: **2000 games per combination, seeds 12345 / 23456 / 34567, modes `auto` and
`all`, conditions `none` (cards off) and `sensible` (cards on), `--workers=3`**, sensible
strategy. Skill ranges: **full = 0.1–0.9** (default) and **narrow = 0.3–0.7**
(`--skill-min=0.3 --skill-max=0.7`). Tables show the mean over the three seeds with the
seed min–max in parentheses; `luck` is `1/N`, `half luck` is `1/(2N)`, averaged over
N=3..8 (`0.203` / `0.101`).

## Base

**Starting costs, Peek 2 and rare, last-place draw 2 keep 1, and last-player last-third
double guess on** (the 7-of-10 threshold, `--last-third-bonus=true`; draw 2 keep 1 is the
default `--last-place-draw2=true`):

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

Variants on that base: Disguise 4 common (base), 4 common **with the new
`--disguise-no-own-point=true` switch** (a disguised player scores no point for their own
vote in that round), 4 rare, 3 rare, 5 common; Double or Nothing 2 (base), 3, 4 (all
common); the best pair together; and the complete `db5a45b` final set (`--setup=balanced`)
once as a comparison. **All headline numbers are shown for both skill ranges, full and
narrow.**

Base sanity check: with the last-third rule on, the narrow-skill last-at-half rate is
`0.112` auto / `0.113` all, which is **0.551 / 0.559 of luck** (seed ranges `0.536–0.567`
and `0.551–0.563`), inside the intended half-to-two-thirds range. For the full skill range
it is `0.073` / `0.082`, which is `0.361` / `0.403` of luck. Best guesser wins above luck
at every N in both modes/ranges (narrow is only slightly above luck: BG `0.336`/`0.337`
vs `0.203`; per-N minimum edge `+0.036` at N=7). Cards-off per N (seed 12345): auto BG off
`0.743, 0.635, 0.370, 0.504, 0.457, 0.287`, LH off `0.036, 0.037, 0.035, 0.021, 0.022,
0.014`; all BG off `0.735, 0.634, 0.358, 0.486, 0.433, 0.263`, LH off `0.037, 0.039,
0.040, 0.028, 0.021, 0.014`. The old decided-mix baseline (`--setup=given` without the
last-third flag, mode auto) still matches the earlier study exactly (rounds `6.486`, BG
`0.495`, LH `0.050`, decided `46.4%`, Disguise raw `+0.104`).

## Recommendation and direct answers

- **Best setting for Disguise: 4 common with the no-own-vote-point switch** on the fair
  comparison. It cuts Disguise's fair gain from `+0.152`/`+0.134` to **`+0.049`/`+0.039`**
  at full skills (narrow: `+0.167`/`+0.146` → **`+0.066`/`+0.051`**). In the full range
  that is in line with the other cards' fair gains (e.g. Double `+0.057`/`+0.054`, Second
  `+0.028`/`+0.033`, Mirror `+0.013`/`+0.014`; after the switch Double is the next highest
  `+0.051`/`+0.045`); in the narrow range it is still highest but much closer (next is
  Second `+0.041`/`+0.045`). It is a smaller change than any new cost. **However, it costs
  last-at-half:** narrow LH falls from `0.551`/`0.559` to `0.389`/`0.407` of luck
  (below half of luck), and full LH from `0.073`/`0.082` to `0.040`/`0.050`. If the
  half-to-two-thirds last-half target is mandatory, **no Disguise setting meets both**:
  every cost change (4 rare `+0.103`/`+0.096` full fair, 3 rare `+0.107`/`+0.101`, 5
  `+0.161`/`+0.142`) still clearly stands out under the fair comparison and also lowers
  LH (`0.055`/`0.065`, `0.060`/`0.068`, `0.069`/`0.075` full auto/all; narrow `0.096`/
  `0.100`, `0.097`/`0.102`, `0.111`/`0.109`). The switch is the only option that brings
  the fair gain into line.
- **Best cost for Double: 3 (common).** Fair gain is lowest at cost 2 (`+0.057`/`+0.054`
  full; `+0.037`/`+0.026` narrow) but cost 2 is at/above 2× average use in the narrow range
  (`ratioUses 2.05`/`2.17`, full `1.94`/`1.99`). **Cost 3** brings use under 2× everywhere
  (`1.64`/`1.76` full, `1.74`/`1.91` narrow) while fair gain stays below `+0.08` everywhere
  (`+0.075`/`+0.066` full, `+0.051`/`+0.040` narrow), improves LH (`+0.008`/`+0.003` full,
  `+0.006`/`+0.006` narrow) and is the smaller change. Cost 4 pushes fair gain above `+0.08`
  in full auto (`+0.089`; all `+0.068`; narrow `+0.057`/`+0.040`) and lengthens games
  more, though LH improves most (`+0.012`/`+0.008` full, `+0.013`/`+0.011` narrow).
- **Is Double hardly played at 4? No.** At cost 4 it is played `2.58` auto / `3.17` all
  times per game in full skills and `2.85` / `3.60` in narrow skills; held in `59.8%` /
  `58.7%` of player-rounds (narrow `60.3%` / `58.6%`), playable in `75.7%` / `75.4%` of
  held rounds, played in `15.9%` / `19.9%` of playable rounds (narrow `16.9%` / `22.1%`),
  used in `18,754` / `24,685` player-games (narrow `20,602` / `27,557`), `ratioUses`
  `1.29` / `1.49` (narrow `1.36` / `1.63`). It is clearly still played, not dead.
- **Best pair together** = Disguise 4 common + switch + Double 3. Its fair gains are
  Disguise `+0.061`/`+0.047` full (`+0.077`/`+0.060` narrow) and Double `+0.068`/`+0.058`
  full (`+0.057`/`+0.041` narrow); every card is played and BG stays above luck at every
  N, but last-at-half still falls (`0.046`/`0.054` full, `0.087`/`0.087` narrow; narrow
  about `0.43` of luck), so the switch's LH cost is not offset by Double 3.
- **Complete final set of `db5a45b` once** (`--setup=balanced`; includes the last-third
  rule): full rounds `6.35`/`6.37`, BG `0.539`/`0.519`, LH `0.071`/`0.080`, decided
  `47.2%`/`48.8%`; narrow rounds `6.50`/`6.48`, BG `0.369`/`0.361`, LH `0.114`/`0.121`
  (`0.562`/`0.598` of luck), decided `51.2%`/`53.0%`; Disguise raw `+0.048`/`+0.041` full
  (`+0.057`/`+0.054` narrow; fair comparison not run for this comparison set), Double
  `+0.014`/`+0.016` full (`+0.007`/`+0.007` narrow) with `ratioUses 2.07`/`2.17` full
  (`2.33`/`2.48` narrow; still above 2×). Its seed-12345 run matches `RESULTS.md` §0.

C = common (draw weight 3), R = rare (weight 1). Every configuration plays all ten cards
and has the best guesser above luck at every N in both modes/ranges; see the full tables
below for all variants, modes, skill ranges and seed spreads.

## Commands to repeat

`--override-file` works with `--setup=given` and the rule flags. Override files in
`tools/cards-sim/overrides/` (card changes only; all Peek lines set 2/rare):

| File | Additional card changes |
|---|---|
| `base-peek-2-rare.json` | none (base) |
| `disguise-4-rare.json` | disguise 4, rare |
| `disguise-3-rare.json` | disguise 3, rare |
| `disguise-5.json` | disguise 5 (common) |
| `double-3.json` | double 3 (common) |
| `double-4.json` | double 4 (common) |
| `best-pair.json` | double 3 (common) |

Base rule flags: `--last-place-draw2=true --last-third-bonus=true`. Switch variant adds
`--disguise-no-own-point=true`. Narrow skill adds `--skill-min=0.3 --skill-max=0.7`.
Full skill uses the defaults.

```sh
BASE="--games=2000 --setup=given --modes=auto,all --conditions=none,sensible --workers=3 \
  --last-place-draw2=true --last-third-bonus=true"

for skill in full narrow; do
  SKILL=""
  if [ "$skill" = narrow ]; then SKILL="--skill-min=0.3 --skill-max=0.7"; fi
  for seed in 12345 23456 34567; do
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/base-peek-2-rare.json > /tmp/base-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/base-peek-2-rare.json \
      --disguise-no-own-point=true > /tmp/switch-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/disguise-4-rare.json > /tmp/d4rare-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/disguise-3-rare.json > /tmp/d3rare-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/disguise-5.json > /tmp/d5-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/double-3.json > /tmp/double3-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/double-4.json > /tmp/double4-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs $BASE $SKILL --seed=$seed \
      --override-file=tools/cards-sim/overrides/best-pair.json \
      --disguise-no-own-point=true > /tmp/pair-$skill-$seed.json
    node tools/cards-sim/cards-sim.mjs --games=2000 --setup=balanced --modes=auto,all \
      --conditions=none,sensible --workers=3 --last-place-draw2=true \
      --last-third-bonus=true $SKILL --seed=$seed > /tmp/final-$skill-$seed.json
  done
done
```

Fair paired check (same games with and without one card, `--exclude-cards` removes it from
the draw pool and makes it unplayable; `--record-games=true` records per-game card
usages/winners for cards-on conditions only; the excluded run only needs
`--conditions=sensible` because the cards-off baseline comes from the full run):

```sh
FAIR="--games=2000 --setup=given --modes=auto,all --workers=3 \
  --last-place-draw2=true --last-third-bonus=true --record-games=true"

# example: full-skill base, all ten cards, plus the switch and Double-cost runs
mkdir -p /tmp/costs-fair/base /tmp/costs-fair/switch /tmp/costs-fair/double3 /tmp/costs-fair/double4
for seed in 12345 23456 34567; do
  node tools/cards-sim/cards-sim.mjs $FAIR --conditions=none,sensible --seed=$seed \
    --override-file=tools/cards-sim/overrides/base-peek-2-rare.json \
    > /tmp/costs-fair/base/full-$seed.json
  node tools/cards-sim/cards-sim.mjs $FAIR --conditions=none,sensible --seed=$seed \
    --override-file=tools/cards-sim/overrides/base-peek-2-rare.json \
    --disguise-no-own-point=true > /tmp/costs-fair/switch/full-$seed.json
  node tools/cards-sim/cards-sim.mjs $FAIR --conditions=none,sensible --seed=$seed \
    --override-file=tools/cards-sim/overrides/double-3.json > /tmp/costs-fair/double3/full-$seed.json
  node tools/cards-sim/cards-sim.mjs $FAIR --conditions=none,sensible --seed=$seed \
    --override-file=tools/cards-sim/overrides/double-4.json > /tmp/costs-fair/double4/full-$seed.json
  for card in peek second shield double gag pickpocket swap mirror disguise frame; do
    node tools/cards-sim/cards-sim.mjs $FAIR --conditions=sensible --seed=$seed \
      --override-file=tools/cards-sim/overrides/base-peek-2-rare.json \
      --exclude-cards=$card > /tmp/costs-fair/base/excl-$card-$seed.json
    node tools/cards-sim/cards-sim.mjs $FAIR --conditions=sensible --seed=$seed \
      --override-file=tools/cards-sim/overrides/base-peek-2-rare.json \
      --disguise-no-own-point=true --exclude-cards=$card \
      > /tmp/costs-fair/switch/excl-$card-$seed.json
  done
  for card in double; do
    node tools/cards-sim/cards-sim.mjs $FAIR --conditions=sensible --seed=$seed \
      --override-file=tools/cards-sim/overrides/double-3.json --exclude-cards=double \
      > /tmp/costs-fair/double3/excl-double-$seed.json
    node tools/cards-sim/cards-sim.mjs $FAIR --conditions=sensible --seed=$seed \
      --override-file=tools/cards-sim/overrides/double-4.json --exclude-cards=double \
      > /tmp/costs-fair/double4/excl-double-$seed.json
  done
done

# Narrow skill: add --skill-min=0.3 --skill-max=0.7 and change the output dir; repeat the
# same commands (the report also ran Disguise 4/3 rare and 5, and the best pair).
node tools/cards-sim/fair-compare.mjs --dir=/tmp/costs-fair/base --card=disguise
node tools/cards-sim/fair-compare.mjs --dir=/tmp/costs-fair/base --card=double
```

Tests: `node --test tools/cards-sim/` (24 tests pass).

---

## Detailed results

The next generated section covers both skill ranges and both modes: headline (rounds,
BG/LH next to luck, LH/luck, decided, tie, cards-off), paired differences vs base,
card win-rate gain for all ten cards, Disguise/Double held–playable–played detail,
all-card plays and passive triggers, per-N outcomes with seed ranges, and max per-N seed
spread. "Final set db5a45b" is the complete final cost set reproduced once as a comparison.


### SKILL FULL — MODE AUTO

#### Headline (mean over seeds, seed range)
| Variant | rounds | BG | luck | LH | half luck | LH/luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 6.37 (6.36–6.37) | 0.487 (0.485–0.489) | 0.203 | 0.073 (0.072–0.075) | 0.101 | 0.361 (0.352–0.369) | 49.7% (49.5–49.9%) | 12.6% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| D4C + no-own-point switch | 7.01 (7.00–7.01) | 0.568 (0.564–0.572) | 0.203 | 0.040 (0.039–0.041) | 0.101 | 0.198 (0.193–0.201) | 40.9% (40.8–41.1%) | 13.1% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Disguise 4 rare | 6.30 (6.29–6.30) | 0.535 (0.533–0.537) | 0.203 | 0.055 (0.053–0.055) | 0.101 | 0.269 (0.261–0.273) | 42.8% (42.7–42.9%) | 13.1% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Disguise 3 rare | 6.27 (6.27–6.27) | 0.527 (0.524–0.530) | 0.203 | 0.060 (0.059–0.061) | 0.101 | 0.294 (0.290–0.300) | 42.1% (42.0–42.4%) | 13.0% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Disguise 5 | 6.36 (6.35–6.37) | 0.511 (0.509–0.515) | 0.203 | 0.069 (0.068–0.071) | 0.101 | 0.342 (0.336–0.349) | 46.9% (46.7–47.2%) | 13.1% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Double 3 | 6.47 (6.46–6.48) | 0.478 (0.473–0.484) | 0.203 | 0.081 (0.081–0.082) | 0.101 | 0.401 (0.398–0.404) | 49.6% (49.4–49.9%) | 12.3% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Double 4 | 6.60 (6.59–6.61) | 0.467 (0.462–0.475) | 0.203 | 0.085 (0.082–0.090) | 0.101 | 0.419 (0.403–0.442) | 51.9% (51.5–52.3%) | 12.8% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Best pair (D4C+switch, Db3) | 7.17 (7.16–7.19) | 0.570 (0.563–0.575) | 0.203 | 0.046 (0.045–0.049) | 0.101 | 0.228 (0.221–0.239) | 41.3% (40.9–41.9%) | 13.2% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |
| Final set db5a45b | 6.35 (6.34–6.35) | 0.539 (0.536–0.542) | 0.203 | 0.071 (0.069–0.075) | 0.101 | 0.351 (0.338–0.369) | 47.2% (46.4–47.6%) | 14.4% | 0.490 (0.485–0.498) | 0.045 (0.044–0.046) |

#### Paired differences vs base
| Variant - base | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| D4C + no-own-point switch | 0.641 (0.633–0.648) | 0.081 (0.075–0.087) | -0.0330 (-0.0342–-0.0324) | -0.088 (-0.088–-0.087) |
| Disguise 4 rare | -0.068 (-0.070–-0.065) | 0.048 (0.045–0.049) | -0.0187 (-0.0219–-0.0162) | -0.069 (-0.072–-0.066) |
| Disguise 3 rare | -0.097 (-0.101–-0.091) | 0.039 (0.035–0.045) | -0.0135 (-0.0160–-0.0106) | -0.076 (-0.078–-0.074) |
| Disguise 5 | -0.005 (-0.015–0.005) | 0.024 (0.020–0.030) | -0.0039 (-0.0051–-0.0024) | -0.028 (-0.031–-0.026) |
| Double 3 | 0.103 (0.094–0.116) | -0.009 (-0.015–-0.005) | 0.0082 (0.0067–0.0104) | -0.001 (-0.005–0.004) |
| Double 4 | 0.238 (0.227–0.245) | -0.020 (-0.027–-0.013) | 0.0118 (0.0070–0.0164) | 0.021 (0.017–0.024) |
| Best pair (D4C+switch, Db3) | 0.807 (0.797–0.823) | 0.082 (0.075–0.086) | -0.0268 (-0.0292–-0.0230) | -0.085 (-0.090–-0.076) |
| Final set db5a45b | -0.019 (-0.027–-0.014) | 0.052 (0.047–0.057) | -0.0020 (-0.0062–0.0033) | -0.025 (-0.033–-0.019) |

#### Card win-rate gain (all ten, cards-off delta)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | -0.022 (-0.024–-0.019) | 0.019 (0.018–0.020) | -0.007 (-0.008–-0.006) | 0.011 (0.010–0.012) | -0.025 (-0.028–-0.024) | -0.022 (-0.022–-0.020) | 0.018 (0.013–0.025) | -0.049 (-0.055–-0.044) | 0.121 (0.121–0.122) | -0.008 (-0.011–-0.006) |
| D4C + no-own-point switch | -0.011 (-0.013–-0.010) | -0.012 (-0.014–-0.010) | 0.007 (0.005–0.009) | 0.048 (0.047–0.049) | -0.014 (-0.017–-0.012) | -0.013 (-0.014–-0.011) | 0.030 (0.029–0.030) | -0.016 (-0.024–-0.011) | 0.017 (0.015–0.019) | 0.007 (0.007–0.008) |
| Disguise 4 rare | -0.031 (-0.033–-0.029) | -0.006 (-0.009–-0.004) | -0.007 (-0.011–-0.003) | 0.017 (0.017–0.019) | -0.031 (-0.034–-0.029) | -0.025 (-0.028–-0.022) | 0.003 (0.003–0.004) | -0.025 (-0.027–-0.022) | 0.068 (0.067–0.070) | -0.031 (-0.033–-0.029) |
| Disguise 3 rare | -0.033 (-0.033–-0.032) | -0.003 (-0.004–-0.001) | -0.011 (-0.016–-0.006) | 0.020 (0.018–0.022) | -0.031 (-0.033–-0.030) | -0.025 (-0.027–-0.024) | -0.000 (-0.002–0.002) | -0.029 (-0.032–-0.025) | 0.076 (0.075–0.077) | -0.030 (-0.031–-0.029) |
| Disguise 5 | -0.027 (-0.028–-0.026) | 0.006 (0.003–0.009) | -0.010 (-0.012–-0.010) | 0.014 (0.012–0.016) | -0.024 (-0.025–-0.023) | -0.022 (-0.022–-0.021) | 0.006 (0.004–0.008) | -0.027 (-0.034–-0.021) | 0.115 (0.113–0.117) | -0.012 (-0.015–-0.010) |
| Double 3 | -0.018 (-0.021–-0.016) | 0.025 (0.021–0.027) | -0.010 (-0.012–-0.008) | 0.028 (0.026–0.029) | -0.021 (-0.023–-0.019) | -0.015 (-0.018–-0.010) | 0.014 (0.011–0.017) | -0.060 (-0.065–-0.057) | 0.131 (0.128–0.135) | -0.005 (-0.008–-0.002) |
| Double 4 | -0.022 (-0.025–-0.020) | 0.026 (0.022–0.029) | -0.013 (-0.015–-0.011) | 0.055 (0.051–0.057) | -0.020 (-0.024–-0.018) | -0.016 (-0.018–-0.015) | 0.019 (0.017–0.021) | -0.055 (-0.062–-0.045) | 0.128 (0.126–0.129) | -0.007 (-0.008–-0.006) |
| Best pair (D4C+switch, Db3) | -0.003 (-0.003–-0.002) | -0.006 (-0.010–-0.002) | 0.009 (0.006–0.010) | 0.067 (0.066–0.069) | -0.009 (-0.010–-0.007) | -0.004 (-0.006–-0.003) | 0.028 (0.027–0.029) | -0.030 (-0.036–-0.024) | 0.028 (0.026–0.030) | 0.012 (0.009–0.014) |
| Final set db5a45b | -0.028 (-0.030–-0.025) | -0.010 (-0.013–-0.007) | -0.018 (-0.019–-0.015) | 0.014 (0.011–0.015) | -0.026 (-0.030–-0.023) | -0.017 (-0.021–-0.012) | 0.006 (0.003–0.008) | -0.017 (-0.017–-0.016) | 0.048 (0.046–0.050) | -0.012 (-0.015–-0.009) |

#### Disguise and Double: held / playable / played
| Variant | Card | held% | playable/held | played/playable | plays/game | uses/game | ratioUses | gain | used |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | disguise | 58.4% (58.4–58.5%) | 65.2% (65.1–65.3%) | 25.3% (25.3–25.4%) | 3.33 (3.32–3.33) | 3.33 (3.32–3.33) | 1.52 (1.52–1.53) | 0.121 (0.121–0.122) | 25667 |
| base (D4C, Db2) | double | 38.3% (38.2–38.4%) | 100.0% (100.0–100.0%) | 32.1% (32.0–32.2%) | 4.24 (4.23–4.24) | 4.24 (4.23–4.24) | 1.94 (1.94–1.95) | 0.011 (0.010–0.012) | 30105 |
| D4C + no-own-point switch | disguise | 58.9% (58.8–59.0%) | 68.9% (68.8–69.0%) | 25.4% (25.3–25.5%) | 3.94 (3.93–3.95) | 3.94 (3.93–3.95) | 1.65 (1.65–1.65) | 0.017 (0.015–0.019) | 28056 |
| D4C + no-own-point switch | double | 37.9% (37.8–38.1%) | 100.0% (100.0–100.0%) | 31.3% (31.2–31.4%) | 4.54 (4.53–4.56) | 4.54 (4.53–4.56) | 1.90 (1.90–1.91) | 0.048 (0.047–0.049) | 30977 |
| Disguise 4 rare | disguise | 24.9% (24.8–24.9%) | 62.2% (62.1–62.5%) | 40.0% (39.8–40.2%) | 2.12 (2.11–2.13) | 2.12 (2.11–2.13) | 0.78 (0.77–0.78) | 0.068 (0.067–0.070) | 20657 |
| Disguise 4 rare | double | 43.8% (43.6–44.0%) | 100.0% (100.0–100.0%) | 35.7% (35.5–35.8%) | 5.35 (5.33–5.36) | 5.35 (5.33–5.36) | 1.96 (1.96–1.96) | 0.017 (0.017–0.019) | 34388 |
| Disguise 3 rare | disguise | 20.6% (20.5–20.6%) | 71.7% (71.5–72.0%) | 45.2% (45.1–45.4%) | 2.27 (2.26–2.28) | 2.27 (2.26–2.28) | 0.81 (0.81–0.81) | 0.076 (0.075–0.077) | 22005 |
| Disguise 3 rare | double | 43.6% (43.4–43.7%) | 100.0% (100.0–100.0%) | 38.3% (38.2–38.4%) | 5.68 (5.66–5.69) | 5.68 (5.66–5.69) | 2.02 (2.02–2.02) | 0.020 (0.018–0.022) | 37312 |
| Disguise 5 | disguise | 62.4% (62.4–62.5%) | 52.8% (52.6–53.0%) | 21.1% (21.1–21.2%) | 2.40 (2.39–2.41) | 2.40 (2.39–2.41) | 1.05 (1.05–1.05) | 0.115 (0.113–0.117) | 19554 |
| Disguise 5 | double | 37.6% (37.5–37.8%) | 100.0% (100.0–100.0%) | 34.8% (34.8–34.9%) | 4.52 (4.50–4.54) | 4.52 (4.50–4.54) | 1.98 (1.98–1.99) | 0.014 (0.012–0.016) | 31347 |
| Double 3 | disguise | 58.1% (58.0–58.3%) | 65.8% (65.7–65.9%) | 25.7% (25.6–25.7%) | 3.45 (3.44–3.46) | 3.45 (3.44–3.46) | 1.68 (1.68–1.68) | 0.131 (0.128–0.135) | 26113 |
| Double 3 | double | 49.6% (49.5–49.8%) | 86.7% (86.7–86.8%) | 22.3% (22.2–22.5%) | 3.37 (3.36–3.38) | 3.37 (3.36–3.38) | 1.64 (1.64–1.65) | 0.028 (0.026–0.029) | 25239 |
| Double 4 | disguise | 57.0% (56.9–57.2%) | 66.1% (66.1–66.1%) | 26.6% (26.5–26.6%) | 3.59 (3.59–3.60) | 3.59 (3.59–3.60) | 1.80 (1.80–1.81) | 0.128 (0.126–0.129) | 27209 |
| Double 4 | double | 59.8% (59.7–59.8%) | 75.7% (75.6–75.7%) | 15.9% (15.8–16.0%) | 2.58 (2.58–2.59) | 2.58 (2.58–2.59) | 1.29 (1.29–1.30) | 0.055 (0.051–0.057) | 18754 |
| Best pair (D4C+switch, Db3) | disguise | 58.7% (58.5–58.8%) | 69.7% (69.6–69.9%) | 25.7% (25.6–25.7%) | 4.12 (4.11–4.15) | 4.12 (4.11–4.15) | 1.82 (1.82–1.83) | 0.028 (0.026–0.030) | 28680 |
| Best pair (D4C+switch, Db3) | double | 49.8% (49.7–49.9%) | 88.2% (88.1–88.2%) | 21.4% (21.3–21.4%) | 3.69 (3.67–3.70) | 3.69 (3.67–3.70) | 1.63 (1.62–1.64) | 0.067 (0.066–0.069) | 26335 |
| Final set db5a45b | disguise | 22.0% (21.9–22.1%) | 71.0% (70.9–71.2%) | 53.1% (53.1–53.2%) | 2.87 (2.86–2.87) | 2.87 (2.86–2.87) | 0.97 (0.97–0.97) | 0.048 (0.046–0.050) | 26697 |
| Final set db5a45b | double | 60.3% (60.2–60.4%) | 86.4% (86.4–86.5%) | 34.1% (34.1–34.2%) | 6.15 (6.14–6.15) | 6.15 (6.14–6.15) | 2.07 (2.07–2.08) | 0.014 (0.011–0.015) | 35771 |

#### All-card plays/game (active; Shield/Mirror use triggers)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame | shield trig | mirror trig |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 1.92 | 2.45 | 0.00 | 4.24 | 2.11 | 2.07 | 1.28 | 0.00 | 3.33 | 1.35 | 2.22 (2.21–2.23) | 0.85 (0.85–0.86) |
| D4C + no-own-point switch | 2.08 | 2.57 | 0.00 | 4.54 | 2.25 | 2.22 | 1.39 | 0.00 | 3.94 | 1.53 | 2.37 (2.36–2.38) | 0.96 (0.95–0.97) |
| Disguise 4 rare | 2.60 | 3.13 | 0.00 | 5.35 | 2.75 | 2.72 | 1.86 | 0.00 | 2.12 | 2.32 | 3.23 (3.21–3.23) | 1.22 (1.21–1.22) |
| Disguise 3 rare | 2.61 | 3.15 | 0.00 | 5.68 | 2.79 | 2.77 | 1.86 | 0.00 | 2.27 | 2.46 | 3.27 (3.26–3.28) | 1.24 (1.24–1.25) |
| Disguise 5 | 2.11 | 2.58 | 0.00 | 4.52 | 2.26 | 2.21 | 1.52 | 0.00 | 2.40 | 1.83 | 2.41 (2.39–2.43) | 0.93 (0.92–0.94) |
| Double 3 | 1.83 | 2.48 | 0.00 | 3.37 | 2.02 | 1.98 | 1.11 | 0.00 | 3.45 | 1.39 | 2.13 (2.12–2.14) | 0.77 (0.76–0.77) |
| Double 4 | 1.81 | 2.51 | 0.00 | 2.58 | 2.04 | 1.98 | 1.19 | 0.00 | 3.59 | 1.45 | 2.07 (2.05–2.08) | 0.72 (0.72–0.73) |
| Best pair (D4C+switch, Db3) | 1.97 | 2.61 | 0.00 | 3.69 | 2.16 | 2.12 | 1.22 | 0.00 | 4.12 | 1.59 | 2.27 (2.26–2.28) | 0.86 (0.85–0.87) |
| Final set db5a45b | 2.77 | 3.97 | 0.00 | 6.15 | 3.00 | 2.97 | 2.33 | 0.00 | 2.87 | 3.01 | 1.23 (1.22–1.23) | 1.34 (1.33–1.34) |

#### Per N outcomes
| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 3 | 6.62 (6.59–6.63) | 0.764 (0.757–0.775) | 0.333 | 0.080 (0.077–0.083) | 0.167 | 19.4% (19.4–19.4%) |
| base (D4C, Db2) | 4 | 6.82 (6.79–6.86) | 0.550 (0.538–0.559) | 0.250 | 0.120 (0.110–0.128) | 0.125 | 48.3% (47.2–49.5%) |
| base (D4C, Db2) | 5 | 6.56 (6.53–6.58) | 0.485 (0.482–0.487) | 0.200 | 0.076 (0.073–0.079) | 0.100 | 51.6% (51.1–52.0%) |
| base (D4C, Db2) | 6 | 6.29 (6.27–6.31) | 0.441 (0.434–0.447) | 0.167 | 0.063 (0.061–0.064) | 0.083 | 55.9% (53.8–57.5%) |
| base (D4C, Db2) | 7 | 6.03 (6.01–6.04) | 0.376 (0.362–0.395) | 0.143 | 0.051 (0.049–0.054) | 0.071 | 59.1% (58.1–60.9%) |
| base (D4C, Db2) | 8 | 5.87 (5.87–5.88) | 0.308 (0.300–0.317) | 0.125 | 0.049 (0.047–0.050) | 0.063 | 63.9% (63.0–65.5%) |
| D4C + no-own-point switch | 3 | 6.62 (6.59–6.63) | 0.764 (0.757–0.775) | 0.333 | 0.080 (0.077–0.083) | 0.167 | 19.4% (19.4–19.4%) |
| D4C + no-own-point switch | 4 | 7.69 (7.66–7.75) | 0.614 (0.611–0.619) | 0.250 | 0.068 (0.066–0.072) | 0.125 | 37.5% (36.5–38.9%) |
| D4C + no-own-point switch | 5 | 7.34 (7.31–7.37) | 0.576 (0.573–0.582) | 0.200 | 0.031 (0.029–0.035) | 0.100 | 41.8% (41.1–43.1%) |
| D4C + no-own-point switch | 6 | 7.07 (7.03–7.10) | 0.554 (0.548–0.560) | 0.167 | 0.026 (0.024–0.027) | 0.083 | 44.9% (44.1–45.3%) |
| D4C + no-own-point switch | 7 | 6.75 (6.73–6.77) | 0.493 (0.487–0.502) | 0.143 | 0.017 (0.014–0.022) | 0.071 | 48.4% (48.0–48.8%) |
| D4C + no-own-point switch | 8 | 6.57 (6.55–6.58) | 0.407 (0.400–0.412) | 0.125 | 0.019 (0.016–0.021) | 0.063 | 53.8% (52.9–54.4%) |
| Disguise 4 rare | 3 | 6.55 (6.55–6.56) | 0.762 (0.755–0.767) | 0.333 | 0.087 (0.083–0.092) | 0.167 | 22.4% (21.3–23.3%) |
| Disguise 4 rare | 4 | 6.65 (6.63–6.68) | 0.587 (0.581–0.596) | 0.250 | 0.087 (0.080–0.093) | 0.125 | 38.7% (38.4–39.1%) |
| Disguise 4 rare | 5 | 6.44 (6.43–6.46) | 0.532 (0.526–0.537) | 0.200 | 0.056 (0.052–0.061) | 0.100 | 42.9% (41.9–43.5%) |
| Disguise 4 rare | 6 | 6.21 (6.19–6.24) | 0.510 (0.507–0.513) | 0.167 | 0.039 (0.034–0.042) | 0.083 | 47.0% (46.5–47.3%) |
| Disguise 4 rare | 7 | 6.01 (6.00–6.02) | 0.438 (0.431–0.444) | 0.143 | 0.029 (0.026–0.031) | 0.071 | 49.9% (49.8–50.2%) |
| Disguise 4 rare | 8 | 5.91 (5.90–5.93) | 0.381 (0.374–0.389) | 0.125 | 0.029 (0.027–0.030) | 0.063 | 55.9% (55.0–56.9%) |
| Disguise 3 rare | 3 | 6.55 (6.54–6.57) | 0.765 (0.759–0.768) | 0.333 | 0.087 (0.084–0.091) | 0.167 | 22.7% (21.6–23.7%) |
| Disguise 3 rare | 4 | 6.63 (6.58–6.66) | 0.580 (0.574–0.591) | 0.250 | 0.099 (0.095–0.103) | 0.125 | 38.5% (37.1–39.3%) |
| Disguise 3 rare | 5 | 6.40 (6.38–6.41) | 0.521 (0.515–0.525) | 0.200 | 0.059 (0.057–0.060) | 0.100 | 42.5% (41.6–43.1%) |
| Disguise 3 rare | 6 | 6.20 (6.18–6.23) | 0.502 (0.497–0.509) | 0.167 | 0.044 (0.043–0.045) | 0.083 | 45.3% (44.9–45.6%) |
| Disguise 3 rare | 7 | 5.98 (5.97–5.99) | 0.415 (0.408–0.424) | 0.143 | 0.036 (0.034–0.038) | 0.071 | 48.6% (46.5–50.4%) |
| Disguise 3 rare | 8 | 5.86 (5.84–5.88) | 0.377 (0.366–0.387) | 0.125 | 0.034 (0.028–0.037) | 0.063 | 55.2% (54.1–56.2%) |
| Disguise 5 | 3 | 6.61 (6.59–6.63) | 0.768 (0.762–0.773) | 0.333 | 0.083 (0.078–0.090) | 0.167 | 19.1% (18.1–20.0%) |
| Disguise 5 | 4 | 6.77 (6.77–6.78) | 0.595 (0.582–0.607) | 0.250 | 0.110 (0.107–0.112) | 0.125 | 44.4% (43.8–45.4%) |
| Disguise 5 | 5 | 6.59 (6.57–6.61) | 0.479 (0.469–0.485) | 0.200 | 0.075 (0.072–0.078) | 0.100 | 50.0% (49.5–50.7%) |
| Disguise 5 | 6 | 6.26 (6.24–6.28) | 0.475 (0.466–0.486) | 0.167 | 0.055 (0.054–0.056) | 0.083 | 51.8% (51.4–52.4%) |
| Disguise 5 | 7 | 6.03 (6.02–6.04) | 0.427 (0.418–0.435) | 0.143 | 0.044 (0.039–0.047) | 0.071 | 55.6% (54.9–57.0%) |
| Disguise 5 | 8 | 5.90 (5.89–5.92) | 0.321 (0.312–0.332) | 0.125 | 0.049 (0.047–0.052) | 0.063 | 60.6% (60.2–60.9%) |
| Double 3 | 3 | 6.65 (6.64–6.66) | 0.771 (0.759–0.781) | 0.333 | 0.084 (0.079–0.089) | 0.167 | 19.7% (19.1–20.6%) |
| Double 3 | 4 | 6.92 (6.90–6.95) | 0.559 (0.548–0.565) | 0.250 | 0.131 (0.129–0.133) | 0.125 | 47.7% (46.6–48.7%) |
| Double 3 | 5 | 6.66 (6.64–6.70) | 0.475 (0.463–0.486) | 0.200 | 0.091 (0.086–0.100) | 0.100 | 52.8% (52.0–53.6%) |
| Double 3 | 6 | 6.40 (6.39–6.40) | 0.451 (0.445–0.460) | 0.167 | 0.068 (0.065–0.071) | 0.083 | 55.5% (54.5–56.6%) |
| Double 3 | 7 | 6.20 (6.17–6.25) | 0.342 (0.326–0.351) | 0.143 | 0.058 (0.052–0.066) | 0.071 | 59.6% (57.7–61.5%) |
| Double 3 | 8 | 5.97 (5.96–5.98) | 0.272 (0.266–0.279) | 0.125 | 0.056 (0.054–0.058) | 0.063 | 62.1% (61.7–62.8%) |
| Double 4 | 3 | 6.67 (6.66–6.68) | 0.778 (0.767–0.785) | 0.333 | 0.093 (0.085–0.098) | 0.167 | 22.9% (22.4–23.5%) |
| Double 4 | 4 | 7.01 (6.98–7.07) | 0.576 (0.561–0.587) | 0.250 | 0.131 (0.116–0.145) | 0.125 | 48.8% (48.2–49.6%) |
| Double 4 | 5 | 6.88 (6.87–6.89) | 0.456 (0.438–0.477) | 0.200 | 0.090 (0.081–0.099) | 0.100 | 55.2% (52.9–56.8%) |
| Double 4 | 6 | 6.61 (6.60–6.62) | 0.391 (0.371–0.406) | 0.167 | 0.077 (0.071–0.081) | 0.083 | 57.9% (56.8–59.2%) |
| Double 4 | 7 | 6.33 (6.30–6.35) | 0.331 (0.327–0.334) | 0.143 | 0.061 (0.059–0.065) | 0.071 | 61.7% (60.9–62.3%) |
| Double 4 | 8 | 6.12 (6.10–6.13) | 0.271 (0.269–0.274) | 0.125 | 0.058 (0.058–0.059) | 0.063 | 64.6% (63.7–65.3%) |
| Best pair (D4C+switch, Db3) | 3 | 6.65 (6.64–6.66) | 0.771 (0.759–0.781) | 0.333 | 0.084 (0.079–0.089) | 0.167 | 19.7% (19.1–20.6%) |
| Best pair (D4C+switch, Db3) | 4 | 7.84 (7.83–7.84) | 0.661 (0.646–0.680) | 0.250 | 0.065 (0.060–0.074) | 0.125 | 37.5% (36.4–38.4%) |
| Best pair (D4C+switch, Db3) | 5 | 7.54 (7.53–7.56) | 0.602 (0.594–0.612) | 0.200 | 0.041 (0.041–0.043) | 0.100 | 40.9% (40.3–41.9%) |
| Best pair (D4C+switch, Db3) | 6 | 7.18 (7.16–7.20) | 0.580 (0.572–0.587) | 0.167 | 0.031 (0.030–0.033) | 0.083 | 45.0% (44.9–45.3%) |
| Best pair (D4C+switch, Db3) | 7 | 7.03 (6.99–7.08) | 0.441 (0.432–0.455) | 0.143 | 0.026 (0.024–0.027) | 0.071 | 49.8% (49.0–50.7%) |
| Best pair (D4C+switch, Db3) | 8 | 6.79 (6.77–6.81) | 0.363 (0.356–0.374) | 0.125 | 0.030 (0.029–0.031) | 0.063 | 54.7% (53.3–55.8%) |
| Final set db5a45b | 3 | 6.53 (6.52–6.55) | 0.779 (0.766–0.798) | 0.333 | 0.103 (0.095–0.108) | 0.167 | 27.4% (27.0–27.7%) |
| Final set db5a45b | 4 | 6.67 (6.65–6.70) | 0.589 (0.574–0.598) | 0.250 | 0.120 (0.110–0.129) | 0.125 | 45.2% (43.9–47.0%) |
| Final set db5a45b | 5 | 6.45 (6.42–6.47) | 0.577 (0.569–0.582) | 0.200 | 0.068 (0.065–0.070) | 0.100 | 47.4% (46.2–49.1%) |
| Final set db5a45b | 6 | 6.32 (6.31–6.35) | 0.487 (0.473–0.500) | 0.167 | 0.056 (0.049–0.060) | 0.083 | 51.8% (50.8–53.4%) |
| Final set db5a45b | 7 | 6.09 (6.07–6.11) | 0.399 (0.392–0.403) | 0.143 | 0.042 (0.039–0.047) | 0.071 | 53.5% (53.1–54.1%) |
| Final set db5a45b | 8 | 6.02 (6.01–6.03) | 0.405 (0.398–0.413) | 0.125 | 0.039 (0.037–0.040) | 0.063 | 58.0% (56.3–59.5%) |

#### Max per-N seed spread
base (D4C, Db2): BG 0.0320 LH 0.0187 rounds 0.069 decided 3.7%
D4C + no-own-point switch: BG 0.0180 LH 0.0082 rounds 0.090 decided 2.4%
Disguise 4 rare: BG 0.0150 LH 0.0135 rounds 0.051 decided 1.9%
Disguise 3 rare: BG 0.0210 LH 0.0092 rounds 0.077 decided 3.9%
Disguise 5: BG 0.0245 LH 0.0122 rounds 0.040 decided 2.2%
Double 3: BG 0.0255 LH 0.0135 rounds 0.074 decided 3.8%
Double 4: BG 0.0390 LH 0.0294 rounds 0.085 decided 3.8%
Best pair (D4C+switch, Db3): BG 0.0345 LH 0.0140 rounds 0.093 decided 2.5%
Final set db5a45b: BG 0.0325 LH 0.0183 rounds 0.054 decided 3.2%

### SKILL FULL — MODE ALL

#### Headline (mean over seeds, seed range)
| Variant | rounds | BG | luck | LH | half luck | LH/luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 6.42 (6.41–6.43) | 0.479 (0.476–0.484) | 0.203 | 0.082 (0.080–0.083) | 0.101 | 0.403 (0.394–0.410) | 49.7% (49.3–49.9%) | 13.8% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| D4C + no-own-point switch | 6.99 (6.99–7.00) | 0.552 (0.548–0.554) | 0.203 | 0.050 (0.049–0.050) | 0.101 | 0.245 (0.242–0.248) | 42.3% (42.1–42.6%) | 14.2% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Disguise 4 rare | 6.34 (6.33–6.35) | 0.525 (0.522–0.528) | 0.203 | 0.065 (0.061–0.068) | 0.101 | 0.321 (0.302–0.336) | 44.1% (44.0–44.2%) | 14.3% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Disguise 3 rare | 6.30 (6.29–6.30) | 0.513 (0.510–0.516) | 0.203 | 0.068 (0.065–0.070) | 0.101 | 0.334 (0.322–0.347) | 43.2% (42.9–43.5%) | 13.8% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Disguise 5 | 6.41 (6.41–6.42) | 0.508 (0.507–0.510) | 0.203 | 0.075 (0.074–0.076) | 0.101 | 0.369 (0.365–0.373) | 45.8% (45.6–46.0%) | 14.2% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Double 3 | 6.51 (6.50–6.52) | 0.472 (0.469–0.474) | 0.203 | 0.085 (0.084–0.087) | 0.101 | 0.419 (0.413–0.428) | 50.6% (50.1–51.0%) | 13.6% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Double 4 | 6.64 (6.63–6.65) | 0.476 (0.475–0.478) | 0.203 | 0.089 (0.088–0.091) | 0.101 | 0.441 (0.435–0.447) | 51.8% (51.7–52.0%) | 13.9% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Best pair (D4C+switch, Db3) | 7.13 (7.12–7.14) | 0.549 (0.546–0.551) | 0.203 | 0.054 (0.053–0.057) | 0.101 | 0.268 (0.259–0.282) | 43.8% (43.2–44.1%) | 14.1% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |
| Final set db5a45b | 6.37 (6.37–6.38) | 0.519 (0.518–0.519) | 0.203 | 0.080 (0.080–0.081) | 0.101 | 0.396 (0.394–0.399) | 48.8% (48.4–49.1%) | 15.1% | 0.483 (0.478–0.488) | 0.053 (0.052–0.054) |

#### Paired differences vs base
| Variant - base | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| D4C + no-own-point switch | 0.575 (0.571–0.582) | 0.072 (0.064–0.078) | -0.0322 (-0.0341–-0.0296) | -0.074 (-0.078–-0.072) |
| Disguise 4 rare | -0.077 (-0.084–-0.066) | 0.046 (0.042–0.050) | -0.0167 (-0.0186–-0.0150) | -0.056 (-0.059–-0.052) |
| Disguise 3 rare | -0.118 (-0.132–-0.110) | 0.034 (0.026–0.040) | -0.0140 (-0.0154–-0.0120) | -0.065 (-0.068–-0.063) |
| Disguise 5 | -0.005 (-0.010–0.000) | 0.029 (0.023–0.034) | -0.0070 (-0.0084–-0.0042) | -0.039 (-0.043–-0.033) |
| Double 3 | 0.093 (0.090–0.097) | -0.008 (-0.013–-0.004) | 0.0031 (0.0006–0.0044) | 0.009 (0.003–0.013) |
| Double 4 | 0.225 (0.204–0.237) | -0.003 (-0.007–0.000) | 0.0076 (0.0062–0.0084) | 0.022 (0.020–0.024) |
| Best pair (D4C+switch, Db3) | 0.710 (0.707–0.712) | 0.069 (0.065–0.073) | -0.0274 (-0.0305–-0.0253) | -0.059 (-0.067–-0.051) |
| Final set db5a45b | -0.047 (-0.048–-0.045) | 0.039 (0.035–0.042) | -0.0015 (-0.0032–0.0012) | -0.008 (-0.014–-0.002) |

#### Card win-rate gain (all ten, cards-off delta)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | -0.023 (-0.025–-0.020) | 0.006 (0.004–0.006) | -0.003 (-0.006–-0.000) | 0.020 (0.019–0.021) | -0.027 (-0.029–-0.025) | -0.020 (-0.024–-0.015) | 0.024 (0.017–0.032) | -0.043 (-0.044–-0.042) | 0.103 (0.102–0.104) | -0.017 (-0.019–-0.015) |
| D4C + no-own-point switch | -0.010 (-0.013–-0.006) | -0.023 (-0.025–-0.020) | 0.008 (0.006–0.010) | 0.046 (0.045–0.048) | -0.018 (-0.020–-0.016) | -0.015 (-0.017–-0.011) | 0.031 (0.029–0.033) | -0.014 (-0.016–-0.011) | 0.007 (0.004–0.009) | -0.011 (-0.012–-0.010) |
| Disguise 4 rare | -0.027 (-0.028–-0.027) | -0.018 (-0.022–-0.016) | -0.004 (-0.007–-0.002) | 0.022 (0.020–0.023) | -0.029 (-0.032–-0.026) | -0.025 (-0.030–-0.022) | 0.004 (0.002–0.007) | -0.020 (-0.022–-0.019) | 0.064 (0.062–0.067) | -0.028 (-0.030–-0.026) |
| Disguise 3 rare | -0.031 (-0.033–-0.030) | -0.016 (-0.017–-0.015) | -0.006 (-0.010–-0.003) | 0.021 (0.020–0.023) | -0.032 (-0.034–-0.029) | -0.027 (-0.029–-0.025) | 0.001 (-0.002–0.003) | -0.026 (-0.026–-0.025) | 0.072 (0.068–0.076) | -0.027 (-0.029–-0.025) |
| Disguise 5 | -0.023 (-0.026–-0.020) | -0.006 (-0.009–-0.004) | -0.003 (-0.004–-0.002) | 0.021 (0.021–0.022) | -0.026 (-0.027–-0.024) | -0.020 (-0.021–-0.020) | 0.010 (0.007–0.014) | -0.024 (-0.026–-0.023) | 0.099 (0.097–0.099) | -0.009 (-0.013–-0.004) |
| Double 3 | -0.020 (-0.021–-0.017) | 0.006 (0.004–0.008) | -0.008 (-0.008–-0.006) | 0.030 (0.028–0.034) | -0.023 (-0.024–-0.021) | -0.015 (-0.016–-0.013) | 0.020 (0.017–0.025) | -0.059 (-0.059–-0.058) | 0.110 (0.108–0.111) | -0.015 (-0.017–-0.014) |
| Double 4 | -0.025 (-0.026–-0.023) | 0.008 (0.006–0.012) | -0.011 (-0.014–-0.007) | 0.034 (0.032–0.036) | -0.024 (-0.024–-0.023) | -0.017 (-0.020–-0.013) | 0.019 (0.016–0.022) | -0.052 (-0.053–-0.050) | 0.111 (0.108–0.114) | -0.016 (-0.018–-0.012) |
| Best pair (D4C+switch, Db3) | -0.005 (-0.006–-0.003) | -0.019 (-0.021–-0.017) | 0.005 (0.004–0.006) | 0.058 (0.057–0.060) | -0.013 (-0.015–-0.010) | -0.011 (-0.013–-0.009) | 0.027 (0.024–0.030) | -0.031 (-0.032–-0.029) | 0.015 (0.014–0.015) | -0.009 (-0.013–-0.007) |
| Final set db5a45b | -0.028 (-0.031–-0.026) | -0.024 (-0.025–-0.024) | -0.018 (-0.024–-0.011) | 0.016 (0.014–0.018) | -0.027 (-0.028–-0.025) | -0.019 (-0.020–-0.018) | 0.002 (0.000–0.003) | -0.013 (-0.016–-0.010) | 0.041 (0.041–0.043) | -0.012 (-0.013–-0.011) |

#### Disguise and Double: held / playable / played
| Variant | Card | held% | playable/held | played/playable | plays/game | uses/game | ratioUses | gain | used |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | disguise | 59.2% (59.0–59.3%) | 54.8% (54.7–54.9%) | 28.5% (28.4–28.6%) | 3.21 (3.20–3.22) | 3.21 (3.20–3.22) | 1.40 (1.39–1.40) | 0.103 (0.102–0.104) | 26401 |
| base (D4C, Db2) | double | 37.4% (37.4–37.6%) | 100.0% (100.0–100.0%) | 35.2% (35.1–35.3%) | 4.57 (4.55–4.59) | 4.57 (4.55–4.59) | 1.99 (1.98–2.00) | 0.020 (0.019–0.021) | 32229 |
| D4C + no-own-point switch | disguise | 59.7% (59.6–59.8%) | 57.6% (57.6–57.7%) | 28.6% (28.5–28.6%) | 3.74 (3.74–3.75) | 3.74 (3.74–3.75) | 1.50 (1.50–1.50) | 0.007 (0.004–0.009) | 28656 |
| D4C + no-own-point switch | double | 37.2% (37.1–37.4%) | 100.0% (100.0–100.0%) | 34.4% (34.3–34.5%) | 4.88 (4.86–4.90) | 4.88 (4.86–4.90) | 1.96 (1.94–1.96) | 0.046 (0.045–0.048) | 33208 |
| Disguise 4 rare | disguise | 25.8% (25.6–26.0%) | 53.3% (53.3–53.4%) | 42.3% (42.2–42.4%) | 2.00 (1.98–2.02) | 2.00 (1.98–2.02) | 0.72 (0.71–0.73) | 0.064 (0.062–0.067) | 19927 |
| Disguise 4 rare | double | 43.1% (42.9–43.2%) | 100.0% (100.0–100.0%) | 38.0% (37.9–38.1%) | 5.63 (5.59–5.65) | 5.63 (5.59–5.65) | 2.03 (2.02–2.04) | 0.022 (0.020–0.023) | 36299 |
| Disguise 3 rare | disguise | 21.7% (21.5–21.8%) | 61.4% (61.2–61.6%) | 47.9% (47.7–48.0%) | 2.17 (2.16–2.18) | 2.17 (2.16–2.18) | 0.76 (0.76–0.77) | 0.072 (0.068–0.076) | 21343 |
| Disguise 3 rare | double | 42.8% (42.6–42.9%) | 100.0% (100.0–100.0%) | 40.6% (40.5–40.7%) | 5.93 (5.89–5.97) | 5.93 (5.89–5.97) | 2.09 (2.08–2.10) | 0.021 (0.020–0.023) | 39143 |
| Disguise 5 | disguise | 62.9% (62.9–63.0%) | 44.2% (44.1–44.3%) | 23.2% (23.1–23.3%) | 2.24 (2.23–2.25) | 2.24 (2.23–2.25) | 0.96 (0.95–0.96) | 0.099 (0.097–0.099) | 19602 |
| Disguise 5 | double | 36.9% (36.8–37.0%) | 100.0% (100.0–100.0%) | 37.3% (37.3–37.3%) | 4.78 (4.76–4.80) | 4.78 (4.76–4.80) | 2.04 (2.03–2.04) | 0.021 (0.021–0.022) | 33115 |
| Double 3 | disguise | 58.8% (58.7–58.8%) | 55.3% (55.2–55.3%) | 29.1% (29.1–29.2%) | 3.34 (3.34–3.34) | 3.34 (3.34–3.34) | 1.53 (1.53–1.54) | 0.110 (0.108–0.111) | 26950 |
| Double 3 | double | 48.7% (48.6–48.8%) | 86.5% (86.5–86.5%) | 25.8% (25.7–26.0%) | 3.84 (3.83–3.86) | 3.84 (3.83–3.86) | 1.76 (1.76–1.77) | 0.030 (0.028–0.034) | 28564 |
| Double 4 | disguise | 57.8% (57.6–57.8%) | 55.6% (55.5–55.7%) | 30.1% (30.0–30.2%) | 3.49 (3.48–3.49) | 3.49 (3.48–3.49) | 1.64 (1.63–1.64) | 0.111 (0.108–0.114) | 27972 |
| Double 4 | double | 58.7% (58.7–58.8%) | 75.4% (75.3–75.5%) | 19.9% (19.8–20.0%) | 3.17 (3.14–3.20) | 3.17 (3.14–3.20) | 1.49 (1.48–1.50) | 0.034 (0.032–0.036) | 24685 |
| Best pair (D4C+switch, Db3) | disguise | 59.3% (59.3–59.4%) | 58.3% (58.2–58.3%) | 29.1% (29.1–29.1%) | 3.92 (3.91–3.93) | 3.92 (3.91–3.93) | 1.65 (1.64–1.65) | 0.015 (0.014–0.015) | 29376 |
| Best pair (D4C+switch, Db3) | double | 48.9% (48.8–48.9%) | 87.9% (87.8–87.9%) | 24.9% (24.8–25.0%) | 4.17 (4.15–4.19) | 4.17 (4.15–4.19) | 1.75 (1.75–1.76) | 0.058 (0.057–0.060) | 29838 |
| Final set db5a45b | disguise | 23.1% (22.9–23.2%) | 61.0% (60.9–61.0%) | 56.8% (56.7–56.9%) | 2.77 (2.75–2.78) | 2.77 (2.75–2.78) | 0.91 (0.91–0.92) | 0.041 (0.041–0.043) | 26245 |
| Final set db5a45b | double | 59.7% (59.6–59.7%) | 86.3% (86.3–86.4%) | 36.8% (36.7–36.9%) | 6.57 (6.54–6.59) | 6.57 (6.54–6.59) | 2.17 (2.16–2.18) | 0.016 (0.014–0.018) | 38583 |

#### All-card plays/game (active; Shield/Mirror use triggers)
| Variant | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame | shield trig | mirror trig |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 1.81 | 2.79 | 0.00 | 4.57 | 2.25 | 2.15 | 1.11 | 0.00 | 3.21 | 1.77 | 2.37 (2.37–2.38) | 0.94 (0.93–0.94) |
| D4C + no-own-point switch | 1.95 | 2.93 | 0.00 | 4.88 | 2.39 | 2.30 | 1.21 | 0.00 | 3.74 | 1.99 | 2.54 (2.53–2.55) | 1.04 (1.04–1.05) |
| Disguise 4 rare | 2.45 | 3.46 | 0.00 | 5.63 | 2.78 | 2.73 | 1.63 | 0.00 | 2.00 | 2.45 | 3.30 (3.29–3.31) | 1.28 (1.28–1.30) |
| Disguise 3 rare | 2.47 | 3.47 | 0.00 | 5.93 | 2.79 | 2.76 | 1.63 | 0.00 | 2.17 | 2.53 | 3.34 (3.33–3.35) | 1.30 (1.29–1.31) |
| Disguise 5 | 1.99 | 2.91 | 0.00 | 4.78 | 2.34 | 2.26 | 1.35 | 0.00 | 2.24 | 2.07 | 2.51 (2.50–2.52) | 1.01 (1.00–1.02) |
| Double 3 | 1.72 | 2.80 | 0.00 | 3.84 | 2.15 | 2.04 | 0.95 | 0.00 | 3.34 | 1.81 | 2.27 (2.27–2.27) | 0.84 (0.83–0.86) |
| Double 4 | 1.68 | 2.82 | 0.00 | 3.17 | 2.16 | 2.05 | 1.02 | 0.00 | 3.49 | 1.90 | 2.20 (2.20–2.21) | 0.80 (0.79–0.81) |
| Best pair (D4C+switch, Db3) | 1.85 | 2.94 | 0.00 | 4.17 | 2.28 | 2.18 | 1.05 | 0.00 | 3.92 | 2.05 | 2.42 (2.42–2.43) | 0.94 (0.93–0.94) |
| Final set db5a45b | 2.61 | 4.34 | 0.00 | 6.57 | 3.02 | 3.00 | 2.22 | 0.00 | 2.77 | 3.04 | 1.27 (1.27–1.28) | 1.41 (1.40–1.43) |

#### Per N outcomes
| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 3 | 6.81 (6.79–6.82) | 0.747 (0.746–0.750) | 0.333 | 0.139 (0.136–0.141) | 0.167 | 24.2% (23.9–24.6%) |
| base (D4C, Db2) | 4 | 6.81 (6.77–6.85) | 0.550 (0.541–0.555) | 0.250 | 0.125 (0.120–0.131) | 0.125 | 44.8% (43.5–45.8%) |
| base (D4C, Db2) | 5 | 6.55 (6.52–6.57) | 0.501 (0.494–0.513) | 0.200 | 0.068 (0.064–0.072) | 0.100 | 50.9% (50.2–51.7%) |
| base (D4C, Db2) | 6 | 6.35 (6.34–6.37) | 0.408 (0.399–0.416) | 0.167 | 0.062 (0.058–0.066) | 0.083 | 56.4% (55.4–57.4%) |
| base (D4C, Db2) | 7 | 6.08 (6.05–6.09) | 0.365 (0.363–0.368) | 0.143 | 0.051 (0.046–0.056) | 0.071 | 58.5% (57.3–59.7%) |
| base (D4C, Db2) | 8 | 5.90 (5.88–5.93) | 0.305 (0.293–0.313) | 0.125 | 0.047 (0.042–0.057) | 0.063 | 63.2% (62.9–63.6%) |
| D4C + no-own-point switch | 3 | 6.81 (6.79–6.82) | 0.747 (0.746–0.750) | 0.333 | 0.139 (0.136–0.141) | 0.167 | 24.2% (23.9–24.6%) |
| D4C + no-own-point switch | 4 | 7.53 (7.51–7.55) | 0.612 (0.601–0.623) | 0.250 | 0.063 (0.056–0.067) | 0.125 | 38.1% (37.8–38.5%) |
| D4C + no-own-point switch | 5 | 7.27 (7.24–7.29) | 0.583 (0.578–0.588) | 0.200 | 0.032 (0.032–0.033) | 0.100 | 41.7% (40.7–42.4%) |
| D4C + no-own-point switch | 6 | 7.05 (7.03–7.07) | 0.496 (0.485–0.505) | 0.167 | 0.027 (0.024–0.031) | 0.083 | 46.4% (45.4–47.4%) |
| D4C + no-own-point switch | 7 | 6.75 (6.70–6.77) | 0.465 (0.453–0.475) | 0.143 | 0.018 (0.017–0.020) | 0.071 | 48.7% (48.0–49.6%) |
| D4C + no-own-point switch | 8 | 6.55 (6.54–6.57) | 0.408 (0.402–0.413) | 0.125 | 0.019 (0.019–0.020) | 0.063 | 54.4% (54.2–54.7%) |
| Disguise 4 rare | 3 | 6.67 (6.66–6.70) | 0.739 (0.725–0.756) | 0.333 | 0.139 (0.129–0.145) | 0.167 | 28.5% (28.2–28.7%) |
| Disguise 4 rare | 4 | 6.67 (6.65–6.69) | 0.592 (0.584–0.596) | 0.250 | 0.099 (0.096–0.101) | 0.125 | 40.0% (39.1–41.1%) |
| Disguise 4 rare | 5 | 6.45 (6.44–6.45) | 0.540 (0.532–0.548) | 0.200 | 0.050 (0.047–0.057) | 0.100 | 42.9% (42.2–44.1%) |
| Disguise 4 rare | 6 | 6.28 (6.26–6.29) | 0.468 (0.463–0.475) | 0.167 | 0.042 (0.039–0.047) | 0.083 | 47.0% (46.5–47.8%) |
| Disguise 4 rare | 7 | 6.05 (6.02–6.09) | 0.419 (0.414–0.425) | 0.143 | 0.031 (0.025–0.035) | 0.071 | 50.2% (48.6–51.1%) |
| Disguise 4 rare | 8 | 5.92 (5.90–5.94) | 0.394 (0.389–0.405) | 0.125 | 0.030 (0.028–0.031) | 0.063 | 55.8% (55.4–56.5%) |
| Disguise 3 rare | 3 | 6.67 (6.64–6.69) | 0.737 (0.725–0.747) | 0.333 | 0.139 (0.133–0.146) | 0.167 | 28.4% (27.5–29.0%) |
| Disguise 3 rare | 4 | 6.63 (6.62–6.65) | 0.598 (0.590–0.603) | 0.250 | 0.097 (0.092–0.105) | 0.125 | 39.3% (37.8–40.8%) |
| Disguise 3 rare | 5 | 6.41 (6.40–6.42) | 0.529 (0.499–0.553) | 0.200 | 0.058 (0.051–0.066) | 0.100 | 42.3% (42.0–42.9%) |
| Disguise 3 rare | 6 | 6.22 (6.20–6.24) | 0.448 (0.442–0.457) | 0.167 | 0.045 (0.044–0.047) | 0.083 | 46.2% (45.5–46.7%) |
| Disguise 3 rare | 7 | 6.00 (5.98–6.02) | 0.392 (0.384–0.400) | 0.143 | 0.034 (0.032–0.038) | 0.071 | 49.1% (48.3–50.0%) |
| Disguise 3 rare | 8 | 5.87 (5.86–5.88) | 0.374 (0.366–0.381) | 0.125 | 0.034 (0.030–0.037) | 0.063 | 53.8% (53.5–54.2%) |
| Disguise 5 | 3 | 6.81 (6.80–6.82) | 0.749 (0.748–0.751) | 0.333 | 0.135 (0.134–0.138) | 0.167 | 24.0% (23.2–24.8%) |
| Disguise 5 | 4 | 6.76 (6.73–6.79) | 0.591 (0.586–0.595) | 0.250 | 0.098 (0.086–0.105) | 0.125 | 38.8% (37.9–39.6%) |
| Disguise 5 | 5 | 6.59 (6.57–6.62) | 0.499 (0.490–0.509) | 0.200 | 0.072 (0.066–0.076) | 0.100 | 47.4% (47.0–47.6%) |
| Disguise 5 | 6 | 6.32 (6.30–6.33) | 0.473 (0.471–0.476) | 0.167 | 0.056 (0.049–0.060) | 0.083 | 51.0% (50.7–51.3%) |
| Disguise 5 | 7 | 6.08 (6.05–6.11) | 0.406 (0.398–0.417) | 0.143 | 0.043 (0.041–0.046) | 0.071 | 54.0% (53.2–55.1%) |
| Disguise 5 | 8 | 5.92 (5.90–5.93) | 0.331 (0.325–0.334) | 0.125 | 0.045 (0.040–0.049) | 0.063 | 59.5% (58.7–60.3%) |
| Double 3 | 3 | 6.83 (6.82–6.84) | 0.732 (0.722–0.745) | 0.333 | 0.137 (0.131–0.145) | 0.167 | 26.7% (25.6–27.5%) |
| Double 3 | 4 | 6.91 (6.90–6.93) | 0.554 (0.553–0.555) | 0.250 | 0.119 (0.113–0.123) | 0.125 | 46.3% (45.6–46.6%) |
| Double 3 | 5 | 6.68 (6.65–6.71) | 0.490 (0.482–0.496) | 0.200 | 0.076 (0.073–0.083) | 0.100 | 52.1% (50.9–53.0%) |
| Double 3 | 6 | 6.45 (6.43–6.47) | 0.420 (0.414–0.427) | 0.167 | 0.065 (0.063–0.067) | 0.083 | 55.5% (55.1–55.6%) |
| Double 3 | 7 | 6.18 (6.16–6.21) | 0.344 (0.340–0.349) | 0.143 | 0.058 (0.055–0.060) | 0.071 | 58.8% (58.3–59.3%) |
| Double 3 | 8 | 6.00 (5.99–6.01) | 0.289 (0.279–0.296) | 0.125 | 0.055 (0.053–0.056) | 0.063 | 64.0% (63.1–65.0%) |
| Double 4 | 3 | 6.85 (6.83–6.87) | 0.745 (0.737–0.761) | 0.333 | 0.144 (0.136–0.151) | 0.167 | 29.5% (28.4–31.1%) |
| Double 4 | 4 | 7.04 (7.03–7.06) | 0.582 (0.580–0.586) | 0.250 | 0.128 (0.124–0.132) | 0.125 | 47.3% (46.6–47.9%) |
| Double 4 | 5 | 6.83 (6.81–6.84) | 0.501 (0.498–0.504) | 0.200 | 0.081 (0.077–0.085) | 0.100 | 53.6% (53.2–53.9%) |
| Double 4 | 6 | 6.64 (6.63–6.66) | 0.393 (0.372–0.405) | 0.167 | 0.071 (0.068–0.076) | 0.083 | 57.5% (57.0–57.9%) |
| Double 4 | 7 | 6.34 (6.32–6.37) | 0.347 (0.337–0.359) | 0.143 | 0.058 (0.056–0.059) | 0.071 | 59.9% (58.6–60.7%) |
| Double 4 | 8 | 6.14 (6.13–6.16) | 0.289 (0.281–0.302) | 0.125 | 0.054 (0.051–0.056) | 0.063 | 63.3% (61.9–64.8%) |
| Best pair (D4C+switch, Db3) | 3 | 6.83 (6.82–6.84) | 0.732 (0.722–0.745) | 0.333 | 0.137 (0.131–0.145) | 0.167 | 26.7% (25.6–27.5%) |
| Best pair (D4C+switch, Db3) | 4 | 7.64 (7.61–7.67) | 0.640 (0.637–0.644) | 0.250 | 0.071 (0.065–0.077) | 0.125 | 38.3% (37.3–39.3%) |
| Best pair (D4C+switch, Db3) | 5 | 7.41 (7.37–7.44) | 0.593 (0.591–0.596) | 0.200 | 0.035 (0.032–0.037) | 0.100 | 43.1% (42.4–43.4%) |
| Best pair (D4C+switch, Db3) | 6 | 7.16 (7.15–7.18) | 0.522 (0.509–0.530) | 0.167 | 0.031 (0.027–0.034) | 0.083 | 46.8% (45.9–47.5%) |
| Best pair (D4C+switch, Db3) | 7 | 6.97 (6.95–7.01) | 0.430 (0.418–0.446) | 0.143 | 0.025 (0.023–0.027) | 0.071 | 52.6% (50.0–54.2%) |
| Best pair (D4C+switch, Db3) | 8 | 6.75 (6.74–6.76) | 0.374 (0.366–0.379) | 0.125 | 0.029 (0.025–0.034) | 0.063 | 55.1% (54.3–56.0%) |
| Final set db5a45b | 3 | 6.65 (6.61–6.67) | 0.727 (0.713–0.745) | 0.333 | 0.165 (0.161–0.169) | 0.167 | 37.6% (36.3–38.9%) |
| Final set db5a45b | 4 | 6.65 (6.62–6.67) | 0.573 (0.564–0.580) | 0.250 | 0.119 (0.115–0.124) | 0.125 | 44.4% (43.9–45.0%) |
| Final set db5a45b | 5 | 6.41 (6.40–6.43) | 0.567 (0.559–0.580) | 0.200 | 0.065 (0.062–0.068) | 0.100 | 47.1% (46.8–47.6%) |
| Final set db5a45b | 6 | 6.34 (6.32–6.36) | 0.456 (0.453–0.461) | 0.167 | 0.055 (0.055–0.055) | 0.083 | 51.3% (50.7–52.1%) |
| Final set db5a45b | 7 | 6.13 (6.11–6.16) | 0.390 (0.383–0.404) | 0.143 | 0.041 (0.040–0.043) | 0.071 | 55.1% (54.4–56.3%) |
| Final set db5a45b | 8 | 6.04 (5.99–6.07) | 0.400 (0.399–0.403) | 0.125 | 0.038 (0.036–0.042) | 0.063 | 57.5% (56.5–58.5%) |

#### Max per-N seed spread
base (D4C, Db2): BG 0.0195 LH 0.0157 rounds 0.079 decided 2.4%
D4C + no-own-point switch: BG 0.0230 LH 0.0116 rounds 0.072 decided 2.0%
Disguise 4 rare: BG 0.0310 LH 0.0158 rounds 0.065 decided 2.5%
Disguise 3 rare: BG 0.0535 LH 0.0151 rounds 0.047 decided 3.0%
Disguise 5: BG 0.0200 LH 0.0189 rounds 0.064 decided 1.9%
Double 3: BG 0.0230 LH 0.0137 rounds 0.063 decided 2.1%
Double 4: BG 0.0325 LH 0.0151 rounds 0.042 decided 2.9%
Best pair (D4C+switch, Db3): BG 0.0275 LH 0.0137 rounds 0.074 decided 4.3%
Final set db5a45b: BG 0.0325 LH 0.0091 rounds 0.078 decided 2.7%

### SKILL NARROW — MODE AUTO

#### Headline (mean over seeds, seed range)
| Variant | rounds | BG | luck | LH | half luck | LH/luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 6.54 (6.53–6.54) | 0.336 (0.332–0.342) | 0.203 | 0.112 (0.109–0.115) | 0.101 | 0.551 (0.536–0.567) | 53.2% (52.7–53.8%) | 12.9% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| D4C + no-own-point switch | 7.32 (7.31–7.32) | 0.383 (0.383–0.385) | 0.203 | 0.079 (0.077–0.081) | 0.101 | 0.389 (0.378–0.397) | 46.2% (45.6–46.7%) | 14.2% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Disguise 4 rare | 6.50 (6.49–6.51) | 0.370 (0.368–0.375) | 0.203 | 0.096 (0.094–0.098) | 0.101 | 0.471 (0.465–0.482) | 45.8% (45.6–46.0%) | 13.7% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Disguise 3 rare | 6.45 (6.44–6.45) | 0.365 (0.357–0.370) | 0.203 | 0.097 (0.096–0.100) | 0.101 | 0.479 (0.471–0.491) | 45.0% (44.9–45.1%) | 13.2% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Disguise 5 | 6.57 (6.55–6.58) | 0.352 (0.349–0.357) | 0.203 | 0.111 (0.110–0.113) | 0.101 | 0.548 (0.543–0.555) | 51.3% (50.9–51.9%) | 13.1% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Double 3 | 6.63 (6.62–6.64) | 0.339 (0.332–0.346) | 0.203 | 0.118 (0.116–0.120) | 0.101 | 0.581 (0.569–0.593) | 53.7% (53.5–53.8%) | 12.9% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Double 4 | 6.76 (6.76–6.77) | 0.338 (0.330–0.343) | 0.203 | 0.125 (0.123–0.127) | 0.101 | 0.615 (0.608–0.624) | 55.5% (55.1–56.1%) | 13.1% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Best pair (D4C+switch, Db3) | 7.46 (7.46–7.47) | 0.385 (0.379–0.395) | 0.203 | 0.087 (0.085–0.088) | 0.101 | 0.428 (0.421–0.432) | 46.9% (45.9–47.6%) | 14.2% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |
| Final set db5a45b | 6.50 (6.48–6.51) | 0.369 (0.368–0.370) | 0.203 | 0.114 (0.111–0.118) | 0.101 | 0.562 (0.549–0.581) | 51.2% (50.7–51.5%) | 14.6% | 0.395 (0.392–0.397) | 0.070 (0.069–0.071) |

#### Paired differences vs base
| Variant - base | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| D4C + no-own-point switch | 0.782 (0.780–0.785) | 0.047 (0.043–0.051) | -0.0330 (-0.0360–-0.0312) | -0.069 (-0.074–-0.062) |
| Disguise 4 rare | -0.035 (-0.048–-0.025) | 0.034 (0.033–0.036) | -0.0164 (-0.0208–-0.0139) | -0.074 (-0.081–-0.067) |
| Disguise 3 rare | -0.090 (-0.108–-0.081) | 0.028 (0.023–0.035) | -0.0146 (-0.0196–-0.0121) | -0.082 (-0.089–-0.078) |
| Disguise 5 | 0.031 (0.020–0.041) | 0.016 (0.015–0.017) | -0.0007 (-0.0025–0.0020) | -0.018 (-0.019–-0.017) |
| Double 3 | 0.091 (0.088–0.094) | 0.003 (0.000–0.004) | 0.0060 (0.0025–0.0117) | 0.005 (-0.001–0.011) |
| Double 4 | 0.228 (0.214–0.239) | 0.001 (-0.002–0.008) | 0.0130 (0.0116–0.0157) | 0.024 (0.016–0.031) |
| Best pair (D4C+switch, Db3) | 0.925 (0.920–0.932) | 0.048 (0.044–0.053) | -0.0250 (-0.0277–-0.0210) | -0.062 (-0.079–-0.051) |
| Final set db5a45b | -0.033 (-0.060–-0.018) | 0.033 (0.026–0.037) | 0.0021 (-0.0038–0.0091) | -0.020 (-0.025–-0.011) |

#### Per N outcomes
| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 3 | 7.04 (7.02–7.05) | 0.544 (0.533–0.561) | 0.333 | 0.184 (0.180–0.186) | 0.167 | 24.1% (22.9–25.4%) |
| base (D4C, Db2) | 4 | 6.94 (6.91–6.98) | 0.411 (0.399–0.424) | 0.250 | 0.149 (0.138–0.157) | 0.125 | 49.5% (48.4–51.4%) |
| base (D4C, Db2) | 5 | 6.64 (6.60–6.70) | 0.367 (0.363–0.374) | 0.200 | 0.110 (0.102–0.125) | 0.100 | 55.8% (54.9–56.6%) |
| base (D4C, Db2) | 6 | 6.45 (6.44–6.45) | 0.296 (0.289–0.304) | 0.167 | 0.092 (0.090–0.095) | 0.083 | 59.8% (59.3–60.3%) |
| base (D4C, Db2) | 7 | 6.20 (6.20–6.20) | 0.178 (0.173–0.184) | 0.143 | 0.073 (0.067–0.078) | 0.071 | 62.9% (62.4–63.3%) |
| base (D4C, Db2) | 8 | 5.96 (5.95–5.98) | 0.221 (0.214–0.226) | 0.125 | 0.065 (0.064–0.066) | 0.063 | 66.7% (66.0–67.8%) |
| D4C + no-own-point switch | 3 | 7.04 (7.02–7.05) | 0.544 (0.533–0.561) | 0.333 | 0.184 (0.180–0.186) | 0.167 | 24.1% (22.9–25.4%) |
| D4C + no-own-point switch | 4 | 7.97 (7.94–8.02) | 0.466 (0.455–0.477) | 0.250 | 0.096 (0.085–0.109) | 0.125 | 41.8% (41.5–42.2%) |
| D4C + no-own-point switch | 5 | 7.61 (7.58–7.66) | 0.438 (0.425–0.450) | 0.200 | 0.064 (0.062–0.066) | 0.100 | 47.6% (45.2–49.3%) |
| D4C + no-own-point switch | 6 | 7.41 (7.40–7.42) | 0.365 (0.357–0.371) | 0.167 | 0.051 (0.046–0.057) | 0.083 | 52.8% (51.7–53.5%) |
| D4C + no-own-point switch | 7 | 7.09 (7.06–7.11) | 0.218 (0.210–0.224) | 0.143 | 0.045 (0.041–0.047) | 0.071 | 55.2% (52.6–56.6%) |
| D4C + no-own-point switch | 8 | 6.80 (6.79–6.82) | 0.268 (0.265–0.273) | 0.125 | 0.035 (0.033–0.036) | 0.063 | 55.8% (55.3–56.8%) |
| Disguise 4 rare | 3 | 6.93 (6.90–6.95) | 0.556 (0.544–0.563) | 0.333 | 0.192 (0.184–0.198) | 0.167 | 28.3% (27.7–29.1%) |
| Disguise 4 rare | 4 | 6.78 (6.74–6.81) | 0.435 (0.426–0.440) | 0.250 | 0.125 (0.120–0.135) | 0.125 | 40.2% (39.1–41.1%) |
| Disguise 4 rare | 5 | 6.58 (6.55–6.60) | 0.420 (0.415–0.424) | 0.200 | 0.085 (0.085–0.086) | 0.100 | 45.5% (44.6–46.6%) |
| Disguise 4 rare | 6 | 6.41 (6.40–6.41) | 0.347 (0.340–0.354) | 0.167 | 0.068 (0.065–0.071) | 0.083 | 49.2% (47.9–50.7%) |
| Disguise 4 rare | 7 | 6.22 (6.21–6.24) | 0.180 (0.172–0.186) | 0.143 | 0.056 (0.054–0.057) | 0.071 | 53.9% (53.0–55.3%) |
| Disguise 4 rare | 8 | 6.09 (6.06–6.13) | 0.282 (0.277–0.287) | 0.125 | 0.047 (0.043–0.049) | 0.063 | 57.6% (56.9–58.1%) |
| Disguise 3 rare | 3 | 6.93 (6.90–6.95) | 0.558 (0.550–0.565) | 0.333 | 0.195 (0.184–0.206) | 0.167 | 28.4% (27.8–29.5%) |
| Disguise 3 rare | 4 | 6.76 (6.72–6.79) | 0.432 (0.422–0.442) | 0.250 | 0.130 (0.122–0.140) | 0.125 | 39.5% (39.0–40.3%) |
| Disguise 3 rare | 5 | 6.51 (6.48–6.53) | 0.411 (0.402–0.423) | 0.200 | 0.086 (0.075–0.097) | 0.100 | 44.5% (43.5–45.3%) |
| Disguise 3 rare | 6 | 6.35 (6.31–6.38) | 0.336 (0.320–0.353) | 0.167 | 0.068 (0.065–0.073) | 0.083 | 49.0% (48.3–50.0%) |
| Disguise 3 rare | 7 | 6.14 (6.14–6.15) | 0.177 (0.173–0.182) | 0.143 | 0.058 (0.057–0.058) | 0.071 | 52.9% (52.0–53.4%) |
| Disguise 3 rare | 8 | 5.99 (5.98–6.00) | 0.274 (0.268–0.278) | 0.125 | 0.047 (0.046–0.047) | 0.063 | 55.5% (54.1–56.6%) |
| Disguise 5 | 3 | 7.04 (7.02–7.06) | 0.551 (0.541–0.565) | 0.333 | 0.182 (0.179–0.185) | 0.167 | 23.9% (22.8–24.9%) |
| Disguise 5 | 4 | 6.90 (6.88–6.92) | 0.442 (0.424–0.451) | 0.250 | 0.147 (0.139–0.152) | 0.125 | 46.7% (46.0–47.9%) |
| Disguise 5 | 5 | 6.63 (6.60–6.64) | 0.369 (0.358–0.382) | 0.200 | 0.105 (0.100–0.110) | 0.100 | 52.4% (51.7–53.5%) |
| Disguise 5 | 6 | 6.49 (6.46–6.52) | 0.305 (0.294–0.310) | 0.167 | 0.089 (0.085–0.092) | 0.083 | 58.3% (57.6–58.6%) |
| Disguise 5 | 7 | 6.25 (6.25–6.26) | 0.208 (0.200–0.217) | 0.143 | 0.074 (0.067–0.079) | 0.071 | 62.1% (61.4–62.5%) |
| Disguise 5 | 8 | 6.10 (6.08–6.11) | 0.238 (0.231–0.251) | 0.125 | 0.070 (0.068–0.071) | 0.063 | 64.8% (63.6–65.8%) |
| Double 3 | 3 | 7.07 (7.04–7.11) | 0.569 (0.556–0.593) | 0.333 | 0.191 (0.187–0.194) | 0.167 | 25.3% (24.5–25.9%) |
| Double 3 | 4 | 7.03 (7.02–7.04) | 0.429 (0.416–0.444) | 0.250 | 0.159 (0.153–0.164) | 0.125 | 51.4% (50.7–52.1%) |
| Double 3 | 5 | 6.78 (6.75–6.81) | 0.354 (0.345–0.361) | 0.200 | 0.117 (0.115–0.119) | 0.100 | 56.8% (56.2–57.2%) |
| Double 3 | 6 | 6.57 (6.54–6.59) | 0.283 (0.268–0.294) | 0.167 | 0.093 (0.089–0.101) | 0.083 | 60.3% (58.9–61.4%) |
| Double 3 | 7 | 6.27 (6.25–6.30) | 0.185 (0.176–0.193) | 0.143 | 0.078 (0.071–0.084) | 0.071 | 63.1% (62.9–63.3%) |
| Double 3 | 8 | 6.06 (6.03–6.08) | 0.214 (0.207–0.224) | 0.125 | 0.068 (0.063–0.071) | 0.063 | 65.2% (64.1–66.1%) |
| Double 4 | 3 | 7.08 (7.06–7.10) | 0.568 (0.547–0.579) | 0.333 | 0.201 (0.192–0.208) | 0.167 | 29.0% (28.3–29.9%) |
| Double 4 | 4 | 7.24 (7.23–7.27) | 0.427 (0.425–0.430) | 0.250 | 0.177 (0.173–0.180) | 0.125 | 53.3% (52.9–53.6%) |
| Double 4 | 5 | 6.93 (6.91–6.94) | 0.369 (0.364–0.377) | 0.200 | 0.119 (0.114–0.129) | 0.100 | 58.3% (56.6–60.1%) |
| Double 4 | 6 | 6.72 (6.71–6.72) | 0.296 (0.282–0.309) | 0.167 | 0.097 (0.093–0.101) | 0.083 | 61.4% (59.4–62.4%) |
| Double 4 | 7 | 6.44 (6.42–6.46) | 0.160 (0.155–0.164) | 0.143 | 0.084 (0.084–0.084) | 0.071 | 65.3% (64.5–65.8%) |
| Double 4 | 8 | 6.17 (6.14–6.20) | 0.204 (0.197–0.219) | 0.125 | 0.070 (0.065–0.075) | 0.063 | 65.9% (64.3–67.0%) |
| Best pair (D4C+switch, Db3) | 3 | 7.07 (7.04–7.11) | 0.569 (0.556–0.593) | 0.333 | 0.191 (0.187–0.194) | 0.167 | 25.3% (24.5–25.9%) |
| Best pair (D4C+switch, Db3) | 4 | 8.09 (8.07–8.12) | 0.480 (0.470–0.492) | 0.250 | 0.098 (0.095–0.100) | 0.125 | 42.3% (40.5–43.4%) |
| Best pair (D4C+switch, Db3) | 5 | 7.83 (7.82–7.84) | 0.414 (0.398–0.426) | 0.200 | 0.080 (0.077–0.082) | 0.100 | 47.8% (47.0–49.3%) |
| Best pair (D4C+switch, Db3) | 6 | 7.61 (7.60–7.63) | 0.340 (0.327–0.355) | 0.167 | 0.058 (0.053–0.062) | 0.083 | 51.8% (50.6–52.6%) |
| Best pair (D4C+switch, Db3) | 7 | 7.21 (7.19–7.25) | 0.227 (0.225–0.231) | 0.143 | 0.054 (0.052–0.055) | 0.071 | 56.9% (55.6–57.8%) |
| Best pair (D4C+switch, Db3) | 8 | 6.95 (6.94–6.98) | 0.278 (0.276–0.281) | 0.125 | 0.040 (0.039–0.042) | 0.063 | 57.6% (57.1–58.5%) |
| Final set db5a45b | 3 | 6.86 (6.84–6.88) | 0.549 (0.542–0.557) | 0.333 | 0.207 (0.204–0.211) | 0.167 | 35.8% (35.4–36.5%) |
| Final set db5a45b | 4 | 6.80 (6.77–6.85) | 0.412 (0.400–0.423) | 0.250 | 0.160 (0.154–0.165) | 0.125 | 46.0% (45.5–46.6%) |
| Final set db5a45b | 5 | 6.59 (6.59–6.60) | 0.434 (0.419–0.450) | 0.200 | 0.114 (0.105–0.126) | 0.100 | 51.3% (50.7–52.0%) |
| Final set db5a45b | 6 | 6.41 (6.38–6.44) | 0.364 (0.341–0.386) | 0.167 | 0.078 (0.072–0.086) | 0.083 | 55.0% (53.0–56.9%) |
| Final set db5a45b | 7 | 6.26 (6.22–6.28) | 0.169 (0.160–0.175) | 0.143 | 0.074 (0.070–0.079) | 0.071 | 59.8% (59.3–60.5%) |
| Final set db5a45b | 8 | 6.09 (6.07–6.11) | 0.288 (0.282–0.293) | 0.125 | 0.050 (0.047–0.052) | 0.063 | 59.2% (58.3–59.8%) |

#### Max per-N seed spread
base (D4C, Db2): BG 0.0280 LH 0.0230 rounds 0.097 decided 3.1%
D4C + no-own-point switch: BG 0.0280 LH 0.0233 rounds 0.082 decided 4.1%
Disguise 4 rare: BG 0.0190 LH 0.0149 rounds 0.073 decided 2.8%
Disguise 3 rare: BG 0.0330 LH 0.0222 rounds 0.073 decided 2.5%
Disguise 5: BG 0.0270 LH 0.0130 rounds 0.066 decided 2.1%
Double 3: BG 0.0365 LH 0.0126 rounds 0.067 decided 2.5%
Double 4: BG 0.0320 LH 0.0165 rounds 0.061 decided 3.5%
Best pair (D4C+switch, Db3): BG 0.0365 LH 0.0089 rounds 0.067 decided 2.9%
Final set db5a45b: BG 0.0455 LH 0.0205 rounds 0.079 decided 3.9%

### SKILL NARROW — MODE ALL

#### Headline (mean over seeds, seed range)
| Variant | rounds | BG | luck | LH | half luck | LH/luck | decided | tie | BG off | LH off |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 6.54 (6.54–6.55) | 0.337 (0.330–0.346) | 0.203 | 0.113 (0.112–0.114) | 0.101 | 0.559 (0.551–0.563) | 53.2% (53.1–53.4%) | 13.9% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| D4C + no-own-point switch | 7.23 (7.22–7.25) | 0.374 (0.368–0.377) | 0.203 | 0.083 (0.081–0.084) | 0.101 | 0.407 (0.399–0.412) | 47.4% (47.0–47.7%) | 14.8% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Disguise 4 rare | 6.49 (6.48–6.50) | 0.366 (0.361–0.368) | 0.203 | 0.100 (0.098–0.104) | 0.101 | 0.493 (0.483–0.512) | 47.0% (46.6–47.5%) | 14.8% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Disguise 3 rare | 6.43 (6.43–6.44) | 0.359 (0.357–0.361) | 0.203 | 0.102 (0.100–0.104) | 0.101 | 0.504 (0.492–0.512) | 45.9% (45.8–46.0%) | 14.2% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Disguise 5 | 6.57 (6.56–6.57) | 0.352 (0.346–0.357) | 0.203 | 0.109 (0.106–0.112) | 0.101 | 0.539 (0.521–0.553) | 50.7% (50.5–51.0%) | 13.6% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Double 3 | 6.62 (6.62–6.63) | 0.340 (0.334–0.344) | 0.203 | 0.119 (0.118–0.120) | 0.101 | 0.587 (0.584–0.590) | 54.0% (53.7–54.4%) | 13.8% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Double 4 | 6.75 (6.75–6.76) | 0.338 (0.333–0.345) | 0.203 | 0.124 (0.119–0.127) | 0.101 | 0.611 (0.586–0.625) | 55.9% (55.7–56.0%) | 14.6% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Best pair (D4C+switch, Db3) | 7.36 (7.36–7.37) | 0.379 (0.374–0.382) | 0.203 | 0.088 (0.086–0.093) | 0.101 | 0.436 (0.422–0.457) | 48.2% (47.9–48.5%) | 14.9% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |
| Final set db5a45b | 6.48 (6.47–6.49) | 0.361 (0.357–0.365) | 0.203 | 0.121 (0.120–0.124) | 0.101 | 0.598 (0.591–0.609) | 53.0% (52.8–53.4%) | 16.2% | 0.382 (0.376–0.387) | 0.078 (0.078–0.079) |

#### Paired differences vs base
| Variant - base | rounds | BG | LH | decided |
|---|---:|---:|---:|---:|
| D4C + no-own-point switch | 0.690 (0.676–0.698) | 0.036 (0.031–0.041) | -0.0308 (-0.0332–-0.0283) | -0.058 (-0.061–-0.055) |
| Disguise 4 rare | -0.057 (-0.066–-0.040) | 0.029 (0.016–0.038) | -0.0133 (-0.0159–-0.0103) | -0.062 (-0.067–-0.056) |
| Disguise 3 rare | -0.112 (-0.120–-0.106) | 0.022 (0.011–0.031) | -0.0110 (-0.0142–-0.0084) | -0.073 (-0.075–-0.071) |
| Disguise 5 | 0.022 (0.016–0.032) | 0.015 (0.011–0.018) | -0.0041 (-0.0083–-0.0018) | -0.025 (-0.028–-0.020) |
| Double 3 | 0.080 (0.076–0.086) | 0.003 (-0.002–0.006) | 0.0056 (0.0050–0.0066) | 0.008 (0.005–0.013) |
| Double 4 | 0.208 (0.201–0.216) | 0.001 (-0.001–0.003) | 0.0107 (0.0070–0.0127) | 0.027 (0.023–0.029) |
| Best pair (D4C+switch, Db3) | 0.820 (0.813–0.827) | 0.042 (0.034–0.047) | -0.0249 (-0.0285–-0.0192) | -0.050 (-0.054–-0.048) |
| Final set db5a45b | -0.063 (-0.068–-0.058) | 0.023 (0.011–0.035) | 0.0080 (0.0056–0.0118) | -0.002 (-0.005–0.003) |

#### Per N outcomes
| Variant | N | rounds | BG | luck | LH | half luck | decided |
|---|---:|---:|---:|---:|---:|---:|---:|
| base (D4C, Db2) | 3 | 7.11 (7.10–7.11) | 0.561 (0.547–0.583) | 0.333 | 0.207 (0.199–0.217) | 0.167 | 28.6% (28.0–29.0%) |
| base (D4C, Db2) | 4 | 6.87 (6.83–6.90) | 0.385 (0.381–0.394) | 0.250 | 0.148 (0.142–0.155) | 0.125 | 48.3% (47.8–48.7%) |
| base (D4C, Db2) | 5 | 6.65 (6.63–6.67) | 0.374 (0.369–0.379) | 0.200 | 0.106 (0.103–0.108) | 0.100 | 54.8% (53.1–55.8%) |
| base (D4C, Db2) | 6 | 6.42 (6.41–6.42) | 0.297 (0.290–0.301) | 0.167 | 0.084 (0.079–0.087) | 0.083 | 59.0% (58.5–59.7%) |
| base (D4C, Db2) | 7 | 6.22 (6.22–6.23) | 0.178 (0.169–0.191) | 0.143 | 0.076 (0.071–0.079) | 0.071 | 63.0% (62.9–63.2%) |
| base (D4C, Db2) | 8 | 6.00 (5.99–6.00) | 0.228 (0.214–0.238) | 0.125 | 0.061 (0.057–0.064) | 0.063 | 65.6% (64.9–66.1%) |
| D4C + no-own-point switch | 3 | 7.11 (7.10–7.11) | 0.561 (0.547–0.583) | 0.333 | 0.207 (0.199–0.217) | 0.167 | 28.6% (28.0–29.0%) |
| D4C + no-own-point switch | 4 | 7.70 (7.65–7.74) | 0.422 (0.420–0.423) | 0.250 | 0.102 (0.101–0.103) | 0.125 | 43.5% (43.0–44.4%) |
| D4C + no-own-point switch | 5 | 7.49 (7.46–7.53) | 0.426 (0.421–0.430) | 0.200 | 0.065 (0.061–0.070) | 0.100 | 47.6% (47.1–48.1%) |
| D4C + no-own-point switch | 6 | 7.25 (7.20–7.29) | 0.340 (0.327–0.360) | 0.167 | 0.046 (0.044–0.049) | 0.083 | 51.5% (51.0–51.8%) |
| D4C + no-own-point switch | 7 | 7.07 (7.03–7.10) | 0.214 (0.205–0.228) | 0.143 | 0.040 (0.039–0.042) | 0.071 | 55.1% (54.6–55.5%) |
| D4C + no-own-point switch | 8 | 6.80 (6.77–6.81) | 0.279 (0.268–0.297) | 0.125 | 0.035 (0.033–0.038) | 0.063 | 58.1% (56.5–59.6%) |
| Disguise 4 rare | 3 | 6.93 (6.93–6.94) | 0.562 (0.545–0.571) | 0.333 | 0.217 (0.211–0.222) | 0.167 | 33.1% (32.4–34.2%) |
| Disguise 4 rare | 4 | 6.76 (6.72–6.78) | 0.408 (0.391–0.428) | 0.250 | 0.136 (0.133–0.142) | 0.125 | 42.9% (42.4–43.6%) |
| Disguise 4 rare | 5 | 6.56 (6.55–6.58) | 0.408 (0.391–0.420) | 0.200 | 0.082 (0.077–0.086) | 0.100 | 45.5% (43.8–47.3%) |
| Disguise 4 rare | 6 | 6.35 (6.33–6.38) | 0.343 (0.319–0.357) | 0.167 | 0.062 (0.056–0.069) | 0.083 | 50.6% (50.0–50.9%) |
| Disguise 4 rare | 7 | 6.25 (6.22–6.28) | 0.193 (0.191–0.196) | 0.143 | 0.056 (0.053–0.062) | 0.071 | 53.9% (53.8–54.0%) |
| Disguise 4 rare | 8 | 6.08 (6.07–6.08) | 0.281 (0.274–0.288) | 0.125 | 0.048 (0.044–0.052) | 0.063 | 55.9% (54.5–57.4%) |
| Disguise 3 rare | 3 | 6.94 (6.93–6.94) | 0.557 (0.541–0.569) | 0.333 | 0.214 (0.212–0.215) | 0.167 | 32.8% (31.9–34.0%) |
| Disguise 3 rare | 4 | 6.73 (6.72–6.75) | 0.407 (0.392–0.423) | 0.250 | 0.143 (0.135–0.154) | 0.125 | 41.5% (40.8–41.8%) |
| Disguise 3 rare | 5 | 6.51 (6.51–6.52) | 0.402 (0.394–0.408) | 0.200 | 0.087 (0.080–0.094) | 0.100 | 44.3% (43.8–45.1%) |
| Disguise 3 rare | 6 | 6.28 (6.26–6.29) | 0.332 (0.322–0.347) | 0.167 | 0.064 (0.062–0.066) | 0.083 | 49.0% (48.3–50.0%) |
| Disguise 3 rare | 7 | 6.14 (6.13–6.14) | 0.183 (0.166–0.193) | 0.143 | 0.056 (0.055–0.058) | 0.071 | 52.9% (52.6–53.5%) |
| Disguise 3 rare | 8 | 5.99 (5.98–6.00) | 0.273 (0.263–0.282) | 0.125 | 0.050 (0.046–0.058) | 0.063 | 55.1% (54.9–55.4%) |
| Disguise 5 | 3 | 7.11 (7.10–7.11) | 0.565 (0.549–0.590) | 0.333 | 0.203 (0.194–0.212) | 0.167 | 29.0% (28.6–29.5%) |
| Disguise 5 | 4 | 6.85 (6.83–6.86) | 0.414 (0.406–0.426) | 0.250 | 0.138 (0.129–0.147) | 0.125 | 43.4% (43.1–43.5%) |
| Disguise 5 | 5 | 6.66 (6.64–6.69) | 0.380 (0.364–0.397) | 0.200 | 0.100 (0.096–0.106) | 0.100 | 51.1% (49.8–52.9%) |
| Disguise 5 | 6 | 6.42 (6.40–6.44) | 0.308 (0.292–0.320) | 0.167 | 0.078 (0.074–0.084) | 0.083 | 56.5% (56.3–56.9%) |
| Disguise 5 | 7 | 6.27 (6.23–6.29) | 0.207 (0.203–0.212) | 0.143 | 0.070 (0.063–0.076) | 0.071 | 60.9% (59.6–61.8%) |
| Disguise 5 | 8 | 6.09 (6.06–6.12) | 0.239 (0.226–0.246) | 0.125 | 0.068 (0.065–0.070) | 0.063 | 63.2% (62.6–64.1%) |
| Double 3 | 3 | 7.11 (7.10–7.12) | 0.556 (0.551–0.559) | 0.333 | 0.213 (0.201–0.235) | 0.167 | 29.7% (28.8–30.9%) |
| Double 3 | 4 | 6.98 (6.95–7.01) | 0.404 (0.397–0.410) | 0.250 | 0.162 (0.154–0.171) | 0.125 | 48.7% (48.4–49.0%) |
| Double 3 | 5 | 6.76 (6.74–6.78) | 0.372 (0.362–0.385) | 0.200 | 0.109 (0.107–0.110) | 0.100 | 56.2% (54.8–57.0%) |
| Double 3 | 6 | 6.50 (6.49–6.51) | 0.304 (0.296–0.309) | 0.167 | 0.084 (0.078–0.090) | 0.083 | 59.4% (59.2–59.8%) |
| Double 3 | 7 | 6.30 (6.29–6.32) | 0.175 (0.165–0.186) | 0.143 | 0.078 (0.075–0.081) | 0.071 | 63.8% (61.9–65.9%) |
| Double 3 | 8 | 6.08 (6.08–6.09) | 0.228 (0.214–0.235) | 0.125 | 0.067 (0.062–0.073) | 0.063 | 66.1% (66.0–66.3%) |
| Double 4 | 3 | 7.12 (7.11–7.13) | 0.562 (0.529–0.581) | 0.333 | 0.226 (0.208–0.243) | 0.167 | 34.3% (33.6–34.8%) |
| Double 4 | 4 | 7.12 (7.11–7.13) | 0.419 (0.406–0.426) | 0.250 | 0.166 (0.162–0.172) | 0.125 | 51.3% (48.8–52.8%) |
| Double 4 | 5 | 6.94 (6.91–6.97) | 0.362 (0.350–0.377) | 0.200 | 0.117 (0.111–0.125) | 0.100 | 58.2% (57.5–59.3%) |
| Double 4 | 6 | 6.66 (6.66–6.67) | 0.298 (0.291–0.301) | 0.167 | 0.084 (0.083–0.085) | 0.083 | 60.4% (60.0–61.2%) |
| Double 4 | 7 | 6.46 (6.44–6.47) | 0.171 (0.170–0.173) | 0.143 | 0.080 (0.077–0.085) | 0.071 | 64.6% (63.5–66.1%) |
| Double 4 | 8 | 6.22 (6.22–6.23) | 0.215 (0.208–0.226) | 0.125 | 0.071 (0.064–0.076) | 0.063 | 66.5% (65.1–68.8%) |
| Best pair (D4C+switch, Db3) | 3 | 7.11 (7.10–7.12) | 0.556 (0.551–0.559) | 0.333 | 0.213 (0.201–0.235) | 0.167 | 29.7% (28.8–30.9%) |
| Best pair (D4C+switch, Db3) | 4 | 7.86 (7.83–7.88) | 0.460 (0.452–0.471) | 0.250 | 0.109 (0.103–0.119) | 0.125 | 43.8% (42.8–44.7%) |
| Best pair (D4C+switch, Db3) | 5 | 7.69 (7.68–7.71) | 0.420 (0.417–0.423) | 0.200 | 0.074 (0.072–0.075) | 0.100 | 48.8% (48.1–49.4%) |
| Best pair (D4C+switch, Db3) | 6 | 7.41 (7.40–7.42) | 0.349 (0.340–0.366) | 0.167 | 0.052 (0.050–0.055) | 0.083 | 51.8% (50.2–53.6%) |
| Best pair (D4C+switch, Db3) | 7 | 7.19 (7.17–7.20) | 0.219 (0.213–0.223) | 0.143 | 0.044 (0.040–0.051) | 0.071 | 57.0% (55.7–58.1%) |
| Best pair (D4C+switch, Db3) | 8 | 6.93 (6.92–6.94) | 0.268 (0.258–0.281) | 0.125 | 0.039 (0.035–0.043) | 0.063 | 58.0% (57.5–58.4%) |
| Final set db5a45b | 3 | 6.88 (6.86–6.90) | 0.544 (0.533–0.550) | 0.333 | 0.250 (0.245–0.254) | 0.167 | 42.2% (41.3–43.0%) |
| Final set db5a45b | 4 | 6.73 (6.71–6.74) | 0.398 (0.392–0.402) | 0.250 | 0.170 (0.169–0.172) | 0.125 | 49.9% (49.5–50.4%) |
| Final set db5a45b | 5 | 6.57 (6.56–6.58) | 0.407 (0.404–0.410) | 0.200 | 0.111 (0.105–0.116) | 0.100 | 52.3% (51.4–53.1%) |
| Final set db5a45b | 6 | 6.35 (6.34–6.35) | 0.353 (0.343–0.369) | 0.167 | 0.073 (0.066–0.080) | 0.083 | 55.5% (54.9–56.5%) |
| Final set db5a45b | 7 | 6.27 (6.26–6.28) | 0.180 (0.174–0.183) | 0.143 | 0.072 (0.070–0.074) | 0.071 | 57.5% (57.1–57.9%) |
| Final set db5a45b | 8 | 6.09 (6.07–6.11) | 0.282 (0.274–0.294) | 0.125 | 0.053 (0.052–0.056) | 0.063 | 60.8% (60.2–61.5%) |

#### Max per-N seed spread
base (D4C, Db2): BG 0.0360 LH 0.0183 rounds 0.068 decided 2.6%
D4C + no-own-point switch: BG 0.0360 LH 0.0183 rounds 0.091 decided 3.1%
Disguise 4 rare: BG 0.0390 LH 0.0127 rounds 0.064 decided 3.4%
Disguise 3 rare: BG 0.0320 LH 0.0189 rounds 0.037 decided 2.1%
Disguise 5: BG 0.0400 LH 0.0184 rounds 0.059 decided 3.1%
Double 3: BG 0.0225 LH 0.0337 rounds 0.062 decided 4.0%
Double 4: BG 0.0510 LH 0.0354 rounds 0.066 decided 4.0%
Best pair (D4C+switch, Db3): BG 0.0260 LH 0.0337 rounds 0.040 decided 3.4%
Final set db5a45b: BG 0.0265 LH 0.0139 rounds 0.045 decided 1.7%

---

## Fair comparison: same games with and without the card

Per the instruction, the comparison below uses the fair delta (paired same seeded game
indexes, full deck vs deck with that one card removed) wherever it was measured, rather
than the cards-off delta. The raw/cards-off delta and the fair delta differ clearly, as in
the first run; in this base the raw delta for a disguised own-vote switch looks tiny
(`+0.017`/`+0.007` full auto/all) while the fair delta is still `+0.049`/`+0.039`, and for
Double the raw `+0.011`/`+0.020` becomes fair `+0.057`/`+0.054`. Both cards mainly
redistribute wins from non-users to users (non-user fair delta `-0.089`/`-0.079` for
Disguise and `-0.063`/`-0.069` for Double; overall player win rate moves only `+0.004`/
`+0.006` and `-0.008`/`-0.009`). The paired comparison still conditions on the full-run
choice to play the card and the trajectories diverge after the card is removed, so it is
the best available counterfactual, not a perfect one.

### Disguise at 4 common, with and without the own-vote-point switch

- **Full skill range**: base fair gain `+0.1519` auto / `+0.1340` all (seed ranges
  `0.1507–0.1530` and `0.1329–0.1350`). With the `--disguise-no-own-point` switch it falls
  to **`+0.0489` / `+0.0388`** (`0.0456–0.0508` / `0.0358–0.0408`) — a drop of `0.103` /
  `0.095`. That is in line with the other nine cards: base other-card fair gains are
  `-0.027..+0.057` auto and `-0.020..+0.054` all; after the switch they are
  `-0.016..+0.051` auto and `-0.013..+0.045` all, with Disguise `+0.049`/`+0.039` beside
  Double `+0.051`/`+0.045`, Second `+0.032`/`+0.031` and Mirror `+0.032`/`+0.035`.
- **Narrow skill range (0.3–0.7)**: base fair `+0.1672`/`+0.1460`, switch fair
  **`+0.0658`/`+0.0514`** (`0.0645–0.0679`/`0.0497–0.0523`). Other cards' fair gains in
  the switch narrow world are `-0.007..+0.041` auto and `-0.013..+0.045` all (next highest
  is Second `+0.041`/`+0.045`), so the switch brings Disguise close but it is still the
  highest card (gap `0.025` auto / `0.007` all), much smaller than base (`+0.167`/`+0.146`).
- **Cost alternatives are not in line under the fair comparison**: Disguise 4 rare fair
  `+0.1026`/`+0.0962` full (`+0.1122`/`+0.1076` narrow), 3 rare `+0.1067`/`+0.1010`
  (`+0.1110`/`+0.1054`), 5 common `+0.1612`/`+0.1420` (`+0.1909`/`+0.1630`). The raw
  cards-off deltas of rare 4 and 3 (`+0.068`/`+0.064`, `+0.076`/`+0.072` full) look below
  `+0.08`, but the fair gain shows they are still clearly above the other cards and above
  `+0.08`.
- **Cost of the switch / the LH trade-off**: the switch lengthens games (`6.37 → 7.01`
  full auto, `6.42 → 6.99` all; `6.54 → 7.32` narrow auto, `6.54 → 7.23` all), raises BG
  (`0.487 → 0.568`, `0.479 → 0.552` full; `0.336 → 0.383`, `0.337 → 0.374` narrow) and
  lowers LH (`0.073 → 0.040` full auto, `0.082 → 0.050` all; **`0.112 → 0.079` narrow auto,
  `0.113 → 0.083` narrow all**, i.e. `0.551`/`0.559 → 0.389`/`0.407` of luck, below half
  of luck). The cost changes also lower LH (except Disguise 5 narrow auto is within noise):
  4 rare `0.055`/`0.065` full, 3 rare `0.060`/`0.068`, 5 `0.069`/`0.075`; narrow
  `0.096`/`0.100`, `0.097`/`0.102`, `0.111`/`0.109`. If the last-half target is required,
  no Disguise option passes; the switch is the only one that fixes the fair gain.

### Double or Nothing costs 2, 3, 4

Fair gain increases with cost (cost 2 → 3 → 4): full auto `+0.0569 → +0.0754 → +0.0892`,
full all `+0.0535 → +0.0658 → +0.0677`, narrow auto `+0.0366 → +0.0505 → +0.0574`,
narrow all `+0.0258 → +0.0404 → +0.0399` (the narrow/all cost-4 value is within seed noise
of cost 3). Use ratio to average (`ratioUses`) at full is `1.94`/`1.99` → `1.64`/`1.76` →
`1.29`/`1.49` auto/all, and at narrow `2.05`/`2.17` → `1.74`/`1.91` → `1.36`/`1.63`.

- **Cost 3** keeps fair gain below `+0.08` everywhere (`+0.075`/`+0.066` full,
  `+0.051`/`+0.040` narrow), brings use under 2× everywhere, improves LH (`0.081`/`0.085`
  full, `0.118`/`0.119` narrow vs base `0.073`/`0.082`, `0.112`/`0.113`) and is the
  smallest change that brings the use ratio under 2×.
- **Cost 2** has the lowest fair gain but is at/above 2× average use in the narrow range
  (`2.05`/`2.17`; full `1.94`/`1.99`).
- **Cost 4** pushes full-auto fair gain above `+0.08` (`+0.089`) and lengthens games most
  (full auto `6.37 → 6.60`, narrow auto `6.54 → 6.76`) though LH is highest. It is **not**
  hardly played: full `2.58` auto / `3.17` all plays per game, narrow `2.85` / `3.60`;
  details above.

### Paired outcome changes

Removing Disguise from the base deck:
- full auto: rounds `6.37 → 6.14`, BG `0.487 → 0.590`, LH `0.073 → 0.041`, decided
  `49.7% → 32.7%`; full all: `6.42 → 6.18`, `0.479 → 0.567`, `0.082 → 0.054`,
  `49.7% → 35.1%`;
- narrow auto: `6.54 → 6.43`, BG `0.336 → 0.389`, LH `0.112 → 0.081`;
  narrow all: `6.54 → 6.42`, `0.337 → 0.382`, `0.113 → 0.088`.

Removing Double from the base deck:
- full auto: rounds `6.37 → 7.09`, BG `0.487 → 0.401`, LH `0.073 → 0.118`;
  full all: `6.42 → 7.22`, `0.479 → 0.406`, `0.082 → 0.122`;
- narrow auto: `6.54 → 7.16`, BG `0.336 → 0.304`, LH `0.112 → 0.149`;
  narrow all: `6.54 → 7.26`, `0.337 → 0.313`, `0.113 → 0.153`.

So the Disguise switch's LH cost comes from the card's own scoring removal: other cards
still count the disguised copy as a human answer and remove Disguise (which raises BG and
shortens games) while the switch lengthens games; Double's presence shortens games and
lowers BG, raises LH. This matches the base narrow LH/luck target being met only before
the Disguise own-point is removed.

### Disguise fair gain (same games with/without card)
| Setting | mode | skill | used | old delta | fair delta | non-user delta | overall delta |
|---|---|---|---:|---:|---:|---:|---:|
| 4 common (base) | auto | full | 25667 | 0.1214 (0.1211–0.1216) | **0.1519 (0.1507–0.1530)** | -0.0893 (-0.0905–-0.0880) | 0.0045 (0.0038–0.0058) |
| 4 common (base) | all | full | 26401 | 0.1030 (0.1025–0.1040) | **0.1340 (0.1329–0.1350)** | -0.0793 (-0.0797–-0.0789) | 0.0060 (0.0053–0.0064) |
| 4 common + no-own-point switch | auto | full | 28056 | 0.0171 (0.0152–0.0191) | **0.0489 (0.0456–0.0508)** | -0.0276 (-0.0287–-0.0263) | 0.0049 (0.0036–0.0065) |
| 4 common + no-own-point switch | all | full | 28656 | 0.0066 (0.0039–0.0089) | **0.0388 (0.0358–0.0408)** | -0.0205 (-0.0224–-0.0193) | 0.0053 (0.0046–0.0060) |
| 4 rare | auto | full | 20657 | 0.0683 (0.0674–0.0698) | **0.1026 (0.1007–0.1050)** | -0.0404 (-0.0413–-0.0395) | 0.0044 (0.0037–0.0054) |
| 4 rare | all | full | 19927 | 0.0642 (0.0622–0.0666) | **0.0962 (0.0951–0.0971)** | -0.0336 (-0.0343–-0.0324) | 0.0056 (0.0049–0.0063) |
| 3 rare | auto | full | 22005 | 0.0757 (0.0746–0.0769) | **0.1067 (0.1026–0.1119)** | -0.0469 (-0.0485–-0.0460) | 0.0043 (0.0036–0.0052) |
| 3 rare | all | full | 21343 | 0.0724 (0.0677–0.0755) | **0.1010 (0.0979–0.1033)** | -0.0417 (-0.0425–-0.0413) | 0.0044 (0.0036–0.0050) |
| 5 common | auto | full | 19554 | 0.1149 (0.1128–0.1168) | **0.1612 (0.1568–0.1639)** | -0.0600 (-0.0606–-0.0595) | 0.0055 (0.0045–0.0064) |
| 5 common | all | full | 19602 | 0.0985 (0.0966–0.0995) | **0.1420 (0.1403–0.1431)** | -0.0510 (-0.0513–-0.0506) | 0.0063 (0.0055–0.0068) |
| 4 common (base) | auto | narrow | 26053 | 0.1396 (0.1357–0.1416) | **0.1672 (0.1643–0.1688)** | -0.1019 (-0.1025–-0.1010) | 0.0043 (0.0029–0.0055) |
| 4 common (base) | all | narrow | 26827 | 0.1216 (0.1200–0.1247) | **0.1460 (0.1439–0.1472)** | -0.0935 (-0.0956–-0.0910) | 0.0039 (0.0035–0.0045) |
| 4 common + no-own-point switch | auto | narrow | 28887 | 0.0372 (0.0366–0.0377) | **0.0658 (0.0645–0.0679)** | -0.0381 (-0.0389–-0.0366) | 0.0074 (0.0066–0.0080) |
| 4 common + no-own-point switch | all | narrow | 29458 | 0.0258 (0.0244–0.0272) | **0.0514 (0.0497–0.0523)** | -0.0305 (-0.0325–-0.0287) | 0.0061 (0.0054–0.0065) |
| 4 rare | auto | narrow | 21460 | 0.0830 (0.0809–0.0857) | **0.1122 (0.1084–0.1154)** | -0.0470 (-0.0491–-0.0436) | 0.0048 (0.0038–0.0058) |
| 4 rare | all | narrow | 20614 | 0.0795 (0.0776–0.0821) | **0.1076 (0.1065–0.1085)** | -0.0419 (-0.0421–-0.0415) | 0.0048 (0.0045–0.0052) |
| 3 rare | auto | narrow | 22426 | 0.0834 (0.0808–0.0853) | **0.1110 (0.1080–0.1146)** | -0.0526 (-0.0545–-0.0516) | 0.0030 (0.0022–0.0034) |
| 3 rare | all | narrow | 21786 | 0.0801 (0.0784–0.0820) | **0.1054 (0.1043–0.1063)** | -0.0471 (-0.0483–-0.0464) | 0.0032 (0.0026–0.0037) |
| 5 common | auto | narrow | 20095 | 0.1485 (0.1467–0.1507) | **0.1909 (0.1884–0.1929)** | -0.0770 (-0.0772–-0.0767) | 0.0046 (0.0033–0.0052) |
| 5 common | all | narrow | 20034 | 0.1257 (0.1249–0.1268) | **0.1630 (0.1585–0.1658)** | -0.0667 (-0.0671–-0.0663) | 0.0030 (0.0016–0.0040) |
| best pair (4C+switch, Double3) | auto | full | 28680 | 0.0278 (0.0261–0.0297) | **0.0605 (0.0594–0.0612)** | -0.0368 (-0.0379–-0.0361) | 0.0055 (0.0051–0.0063) |
| best pair (4C+switch, Double3) | all | full | 29376 | 0.0148 (0.0143–0.0151) | **0.0473 (0.0468–0.0480)** | -0.0284 (-0.0289–-0.0282) | 0.0053 (0.0048–0.0058) |
| best pair (4C+switch, Double3) | auto | narrow | 29644 | 0.0459 (0.0453–0.0463) | **0.0768 (0.0751–0.0792)** | -0.0485 (-0.0528–-0.0453) | 0.0078 (0.0062–0.0087) |
| best pair (4C+switch, Double3) | all | narrow | 30184 | 0.0342 (0.0311–0.0375) | **0.0596 (0.0554–0.0647)** | -0.0397 (-0.0421–-0.0379) | 0.0057 (0.0049–0.0067) |

### Double fair gain (same games with/without card)
| Setting | mode | skill | used | old delta | fair delta | non-user delta | overall delta |
|---|---|---|---:|---:|---:|---:|---:|
| cost 2 (base) | auto | full | 30105 | 0.0115 (0.0105–0.0122) | **0.0569 (0.0539–0.0585)** | -0.0629 (-0.0649–-0.0605) | -0.0082 (-0.0099–-0.0063) |
| cost 2 (base) | all | full | 32229 | 0.0200 (0.0187–0.0211) | **0.0535 (0.0529–0.0545)** | -0.0693 (-0.0720–-0.0676) | -0.0093 (-0.0105–-0.0082) |
| cost 3 | auto | full | 25239 | 0.0277 (0.0262–0.0290) | **0.0754 (0.0726–0.0775)** | -0.0606 (-0.0629–-0.0584) | -0.0086 (-0.0099–-0.0064) |
| cost 3 | all | full | 28564 | 0.0304 (0.0284–0.0336) | **0.0658 (0.0619–0.0706)** | -0.0682 (-0.0718–-0.0642) | -0.0102 (-0.0125–-0.0086) |
| cost 4 | auto | full | 18754 | 0.0552 (0.0513–0.0573) | **0.0892 (0.0855–0.0944)** | -0.0466 (-0.0479–-0.0453) | -0.0080 (-0.0098–-0.0058) |
| cost 4 | all | full | 24685 | 0.0338 (0.0320–0.0357) | **0.0677 (0.0645–0.0698)** | -0.0559 (-0.0571–-0.0536) | -0.0096 (-0.0113–-0.0073) |
| cost 2 (base) | auto | narrow | 33633 | 0.0071 (0.0069–0.0073) | **0.0366 (0.0353–0.0388)** | -0.0527 (-0.0546–-0.0505) | -0.0072 (-0.0079–-0.0065) |
| cost 2 (base) | all | narrow | 37043 | 0.0113 (0.0102–0.0126) | **0.0258 (0.0241–0.0277)** | -0.0603 (-0.0627–-0.0579) | -0.0120 (-0.0122–-0.0118) |
| cost 3 | auto | narrow | 28098 | 0.0204 (0.0186–0.0216) | **0.0505 (0.0464–0.0539)** | -0.0502 (-0.0508–-0.0496) | -0.0073 (-0.0093–-0.0056) |
| cost 3 | all | narrow | 32292 | 0.0241 (0.0222–0.0261) | **0.0404 (0.0399–0.0409)** | -0.0622 (-0.0651–-0.0602) | -0.0120 (-0.0133–-0.0108) |
| cost 4 | auto | narrow | 20602 | 0.0431 (0.0412–0.0453) | **0.0574 (0.0538–0.0595)** | -0.0362 (-0.0375–-0.0351) | -0.0070 (-0.0074–-0.0062) |
| cost 4 | all | narrow | 27557 | 0.0274 (0.0260–0.0289) | **0.0399 (0.0383–0.0425)** | -0.0480 (-0.0504–-0.0462) | -0.0113 (-0.0118–-0.0108) |
| best pair (cost 3 + D4C switch) | auto | full | 26335 | 0.0674 (0.0658–0.0688) | **0.0680 (0.0660–0.0696)** | -0.0791 (-0.0798–-0.0787) | -0.0204 (-0.0216–-0.0197) |
| best pair (cost 3 + D4C switch) | all | full | 29838 | 0.0584 (0.0574–0.0600) | **0.0582 (0.0567–0.0592)** | -0.0862 (-0.0875–-0.0855) | -0.0209 (-0.0214–-0.0204) |
| best pair (cost 3 + D4C switch) | auto | narrow | 29456 | 0.0541 (0.0518–0.0559) | **0.0570 (0.0536–0.0604)** | -0.0828 (-0.0854–-0.0788) | -0.0204 (-0.0229–-0.0169) |
| best pair (cost 3 + D4C switch) | all | narrow | 33976 | 0.0449 (0.0440–0.0456) | **0.0408 (0.0392–0.0426)** | -0.0934 (-0.0963–-0.0914) | -0.0243 (-0.0265–-0.0224) |

### Paired outcome full / removed (average over N and seeds)
| Config | Card | mode | skill | rounds | BG | LH | decided | tie |
|---|---|---|---|---|---:|---:|---:|---:|
| base | disguise | auto | full | 6.37 / 6.14 | 0.487 / 0.590 | 0.073 / 0.041 | 49.7% / 32.7% | 12.6% / 11.5% |
| base | disguise | all | full | 6.42 / 6.18 | 0.479 / 0.567 | 0.082 / 0.054 | 49.7% / 35.1% | 13.8% / 12.3% |
| base | double | auto | full | 6.37 / 7.09 | 0.487 / 0.401 | 0.073 / 0.118 | 49.7% / 51.3% | 12.6% / 12.8% |
| base | double | all | full | 6.42 / 7.22 | 0.479 / 0.406 | 0.082 / 0.122 | 49.7% / 49.6% | 13.8% / 14.3% |
| switch | disguise | auto | full | 7.01 / 6.14 | 0.568 / 0.590 | 0.040 / 0.041 | 40.9% / 32.7% | 13.1% / 11.5% |
| switch | disguise | all | full | 6.99 / 6.18 | 0.552 / 0.567 | 0.050 / 0.054 | 42.3% / 35.1% | 14.2% / 12.3% |
| switch | double | auto | full | 7.01 / 8.21 | 0.568 / 0.523 | 0.040 / 0.076 | 40.9% / 43.0% | 13.1% / 18.7% |
| switch | double | all | full | 6.99 / 8.23 | 0.552 / 0.509 | 0.050 / 0.085 | 42.3% / 42.8% | 14.2% / 19.2% |
| base | disguise | auto | narrow | 6.54 / 6.43 | 0.336 / 0.389 | 0.112 / 0.081 | 53.2% / 35.0% | 12.8% / 12.1% |
| base | disguise | all | narrow | 6.54 / 6.42 | 0.337 / 0.382 | 0.113 / 0.088 | 53.2% / 37.3% | 13.9% / 13.3% |
| base | double | auto | narrow | 6.54 / 7.16 | 0.336 / 0.304 | 0.112 / 0.149 | 53.2% / 52.8% | 12.8% / 13.0% |
| base | double | all | narrow | 6.54 / 7.26 | 0.337 / 0.313 | 0.113 / 0.153 | 53.2% / 51.6% | 13.9% / 14.9% |
| switch | disguise | auto | narrow | 7.32 / 6.43 | 0.383 / 0.389 | 0.079 / 0.081 | 46.2% / 35.0% | 14.2% / 12.1% |
| switch | disguise | all | narrow | 7.23 / 6.42 | 0.374 / 0.382 | 0.083 / 0.088 | 47.4% / 37.3% | 14.8% / 13.3% |
| switch | double | auto | narrow | 7.32 / 8.34 | 0.383 / 0.361 | 0.079 / 0.117 | 46.2% / 46.5% | 14.2% / 18.8% |
| switch | double | all | narrow | 7.23 / 8.35 | 0.374 / 0.362 | 0.083 / 0.126 | 47.4% / 46.2% | 14.8% / 20.1% |
| pair | disguise | auto | full | 7.17 / 6.22 | 0.570 / 0.593 | 0.046 / 0.046 | 41.3% / 33.8% | 13.2% / 11.3% |
| pair | disguise | all | full | 7.13 / 6.28 | 0.549 / 0.569 | 0.054 / 0.056 | 43.8% / 35.2% | 14.1% / 12.2% |
| pair | double | auto | full | 7.17 / 8.21 | 0.570 / 0.523 | 0.046 / 0.076 | 41.3% / 43.0% | 13.2% / 18.7% |
| pair | double | all | full | 7.13 / 8.23 | 0.549 / 0.509 | 0.054 / 0.085 | 43.8% / 42.8% | 14.1% / 19.2% |
| pair | disguise | auto | narrow | 7.46 / 6.52 | 0.385 / 0.392 | 0.087 / 0.086 | 46.9% / 36.1% | 14.2% / 12.3% |
| pair | disguise | all | narrow | 7.36 / 6.51 | 0.379 / 0.386 | 0.088 / 0.094 | 48.2% / 38.2% | 14.9% / 13.2% |
| pair | double | auto | narrow | 7.46 / 8.34 | 0.385 / 0.361 | 0.087 / 0.117 | 46.9% / 46.5% | 14.2% / 18.8% |
| pair | double | all | narrow | 7.36 / 8.35 | 0.379 / 0.362 | 0.088 / 0.126 | 48.2% / 46.2% | 14.9% / 20.1% |

### All-card fair gains (used to judge whether Disguise is "in line")

Full skill range:
**Base** (4 common, no switch):

| Card | mode | used | old delta | fair delta | non-user delta | overall delta |
|---|---|---:|---:|---:|---:|---:|
| peek | auto | 19470 | -0.0222 (-0.0239–-0.0193) | **-0.0081 (-0.0099–-0.0062)** | 0.0041 (0.0039–0.0042) | 0.0005 (-0.0002–0.0012) |
| second | auto | 18113 | 0.0191 (0.0178–0.0205) | **0.0279 (0.0276–0.0282)** | -0.0046 (-0.0063–-0.0022) | 0.0043 (0.0030–0.0061) |
| shield | auto | 20807 | -0.0070 (-0.0084–-0.0060) | **0.0208 (0.0164–0.0239)** | -0.0079 (-0.0105–-0.0039) | 0.0012 (-0.0003–0.0025) |
| double | auto | 30105 | 0.0115 (0.0105–0.0122) | **0.0569 (0.0539–0.0585)** | -0.0629 (-0.0649–-0.0605) | -0.0082 (-0.0099–-0.0063) |
| gag | auto | 21043 | -0.0250 (-0.0277–-0.0236) | **-0.0212 (-0.0259–-0.0174)** | 0.0111 (0.0096–0.0131) | 0.0008 (0.0001–0.0016) |
| pickpocket | auto | 20776 | -0.0217 (-0.0224–-0.0205) | **-0.0030 (-0.0075–0.0013)** | -0.0007 (-0.0020–0.0000) | -0.0015 (-0.0023–-0.0010) |
| swap | auto | 13200 | 0.0178 (0.0133–0.0253) | **0.0121 (0.0085–0.0178)** | -0.0032 (-0.0051–-0.0019) | -0.0001 (-0.0005–0.0004) |
| mirror | auto | 9240 | -0.0492 (-0.0549–-0.0440) | **0.0134 (0.0094–0.0195)** | -0.0033 (-0.0038–-0.0026) | -0.0010 (-0.0016–-0.0005) |
| disguise | auto | 25667 | 0.1214 (0.1211–0.1216) | **0.1519 (0.1507–0.1530)** | -0.0893 (-0.0905–-0.0880) | 0.0045 (0.0038–0.0058) |
| frame | auto | 13416 | -0.0078 (-0.0111–-0.0056) | **-0.0271 (-0.0308–-0.0200)** | 0.0064 (0.0055–0.0078) | -0.0004 (-0.0015–0.0004) |
| peek | all | 18575 | -0.0229 (-0.0246–-0.0202) | **-0.0086 (-0.0092–-0.0075)** | 0.0048 (0.0038–0.0057) | 0.0011 (0.0002–0.0016) |
| second | all | 21299 | 0.0055 (0.0043–0.0063) | **0.0331 (0.0296–0.0376)** | -0.0085 (-0.0114–-0.0059) | 0.0050 (0.0044–0.0055) |
| shield | all | 22307 | -0.0028 (-0.0060–-0.0003) | **0.0225 (0.0166–0.0258)** | -0.0082 (-0.0091–-0.0066) | 0.0022 (0.0012–0.0028) |
| double | all | 32229 | 0.0200 (0.0187–0.0211) | **0.0535 (0.0529–0.0545)** | -0.0693 (-0.0720–-0.0676) | -0.0093 (-0.0105–-0.0082) |
| gag | all | 22301 | -0.0270 (-0.0291–-0.0246) | **-0.0204 (-0.0226–-0.0169)** | 0.0118 (0.0113–0.0127) | 0.0009 (-0.0001–0.0018) |
| pickpocket | all | 21518 | -0.0202 (-0.0237–-0.0152) | **-0.0006 (-0.0038–0.0033)** | 0.0010 (0.0000–0.0018) | 0.0005 (0.0000–0.0011) |
| swap | all | 11746 | 0.0241 (0.0166–0.0317) | **0.0146 (0.0080–0.0197)** | -0.0031 (-0.0035–-0.0029) | 0.0000 (-0.0009–0.0011) |
| mirror | all | 10250 | -0.0430 (-0.0436–-0.0422) | **0.0141 (0.0104–0.0205)** | -0.0043 (-0.0047–-0.0039) | -0.0015 (-0.0019–-0.0008) |
| disguise | all | 26401 | 0.1030 (0.1025–0.1040) | **0.1340 (0.1329–0.1350)** | -0.0793 (-0.0797–-0.0789) | 0.0060 (0.0053–0.0064) |
| frame | all | 18131 | -0.0167 (-0.0195–-0.0151) | **-0.0129 (-0.0150–-0.0102)** | 0.0064 (0.0061–0.0070) | 0.0011 (0.0004–0.0022) |

**Switch (4 common + no-own-point switch), full skill range:**

| Card | mode | used | old delta | fair delta | non-user delta | overall delta |
|---|---|---:|---:|---:|---:|---:|
| peek | auto | 20636 | -0.0112 (-0.0125–-0.0104) | **0.0009 (-0.0011–0.0045)** | 0.0006 (-0.0015–0.0019) | 0.0007 (-0.0013–0.0024) |
| second | auto | 18398 | -0.0118 (-0.0143–-0.0103) | **0.0320 (0.0307–0.0339)** | -0.0077 (-0.0092–-0.0067) | 0.0034 (0.0028–0.0037) |
| shield | auto | 21734 | 0.0069 (0.0053–0.0087) | **0.0256 (0.0250–0.0265)** | -0.0109 (-0.0124–-0.0082) | 0.0011 (0.0003–0.0027) |
| double | auto | 30977 | 0.0480 (0.0474–0.0489) | **0.0506 (0.0495–0.0528)** | -0.0834 (-0.0842–-0.0823) | -0.0205 (-0.0215–-0.0188) |
| gag | auto | 22113 | -0.0143 (-0.0166–-0.0123) | **-0.0161 (-0.0211–-0.0126)** | 0.0093 (0.0077–0.0102) | 0.0008 (-0.0003–0.0016) |
| pickpocket | auto | 21896 | -0.0131 (-0.0141–-0.0114) | **0.0003 (-0.0027–0.0040)** | -0.0006 (-0.0018–0.0005) | -0.0003 (-0.0013–0.0017) |
| swap | auto | 14134 | 0.0296 (0.0289–0.0302) | **0.0161 (0.0152–0.0172)** | -0.0052 (-0.0053–-0.0050) | -0.0006 (-0.0007–-0.0005) |
| mirror | auto | 10270 | -0.0157 (-0.0237–-0.0105) | **0.0319 (0.0252–0.0374)** | -0.0062 (-0.0073–-0.0044) | -0.0002 (-0.0010–0.0002) |
| disguise | auto | 28056 | 0.0171 (0.0152–0.0191) | **0.0489 (0.0456–0.0508)** | -0.0276 (-0.0287–-0.0263) | 0.0049 (0.0036–0.0065) |
| frame | auto | 14845 | 0.0075 (0.0068–0.0083) | **0.0098 (0.0093–0.0105)** | -0.0033 (-0.0044–-0.0021) | -0.0004 (-0.0012–0.0008) |
| peek | all | 19641 | -0.0098 (-0.0133–-0.0064) | **0.0029 (0.0012–0.0047)** | 0.0011 (0.0004–0.0020) | 0.0017 (0.0011–0.0023) |
| second | all | 21705 | -0.0230 (-0.0250–-0.0204) | **0.0314 (0.0298–0.0325)** | -0.0102 (-0.0116–-0.0094) | 0.0035 (0.0020–0.0044) |
| shield | all | 23206 | 0.0081 (0.0064–0.0096) | **0.0239 (0.0230–0.0244)** | -0.0113 (-0.0133–-0.0085) | 0.0011 (-0.0000–0.0025) |
| double | all | 33208 | 0.0462 (0.0451–0.0480) | **0.0451 (0.0441–0.0464)** | -0.0869 (-0.0881–-0.0850) | -0.0205 (-0.0214–-0.0200) |
| gag | all | 23403 | -0.0185 (-0.0201–-0.0160) | **-0.0132 (-0.0142–-0.0123)** | 0.0096 (0.0086–0.0113) | 0.0015 (0.0010–0.0023) |
| pickpocket | all | 22625 | -0.0148 (-0.0175–-0.0114) | **0.0003 (-0.0011–0.0019)** | -0.0002 (-0.0029–0.0022) | -0.0000 (-0.0019–0.0021) |
| swap | all | 12621 | 0.0314 (0.0288–0.0328) | **0.0189 (0.0157–0.0226)** | -0.0042 (-0.0052–-0.0025) | 0.0002 (-0.0008–0.0010) |
| mirror | all | 11206 | -0.0140 (-0.0158–-0.0108) | **0.0351 (0.0297–0.0380)** | -0.0072 (-0.0096–-0.0043) | 0.0000 (-0.0015–0.0015) |
| disguise | all | 28656 | 0.0066 (0.0039–0.0089) | **0.0388 (0.0358–0.0408)** | -0.0205 (-0.0224–-0.0193) | 0.0053 (0.0046–0.0060) |
| frame | all | 20059 | -0.0112 (-0.0118–-0.0104) | **0.0079 (0.0041–0.0104)** | -0.0036 (-0.0043–-0.0029) | -0.0001 (-0.0008–0.0004) |

**Base, narrow skill range (0.3–0.7):**

| Card | mode | used | old delta | fair delta | non-user delta | overall delta |
|---|---|---:|---:|---:|---:|---:|
| peek | auto | 19550 | -0.0221 (-0.0251–-0.0195) | **-0.0086 (-0.0106–-0.0071)** | 0.0065 (0.0048–0.0079) | 0.0020 (0.0010–0.0026) |
| second | auto | 19600 | 0.0214 (0.0147–0.0255) | **0.0302 (0.0285–0.0321)** | -0.0046 (-0.0051–-0.0042) | 0.0057 (0.0048–0.0066) |
| shield | auto | 21361 | 0.0061 (0.0049–0.0068) | **0.0202 (0.0186–0.0210)** | -0.0055 (-0.0071–-0.0028) | 0.0028 (0.0016–0.0049) |
| double | auto | 33633 | 0.0071 (0.0069–0.0073) | **0.0366 (0.0353–0.0388)** | -0.0527 (-0.0546–-0.0505) | -0.0072 (-0.0079–-0.0065) |
| gag | auto | 21466 | -0.0229 (-0.0252–-0.0206) | **-0.0174 (-0.0183–-0.0159)** | 0.0111 (0.0103–0.0126) | 0.0018 (0.0012–0.0025) |
| pickpocket | auto | 21111 | -0.0173 (-0.0204–-0.0125) | **0.0004 (-0.0030–0.0050)** | 0.0020 (-0.0001–0.0034) | 0.0015 (-0.0003–0.0034) |
| swap | auto | 13214 | 0.0174 (0.0119–0.0215) | **0.0128 (0.0110–0.0152)** | -0.0026 (-0.0039–-0.0019) | 0.0005 (-0.0000–0.0008) |
| mirror | auto | 9542 | -0.0268 (-0.0313–-0.0225) | **0.0191 (0.0139–0.0220)** | -0.0030 (-0.0048–-0.0020) | 0.0002 (-0.0010–0.0012) |
| disguise | auto | 26053 | 0.1396 (0.1357–0.1416) | **0.1672 (0.1643–0.1688)** | -0.1019 (-0.1025–-0.1010) | 0.0043 (0.0029–0.0055) |
| frame | auto | 13886 | -0.0062 (-0.0099–-0.0004) | **-0.0265 (-0.0309–-0.0183)** | 0.0093 (0.0066–0.0110) | 0.0017 (-0.0011–0.0048) |
| peek | all | 18481 | -0.0172 (-0.0204–-0.0126) | **-0.0043 (-0.0085–0.0028)** | 0.0032 (0.0011–0.0048) | 0.0011 (0.0007–0.0016) |
| second | all | 21717 | 0.0214 (0.0191–0.0232) | **0.0356 (0.0337–0.0382)** | -0.0108 (-0.0117–-0.0096) | 0.0045 (0.0036–0.0052) |
| shield | all | 22734 | 0.0099 (0.0083–0.0114) | **0.0190 (0.0154–0.0222)** | -0.0077 (-0.0087–-0.0066) | 0.0015 (0.0009–0.0020) |
| double | all | 37043 | 0.0113 (0.0102–0.0126) | **0.0258 (0.0241–0.0277)** | -0.0603 (-0.0627–-0.0579) | -0.0120 (-0.0122–-0.0118) |
| gag | all | 22398 | -0.0252 (-0.0274–-0.0236) | **-0.0201 (-0.0210–-0.0187)** | 0.0115 (0.0095–0.0128) | 0.0008 (-0.0001–0.0013) |
| pickpocket | all | 22099 | -0.0187 (-0.0205–-0.0176) | **-0.0021 (-0.0034–-0.0010)** | 0.0023 (0.0001–0.0054) | 0.0008 (-0.0006–0.0025) |
| swap | all | 11585 | 0.0217 (0.0184–0.0257) | **0.0150 (0.0094–0.0217)** | -0.0025 (-0.0041–0.0005) | 0.0006 (-0.0009–0.0020) |
| mirror | all | 10322 | -0.0235 (-0.0248–-0.0224) | **0.0169 (0.0144–0.0201)** | -0.0048 (-0.0051–-0.0044) | -0.0014 (-0.0018–-0.0006) |
| disguise | all | 26827 | 0.1216 (0.1200–0.1247) | **0.1460 (0.1439–0.1472)** | -0.0935 (-0.0956–-0.0910) | 0.0039 (0.0035–0.0045) |
| frame | all | 18159 | -0.0129 (-0.0169–-0.0102) | **-0.0103 (-0.0165–-0.0042)** | 0.0049 (0.0020–0.0068) | 0.0007 (0.0003–0.0013) |

**Switch, narrow skill range (0.3–0.7):**

| Card | mode | used | old delta | fair delta | non-user delta | overall delta |
|---|---|---:|---:|---:|---:|---:|
| peek | auto | 20966 | -0.0000 (-0.0017–0.0026) | **0.0039 (0.0006–0.0063)** | -0.0004 (-0.0033–0.0013) | 0.0009 (-0.0003–0.0020) |
| second | auto | 20089 | 0.0126 (0.0091–0.0145) | **0.0407 (0.0392–0.0422)** | -0.0127 (-0.0132–-0.0124) | 0.0035 (0.0027–0.0042) |
| shield | auto | 22544 | 0.0245 (0.0220–0.0268) | **0.0269 (0.0239–0.0310)** | -0.0109 (-0.0127–-0.0085) | 0.0020 (0.0013–0.0026) |
| double | auto | 34834 | 0.0378 (0.0369–0.0388) | **0.0393 (0.0365–0.0424)** | -0.0881 (-0.0889–-0.0875) | -0.0209 (-0.0220–-0.0191) |
| gag | auto | 22782 | -0.0056 (-0.0070–-0.0039) | **-0.0073 (-0.0087–-0.0053)** | 0.0059 (0.0047–0.0076) | 0.0014 (0.0006–0.0022) |
| pickpocket | auto | 22525 | -0.0069 (-0.0098–-0.0035) | **0.0015 (-0.0016–0.0044)** | -0.0007 (-0.0023–0.0015) | 0.0000 (-0.0010–0.0006) |
| swap | auto | 14315 | 0.0318 (0.0259–0.0362) | **0.0222 (0.0167–0.0277)** | -0.0058 (-0.0070–-0.0040) | 0.0002 (-0.0007–0.0009) |
| mirror | auto | 10710 | 0.0066 (0.0036–0.0096) | **0.0388 (0.0372–0.0414)** | -0.0077 (-0.0082–-0.0066) | -0.0001 (-0.0007–0.0006) |
| disguise | auto | 28887 | 0.0372 (0.0366–0.0377) | **0.0658 (0.0645–0.0679)** | -0.0381 (-0.0389–-0.0366) | 0.0074 (0.0066–0.0080) |
| frame | auto | 15617 | 0.0191 (0.0181–0.0207) | **0.0142 (0.0104–0.0174)** | -0.0032 (-0.0045–-0.0021) | 0.0009 (-0.0010–0.0019) |
| peek | all | 19846 | 0.0022 (-0.0007–0.0051) | **0.0079 (0.0030–0.0129)** | -0.0023 (-0.0039–0.0005) | 0.0008 (-0.0018–0.0027) |
| second | all | 22313 | 0.0116 (0.0093–0.0158) | **0.0446 (0.0434–0.0456)** | -0.0160 (-0.0169–-0.0152) | 0.0045 (0.0042–0.0051) |
| shield | all | 23871 | 0.0259 (0.0242–0.0283) | **0.0272 (0.0247–0.0302)** | -0.0124 (-0.0135–-0.0112) | 0.0019 (0.0004–0.0038) |
| double | all | 38293 | 0.0347 (0.0318–0.0374) | **0.0286 (0.0249–0.0319)** | -0.0969 (-0.0987–-0.0951) | -0.0241 (-0.0268–-0.0225) |
| gag | all | 23730 | -0.0111 (-0.0141–-0.0079) | **-0.0135 (-0.0154–-0.0113)** | 0.0089 (0.0077–0.0099) | 0.0009 (0.0004–0.0013) |
| pickpocket | all | 23495 | -0.0096 (-0.0129–-0.0057) | **0.0031 (0.0012–0.0059)** | -0.0005 (-0.0007–-0.0004) | 0.0008 (0.0002–0.0019) |
| swap | all | 12596 | 0.0376 (0.0322–0.0442) | **0.0265 (0.0211–0.0366)** | -0.0059 (-0.0081–-0.0028) | 0.0003 (-0.0013–0.0017) |
| mirror | all | 11458 | 0.0069 (0.0058–0.0083) | **0.0343 (0.0283–0.0406)** | -0.0076 (-0.0094–-0.0060) | -0.0004 (-0.0008–0.0001) |
| disguise | all | 29458 | 0.0258 (0.0244–0.0272) | **0.0514 (0.0497–0.0523)** | -0.0305 (-0.0325–-0.0287) | 0.0061 (0.0054–0.0065) |
| frame | all | 20481 | -0.0046 (-0.0084–-0.0021) | **0.0080 (0.0047–0.0105)** | -0.0025 (-0.0053–-0.0008) | 0.0007 (-0.0004–0.0021) |

## Simulator changes and tests

- Added the `disguiseNoOwnVotePoint` rule switch (default `false`) and CLI
  `--disguise-no-own-point=<bool>`. When on, a disguised player scores no points from
  their own vote (the certain AI pick; Double/last-third extras included in that own-vote
  scoring are suppressed too). Points other voters give to the disguised answer's writer
  are unchanged. Implementation in `scoreRound` (`rules.mjs`), wired in the actual and
  last-round counterfactual scoring in `cards-sim.mjs`.
- Tested in `rules.test.mjs` ("rule switch: disguised player scores nothing from their own
  vote": normal points `[3,0,0]` vs switched `[2,0,0]`, copies still score) and the CLI
  test checks `--disguise-no-own-point=true` and `--last-third-bonus=true` reach
  `meta.rules` (`cards-sim.test.mjs`).
- `--record-games=true` now records per-game usage/win masks only for cards-on conditions
  (cards-off has no card usage); `--exclude-cards` and the `auto`/`all` handling in
  `tools/cards-sim/fair-compare.mjs` are from the previous run.
- Override files updated/added: `base-peek-2-rare.json`, `disguise-4-rare.json`,
  `disguise-3-rare.json`, `disguise-5.json`, `double-3.json`, `double-4.json`,
  `best-pair.json` (Peek 2/R + Double 3/C; the switch is a CLI rule flag).
- `config/cards.php`, `DEFAULT_CARDS`, `GIVEN_CARDS` and the other worker directories were
  not changed. Final non-switch numbers come from `origin/feat/cards-sim` commit `2393ca1`
  (contains `db5a45b`); the switch is in this branch on top of it.

`node --test tools/cards-sim/` passes **24 tests**. Default `2393ca1` runs are unchanged
when the switch is off (default); the `db5a45b` final set seed-12345 reproduction matches
`RESULTS.md` §0, and the old decided-mix baseline in mode auto still matches the earlier
study.
