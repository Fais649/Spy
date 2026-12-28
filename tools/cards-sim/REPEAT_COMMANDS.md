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

Phases:
1. a-f, seed 12345, narrow skills.
2. three seeds and full skill range for the two best and for a.
3. best config also with Double 2 (no double override; setup=given-peek-rare; add its
   Disguise override/rule flags) and Double 4 (double-4.json; if 4 rare use combined
   4-rare+4) for the seeds/ranges as above.

Commands used in this session are in `tools/cards-sim/COSTS.md` (final report); temporary
driver scripts were in the session scratchpad.
