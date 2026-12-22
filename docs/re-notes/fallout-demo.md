# Fallout Win95 Interactive Demo

Current default-browser first-walk proof: [2026-12-12 fresh original run](fallout-demo-browser-first-movement-20261212.md).

## On-demand fixture recovery (2026-12-05)

`node tools/fetch-fixture.js fallout_demo --plan` reports the recorded direct
ZIP recipe; omit `--plan` to recover an absent fixture. The authoritative
candidate manifest records package SHA-1
`214c6b8931f75aa2a9a11f521a26b0cb8e565ad9`. Recovery verifies that identity
before ZIP parsing, validates the registered `falldemo/Falldemo.exe` and
`falldemo/Falldemo.dat` (including the recorded DAT size), and preserves the
unchanged `falldemo/` tree. The registry names these payloads directly, so no
browser inventory is synthesized. Existing partial or concurrent laptop sync
directories are preserved without merging or overwriting.

The computed archive SHA-256 is only a receipt; it is not historical source
provenance. The separate installed EXE/DAT SHA-1 observations in `sources.md`
are not package pins or independently reverified by this recovery path.
Existing local-complete status retains presence/recorded-size semantics.
Compile-free authored ZIP and localhost transport tests cover recovery,
corrupt identity/CRC, missing/empty/wrong-size payloads, case conflicts and
concurrent sync. Evidence: `scratch/runs/fixture-fetch-20261205T1525/`.
No authentic media download, game or installer execution, gameplay acceptance,
or public redistribution was performed for this change.

## Original Package

The `fallout-demo` candidate pins `falldemo.zip` from the Archive.org
`FalloutDemo` item (SHA-1 `214c6b8931f75aa2a9a11f521a26b0cb8e565ad9`).
Its original `Readme.txt` identifies Interactive Demo 1.0, 22 April 1997,
requires Win95 and DirectX 3.0+, and explicitly says there is no DOS demo.
This is not part of the deferred DOS work.

The original installation instructions specify unzipping into a directory,
preserving directory names, then running `FALLDEMO.EXE`. There is no game
installer to bypass in this package. The registered `fallout_demo` app mounts
`Falldemo.exe` and `Falldemo.dat`; startup also attempts the optional
`ereg\reg32a.exe` electronic registration program. No new package extraction
or guest byte patch was used for this investigation.

The original README and manual contain restricted preview-use terms, including
a ban on bundling with other products or services. Keep the local fixture
ignored; this investigation does not add it to a public distribution.

## Gameplay Route (2026-09-10)

The existing `test/test-les-flat.js` tests only the title plate after the
Watcom LES startup fix. A title screenshot does not establish gameplay.

The working controlled route uses frozen cooperative CLI execution,
100000-block batches and 10ms guest ticks. The original manual documents the
demo's one-minute inactivity reset, so the older 200ms/1000-block title-test
schedule is not a suitable assumption for interactive acceptance. An initial
probe with that schedule reached the menu but then faded without establishing
character selection or gameplay.

Ordinary keyboard input `N` enters New Game, `T` selects Take, and Enter
confirms the demo's default-character notice. The manual says only Max Stone
is playable in this demo, even when another character is selected. The game
then loads its outdoor map, with the player, NPCs, floating dialogue and the
native inventory/HP/action-point HUD visible. A left click at the initial
center movement hex makes Max Stone walk left. The first inspected captures
are `/private/tmp/fallout-game.png` and `/private/tmp/fallout-move.png`:
the blue-suit centroid moves from x=414.38 to x=324.69, well outside a cursor
or idle-animation-only change.

`node tools/run-fallout-gameplay.js` records this route using the registered
manifest, frozen stdio control, an internal 240-second guard and no build or
external timeout wrapper. It captures menu, character, demo notice and
before/after map frames under `build/fallout-gameplay`, checks the blue player
in the open-ground region and requires a substantial leftward move. It quits
the CLI and retains `run.log` on both success and failure.

## Relative Cursor And Inventory (2026-09-10)

Fallout draws its own movement cursor from DirectInput motion. In
`lib/renderer-input.js`, the first absolute `handleMouseMove` for a memory
instance establishes the previous point without emitting a delta. Thus one
absolute move followed by a click is not proof that a software cursor moved
to the requested point. The CLI's existing `relmousemove` supplies motion
directly; no runtime patch is necessary to move Fallout's cursor.

