# RollerCoaster Tycoon (shareware/demo)

Current default-browser first-carousel placement, 2026-12-12: [one built Merry-Go-Round and exact £460 debit](rct-current-browser-first-carousel-placement-20261212.md).

## Fresh default first interaction (2026-12-11)

`scratch/runs/rct-current-first-interaction-runtime-fix-20261211T3688/`
completed one ordinary path purchase without an emulator change. A fresh
registered `rct` process used the shipped settings/scenario/audio and default
cooperative threads, rendering, 1,000-block batch budget and service clock
(5,000 blocks/s). Frozen control only bounded execution; no clock/rate override,
snapshot, imported save, guest-memory observation/write or disassembly was used.
The license restriction was respected through ordinary UI and emulator/host
diagnostics only. Historical notes supplied UI coordinates, not runtime state.

The title was visible at batch 153000. New Game `(198,430)` and Forest Frontiers
`(310,166)` reached the first park by 164400; `(428,157)` closed the objective.
Path Construction `(382,15)`, tarmac `(62,77)`, directional mode `(83,411)`,
existing-path anchor `(306,246)` and direction `(34,162)` offered one adjoining
flat segment for **£12**. `07-quote.png` shows **£10,000.00** at 169900.
One Add this click `(58,309)` built it: `08-first-debit.png` shows **£9,988.00**
at 171100. After closing the panel `(111,39)` and withdrawing the pointer,
`09-persistent-segment.png` shows the solid adjoining tile with the same funds
at 172800, 1,700 batches after the debit capture, without its construction
preview. Final host input state was physically up. No further construction,
ride/guest interaction or progression was attempted. This establishes that
bounded first response, not long-term simulation or the demo's time limit.

Node v24.18.1 locked full build and six focused clock/input/lifetime checks
passed. The newly built module SHA-256 was
`080a9482eade4953e08277d88cb5ae1a2cbb82bfbaeb2a09d80358bc341e755b`.
Its source was main `ef40094f94a04b6b74b237363418e583d331d801` plus the
concurrent SetWindowPos3684 changes in `src/09a5d-handlers-windowpos.wat` and
`lib/host-window.js`; exact diffs and compiler-input/runtime identities are
retained. This is a current shared-tree result, not a clean-commit isolation
claim for those foreign changes. They were preserved and not published here.
No actual blocker appeared, so no repair or artificial RED/GREEN was invented.

The fixture planner reported local-complete (presence/recorded sizes only).
All 76 unique registered media inputs and 82 VFS mappings were hashed; EXE and
SC.IDX matched the existing gameplay test's SHA-256 anchors. Other media hashes
record this local fixture, without claiming a complete independently authenticated
source-package pinset. No download or media archive was made. Native installer
acceptance and source-package verification were not performed.

Quit was acknowledged at 172800; runtime, driver and native supervisor all
exited 0, both runtime pipes reached EOF, and the supervisor reported
`leaked:false`. No failed native execution scope occurred. Box ID/state/expiry/
stop receipt are null; no box or public deployment was created. Publication,
bounded CI observations, exact recovery recipes and final evidence hashes are
recorded in the run's `result.json` and supporting artifacts.

## File-access trace (2026-10-15)

`scratch/runs/20261015-game-file-reads/rct/` reaches Forest Frontiers with
the pre-workaround ranged manifest on the stable deployed WASM/local server.
The five large streamed DAT files total 29,406,859 bytes; their HTTP response
bodies total 33,830,433 bytes across 18 requests. CSG1 is fully materialized;
CSS1 transfers twice. Whole downloads retained once would cost 29,406,859
bytes. This excludes small bundled files and is not a timing/compression
benchmark. See the parent `analysis.json` for build identity and limitations.

`test/binaries/shareware/rct/English/RCT.exe` — Chris Sawyer / Hasbro Interactive,
1999. App id `rct`. Image base `0x00400000`, entry `0x00412d80`; the whole game is
one EXE with no shipped DLLs, so every address below is both an original and a
runtime VA and needs no `module+0x` arithmetic.

The registry entry (`lib/apps.js`, `rctFiles`) mounts the tree from
`test/binaries/shareware/rct/`: `Data/` (CSG1/CSG1I plus CSS1–CSS17, `GAME.CFG`,
`TUTORIAL.DAT`, `KANJI.DAT`, `MP.DAT`), `Scenarios/` (`SC.IDX` and ten `*.SC4`),
`Tracks/`, `Saved Games/`. In the original 2026-09 investigation, an earlier
note calling RCT "VFS-blocked" was wrong, and `--trace-fs` shows every file it
asks for resolving on the first try.

