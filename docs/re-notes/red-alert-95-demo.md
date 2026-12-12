# Command & Conquer: Red Alert (Win95 demo)

Westwood's 1997 demo CD in `test/binaries/win98-games-a-d/CnC-Red Alert Demo-SW/`.
The CD's `INSTALL\` directory is the game itself: `RA95.EXE` (v1.19 demo) runs
straight from it, with `MAIN.MIX`, `REDALERT.MIX`, `REDALERT.INI`, `RESLIB.DLL`
and the `THIPX16/32.DLL` IPX thunk pair beside it. No installer run needed.
Registry id `red_alert_95_demo` (localhost-only), manifest written by
`tools/gen-win98-games-a-d-manifests.js`.

## Accepted-module ore delivery (2026-12-01)

Run `20261201-red-alert-ore-delivery` established ordinary refinery delivery
in a fresh Normal/Allies mission: **3700 → 4400 credits (+700)** after a
selected harvester collected ore, returned with five green cargo pips, and
left the refinery with empty pips. Another 256 batches with no game input
left cash at 4400. No purchases, sales or new orders occurred during that
collection/return/unload interval. This is this run's economy consequence;
the historical mission win below is separate evidence.

The scenario's MCV arrived and deployed by its scripted order, without a
player deployment click. Fresh full 640×480 images supplied every pointer
coordinate; use the mapped displayed position, with no y-minus-40 rule.

| Batch | Personally inspected checkpoint |
|---|---|
| 2048 / 2304 / 2560 | MCV arriving, traveling south, then deployed Construction Yard; cash 6000 |
| 2592 | Power Plant tooltip **$300**, sidebar `(532,245)` |
| 3392 | Power Plant READY, cash **5700** |
| 3456 / 3488 / 3648 | White footprint preview at `(320,280)`, accepted placement, completed plant and green power meter |
| 3680 | Ore Refinery tooltip **$2000**, sidebar `(532,342)` |
| 8064 | Refinery READY, cash **3700** |
| 8128 / 8160 / 8416 | White preview at `(380,300)`, accepted placement, completed refinery and harvester |
| 8448 / 8960 | Selected harvester leaving with empty cargo pips, then traveling north; cash 3700 |
| 9472–10624 | Ore-field collection, progressively filling green cargo pips |
| 11008 / 11264 | Returning loaded harvester with five green pips; cash 3700 |
| 11392–11840 | Dock approach and alignment at refinery; cash still 3700 |
| 12096 | Harvester departed with empty pips; cash **4400** |
| 12352 | Further 256 no-input batches; cash remains **4400** |