The cursor update must be observed before the next click. The extended driver
waits for the red hex at the destination, rather than assuming five slices
were sufficient. A live session then walked Max Stone back to his original
position, from x about 318 to blue-suit centroid 414.32. Its ordinary I key
opened the populated inventory, with weapons/ammunition, the character view,
empty equipment slots and Max Stone's statistics. Both
`/private/tmp/fallout-debug-back.png` and `fallout-debug-inventory.png` were
visually inspected.

Two lower-screen destinations, approximately (420,280) and (220,280), did not
produce movement. Waiting for the cursor, allowing the first walk to finish,
and comparing short/long presses did not change that. The built-in
`--trace-mouse-state` confirms the game polls both press/release edges at the
new coordinates. Returning to the known walkable initial position (420,240)
does work, ruling out a general second-command failure. Do not label the
lower destinations walkable, or declare a pathfinding defect, without checking
the demo's actual map/collision data or a reference run.

The extended driver passes without tracing: sprite centroids
414.38 -> 324.69 -> 414.32, followed by the inventory statistics-panel gate.
Its `right.png` and `inventory.png` captures were visually inspected. The
CLI exits 0; no runtime changes or input-state patches are used.

## Browser Equipment And Combat (2026-09-10)

An isolated headless Chrome run at `55b945cb` launches the registered
`fallout_demo` through the actual page shell. Threads is off, Frozen is on,
the slice budget is 100000 blocks and `WineFrozen.step(n, 10)` supplies guest
time. Only Puppeteer keyboard/mouse events drive gameplay; no guest bytes,
input state, or scheduler clocks are patched. Pointer Lock remains false:
ordinary browser moves after the first point generate the needed DI deltas.

The page viewport is 1000x760, with `#screen` at (10,192), size 660x530.
The 640x480 game is fitted inside it with vertical bars above/below. Coordinates
below are browser client pixels for this viewport, not native game pixels.

Verified route:

1. Step 1500; N down/10/up/200 reaches character selection at 1710.
2. T down/10/up/400; Enter down/10/up/1000 reaches the map at 3130.
3. Move to (340,457), left down/10/up/200: walk left, captured at 3340.
4. Move to (443,457), step 100, left down/10/up/500: return to the initial
   area at 3950. I down/10/up/150 opens inventory at 4110.
5. Move to (170,267), step 100, left down/20; move to (295,535), step 100,
   left up/150: MP9 is in Item 1 at 4480. The stats show damage 5-12,
   range 25, and 30/30 rounds of 10mm JHP. The weapon leaves the carried list.
6. Move to (170,267), step 50, left down/20; move to (295,430), step 50,
   left up/100: armor is equipped at 4700. The character model changes and
   armor class becomes 27.
7. Escape down/10/up/150 starts closing inventory. An attempted Done click
   (550,555), after 100 move steps, down/10/up/300, did not immediately clear
   the inventory. Another 2000 steps reaches the equipped map at 7270.
8. Move to weapon button (360,655), step 100, left down/10/up/100. Move to
   the townsman at (270,370), step 100: targeting shows 43% at 7580.
9. Left down/10/up/500 fires at 8090. The native message reports hitting a
   wooden wall instead of the townsman for 8 hit points, and combat turn
   controls appear. This verifies a combat action, not a defeated enemy.

The temporary bounded stdin probe is `/private/tmp/fallout-browser-check.js
--isolate`; its log is `/private/tmp/fallout-browser-check.log`. It exits 0,
closes its browser/server, and reports no RuntimeError, unimplemented API or
abandoned callback. Visually inspected frames include
`/private/tmp/fallout-browser-{map,walk,return,inventory,equipped,armored,after-wait,target,combat}.png`.

The apparent inventory-close stall was investigated through the existing
`tools/ctl.js -s SESSION --hub=URL eval ...` against the live browser.
EIP `0x075000d0` is the `timeGetTime` thunk (API 826), returning to
`0x004873cd`. The helper at `0x004873c4` returns whether the clock differs
from saved value `0x0062f7a8`; `0x00487420` counts those changes, and its
caller returns to UI animation code at `0x0043e2c8`. Guest time and saved time
both advanced; there were no sleeping threads, wait handles or synchronous
message depth. More steps completed the transition, so the sampled thunk
alone is not evidence of a hung clock or missing assets. Its exact transition
duration has not been characterized.

## Frame Structure And The Present Cap (2026-09-28)

Fallout has one live DirectDraw surface: slot 1, the 640x480 8bpp primary.
There is no back buffer and no `Flip`. Each main-loop turn:

- `get_input` `0x00486bd4` calls the pump `0x00487cb8` (`PeekMessageA`, return
  address `0x00487d82`), then `0x00486c38` (background processing), then the
  input dequeue `0x00486cf0`. The pump is also called from `0x00487ebe` and
  `0x00491183`. It also calls `timeGetTime` and DirectInput
  `GetDeviceState`/`GetDeviceData`.
- It draws each dirty rect through the blit routine `0x00489668`, which is
  stored as a function pointer (GNW-style ShowRect). That routine does a
  NULL-rect `IDirectDrawSurface_Lock` at `0x0048969f`, a `rep movsd` copy,
  then `Unlock` at `0x00489748`. A walking turn does about five of these.

Every Unlock that closes a whole-surface Lock is a frame end to the present
limiter (`$present_lock_whole`). So Fallout has **5.2 frame ends per game
frame**: 665 frame ends/guest-s against 128 pump-bounded frames/guest-s during
the walk. This is the same shape as StarCraft's multi-present frame.

With a limiter that paces every frame end, `--present-cap=60` slept about
five periods per game frame. The first-area walk (click at batch 31400,
1 ms/batch, batch size 10000, centroid of Max Stone per 50-batch PNG) took:

| arm | walk | loop rate |
|---|---|---|
| uncapped | 1.55 guest-s | 128 pumped frames/guest-s |
| cap 60, old limiter (b6123cc4) | **2.62 guest-s** | 1361 sleeps, 20.7 guest-s slept |
| cap 60, pump-bounded limiter | 1.59 guest-s | 56 pumped frames/guest-s, 325 sleeps |

The fix is in `src/09a8-handlers-directx.wat`. Every frame-end site calls
`$present_frame_end`, which counts the event. Once a thread has been seen to
call `PeekMessage`/`GetMessage` after a frame end, that thread is paced once,
in `$present_pump`, at the next pump. Threads that never pump are still paced
at each frame end. The sleep parks on the pump's own thunk, re-running the
same call after the yield (the `$vblank_block` contract).

**Do not use `get_input` as `perf.logicalFrame`.** A `--count` over a
20000-batch menu run hit both `0x00486bd4` and the pump 165621 times each,
about 8300 turns/guest-s. The loop spins whether or not it draws, so that
counter counts idle turns, not frames. Pump-bounded frames (turns that
closed at least one frame end) are the right signal.

Re-check with:

```sh
node test/run.js --app=fallout_demo --no-threads --quiet-api --no-close \
  --batch-size=10000 --tick-ms-per-batch=1 --max-batches=34510 \
  --stuck-after=10000000 --present-frames=31300 [--present-cap=60] \
  --input=15000:keydown:78,15100:keyup:78,17100:keydown:84,17200:keyup:84,21200:keydown:13,21300:keyup:13,31350:mousemove:320:240,31400:mousedown:320:240,31500:mouseup:320:240
```

It prints one `[present-frames]` line and a verdict. An `UNSAFE` verdict would
mean the cap slept more than once per game frame.

## Ordinary NPC Response (2026-12-01; Partial)

Run `20261201-fallout-npc-conversation` used the registered `fallout_demo`
EXE and DAT, both preflighted before the single native original. Only the
accepted `scratch/runs/20261130-directdraw-caps-output/baseline.wasm`, SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
(published provenance `6a22dc4d449`), was executed with `--no-build`.
Current source diverges; rejected GetCaps WIP was untouched and was not built,
tested, executed or committed. Node was the pinned absolute Node 24.18.1
binary; memory was fixed at 512 MiB, with 100000-block batches and 10 ms ticks.

Ordinary N, T and Enter reached the outdoor map at batch 3240. A first
absolute move to (320,240) established the host baseline; right-click there
selected the arrow/interact cursor. Relative DI motion (-67,-69), then
(0,-15), placed the actual game cursor over the nearby green-clothed NPC
at (253,156). The HUD identified him as **“You see a man.”** A left click
opened the conversation; batch 3688 showed:

> Welcome to Scrapheap, son. Don't be a fool, and you will do ok.

The two offered responses were “Thanks, what is this place?” and “Who's in
charge here?” Relative motion (0,190) visibly highlighted the first response
at (253,346). Clicking it produced a different NPC reply at batch 3752:

> Scrapheap is the armpit of the desert. No better place to raise children,
> in my opinion. [Chuckles] This place makes Junktown look like a living city
> of the ancients.

Full captures `10-npc-torso-hover.png`, `12-dialogue-offer.png`,
`13-offered-response-pointer.png` and `14-response-selected.png` were
personally inspected. This proves an offered response was selected and
answered, beyond ambient floating text or opening a dialog alone.