## Production graphics download regression (2026-10-15)

The "Unable to access graphic data file" dialog is reproducible from broken
production byte-range responses, distinct from the historical guest bugs below.
A full GET of `Data/csg1.dat` returns 15,231,279 bytes matching the installed
demo exactly. An uncached `Range: bytes=0-31` request instead returns HTTP 206
with `Content-Range: bytes 0-31/5674233` and an empty body. A 1 MiB range returns
2,289,250 bytes. Explicit `Accept-Encoding: identity` does not repair it.
The compressed representation/range serving path needs a server/CDN fix;
these measurements alone do not isolate which layer corrupts it.

RCT's manifest now explicitly uses whole downloads for its data files, including
CSG1 and the previously streamed CSS audio files. This costs more startup
transfer/memory but avoids the malformed range path without changing guest code.
HTTP evidence and the live-browser probe are in
`scratch/runs/20261015-rct-live-full-download/`.
With only those manifest flags changed in the browser, the live runtime
(`e86bf1640+ 2026-10-15 11:21` stamp) reached the animated title park. Chrome
headless, no guest workers, 1000x800; screenshot `screen-5.png` reviewed.
This validates startup, not scenario gameplay or Safari. No production files
were changed by the probe. RCT has no candidate-corpus entry, so this evidence
is linked here rather than attached to a different dashboard candidate.

## Status (2026-09-01): reaches the title screen

```
timeout -s KILL 250 node test/run.js --app=rct --quiet-api \
  --batch-size=200000 --max-batches=20000 --max-seconds=90 \
  --no-close --png=rct.png
```

A healthy capture is the animated demo park: the RollerCoaster Tycoon logo top
right, wooden and steel coasters over a pine forest, and the four-button menu
bar along the bottom. `--dx-surfaces` reports the primary (640x480x8) with
~108 distinct colours; a broken run reports `colors=1 nonZero=0`.

**`--batch-size=200000` is not optional.** At the default budget the game is
still decoding `Scenarios/*.SC4` after 20000 batches and has drawn nothing, which
reads exactly like a hang. It scans the scenario directory at startup, opening
and decoding each `.SC4` in 1KB `ReadFile` chunks before it will show a menu.

## The two bugs that were in the way

### 1. `DPLAYX` ordinals were answered with DirectSound ids (fixed)

RCT imports `DPLAYX.dll` **by ordinal only** (`tools/pe-imports.js` shows
`[0] ordinal 1`, `[1] ordinal 2`), and the stub at `0x0041b08e` is
`jmp [0x55e034]` — inside DPLAYX's IAT at RVA `0x15e030`, *not* DSOUND's at
`0x15e03c`. `$system_ordinal_api_id` in `src/08b-dll-loader.wat` gated its DSOUND
rule on `$guest_name_is_static_system_dll == 4`, but that helper returns a
**1-based** position into `ole32/user32/comctl32/dplayx/ddraw/dsound/d3drm`, where
dplayx is 4 and dsound is 6. So every dplayx ordinal was resolved as a
DirectSound API and the DSOUND rule never fired at all.

RCT's ordinal 2 is `DirectPlayEnumerateA`, whose callback is
`(LPGUID, LPSTR, DWORD major, DWORD minor, LPVOID ctx)` and ends `ret 0x14` at
`0x004107b2`. Our `DirectSoundEnumerateA` handler pushes four arguments, so the
callback popped one dword too many and the guest returned to **EIP 0** after
11 batches, with `dbg_prev_eip=0x004107b2`. The callback itself is at
`0x00410710` (allocates a 0x10c-byte provider record, stores the GUID at +0 and
`strcpy`s the name to +4, links it at `[0x56306c]`/`[0x563070]`).

`test/test-directsound-ordinals.js` was already failing at HEAD on the DSOUND
half of this and now covers both DLLs.

### 2. `RICHEDIT_FORMAT_TABLE` was allocated on top of `MM_TIMER_TABLE` (fixed)

RCT drives its entire game loop from one multimedia timer:
`timeSetEvent(50, 10, 0x0040c7a6, 0, TIME_PERIODIC)` at `0x0040d269`, called from
`0x0045231d`. `MM_TIMER_TABLE` and `MM_TIMER_NEXT_ID` were raw
`(i32.const 0x00010800)` / `0x000108C0` in `src/01-header.wat`, in no region at
all — and the WATX allocator, which only knows about declared regions, had put
the 1KB `RICHEDIT_FORMAT_TABLE` region at exactly `0x00010800`.

