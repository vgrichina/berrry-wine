# Original Civ II Win16: tutorial save and first city, 2026-12-02

**Load a Game → TUTORIAL.SAV successfully reached the tutorial map, and ordinary
Orders → Build New City founded Washington.** The final map shows Washington
and the “Civ Tutorial: Your First City” production advice. This is an observed
city-founding consequence, not a completed turn, production cycle, or release
qualification. MGE was not run.

Evidence: `scratch/runs/20261202-civ2-win16-load-tutorial-gameplay/`.
I personally inspected every named capture below at original size. Emulated
mouse and keyboard controls test the guest's Windows compatibility inside the
emulator. No game-state patch, forced readiness, manifest relaxation, snapshot,
browser, replay, WARP, performance measurement, download or media change.

## Identity and custody

All 350 installed files matched the retained fixture inventory by exact size
and SHA-256 before the route; all 350 remained unchanged afterward.
`media-before.json` preserves the full comparison. Original CIV2.EXE is
1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
Original TUTORIAL.SAV is 69,749 bytes, SHA-256
`21b36d9a00aaf1941b124130ffd7225984d2d77a53e36d0a8e25c3c88557cc49`.
These establish installed local identity, with external authenticity still
uncertain. Missing source archive was not used as a gate.

Tested HEAD: `5c128e98ae8bfceb6067f709b7ff1b988c7a28ce`.
The complete ordinary build passed under the documented full-build-lock
fallback; no coordinated read agreement was available. The lock remained held
through route, all child closure, and postflight. Strict provenance passed
before and after with 152 compiler inputs and the same retained pair:

| Input | Bytes | SHA-256 |
| --- | ---: | --- |
| `current.wasm` | 2624624 | `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f` |
| `current-facts.json` | 3497900 | `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25` |

**Postflight source drift was detected:** another writer changed
`lib/snapshot/format.js` and `test/test-snapshot-format.js` during the scope.
Consequently the locked outer wrapper exited **1**, although the route and
both maintained native scopes exited **0**. No snapshot operation was requested;
this observation does not establish those changes were irrelevant to every
loaded dependency. A fully unchanged source cohort is not claimed. The exact
preflight source inventory, Git binary diff and untracked patches are retained
in `pins-before.json`, `source.diff.gz`, `new-source.patch.gz`; postflight paths,
identities and current Git diff are in `postflight.json`, `drift-post.json`,
`drift-post.patch`. Hash comparisons are evidence, not a source lease. No shared
implementation or test was edited by this worker. The build's wall warning
was nonfatal and is not a performance result.

## One fresh route

From `/home/user/wine-assembly`:

```sh
flock -w 2400 /tmp/wine-build.lock node scratch/runs/20261202-civ2-win16-load-tutorial-gameplay/locked.cjs
```

The locked controller runs the full build, then maintained
`tools/route-scope.cjs launch` with task-owned `route.config.cjs`. Its slot
controller acquires one weighted slot (slot 1; app has no bigMemory flag).
The actual CLI vector is retained in `command.json`:

```sh
WA_SKIP_EXE_COMPAT_PATCHES=1 node test/run.js --app=civ2_win16 --batch-size=100000 --control-stdin --frozen --max-seconds=240 --max-batches=8000 --quiet-api --quiet-blocks --no-close --repaint-every=1000000 --no-build --wasm=scratch/runs/20261202-civ2-win16-load-tutorial-gameplay/current.wasm --clock=batch --tick-ms-per-batch=20
```

Each click below is move, step10, left down, step10, left up, step10;
each key is down, step10, up, step10. Additional steps are stated explicitly.
The batch is the acknowledged controller batch, not a guest-dispatch timestamp.
`commands.ndjson` and `request-*.json` preserve exact commands and UTC times.

| Batch and ordinary action | Personally inspected capture / result |
| --- | --- |
| Step400 | `startup-400.png`: English selected, language OK/Cancel. |
| 400 click209,280; step270 | `heralds-700.png`: Turn OFF heralds selected. |
| 700 click322,327; step220 | `intro-950.png`: intro starfield/title animation. |
| 950 Escape; step160 | `main-menu-1130.png`: seven choices, including Load a Game. |
| 1130 click448,391 | `load-selected-1160.png`: Load a Game visibly selected. |
| 1160 click478,463; step80 | `picker-1270.png`: Open picker, Save Files (*.SAV), TUTORIAL.SAV visible in C:\. |
| 1270 click103,185 | `tutorial-selected-1300.png`: TUTORIAL.SAV highlighted and in File name. |
| 1300 click359,82; step150 | `after-load-1480.png`: Difficulty Level: Chieftain; Emperor Abe Lincoln of the Americans; 4000 B.C. This is loader confirmation. |
| 1480 click321,278; step100 | `post-confirm-1610.png`: actual map and first tutorial advice, “find a suitable site and found your capital city”; Settlers, Grassland visible. |
| 1610 click321,119; step40 | `settler-map-1680.png`: advice dismissed, American Settlers on Grassland, Moves1. Site is beside water/river on the revealed land. |
| 1680 click174,31 | `orders-1710.png`: ordinary Orders menu, enabled Build New City, shortcut b. |
| 1710 click216,52; step40 | `build-city-1780.png`: What Shall We Name This City? Washington selected. |
| 1780 click209,274; step80 | `city-founded-1890.png`: Found New City, “Washington Founded: 4000 B.C.” |
| 1890 click321,348; step80 | **Final `city-consequence-2000.png`**: Washington label and size1 city marker on map; “Civ Tutorial: Your First City” explains production and the CHANGE button in the forthcoming city screen. |
| 2000 quit | Explicit quit ACK, stdin END, actual process close. No further guest controls. |

The first observed city consequence is therefore concrete: an active Settler
position became the named capital, with the founding announcement and new
city tutorial. The final status panel still displays Settlers; no inference
about its internal unit record or completed turn is made. The forthcoming
city-information screen, production selection/completion, movement and end
turn were not tested. No blind Enter sequence or guessed picker path was used.

## Actual closure and verification

The fresh CLI began at 22:52:28Z; explicit quit ACK was received at
22:56:17.414Z, within CLI240s/native270s and the finite8000 batch limit.
All **103 sends have 103 replies**, with no held key/button at final batch2000.
`game-close.json` records PID2586288, actual exit0, no signal, both stdout and
stderr EOF. `slot-close.json`, `scope-close.json`, `launch-close.json` and both
native receipts record actual exit0, no termination trigger, no errors or leaks.
All five tracked runtime PIDs were absent on direct postflight checks; a
nonblocking flock probe confirmed slot1 released. The board watcher was stopped
and joined. `locked-close.json` records outer1 at22:56:21.020Z for the two
foreign source drifts above; the full build lock was released with actual
wrapper exit. No stale endpoint was contacted and no second route was run.

Maintained `node --test test/test-route-scope.cjs` passed nested success/failure
propagation, receipts and error/cleanup paths. No test threshold changed.
Native disk monitoring observed a minimum8,421,470,208 free bytes, above6GB;
new evidence is below100MB. Every retained PNG is referenced above, including
the final capture. Git plus recorded patches is the source archive; game media
was not copied. The note is published with explicit own-path commit and strict
pull/push; evidence metadata is sealed last after publication and checks.
No automatic-review rejection occurred. No workers or test boxes were created:
box ID/state/expiry/create/delete/stop receipt all null.
