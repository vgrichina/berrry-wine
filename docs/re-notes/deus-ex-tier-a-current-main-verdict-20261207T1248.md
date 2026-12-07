# Deus Ex ORIGINAL 1.002f: current-main Training verdict, 2026-12-07

**Narrow gameplay PASS; release BLOCKED.** A fresh cooperative boot of the
registered original demo reached Training, accepted W movement, opened the first
unlocked door with an ordinary right-click, and walked into the red-floored room.
Eight selected PNGs were personally inspected. This is Windows 98 emulator
compatibility engineering; no media is redistributed or rehosted.

Evidence: `scratch/runs/deus-ex-tier-a-current-main-verdict-20261207T1248/`.
The tested main pin is `fb70924117e769bf66f439c28590a9ed95f647f4`, current at
task entry. Git-only in-memory loading excludes foreign runtime WIP. Its freshly
compiled module is
`b25166f527db978d729ca74875a7fdd08af51c24c969f43192d7c48538824038`.
Later main commits are not covered. `base.txt`, `compile.json`, the retained
module and excluded working-tree diff preserve the identities. No source fix
was needed; this publication changes documentation only, and claims no full
working-tree build. The pinned native `test/test-relative-mouse-input.js`
passes under the native supervisor with both output streams drained and fsynced.

All 112 registered paths exist. The original installer at
`test/binaries/candidates/deus-ex-demo/DeusExDemo.exe` matches registered SHA-1
`750fbda4f77977e5d03d931cd68c273e9968e914`, source
`https://archive.org/download/DeusExDemo/DeusExDemo.exe` (Archive item
`DeusExDemo`). EXE/Core.dll/Entry.dx match all three maintained
`test/test-deus-ex-demo.js` SHA-256 pins. `media-preflight.json` records every
registered path/hash and `registered-source.json` records the source/version.
No fetch or media preparation was necessary. The maintained test is an intro
smoke test, not a Training gate; it was read, not rerun as another original.

## Reproduction and observed route

Recover run-local scripts from `owned-inputs.patch`, preserve the registered
media paths, and compile with Node 24 `compile.cjs`. The preload reads the
recorded Git commit in memory; no source tree copy or worktree is used.
For a separately authorized fresh reproduction, run `launch2.cjs` with
`NODE_OPTIONS="--max-old-space-size=768 --require=ABS_RUN/preload.cjs"` and
`DEUS_CUSTODY=0`, using a new evidence destination. Existing scopes are closed.
`game2.cjs` and `fresh-2/next-1.json` through `next-8.json` are the exact inputs.

The guest command is `test/run.js --app=deus_ex_demo --screen=640x480
--batch-size=200000 --control-stdin --frozen --max-seconds=1100
--max-batches=1000000 --quiet-api --quiet-blocks --no-close --no-build
--repaint-every=10 --tick-ms-per-batch=25`, with `WINE_ASSEMBLY_WASM` pointing
to the retained module. Cooperative scheduling and registered SoftDrv/INI
overrides are used. No guest memory writes, console commands or snapshots occur.

| Batch | Personally inspected consequence |
| --- | --- |
| 800 | Black startup frame; no gameplay claim |
| 970 | Escape down for 10 batches/up, then 160 batches: visible main menu |
| 1000 | Relative move `(160,117)`, 30 batches: cursor above Training |
| 1030 | Relative adjustment `(25,28)`, 30 batches: cursor on Training |
| 1570 | Left down at client center `(320,240)`, 40 batches, up, then 500 batches: Training hall, health/compass/belt HUD and UNATCO title |
| 1720 | W down 130 batches/up, settle 20: close-up door and visible Unlocked marker, Jaime Reyes transmission |
| 1820 | Maintained `rclick:320:240`, 100 batches: open doorway and red floor beyond |
| 1920 | W down 80/up, settle 20: inside red-floored room facing its wall panel |

The hover precedes the held menu press; absolute coordinate sweeping was not
used. Existing relative-mouse, Win32 keyboard, left edges and consecutive
right-click controls suffice. No new input family was introduced.

Two launch scopes were used, only the second reaching guest startup. Scope 1
failed immediately because this worker enabled a log decorator at both nested
control levels: exclusive creation of `original-stdout.gz` returned EEXIST.
The bounded driver terminated its child; native exit 1/leaked false and outer
EOF/gzip/fsync receipts are retained. The inner failed pipelines report EOF
false and did not finish gzip; their empty files remain as failure evidence.
This is a demonstrated harness error, not an emulator hang or guest failure.
No closed endpoint was contacted. The authorized second scope disabled the
extra decorator and used the bounded driver's standard custody.

Scope 2 ended through acknowledged normal QUIT at 1920: control/native/outer
exit 0, both streams EOF/gzip/fsync, native tracked leaks false. Weighted slot
1 was released at 13:38:34Z. Finite admission was 900 seconds, no preemption;
the supervisor sampled at least 5,503,246,336 free bytes on `/home`. The focused
check independently held/released slot 2. No heavy capture, WARP, full-memory
hash campaign or timed benchmark ran. No box was created: box ID/state/expiry,
create/delete times and stop receipt are all null.

## Filed release blocker

`DEUSEX-CURRENT-MAIN-RELEASE-GATES-20261207T1248` is a missing-evidence blocker,
not an established emulator defect. The unique preparation-only entry is
`scratch/perf-suite/deus_ex_demo/tier-a-current-main-verdict-20261207T1248/deus_ex_demo/recipe.json`.
The real perf-suite loader accepts preparation and refuses measurement.
CPU/FPS are null; no promotion is requested.

Remaining work is explicit: on an owned temporary box, capture a compatible
current-module quiet snapshot and prove full memory, all mutable globals of all
instances and all 19 host parts with strict A/C/R restore; then capture and
qualify a FULL WARP gameplay window, presentation denominator and repeated
quiet V8/SpiderMonkey CPU receipts. Historical capsules cannot satisfy these
current-module gates. Separately test browser/default Worker pointer lock and
held-click input, touch controls, audible quality, renderer parity, longer
gameplay and packaging. This demo's private-use/no-redistribution terms remain
a distribution gate; do not publicly deploy it. Training completion, Liberty
Island and combat are unproven. Old snapshots, runtime capsules, automatic-review
rejected actions and parts, and foreign WIP remain unchanged. Stop after this
one-game verdict.