The first `CreateDialog` with controls therefore wrote hwnd-slot zeroes over
timer slot 0's **interval** (`+4`) and **callback** (`+8`) while leaving its id
(`+0`) and last-tick (`+16`) intact. A zero interval reads as "always due" and a
zero callback makes `DispatchMessageA` decline the message, so the pump filled
with `MM_TIMER` (`0x7FF0`, hwnd 0, wParam 1, lParam 0) forever and the game never
ran another frame — 153 million API calls in 180s, all `PeekMessage` /
`TranslateMessage` / `DispatchMessage`.

Reproduction of the corruption itself, which is app-independent (the guest
address is the g2w alias of the linear address, `0x10808 + 0x400000 - 0x12000`):

```
node test/run.js --app=rct --quiet-api --batch-size=200000 \
  --max-batches=800 --max-seconds=60 --no-close --watch=0x3FE808 --watch-log
```

Before the fix that prints the callback being stored at batch 624 (`EIP 0x40d269`)
and zeroed at batch 715, right at the `[CreateDialog]` line. The live table can be
read from a `--control` session with `instance.exports.dbg_mm_timer(slot, field)`
(fields: 0 id, 1 interval, 2 callback, 3 dwUser, 4 last_tick, 5 oneshot).

Both are now `region.declare`d in `src/00-regions.wat`, so the region gate makes a
future overlap a build failure rather than a silent one.

## Dead ends

- **"RCT is VFS-blocked."** Withdrawn. `--trace-fs` shows every `Data/`,
  `Scenarios/` and font file opening successfully, including on the build that
  crashed at EIP 0. The crash was ordinal resolution and happened long before the
  game looked at a data file.
- **"The pump jam is a `PeekMessageA` bug."** Withdrawn. The MM_TIMER delivery
  path in `$timer_check_due` (`src/09a-handlers.wat`) is correct; it was faithfully
  reporting a timer slot that had already been overwritten.
- **`--async-mm-timer` is not the fix.** It masks the corruption because
  `fire_mm_timer` runs the callback out of band from batch 624, before the dialog
  that would clobber the slot is created. Message-loop delivery is the default and
  is what the browser host uses for RCT; the comment in `test/run.js` about
  duplicate dispatch for RCT still holds.

## Startup API profile

Ordinary CRT init, then `LoadCursorA`/`SetErrorMode`/`timeBeginPeriod(1)`,
`GetVersionExA`, `GetSystemInfo`, `GlobalMemoryStatus`, `GetUserNameA`,
`GetComputerNameA`, `RegisterClassA("RollerCoaster Tycoon")` (wndproc
`0x00403c7d`), then `DirectPlayEnumerateA`. Graphics come up through
`GetProcAddress(DirectDrawCreate)` → `IDirectDraw_EnumDisplayModes` (three times)
→ `CreateWindowExA` 640x480 → `SetCooperativeLevel` → `SetDisplayMode(640,480,8)`
→ primary + back surfaces + clipper + palette. Input is DirectInput 5
(`DirectInputCreateA(.., 0x0500, ..)`, keyboard + mouse devices). Audio is
DirectSound with three secondary buffers locked at startup.

Two compat patches already exist for this binary and fire at load
(`[compat] patched RCT ... video-mode change invalidates cached geometry at
0x0045268d` and `0x0042d2d3`).

## Named addresses (original VAs)

| VA | What |
|---|---|
| `0x00412d80` | PE entry |
| `0x00403903` | stores five globals from its args; block ending here calls `0x004036d3` and is where the dialog path begins |
| `0x00403b2e` | main message pump (`PeekMessageA` PM_REMOVE, `cmp [ebp-0x1c], 0x12` for WM_QUIT) |
| `0x00403c7d` | main window procedure |
| `0x004036d3` | function entered right before the first `CreateDialog` |
| `0x00410710` | DirectPlay provider-enumeration callback (`ret 0x14`) |
| `0x004107c0` | its caller; `0x004107e0` is the `DirectPlayEnumerateA` call, returning to `0x004107e5` |
| `0x0040c7a6` | multimedia-timer `TimeProc` — the **sound-channel service pump**, not the game loop (an earlier version of this row said game loop; wrong). It walks a 4-slot channel table at `0x5672e0` (stride 0x16C, computed by the lea chain as 364) and calls `0x40bb20` per active slot; with no sound playing all four slots are empty and it does nothing, healthily. `--count=0x0040c7a6` still checks the timer is alive |
| `0x0040d269` | return site of the `timeSetEvent` call that arms it |
| `0x0045231d` | caller of that arming function |
| `0x0042f5a5`–`0x0042f5ff` | the `.SC4` decode inner loop the startup scan spends its time in |