The supervisor received SIGTERM at `2026-12-01T03:13:30.676Z`, about 174 seconds
into its immutable 20-minute scope. The sender and cause are unknown. The
planned Escape/return-to-map input was refused locally before publication;
the shell sequence also invoked a second caller, likewise refused locally,
without contacting the closed endpoint. No second original or retry ran.
Return to map and a later conversation/state consequence remain **unproved**.
The final inspected capture predates termination; it is not a closure sample.
Runtime exited 0 with both EOFs; release received SIGTERM, driver and actual
supervisor wait exited 1. All recorded original PIDs were absent and the owned
TMP directory was removed. Evidence, exact identities, fixture results,
closure receipts and recovery instructions are retained in the run folder.

## Still To Verify

- Return to map after an answered conversation and a later visible consequence;
  a complete enemy turn/continued combat sequence.
- Worker-backend and mobile input acceptance.
- The lower-screen destination behavior described above.
- Native audio and the built-in F12 BMP screenshot path.

The first-area images establish actual movement, not complete demo acceptance.

## Fresh default first movement, 2026-12-11

Run `fallout-current-first-movement-runtime-fix-20261211T3672` started from
main `bbfed4f3d5edf105bf1947a74a4a3e0f5366e25e`, with a freshly compiled
module and all 157 actual compiler inputs verified against that revision.
Runtime Git sources were pinned separately to exclude concurrent WIP; the
candidate admitted the changed app registration. A concurrent SimCity app
registration was recorded but does not affect the Fallout entry. No old
module, save, snapshot or state continuation was used. This is Fallout 1's
Win95 Interactive Demo, installed by the documented original ZIP extraction.
All 18 installed files remained unchanged, including the original readme;
no configuration was invented. The archive is absent, so its historical hash
is not newly verified. Actual original payload SHA-256 values were:

- `Falldemo.exe`, 991744 bytes:
  `2a123702fed34517447b2e7bb6cc81123e1be49fbe4bc4b6328e1c6d8365924d`.
- `Falldemo.dat`, 22073505 bytes:
  `fc6777ba24f1243f17b93e4d17d3b341ceffefb8c98d6ab07097e29978a95e01`.

The original default service capacity of 5000 blocks/s reached New Game,
Max Stone, the default-character notice and the outdoor map. After the native
red movement hex appeared, a balanced press produced no displacement and the
demo returned to its menu. A separate fresh single-site trace identified the
first blocker: the original background callback at `0x454ed0` checks both
mouse and keyboard inactivity against 180000 ms, then sets the normal quit
flag. At `0x454ef3`, keyboard inactivity was 953650 ms after the mouse check
had already expired. This is a measured 4,768,250-block paid interval, not a
missing timer callback or a guest requirement to suppress the timeout.
Inspection and input were solely to learn guest Windows emulator requirements.

The Fallout registration now models 5,000,000 blocks/s: that same work costs
about 954 ms. A 100,000-block/s probe preserved the map but missed a short
press between polls, so it is explicitly not gameplay acceptance. The final
fresh original retained default audio, cooperative threading, software render
and service clock mode, with no CLI clock override, optimizer disable or guest
patch. It reached the default menu at batch 49400, selected N/T/Enter, and
showed the first outdoor map at 126430. The native red movement hex was
visually confirmed at 128030 before one left press at (320,240), held for
6000 default batches (1.2 guest seconds), then released at 134030.
After relative pointer withdrawal, blue-suit centroid moved from 414.38 to
364.49 at 142030 and remained displaced at 148030. The game then quit
immediately: quit ACK, game/controller/native/outer exit 0, both EOFs,
physical input up and no leaks. Ambient floating NPC text required no input;
no conversation, combat, quest or later route was attempted.

The authored real-PE regression executes the complete measured work, proves
the old 5000 and insufficient 25000 capacities expire the unchanged deadline,
and passes with the registered capacity. It then executes enough additional
charged work to reach the original deadline, dispatches an actual guest
TIMERPROC exactly once, and checks ordinary cancellation and stack cleanup.
The test was RED before the registration and GREEN afterward. Node 24 locked
full build and seven focused clock/input/lifetime checks passed. The separate
existing `test-relative-outside-viewport.cjs` control failed on the unchanged
baseline and is retained without claiming it passed or changing its code.

Earlier scopes are not hidden: the first controller exhausted a 600-command
limit (game exit 0, controller/native exit 1); coarse sampling saw attract
mode and did not earn New Game. A multi-address diagnostic silently selected
one-block batches and stayed in startup, so it is not RED evidence. Two outer
launcher tool scopes ended 143 despite closed game/controller/native scopes;
their missing outer receipts remain unknown. The successful final scope has
complete normal closure. These endpoints are retired. Evidence contains
selected named screenshots, original-media pins, trace, paid-work regression,
actual source identities and terminal receipts; no historical capture was
finalized. This establishes only the requested first movement.

