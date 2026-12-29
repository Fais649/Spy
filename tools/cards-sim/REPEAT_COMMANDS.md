# Cost repeat commands (queued via `heavy`)

Base rule flags: `--setup=given-peek-rare --modes=auto,all --conditions=sensible --workers=3 --last-place-draw2=true --last-third-bonus=true`.

Skill range: narrow = `--skill-min=0.3 --skill-max=0.7`; full = omit both flags.

Configurations (cards all include Peek 2/rare; Double 3 unless stated):

| cfg | Description | Extra flags |
|---|---|---|
| a | Disguise 4 common, no switch, Double 3 | `--override-file=tools/cards-sim/overrides/double-3.json` |
| b | Disguise 4 common + no-own-vote-point, Double 3 | same + `--disguise-no-own-point=true` |
| c | Disguise 4 rare, no switch, Double 3 | `--override-file=tools/cards-sim/overrides/disguise-4-rare-double-3.json` |
| d | Disguise 4 rare + switch, Double 3 | same + `--disguise-no-own-point=true` |
| e | Disguise 4 common + switch, last-third threshold half | `--override-file=tools/cards-sim/overrides/double-3.json --disguise-no-own-point=true --last-threshold=half` |
| f | Disguise 4 common + switch, disguised last player keeps own point | `--override-file=tools/cards-sim/overrides/double-3.json --disguise-no-own-point=true --disguise-last-keeps-point=true` |

Each simulation is one queued call:

    heavy --sim -n "Spy cards simulation" node tools/cards-sim/cards-sim.mjs \
      --games=2000 --setup=given-peek-rare --modes=auto,all --conditions=sensible \
      --workers=3 --last-place-draw2=true --last-third-bonus=true \
      [--skill-min=0.3 --skill-max=0.7] --seed=<seed> --record-games=true \
      <config flags> [--exclude-cards=disguise|double] > out.json

For each config/seed three runs are needed: `full`, `excl-disguise`, `excl-double`.
Fair comparison = paired same-seed game indexes from those files (10 point target for both
sides; no cards-off 5-point baseline used).

Phases (all completed 29 Dec; outputs were in the session scratchpad `finalcost`):
1. a-f, seed 12345, narrow skills (18 jobs) — selected e and f plus baseline a.
2. three seeds and both skill ranges for a, e, f (45 jobs; a/e/f narrow seed 12345 reused).
3. best config e with Double 2 (`e2`: `--disguise-no-own-point=true --last-threshold=half`,
   no Double override, setup `given-peek-rare`) and Double 4 (`e4`: add
   `--override-file=tools/cards-sim/overrides/double-4.json`) for 3 seeds and both skill
   ranges (36 jobs).

Final correct-simulator results and the decision are in `tools/cards-sim/COSTS.md`. The
pre-fix `2393ca1` results were discarded; corrected simulator commit `dafc515` was merged
at `216a0d8`, switch/rule changes at `dec6b2c` (then the report commit).