## The real game loop (mapped in-scenario, 2026-09-01, browser frozen tile)

Sawyer's outer loop lives around `0x4010e9`/`0x40110a`: `pump(0x403b2e)` →
`0x402bb3` (FPS bookkeeping only — accumulates ms at `0x565dc8`, publishes
frames/sec to `0x560124` once a second; it is NOT the tick) → `0x438248`, the
whole per-frame function, then back to the pump.

Inside `0x438248`, steady state (`byte [0x59fc98]=1` once init ran):
elapsed = `0x404640()` − `[0x8e0fd0]`, clamped to 500ms, stored as a word at
`0x8e0fd8`. Sim tick count = clamp(elapsed/31, 1, 4), and the sim loop at
`0x4384fc` (game update `0x436234` + the UI update battery) is **gated by
`byte [0x8e31a9] == 0` — that byte is the pause flag** the toolbar pause
button (top-left, ~(10,10) at 640x480) toggles. When paused the loop is
skipped wholesale, which is also why "Construction not allowed while game is
paused!" pairs with a completely still frame. The frame ends in a **25ms
frame-limiter spin**: `0x43867d` re-reads the clock until 25ms have passed
since frame start — spin-park's clock-spin detector (yield 14) is what keeps
that cheap for the host.

Diagnosing "RCT looks stuck" from a browser session, fastest order:
1. `exports.set_count(i, 0x436234)` + step — the game update counting is the
   one-line health check (like `--count` headless).
2. `byte [0x8e31a9]` nonzero = paused; the pause button at (10,10) toggles it.
3. A running, unpaused, **closed** park with no rides in view is legitimately
   pixel-static for minutes: no guests, no ride motion, date changes monthly.
   Do not read a byte-identical screenshot as a stall without checking 1–2.
`0x59fc99` is a "screen re-init done" latch (cleared by the mode-change /
screenshot-request handler at `0x42e8d8`, raised by the redraw path), not a
per-frame render gate; `0x56fdb2` is a screen-effect state machine (1 =
normal). The DirectSound guard dword at `0x562f2c` protects the TimeProc
above, unrelated to all of this.

## Permanent gameplay gate (2026-09-05)

The native demo now has a deterministic one-process acceptance route beyond
the title screen. After 3,000 frozen 200,000-block batches, a click at
`(198,430)` opens **Select Scenario For New Game**. Clicking `(310,166)` picks
the enabled **Forest Frontiers** scenario. After its load, `(428,157)` closes
the objective window and exposes the live park.

Two park frames separated by 120 explicit batches differed at 61,107 pixels in
the verified run. Clicking toolbar coordinate `(382,15)` then opened the real
**Path Construction** panel; more than 10,000 pixels changed in its left-hand
region. This proves both live scenario simulation/rendering and interactive
construction UI, rather than only the animated title-screen attract mode.

```bash
bash tools/build.sh
RCT_SCREENSHOT=rct-construction.png node test/test-rct-gameplay.js
```

The test launches one `--control-stdin --frozen` CLI process, advances only by
explicit step commands, and uses the CLI's internal `--max-seconds` guard. It
does not wrap the emulator in an external signal timeout.

## Frame counter qualified; the present count is not FPS (2026-10-10)

Over an idle 1,000-batch window in the live park (200,000-block batches,
default 200 ms tick; Path Construction open after two zoom-outs), the native
hit count of the per-frame function `0x438248` was **7,080**, exactly equal to
the sim update `0x436234` (one update per frame), and RCT's own FPS figure at
`0x560124` (published by `0x402bb3`) read 35-36 throughout against our 35.4
frames per guest-second. Ten per-100-batch samples gave 685-715 frames each.
Identical across three runs. Evidence:
`scratch/runs/20261010T0410Z-rct-control-frames` (`qualify.sh` replays it).

