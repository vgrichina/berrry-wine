# Original Civ II Win16: city production selection, turn UNKNOWN

**Washington's production was changed from Warriors to Barracks through the
ordinary CHANGE picker. Turn advancement remains UNKNOWN.** After closing the
city screen, the map displayed “End of Turn (Press ENTER)”. One Enter down/up
followed by 80 additional batches left the capture unchanged at 4000 B.C.
The route stopped at this concrete ambiguity; no alternate input was tried.
Selection is not completed production, a completed turn, or promotion.

Evidence: `scratch/runs/20261202-civ2-win16-city-production-turn/`.
All named captures below were personally viewed at original size in this fresh
run. The predecessor `0906ba60a` note and retained controller source were read
only as a recipe. Its closed process scope was never contacted. Emulated mouse
and keyboard controls test guest Windows compatibility inside the Windows 98
WebAssembly emulator. No guest-state writes, forced calls, patches, browser,
snapshot, replay, WARP, benchmarks, downloads, media changes or workers.

## Current build and original media

Tested HEAD: `799b7fc48cbe91acdf78aef2de81b98731972297`.
One complete ordinary `bash tools/build.sh` passed under
`flock /tmp/wine-build.lock`. The documented full-build-lock fallback remained
held through the route, all children closing, and postflight. No source lease
is inferred from hashes. Strict current provenance passed before and after,
with 152 compiler inputs and build fingerprint
`12c56c26fba47f674019cdcaa000290b9fee54347062b9b4156aa34b3f30c8d8`.

| Retained input | Bytes | SHA-256 |
| --- | ---: | --- |
| `current.wasm` | 2624624 | `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f` |
| `current-facts.json` | 3497900 | `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25` |

All 350 original installed files matched the retained fixture inventory by
size and SHA-256 before launch; all remained unchanged afterward. CIV2.EXE is
1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
TUTORIAL.SAV is 69,749 bytes, SHA-256
`21b36d9a00aaf1941b124130ffd7225984d2d77a53e36d0a8e25c3c88557cc49`.
This establishes local installed identity; external authenticity is uncertain.
No missing-archive gate was imposed. MGE was not run.

`provenance.json`, `pins-before.json`, `media-before.json`, `postflight.json`,
`source.diff.gz` and `new-source.patch.gz` retain exact identities and recovery
from Git plus relevant dirty/new-file patches. The postflight inventory reports
no changed preflight source paths and no media drift. These observations do
not replace coordinated source ownership. No shared implementation was edited.
The nonfatal build wall warning supplies no performance result.

## One fresh finite registered route

From `/home/user/wine-assembly`:

```sh
flock -w 2400 /tmp/wine-build.lock node scratch/runs/20261202-civ2-win16-city-production-turn/locked.cjs
```

The locked controller runs the full build, then maintained
`tools/route-scope.cjs launch` with task-owned `route.config.cjs`. Its slot
controller acquired weighted slot 1; `civ2_win16` has no bigMemory flag.
Native game deadline was 380 seconds, with finite cleanup and outer queue
deadlines. Exact CLI vector (`command.json`):

```sh
WA_SKIP_EXE_COMPAT_PATCHES=1 node test/run.js --app=civ2_win16 --batch-size=100000 --control-stdin --frozen --max-seconds=350 --max-batches=10000 --quiet-api --quiet-blocks --no-close --repaint-every=1000000 --no-build --wasm=scratch/runs/20261202-civ2-win16-city-production-turn/current.wasm --clock=batch --tick-ms-per-batch=20
```

Each click is mousemove, step10, left down, step10, left up, step10.
Each key is keydown, step10, keyup, step10. Batches below are controller
acknowledgments, not guest-dispatch timestamps. `commands.ndjson` and
`request-*.json` preserve exact commands, replies and UTC times.