Only accepted `scratch/runs/20261130-directdraw-caps-output/baseline.wasm`
(SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`) ran, with `--no-build`, fixed 512 MiB,
`--tick-ms-per-batch=33` from launch and batch size 100000. Current source
diverges; this is not current-build qualification. Absolute Node 24.18.1
and the owned absolute `launch.cjs` entrypoint were used. All eight manifest
references passed preflight, with no media acquisition or copies.

The byte-identical expiry-safe Stronghold caller/release dependencies and
their passing receipts were reused; changed game arguments/plans passed
production parser/evaluator, real renderer.canvas PNG and schema checks.
Each request advanced at most 32 batches including independent physical UP;
one gesture per request. Matching immutable expiry was checked before reply
read and before ACK. All 426 non-quit requests had ordered equality and ACKs.
Ordinary game inputs alone produced the delivery; no resource/state writes,
cheats, seeded saves or external peers were used.

The single native scope closed normally through the control harness after
the settled checkpoint, in 595.764 seconds including closure. This was
**harness quit**, not a demonstrated native menu Quit. Actual outer wait,
runtime, driver, release, supervisor and watcher exited 0; runtime and outer
supervisor/watcher pipes reached EOF. All recorded PIDs were absent and the
owned disk TMP was removed. No runtime failure, restart or retry occurred.
See the run's `REPORT.md`, ordered journals, selected full PNGs and closure
receipts for evidence and the incomplete actual-load-census limitation.

## Route to winning Allied mission 1 (frozen control, 33 ms/batch)

Run `20261124-red-alert-win` won this mission. It was played frame by frame,
taking a step/png before every action, with:

```
node test/run.js --app=red_alert_95_demo --control=8125 --frozen \
  --tick-ms-per-batch=33 --batch-size=100000 --quiet-api --quiet-blocks
node tools/ctl.js -s :8125 step N | png F | click X,Y | key VK | cmd ...
```

Each batch is 33 ms of guest time, so a `ctl record on F --every=1 --scale=2`
recording plays back in real time at 30.3 fps. That recording is 1280x960;
crop it to the game with `crop=1280:800:0:80`.

**Coordinates are now letterbox-mapped.** `snapshot`'s `pointerMapping` puts
the 640x400 game at dst y=40, so click where a thing is drawn on the 640x480
PNG. The "click (x, y-40)" rule in the older route below is obsolete.
Mid-run `ctl png` captures are not black.

| batch | action / screen |
|---|---|
| ~1800 | main menu; click (321,223) Start New Game |
| | click (125,270) twice to pick Easy, then OK at (498,292) |
| | click (260,268) Allies; the briefing comes about 200 batches later |
| ~2400 | click OK (318,311) on the briefing: the snow map, MCV and squad in the NE corner |
| ~40650 | MISSION ACCOMPLISHED, then the score screen |

After the menus, `cmd set-batch-size:80000`. RA spins on API calls when idle,
so that budget still leaves it spare capacity and it runs at full guest speed.
Wall cost is about 1.5-2x real time.

Play:

1. Deploy the MCV.
2. Build 2 power plants, a refinery, a war factory and a barracks.
3. Build light tanks plus rifle and rocket infantry. RA 1.19 has no build
   queue, so click again after each unit finishes.
4. Ctrl+1 assigns the team (`cmd keydown:17`, `cmd keydown:49`, then the two
   keyups). `key 1` selects it and `key H` jumps home.
5. The Soviet base is west along the bottom road, on this side of the river.
   Shoot the explosive barrels:
   - the barrels by the entry turret
   - the cluster by the power plants

   Each chain-explodes most of the base. Then kill the barracks, the war
   factory, the kennel and the stray infantry on both river banks.
6. Clear the NW road and keep your tanks off it. The convoy trucks enter from
   the NW, ford the river (barrels blew the first bridge), drive east along
   the bottom road and leave off the SE edge. The win fires when they are gone.

These all worked: edge scrolling (park on x=0/639 or y=40/439, then step),
drag-select, attack and move cursors, building placement, sidebar arrows and
hotkeys. No emulator gap was hit on this route.

## Older route (headless, default 200 ms/batch clock)

All mouse coordinates are host canvas coordinates. The game runs a 640x400
mode that we letterbox 40 px down inside 640x480, but `GetCursorPos` is not
letterbox-corrected. **A host point (x, y) lands at game (x, y)**, so to hit
something the screen shows at (x, y+40), click (x, y).

| batch | action / screen |
|---|---|
| ~96 | `timeSetEvent(16ms periodic)` + `Sleep(1000)` timer self-check (see below) |
| ~100000 | main menu: Start New Game / Exit Game |
| 120000 | click (321,183): Start New Game, then the difficulty slider |
| 170000 | click (500,253): OK, then "Choose your side" |
| 200000 | click (260,228): Allies, then the mission briefing |
| 640000 | click (318,271): OK, then the first Allied mission (snow map, squad + MCV) |
| 900000+ | click a unit, click ground: it drives there |

Use end-of-run `--png-canvas --png=` captures. Mid-run `B:png:` captures came
back black on this 640x400 mode, which is a capture-path gap, not the game.

## Emulator gaps fixed

- **THIPX32 `_IPX_Initialise`.** THIPX32 is a flat thunk to THIPX16 and the
  real-mode IPX driver. Our `ThunkConnect32` reports success without
  connecting, so loading the real DLL jumps into its unfilled thunk table.
  `_IPX_Initialise` (cdecl, no args) is a constant-FALSE stub row in
  `api_table.json`, the answer of a box without IPX installed. The other
  `_IPX_*` exports stay unimplemented: they are only reached after a
  successful initialise.
- **Main-thread Sleep between thread slices** (`lib/thread-manager.js`
  `noteMainSleep`). At `0x553ad0` the game starts a 16 ms periodic
  `timeSetEvent`, Sleeps 1000 ms and compares a tick counter (`0x6525bc`); an
  unchanged counter is "There has been a timer initialization error". The CLI
  re-ran main between cooperative slices before recording the Sleep deadline,
  so the Sleep returned before the new winmm timer thread had run once.

## Open

- Mouse input is letterbox-mapped as of the 2026-11-24 run; the older note
  saying it was not is outdated. The offset was a headless-only gap, closed
  by b6e18c196 (2026-10-10, four days after the older route): run.js presents
  lazily, so until a png had been taken the renderer had no exclusive
  transform and mapped every host point 1:1. `refreshInputPresentation` now
  derives it before each mapped event. The browser repaints every frame and
  always had the transform. `test/test-ddraw-letterbox-cursor-pos.js` holds
  GetCursorPos, WM_MOUSEMOVE/WM_LBUTTONDOWN lParams and SM_CX/CYSCREEN to
  mode coordinates for 640x400, 640x480 and 320x200 (run
  `20261124-ra95-mouse`).
- FPS and the browser path were not evaluated. The CLI recorder captured
  audio, but nobody has listened to it.

Evidence:
- `scratch/runs/20261006T005200Z-red-alert-95-demo-claude202b4b39-mission1`
- `scratch/runs/20261124-red-alert-win`: mission 1 won, with a 1280x800 video

## Crash: "invalid shared heap memory access" (berrry.wine report, 2026-11-24)

- Guest state at the throw: EIP `0x5a3033` (`mov [ebx], al` in a vertical
  pixel-line loop, step `[ebp-0x1c]` = pitch), EBX `0x80000182`,
  ECX `0xffecd558`, EDX `0xfffffffd`. The line length was -3, so the
  `dec ecx / jnz` loop ran ~1.25M rows down the 640x400 surface until it hit
  the Win98 shared arena at `0x80000000`, where the host refuses an access
  outside a live `HEAP_SHARED` block. RA never calls `HeapCreate`.
- Cause: GetCursorPos returned the raw browser pointer, which can be outside
  the DirectDraw mode (drag a selection box past the picture). Windows never
  puts the cursor off screen, and RA sizes the selection box from it
  unchecked.
- Fix: `$handle_GetCursorPos` clamps to `SM_CXSCREEN`x`SM_CYSCREEN` (the mode
  while one is set) and to an active ClipCursor rect.
  `test/test-get-cursor-pos-screen-clamp.js`.
- Evidence: `scratch/runs/20261124-ra-sharedheap`.

## Benchmark gameplay route (branch clock, 2026-11-30)

- Why older benchmark windows showed only the title: they ran the default
  200 ms/batch clock, where the mission needs roughly 640000 batches, so a
  40000-80000 window is boot and menus. At `--tick-ms-per-batch=33` under
  `--branch-clock` the Allied mission 1 is live at about batch 2400.
- Args: `--app=red_alert_95_demo --tick-ms-per-batch=33 --batch-size=100000
  --png-canvas --branch-clock`, b=4300, window 2800:4300. Inputs: menu clicks
  1800/1850/1900, mission start 2310, then drag-selects and move/MCV orders
  through the window (the full list is the `ra` entry of
  `scratch/runs/20261130-bench-more-apps/scripts/routes-A.json`).
- Frames: snow map, squad and MCV moving under orders throughout the window.
- Box E-core: window about 35 s user, whole run about 100 s. All arms
  (`--uop-opt` 0xffdb7/0x6ffdb7/0x6ffdb3, `--no-fpu-direct`) give the same
  Stats (37909275 API calls, 4300 batches) and end frame.
- `--uop-opt=0x4` (R3 alone) vs 0 to batch 3300: per-batch registers, Stats,
  end frame and the guest-state hash (GHASH) at 3000 and 3300 are identical.
  Only the full-memory hash differs (uop arena contents).

## Current mission progress (2026-12-04)

[Squad advance and powered base](red-alert-mission-progress-20261204.md)
records the current-module ordinary Allied opening, player MCV deployment,
completed Power Plant, restored progress checkpoint, and the precise disk-guard
blocker that excluded the attempted representative WARP capsule.

## Refinery continuation admission (2026-12-05)

[Refinery continuation and storage blocker](red-alert-refinery-income-20261205.md)
records the verified retained powered-base recovery and the forecast-inclusive
pre-guest disk refusal. No new refinery, income, restore or strict capsule is claimed.

[Serialized refinery action](ra95-refinery-action-20261205T001430.md) records
the later single 480-second exclusive-budget lock timeout despite sufficient
sampled disk admission. No guest, refinery, income, new save or restore ran.

[Current refinery delivery and income](ra95-refinery-income-20261205T003731.md)
resumed S5247, built a refinery, and observed loaded-truck unloading for
**3700 → 4400 credits (+700)**. New ordinary S14357 restored normally to
S14420 with a byte-identical full canvas and 4400 credits.

[Barracks and rifle infantry continuation](ra95-next-mission-20261205T0050.md)
resumed that S14357 checkpoint, completed a Barracks and one Rifle Infantry
through original controls, and saved normal S17139. Separate normal restore
to S17202 reproduced the full canvas byte-for-byte, with 4000 credits.

[Rifle Infantry southwest scouting](ra95-progress-20261205T0123.md) sends
that already produced infantry to the unexplored cliff, revealing a red
vehicle and nearby objects. New normal S18671 restores five batches with
a byte-identical full canvas. The demo Options menu has no Save entry.

[Original mission runtime attempt](ra95-original-mission-gameplay-20261205.md)
records the current-policy persistent pipe handshake and sole fresh original
runner exit on missing `cli-wave-callback-owner` before mission restore. The
supplemental recipe adds a same-Git helper candidate; its isolated import passes,
while historical helper identity remains UNKNOWN. No supplemented game retry
or new gameplay/CPU qualification is claimed.
Historical UNKNOWN, qualified/OPEN evidence and rejected scopes are preserved.

[Authenticated desktop startup and original mission continuation](ra95-desktop-startup-mission-20261205.md)
implements private socket roots plus authenticated authority/client Workers,
proves the original CLI's preallocation fence, and resumes S30789 through a
persistent actual controller for an ordinary attack on a visible enemy structure.
Historical helper identity remains UNKNOWN; CPU remains unmeasured.

[Bounded canonical mission recording](ra95-canonical-mission-replay-20261205.md)
records a fresh useful vehicle order, settled S32290 checkpoint, exact restore,
and authenticated original-recorder scanner Worker support. The run's final
result states whether a complete guest-clock window qualifies; CPU stays null.

[Incremental authenticated gameplay recording](ra95-incremental-gameplay-recording-20261205.md)
records exact S32290 restore, a southwest vehicle order, and a complete
10032-guest-ms WARP with 146 presentation events. It diagnoses recorder scan
overhead and retains the strict engine/canonical outcome in its final evidence;
CPU remains null and historical incomplete/UNKNOWN scopes remain unchanged.

## Fresh default campaign first movement (2026-12-11)

Run `red-alert-current-first-unit-runtime-fix-20261211T3604` used the original
registered CD `INSTALL` directory directly. `fetch-fixture --plan` reported
local-complete; all eight manifest files, their sizes and `c:\\` paths were
checked, including both MIX files, INI, RESLIB and both IPX DLLs. RA95.EXE
SHA-256 is `52d282523555cba978a1d90ec739abb5035fdb32e5bc1f63e8225914599f2580`.
The run retains every media hash and a final unchanged-media check. Nothing
was downloaded, installed, patched or imported.

The first current-default blocker was paid CPU capacity, before campaign
input: at the fallback 5,000 blocks/s the title remained unchanged through
batch 141100. Between 71000 and 81100, 40,400,000 main-thread plus 282,800
sibling blocks charged 8,136,560 guest ms; only the first of four original
16/25 ms multimedia timers advanced. The registered CLI capacity is now
5,000,000 blocks/s. Time still comes from charged work; callback bodies,
periods, deadlines, audio and thread ownership are unchanged.

`test/test-red-alert-cpu-capacity.js` executes authored x86 work and actual
WinMM callbacks through the production module. The old capacity produces
callback counts `[200,0,0,0]` with no not-yet-due interval; the registered
capacity produces `[10,6,9,9]` and a not-yet-due interval. It also checks
deadline admission, exactly one callback per dispatch, unchanged periods,
exact work charging, stable clock reads and cancellation. The same test
failed before the registry change and passed afterward.

Fresh Normal/Soviet campaign proof, default audio, cooperative threads,
software renderer, service clock and compiler (no command-line clock or
capacity override), using full 640x480 displayed coordinates:

| Batch | Ordinary input / observed response |
|---|---|
| 33000–53100 | Escape closes the title; main menu appears |
| 53100 | Start New Game `(321,223)` |
| 54100 | Accept untouched Normal difficulty `(499,292)` |
| 55100 | Soviet `(380,268)` |
| 85100 | Briefing OK `(318,295)` |
| 97100 | Battlefield; select one infantry unit `(304,276)` |
| 97300–97500 | One selection bracket; pointer hover at `(337,317)` shows the movement cursor |
| 97500 | One left click on ground `(337,317)` |
| 97900 | The unit's selection bracket and health bar translate together by `(+4,+2)` pixels, bracket center `(304,278)` to `(308,280)`; nearby buildings remain fixed; immediate stop |

No attack, construction or economy orders were issued. Scenario background
units were already active; this is only a first player movement proof, not
combat or mission qualification. The scripted Allied MCV was never used as
player movement evidence. The final controller, native supervisor, game and
outer wait all exited 0 with quit ACK, both log EOFs, gzip/fsync and no leaks.

The fresh Allied route separately stalled after briefing OK in an audio
housekeeping loop. Diagnostic count instrumentation, uop-off, or some
optimizer masks let it advance; small authored loop/call reductions passed
and did not establish a compiler defect. Those scopes and two earlier
observer failures are retained honestly. No compiler workaround was added,
and the final Soviet proof used untouched compiler defaults. Current-main
AoE wait-admission commit `845b35cef` was present in that final run; the
capacity control isolates this task's registry change. The freshly built
module SHA-256 was
`27d502876d7cad5e0b6e20cd559df4e534a7f9f515fffe430b42f8e51bc5bbab`.
Historical Dec 1/5 runs above remain route references, not defaults or
current-build acceptance.

## Allied briefing transition: cooperative critical-section handoff (2026-12-11)

Run `red-alert-allied-briefing-runtime-fix-20261211T3624` fixes the remaining
current-default Normal/Allied transition. The original eight-file CD INSTALL
closure and EXE hash above remain unchanged; no download or media modification
was needed. The earlier CPU-capacity fix `e1c57e466` remains in force.

The apparent audio housekeeping loop was returning normally. A one-block
walk observed both five-record passes finish and return through the sound
caller to palette fading. The fade waited on timer progress. Meanwhile the
main thread repeatedly entered and left the same private critical section;
the multimedia timer thread was parked at EnterCriticalSection. Large
cooperative slices repeatedly ended while the main owned the section, so the
worker retried at precisely the wrong phase. Original timers stopped around
69,000 guest ms while paid service time advanced beyond 121,000. Optimizer
masks and instrumentation changed scheduling boundaries, explaining their
apparent benefit without establishing a compiler defect.

A final private LeaveCriticalSection now asks the shared ThreadManager
whether an active, unsuspended cooperative instance is parked on that mapped
section. If so, it completes the normal stdcall return and yields the rest of
its slice. EnterCriticalSection still performs acquisition; no ownership,
clock, deadline or API result is fabricated. Recursive and invalid releases,
unrelated sections and preemptive Worker scheduling retain their behavior.
Synchronous nested message dispatch cannot preserve a yield frame and is
excluded. Browser and CLI wire the same scheduling hint; no optimizer or game
address is involved in the implementation.

`test/test-critical-section-handoff.js` loads an authored PE through the
production loader, uses real thread IDs 1 and 2, parks an actual x86 contender,
and runs an owner that repeatedly unlocks/relocks inside a 4,000-block slice.
The baseline fails with owner 1 still holding the section. The fixed module
returns after the completed Leave with a balanced stack, then the waiter
acquires and performs exactly one protected increment. Unrelated releases,
suspended peers, Worker mode, cleared parking and uncontended execution are
also checked. Existing aligned/packed concurrent ownership, recursion,
multimedia callback/context/handoff, registered CPU capacity, service-clock,
AoE II actual-wait/hover and browser-yield controls all pass (14 focused tests,
plus the new RED/GREEN regression). Node 24 locked full build passes.

Fresh original default proof used Start New Game `(321,223)` at 53100,
untouched Normal `(499,292)` at 54100, Allied `(260,268)` at 55100, then
briefing OK `(318,311)` at 85100. At 100100 the snowy battlefield and original
"Clear the way for the convoy" objective were visible. A single click on the
Allied vehicle `(252,188)` produced its selection bracket and health bar at
100300. The run stopped immediately: no movement, attack, construction,
economy or deeper-play orders. Audio, cooperative threads, software rendering,
registered service clock and compiler were defaults throughout this proof.
The controller, game, native supervisor and outer process exited 0 with quit
ACK, both EOFs, gzip/fsync and no leaks. Two earlier diagnostic observer errors
are retained as failed, closed scopes; neither was resumed. Historical failed
scopes and prior evidence remain unchanged.

## Default-browser Allied transition and first selection (2026-12-12)

Run `red-alert-default-browser-allied-first-selection-runtime-fix-20261212T4272`
used the registered `red_alert_95_demo` and unchanged 3624 CD INSTALL pins:
the eight manifest files, original EXE and manifest all match. One original
browser invocation reached Start New Game, accepted untouched Normal, chose
Allied and accepted the completed briefing. The snowy battlefield displayed
"Clear the way for the convoy". No transition or selection blocker reproduced;
this is a notes-only verification, with no core fix or new build.

Inputs came from the actual 937×773 viewport, with `defaultViewport:null`
and unchanged attachment geometry. Start New Game was `(310,451)`, Normal OK
`(475,516)`, Allied `(252,492)` and briefing OK `(307,532)`. After two
stationary views, one balanced 60 ms LEFT click at `(245,418)` selected a
visible Allied vehicle. Moving the pointer away without another click left
its white selection bracket and green health bar visible in two captures.
Pixel checks find both absent before selection and present afterward; button
masks and physical keys are released. Three fixed scenery patches match across
the observations. A fourth changes during autonomous activity and is retained
as a failed initial analysis assumption, not camera-motion proof.

The run stopped immediately after released selection persistence. No movement,
attack, construction, economy or deeper-play orders were issued. Infantry,
airborne activity, automatic MCV deployment and scenario construction occurred
naturally while observing; these are not attributed to player orders.
Main and secondary guest Workers, default deadline clock, audio, renderer,
Skip intro and registered settings were untouched. The observed renderer was
2D DirectDraw with an OffscreenCanvas layer and HTML presentation canvas;
the WebGL dropdown does not establish a WebGL execution claim. Audio quality,
performance and Windows parity were not evaluated.

All 593 pinned served files match preflight, with standard support aliases
and HTTP206 range validation. Capture-helper controls and all three structured
exception-collector positives pass, including the String-only RED control.
Original startup still logged unavailable `stdole32.tlb` (HTTP404); no DLL or
support substitution was made. Generated state remained in the run's VFS and
registry. The tested module was
`269a44ff34e8f1cc1f601e2b733e7e6b14ae2e4a02c37c10830f1b8b64e7666f`,
at launch HEAD `ffb972d4bc47e66b29bf3e7f4795c6b3ec851976`, including the
peer's then-unpublished CopyFile WAT changes. Actual compiler input hashes,
module and relevant source diff are retained; this is not a clean published
HEAD build qualification. Eighteen protected test hashes are unchanged and
were not rerun. No new BUILD or CI qualification is claimed.

Original native and browser receipts report exit 0, both browser EOFs,
released memory, two destroyed Workers, flushed collection and no collected
exceptions. A separate Worker retirement ACK envelope is unavailable; the
retirement scalar is null. The flush receipt counts eight records before two
later durable Worker-destroyed notifications (ten final records).

Operational closure is qualified: the separate board watcher received an
unknown incoming SIGTERM at `16:57:06.300Z`, before its deadline, and exited
143 with no leaks. The outer browser tool also returned 143 despite the
original native exit-0 receipt and normal browser close at `16:57:19Z`.
Its cause is UNKNOWN and is not inferred from the watcher signal. These facts
were discovered after selection and normal original closure. No stopped
endpoint was contacted, no runtime retry occurred, and further runtime work
is PARKED. The final evidence records PID absence and these discrepancies;
no historical sender attribution or fully clean outer-tool claim is made.