**Do not read `dx_present` as RCT's frame rate:** the same window has 11,187
presents (1.58 per frame) on slot 29, alternating changed/unchanged. Count
`0x438248` (`--count` or `exports.set_count`) or read `0x560124`.

Two harness notes from this run. `ctl.js step N` gives up after 30 s while the
session keeps draining credits; poll `snapshot`'s `frozen.credits` until 0
instead. And `--trace-api ... --trace-from/--trace-to` together with
`--present-distinct` cut the run's presents from 36,866 to 80 — do not combine
them when counting.

### Whole-file HTTP validation (2026-10-15)

`scratch/runs/20261015-whole-part-games/rct` reaches Forest Frontiers with
the global whole-GET provider and zero HTTP Range requests, including the
older lazy RCT manifest. Tested on stable deployed WASM in cooperative
Chrome/SwiftShader. Downloaded source bytes stay resident until provider
close, independently of VFS chunk eviction; this costs additional memory.

## Additional dated branch findings

These historical observations supplement the current facts above; they do not establish a new current-main runtime result.

## Earlier camera and test-sensitivity findings (2026-09-12)

The mostly black Forest Frontiers view was recentered by toolbar Map
`(246,15)`, then a map-window click `(120,160)`; zoom out `(118,15)`
also exposed fully rendered terrain. The initial camera faced near the
map's north corner. This rules out missing viewport painting for that
picture; whether the original scenario intentionally saves that origin
was unverified.

The old gameplay gate checked only a difference of more than10,000 pixels
between two images, and could pass on the same mostly black park. Its
clean-build bisect selected `7065931d` removing an empty-PeekMessage
yield/steps reset. Restoring that reset changed the gate verdict without
changing the picture, so it was a masking change, not a renderer repair.
Disabling colorkey8, reverting the GDI object/DC count expansion, and
reverting peek paint/timer filtering did not fix this test sensitivity.

Also ruled out for the black park view, before the camera was found
(recovered from branch archive cbfe9895, Oct 2026):
- not paused — `byte [0x8e31a9] == 0` in-run;
- not stalled — `--count=0x00436234` 5,097 over the gate's step budget;
- not progressive paint — later captures differ by <1,100 px, the black never fills;
- not a truncated `.SC4` load — `--trace-fs` shows `sc0.sc4` read in 0x400
  chunks to EOF (283,109 bytes, short final read 0x1e5 at 0x45000);
- not the renderer — the title screen is complete (`--dx-surfaces` slot 29
  640x480, 128 colours, all nonzero).
- Arrow keys cannot scroll the view headlessly: RCT reads DirectInput 5, so
  `--input=keydown` never reaches it. Use the Map window or zoom instead.
- The empty-PeekMessage yield made RCT retire *less* work: over 1500 batches,
  980 frames / 784 updates without it vs 777 / 0 with it, so "the clock is
  starved" is contradicted.

## Benchmark gameplay route (branch clock, 2026-11-30)

`--app=rct --batch-size=200000 --branch-clock --quiet-api --stuck-after=0
--no-close --max-batches=2500 --cpu-window=1600:2500`. Each click is
mousemove at N, mousedown N+1, mouseup N+4.

| batch | click | effect |
|---|---|---|
| 1000 | (198,430) | title is up by 1000; opens Select Scenario |
| 1200 | (310,166) | Forest Frontiers; loaded by ~1250 with its objective window |
| 1300 | (222,180) | objective window's first tab: entrance view, "Park Closed" |
| 1360 | (417,218) | green light: **Open Park** |
| 1400 | (428,157) | close the window |
| 1651, 1801, ... 2401 | (182,15) | toolbar rotate view, every 150 batches |

Frames: b1605 March Y1, 7 guests walking up the entrance path; b2050 April
Y1, rotated view in rain, 11 guests; b2410 May Y1, 19 guests along the path;
end May Y1, 18 guests. Box (i9-13900): window 33.7 s user, run 69.7 s;
`Stats: 349440 API calls, 2500 batches`; end sha `6c738d5a...` identical
over two plain runs and with `--uop-opt=0xffdb7` and
`--uop-opt=0x6ffdb7 --no-fpu-direct`. Route source:
`scratch/runs/20261130-bench-more-apps/routes/rtc.json`.

## Ordinary connected footpath construction (2026-12-01)

`scratch/runs/20261201-rct-footpath-construction/` establishes construction,
treasury debit, and persistence beyond the older panel-opening gate. One fresh
native original used the existing `rct` app and original EXE, without downloads,
media copies, guest-state writes, cheats, or seeded saves. All 22 full captures
were personally inspected; 13 selected named captures remain.