## Public release, 2026-12-21

Owner request: `fallout_demo` moved from the debug list to the public desktop with an app page
(1100493cb, 06751fe0f, 0773ecf4a); deploy ships `Falldemo.exe` and `Falldemo.dat`. Browser smoke on
that main with real Puppeteer keyboard and mouse: menu, N/T/Enter to the Scrapheap map, walking
(scratch/runs/20261221-fallout-browser-fps/smoke). `tools/profile-web-frames.js` cannot drive it: its
`--guest-key` never leaves the menu and its clicks are absolute while Fallout's cursor follows relative
DirectInput motion. No gameplay fps yet (machine load 30-129 during the run).

## Chrome shutdown, scripted input and fixed-work profiles (2026-12-22)

Evidence: `scratch/runs/20261222-fallout/`, initial revision `a429be42892`.
Chrome 152.0.7977.42 (Puppeteer's bundled browser), isolated local server,
guest Worker, real N/T/Enter reached Scrapheap. The locked mouse's first
CDP move from the previous menu click delivered (+282,-201) counts, followed
by nine small left moves. The native movement hex ended near the wall, and
Max Stone stayed put. The game's software cursor follows the relative
counts, independent of the requested absolute browser point. The new
profiler route uses `--guest-script=key:KeyN@0:0.2,key:KeyT@3:0.2,key:Enter@3:0.2,relclick:0:0@12:0.4`
after menu warmup. `relclick` expresses guest counts and presses at the
current virtual cursor after motion has been delivered. Named keys also
work with `--guest-key=KeyN@0:0.2`; numeric VK scripts retain their renderer
delivery. Actual headless Worker gameplay using these entry points moved Max
Stone from the right side of open ground onto the starting center hex
(`stop-map.png`, `stop-walk.png`). The corresponding helper unit checks
exercise both physical and numeric keys and a nonzero relative click.

Direct `browser.close()` after the first gameplay probe hung until its
deadline. A minimal pointer-lock page closed normally. On the next Fallout
run the shell's existing `releaseForPageHide()` returned with guest stopped,
Worker retired and memory released, then `browser.close()` returned. The
profiler now requests the same retirement while CDP is available and keeps
separate shutdown deadlines. The browser-only control rules out pointer lock
alone. A second isolated browser control with Pointer Lock, a SharedArrayBuffer
Worker blocked in `Atomics.wait`, and a pagehide termination also closed.
The precise Chrome/Worker teardown edge remains unisolated, so no
emulator lifecycle behavior was changed.

Cooperative CLI snapshots reached the map at batch 3130, walking at 3200,
and combat with the MP9 equipped at 6750 (turn controls visible). Two 50-batch
fixed-work windows were recorded with known-writer synchronization, then
replayed with full-memory hashes matching under Node 24.21.0. The longer
no-scan recording diverged at a guest file read and was rejected.

| window | guest time | Unlocks / pump frames | replay user+sys CPU (whole process) | load (before/after) |
|---|---:|---:|---:|---|
| walk, 3200–3250 | 500 ms | 313 / 56 | 2106.9 ms | 39.68 / 39.68 |
| combat entry, 6750–6800 | 500 ms | 10 / 0 | 1792.8 ms | 17.19 / 17.19 |

Whole-process replay CPU includes compilation and restoration. The paired
SpiderMonkey 155.0 replays also matched the full-memory hashes: walking
1012.971 ms user + 172.956 ms system (load 14.21→13.79), combat entry
758.085 ms user + 206.674 ms system (load 12.82→12.82). The paired
unrecorded snapshot profiles covered the same 5,000,000 guest blocks each:
walk 579 ms user + 101 ms system (load 65.30→64.87); fight 349 ms user +
42 ms system (load 22.83→22.85). Walking's CPU cost was about 12.1 ms per
pump-bounded frame in that window. Combat entry is an animation inside a
loop turn, so its ten Unlocks cannot establish a logical frame rate. No
conclusion about consistently sustaining 30 fps in a browser or through an
entire fight follows from these short, heavily loaded, cooperative profiles.
The largest V8 profile self-time entries were `$uop_fast` (33.0% walking,
51.2% combat entry) and `$uop_run` (15.2% walking), with inspector sampling
overhead present. No interpreter optimization was made.