| Starting batch / action | Personally viewed resulting capture |
| --- | --- |
| Step400 | `startup-400.png`: English selected; OK. |
| 400 click209,280; step270 | `heralds-700.png`: Turn OFF heralds selected; OK. |
| 700 click322,327; step220 | `intro-950.png`: title/starfield animation. |
| 950 Escape; step160 | `main-menu-1130.png`: Load a Game visible. |
| 1130 click448,391 | `load-selected-1160.png`: Load a Game selected. |
| 1160 click478,463; step80 | `picker-1270.png`: C:\\ picker, Save Files (*.SAV), TUTORIAL.SAV. |
| 1270 click103,185 | `tutorial-selected-1300.png`: TUTORIAL.SAV highlighted and in File name. |
| 1300 click359,82; step150 | `after-load-1480.png`: Chieftain, Emperor Abe Lincoln of the Americans, 4000 B.C.; OK. |
| 1480 click321,278; step100 | `post-confirm-1610.png`: map and tutorial instruction to found the capital. |
| 1610 click321,119; step40 | `settler-map-1680.png`: American Settlers, Grassland, Moves1. |
| 1680 click174,31 | `orders-1710.png`: enabled Build New City. |
| 1710 click216,52; step40 | `build-city-1780.png`: Washington selected in naming dialog. |
| 1780 click209,274; step80 | `city-founded-1890.png`: Washington Founded: 4000 B.C. |
| 1890 click321,348; step80 | `first-city-advice-2000.png`: Washington size1; Your First City explains single-item production and CHANGE. Viewed before dismissal. |
| 2000 click321,162; step60 | **Before `city-before-2090.png`**: City of Washington, 4000 B.C., population10,000, treasury50 gold; food2/surplus2, trade3/corruption0, support0/production3; Palace. Current production unit icon. |
| 2090 click592,250; step20 | `production-choices-2140.png`: Warriors selected (4 Turns, ADM1/1/1 HP1/1); Settlers (14 Turns, ADM0/1/1 HP2/1); Barracks (14 Turns). Military advisor recommends Warriors; domestic advisor recommends Barracks. |
| 2140 click228,348 | `barracks-selected-2170.png`: Barracks highlighted, 14 Turns. |
| 2170 click474,461 on OK; step20 | **After `production-after-2220.png`**: Barracks label and building icon replace the unit icon; Production3 remains visible. This proves accepted selection only. |
| 2220 click601,459 on Exit; step30 | `map-after-city-2280.png`: Washington map, 4000 B.C., 50 gold; “End of Turn (Press ENTER)”. |
| 2280 Enter down/up; step80 | **Final `after-end-turn-2380.png`**: same 4000 B.C., 50 gold, Washington and End of Turn prompt; PNG byte-identical to batch2280. No visible turn/year consequence. |
| 2380 quit | Explicit quit ACK, stdin END, actual close. No further guest controls. |

The initial picker identifies the prior item as Warriors. After OK the city
explicitly names Barracks. No shield accumulation, building completion, year
change or resource consequence after End of Turn is established. The Enter
command acknowledgment is host control evidence; it does not prove guest
character consumption. The cause of the unchanged screen is UNKNOWN. No
keypress variant, repeated Enter, alternative turn command or input diagnostic
was attempted after this ambiguity.

## Actual closure and limits

Fresh CLI ready: 23:04:59.748Z. Explicit quit ACK: 23:09:13.353Z.
All 148 commands received 148 replies; final batch2380, no held key/button.
`game-close.json` records PID2607216, actual exit0, no signal, stdout EOF and
stderr EOF. Controller, slot, both maintained native scopes, scope/launch
wrappers and locked outer all exited0. `scope-close.json` and
`launch-close.json` record no errors, no forced termination and no leaks.
All seven tracked route/watcher PIDs were absent on postflight checks.
Nonblocking flock probes verified slot1 and build lock released. The board
watcher was stopped and joined. No stale endpoint was contacted or route retried.

`node --test test/test-route-scope.cjs` passed the maintained nested
success/failure propagation and cleanup cases. Runtime disk minimum was
8,380,162,048 bytes, above6GB; retained new evidence is below100MB. Every PNG
is named above, including the final capture; no frame series or media copies.
Global evidence-check findings concerning unrelated records are recorded
separately; this run's schema, contained artifacts and hash readbacks are checked.
The owned note is committed with its explicit path and strict pull/push;
`result.json` is written last. No automatic-review rejection occurred.
No box was created: box ID/state/expiry/create/delete/stop receipt are all null.