At 640×480, the title was already visible at batch 1024. Ordinary clicks
`(198,430)` → `(310,166)` reached Forest Frontiers; `(428,157)` closed the
objective. This original's initial camera already showed the entrance path,
so Map recentering was unnecessary. The starting display was £10,000.00.
Toolbar `(382,15)` opened Path Construction. Hovering `(62,77)` explicitly
identified **Tarmac Footpath**, then that material was selected.

The directional construction mode `(83,411)` was anchored on the existing
path at `(306,246)`. Direction `(34,162)` offered a flat adjoining tile on its
northwest side. Capture `10-flat-extension-quote.png` shows **Cost: £12** and
**£9,945.90**. Clicking the ordinary **Add this…** control `(58,309)` constructed
it: `11-after-first-extension.png` shows **£9,933.90**, an exact **£12** debit.
Choosing direction `(82,162)` then quoted another **£12**
(`12-second-tile-quote.png`). A second Add this click produced **£9,921.90**
(`13-second-tile-debit.png`): another exact **£12**, **£24 total**. The two
ground-level tarmac tiles form a short branch joining the existing path at both
ends. Neither a ghost preview nor changed-pixel counts are used as construction
proof.

Each input had an independently timed physical UP through a separate process,
followed by an acknowledged 30-batch advance. The pointer was withdrawn to
`(150,40)` and the observed mouse mask was zero before the after-captures.
Closing Path Construction `(111,39)` removed its next-tile preview; the finished
branch remained (`14-completed-with-panel-closed.png`, batch 2136). It remained
after another 512 batches (`15-later-simulation.png`, batch 2648), then after
the ordinary toolbar rotation `(178,15)` (`16-rotated.png`, batch 2746), and in
the last capture at batch 3552. Read-only diagnostics at batch 2648 recorded
9,231 game updates, 9,226 frame-function hits, pause byte zero, and fixed
536,870,912-byte memory. The configured clock was 200 ms/batch with repaint
every batch; these counters are not `dx_present` FPS.

Cash also changed during non-construction simulation: £10,000 had already
become £9,945.90 before the first purchase, and later captures show further
£54.10 decrements. Their cause was not inspected independently. Only the two
adjacent, quoted £12 before/after differences above are attributed to building.
Park Information explicitly showed Park Closed; its ordinary green control
`(212,102)` opened it (`19-park-open.png`). Four guests appeared in the final
captures. No identified guest was followed across the new tiles, so guest
traversal/access is **not established** by this run.

Preparation and original used the same pinned absolute Node executable
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, v24.18.1,
SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`;
the guard rejected path/version mismatches before spawn. Offline fixtures
exercised the actual production input parser/evaluator, `renderer.canvas`,
request schema, eight atomic exactly-once requests and duplicate rejection,
independent finite mouse/key release during parent stalls, slow-reply closure,
absolute entrypoint identity, harmless exit, first-spawn fault, and cleanup.
Live requests used advances of at most 32 batches with visible replies,
15-second individual command, 75-second driver-request, and 90-second caller
limits. The supervisor's immutable 20-minute envelope included closure.
All 79 published requests replied; all 110 driver step commands were ≤32,
and 16 independent UP/step acknowledgments were recorded. One unsupported
mousemove request was rejected by the local schema before publication; its
supported evaluator equivalent was checked before sending.

The original closed after its last successful capture: supervisor SIGTERM at
01:41:18.985Z, sender **unknown**, after about 312 seconds. No sender hunt,
restart, adoption, deadline extension, or second original occurred. The later
guest-selection attempt was refused locally by the terminal guard before
publication. First runtime failure was `scope closed`; runtime exit was 0 with
both stdout/stderr EOF, release ended SIGTERM, and actual supervisor/outer-tool
waits were 1. The supervisor reported `leaked:false`; all six original PIDs
were absent and owned disk TMP was removed. Thus ordinary construction and
observed persistence passed, while graceful user-requested quit and identified
guest traversal were not completed.

Only the accepted already-built module was executed:
`scratch/runs/20261130-directdraw-caps-output/baseline.wasm`, SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`. Current source **diverges** from that module;
the frozen rejected GetCaps WIP was not built, tested, executed, edited, or
committed. Before/after pins matched for 6,104 inputs and 76 media files;
86 observed pinned CommonJS loads matched. The inherited loader logs pinned
loads, so this is not an attestation of every unpinned/native dependency.
Recovery uses the recorded Git SHA, relevant binary diffs, owned helper patch,
existing accepted module, and original media path/hash manifest; no source or
media archive was made. See `REPORT.md`, `result.json`, `closure.json`,
`gameplay-findings.json`, and `recovery.json` in the run. No box was created
(ID/expiry/stop receipt null), and no deployment occurred.

