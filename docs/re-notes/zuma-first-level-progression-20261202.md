# Zuma Deluxe: Level 1-1 completed, 2026-12-02

One fresh original Adventure run completed Level 1-1, Spiral of Doom, with
three ordinary aimed shots. The final Stats screen displayed 19,640 points.
This extends the [earlier score-762 gameplay](zuma-current-gameplay-20261202.md)
and [Zuma investigation](zuma-deluxe.md). Evidence is ignored under
`scratch/runs/20261202-zuma-first-level-progression/`.

The installed original `game/readme.html` documents mouse aim, left-click fire,
right-click ball swap, matching at least three balls, and clearing the remaining
chain after filling the Zuma meter. Three prior selected captures were personally
reviewed as guidance. An initial search wrongly omitted ignored PNG files;
explicit existence checks corrected that mistake before any result or launch.

The fresh title, normal GAL profile creation, Adventure selection, stage Play,
instructions and Level 1-1 used ordinary guest controls in our emulator. No prior
profile, config, snapshot or historical module was loaded, and no guest state
was edited. There was no emulator repair.

| Batch | Personally reviewed consequence |
| --- | --- |
| 800–1005 | Fresh title, GAL dialog, Adventure stage and instructions. |
| 1275 | Active chain, score 0, green ball loaded; lower-left green group visible. |
| 1276–1281 | Aim and one click at (220,550); green projectile visible. |
| 1501 | Cascade score 762, blue ball loaded; upper-right blue group visible. |
| 1502–1507 | Aim and one click at (840,260); blue projectile visible. Score 780 still includes the first cascade settling. |
| 1707 | Score 960; chain greatly reduced, blue loaded and upper-right blue pair visible. |
| 1708–1808 | Aim and one click at (840,80); score 1044, green Zuma meter, empty chain and +140 COMBO ×2 visible. |
| 2108 | End-of-level Stats screen: points 19640, combos 5, max combo 4. |

The retained, personally viewed captures are `after-green.png`,
`after-third.png` and `final.png`. Other orientation/projectile captures were
reviewed and removed to meet the evidence cap; their original hashes and encoding
metadata remain in `capture-encoding.jsonl`. Selected PNGs use nearest-neighbor
384×288 reduction and an explicitly quantized RGB332 palette. Batch numbers
are control boundaries, not frame counts or performance measurements. The Stats
screen proves this level's completion; persistence after restart was not tested.

The sole supervised 2400-second build-lock request retained its queue position.
Under that lock the single admission measured 1,549,475,840 bytes free against
1,544,035,231 required: the 1.5 GB floor, 43,785,231 bytes of conservative build
and transient workspace, and 250,000 bytes for retained evidence. The full build
passed, with 152 compiler inputs and module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The lock stayed held through gameplay and postflight; a single emulator slot
was released afterward. CLI/native limits were 360/400 seconds. The 100 ms
disk guard never triggered; its lowest queue-scope sample was 1,539,538,944 bytes.

All 57 requests received matching acknowledgments, including explicit quit.
Keypresses and clicks were balanced. The CLI closed with code 0 and both output
streams at EOF; build, game and queue supervisors exited 0 without leaks.
All 68 recorded process IDs were absent or non-running at verification.
Postflight verified 380 game-tree files, four shared DLLs, the canonical perf
entry, 113 actual runtime-read paths and maintained build provenance unchanged.
The focused CLI input source check passed. The global evidence checker reported
97 foreign containment errors and 61 foreign missing references; this run's
schema, containment and artifact checks are recorded separately.

Exact Git identity, compressed relevant binary diff, untracked source patch,
compiler-input hashes, arguments, input/ACK log and lifecycle receipts are retained.
`source.patch.br` decodes with Node's `zlib.brotliDecompressSync`; `.gz` files
decode with `zlib.gunzipSync`. No media, module or compiler-facts copy, download,
snapshot, WARP, benchmark or Boat box was created. Box ID, state, expiry,
creation/deletion times and stop receipt are all null.