## Ordinary carousel construction; access and use unproved (2026-12-01)

`scratch/runs/20261201-rct-visible-ride-access/` adds a fresh ordinary-control
carousel purchase to the footpath evidence above. All 11 complete 640×480
captures were personally inspected; eight selected checkpoints remain. The
registered local app is `rct`, using the existing
`test/binaries/shareware/rct/English/RCT.exe`; no acquisition or media copy was
needed. Title at batch 1024, scenario selection `(198,430)` → `(310,166)`, and
objective close `(428,157)` reached the entrance-path camera directly.

New Rides `(410,15)` → Gentle Rides `(58,65)` → carousel thumbnail `(188,138)`
identified **Merry-Go-Round**, with **Approximate Cost: £460**. **Build this…**
`(377,369)` entered construction. A preview and click at `(350,180)` left a
white footprint and unchanged £10,000; it did not build the ride. Moving to
clear ground `(320,170)` and clicking there produced the solid yellow-roofed
carousel and platform in `11-after-carousel-purchase.png`, batch 1874.
Cash changed from **£10,000.00 to £9,458.90**, a **£541.10 observed interval
difference**. The approximate £460 selection price does not explain that entire
difference; scenery and simulation charges were not separately isolated.

The build click's independent physical UP and 30-batch step acknowledged at
batch 1842. The pointer was then withdrawn to `(180,40)` and another 32 batches
acknowledged before the full capture. A direct physical-state sample after the
earlier unsuccessful placement, batch 1744, showed mouse mask zero and no held
physical keys. No direct physical-state sample followed the successful build.
This establishes visible construction after withdrawal and a short 32-batch
interval after release, not sustained ride operation. **No real entrance or exit,
connected ride access, ordinary Open status, identified queue/rider, ride
movement, or later durable use was established.** The next entrance-tool request
was refused locally before publication because the process scope had closed.

Preparation repaired the previous fixture/live deadline-file collision:
offline deadlines live under `fixtures/`, and a separate publication fixture
proved clean request 1, byte-identical immutable deadline/request/claim records,
and duplicate claim/reply rejection. The actual live namespace was asserted
empty before spawn; all 37 live requests published and replied. Previously
passing channel, closure and identity fixtures were reused with their hashes.
The final awaited validator exercised the exact startup sequence, every used
diagnostic export (including missing-export negatives against the accepted
module's export inventory), intended input envelopes, real `renderer.canvas`,
production PNG encoding and schema. The same validator ran before every live
driver command and request publication. Advances were acknowledged in chunks
of at most 32 batches; nine independently timed UP/step acknowledgments occurred.
Two requested protocol constraints were missed: the inherited driver and caller
expiries were respectively 75 and 90 seconds, and the final request contained
two explicit 32-batch advances (64 total). The namespace and evaluator checks
passed, but do not establish full compliance with the requested request bounds
and matching-expiry policy. These helpers must not be reused unchanged.

The supervisor received SIGTERM at **02:17:36.073Z**, sender **unknown**, after
138.520 seconds inside its immutable 20-minute envelope including closure.
No endpoint was contacted after terminal detection; no restart, adoption,
extension, second original or signal-sender investigation occurred. Runtime
exited 0 with both EOFs; release ended SIGTERM, driver/supervisor/actual outer
wait exited 1, watcher exited 0, supervisor reported `leaked:false`, all recorded
original PIDs were absent, and `/tmp/rctaccess-4181792` was removed. Graceful
user-requested quit was not completed.

Only accepted `scratch/runs/20261130-directdraw-caps-output/baseline.wasm`,
SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`, ran with `--no-build`. Current source
diverges; the frozen rejected GetCaps WIP was not fixed, built, tested, executed
or committed. Preparation, validation and original used absolute Node
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, v24.18.1, SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
Memory stayed configured at fixed 512 MiB, 200,000-block batches, 200 ms/batch,
repaint every batch; these settings and captures do not establish FPS.
Recovery and exact identities/hashes are in `recovery.json`, `pins-before.json`,
`postflight.json`, `closure.json`, `REPORT.md`, and last-published `result.json`.
No guest-state writes, cheats, workers, Python, Wine, SHM, boxes or deployment;
box ID/expiry/stop receipt are null, state `NOT_CREATED`.

## Bounded requests; exact £460 carousel debit (2026-12-01)

`scratch/runs/20261201-rct-bounded-access-operation/` corrects both helper
defects above before one fresh native original. Publication now computes one
immutable 75-second expiry, shared by driver and caller. The channel rejects
aggregate explicit advances above 32 per complete request, including the
independent UP advance: a click uses 8 movement + 8 held + 16 release batches;
a key uses 8 held + 16 release batches. Disposable fixtures refused 32+32=64
before creating any publication files, checked duplicate claim/reply rejection,
and checked identical deadline/publication/claim records. All 46 live requests
replied, shared matching expiries and stayed within aggregate 32; 11 independent
physical-UP acknowledgments occurred.

The exact saved caller was fixture-tested through extensionless `ready` JSON
parsing, publication/ACK, capture and diagnostics, terminal refusal and cleanup.
The saved driver also proved independent finite release during parent stalls.
An initial fixture caught a helper-path error; it was corrected and the final
caller passed before the original. Relative launcher invocation was refused
before spawn; the corrected absolute invocation passed harmless-exit and
injected-first-spawn-failure cleanup fixtures. Fixture/live directories were
disjoint and the live namespace pristine before spawn. The final awaited
production parser/handler/evaluator validator covered exact startup, every
intended diagnostic export, real `renderer.canvas`, PNG encoding and schema;
the same validator checked every live command and request. Unchanged passing
prior fixture receipts were retained by exact path/hash.

All 16 complete 640×480 captures were personally inspected; eight selected
checkpoints remain. Ordinary title/scenario/objective controls reached Forest
Frontiers. New Rides `(410,15)` → Gentle `(58,65)` → carousel `(188,138)` →
Build `(377,369)` identified Merry-Go-Round with approximate cost £460. The
fresh clear-ground preview at `(320,170)` showed **£10,000.00**. Clicking there
built the solid carousel/platform, with independent UP acknowledged at batch
1312. After pointer withdrawal to `(180,40)`, direct state showed mouse mask
zero and no held physical keys; `11-carousel-built.png` shows **£9,540.00**.
This interval's exact **£460** difference matches the selection quote; it is
distinct from the earlier run's £541.10 interval. The solid carousel remained
at batch 1504, **192 batches later**, with £9,540 unchanged.

Entrance-tool attempts `(44,409)` and nearby terrain/path clicks did not produce
a visible entrance building or further debit. Their exact UI selection/placement
effect was not established. **Entrance, exit, connected ride paths, ordinary
Open status, identified queue/rider, ride movement and later durable use remain
unproved.** The short later construction capture does not establish operation.

Supervisor SIGTERM at **02:30:07.484Z**, sender **unknown**, closed this scope
after **176.633 seconds** inside its immutable 20-minute envelope including
closure. The launcher also recorded SIGTERM. Subsequent requests were refused
locally before publication; no stale endpoint contact, restart, adoption,
extension, second original or signal-sender investigation occurred. Runtime
exited 0 with both EOFs; release ended SIGTERM, driver/supervisor/actual outer
tool wait exited 1, watcher exited 0, and supervisor reported `leaked:false`.
All six original PIDs and all 64 recorded runtime/client/fixture PIDs were
absent; `/tmp/rctbound-4192046` was removed. Graceful requested quit was not
completed.

Only accepted existing `scratch/runs/20261130-directdraw-caps-output/baseline.wasm`,
SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`, ran with `--no-build`. Current source
diverges; frozen rejected GetCaps WIP was not fixed, built, tested, executed,
committed or continued. The absolute Node v24.18.1 path/hash above was used
throughout; mismatch refusal preceded spawn. Memory was fixed 512 MiB,
200,000-block batches, 200 ms/batch, repaint every batch. Input/media pins and
98 observed pinned CommonJS loads matched after closure. Recovery and exact
identities are in `recovery.json`, `pins-before.json`, `closure.json`,
`request-audit.json`, `capture-review.json`, `REPORT.md` and last-published
`result.json`. No acquisition, media copies, guest-state writes, seeded saves,
workers, Python, Wine, SHM, RAM gate, boxes or deployment; box ID/expiry/stop
receipt are null, state `NOT_CREATED`.
