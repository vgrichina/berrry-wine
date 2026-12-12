# Total Annihilation Demo

## Original installer

The local fixture is the unchanged 21,540,864-byte `Total Annihilation.exe`
self-extractor linked from `sources.md`. Wine-Assembly runs that executable
directly. Its numeric `ADD` resources produce `TADemo.exe`, `TADemo.hpi`, and
the readme; the browser/CLI app launches those installer-produced files rather
than a host-extracted substitute. The installer and installed payload remain
local and gitignored.

## Frozen gameplay route

`test/test-total-annihilation-gameplay.js` launches the registered
`total_annihilation_demo` app through the headless CLI with frozen stdio
control at **20,000-block batches and a 16 ms guest tick**, the candidate
route's settings (`total-annihilation.md`). It clicks **Single**, **New
Campaign**, the default Arm campaign on Medium, and the briefing's **Start**
(batches 1600-4600), then plays: a left-click on the Stumpy tank at (212,228)
selects it (orders panel down the left, "Stumpy / Standby" bar), and a
left-click on open ground at (430,390) orders a move (TA's default interface;
right-click and a ground click with nothing selected deselect). The tank drives
there and reports Standby about 800 batches later. The test asserts terrain,
minimap, HUD, the panel opening, the tank leaving its start and arriving.

**Do not run TA at 1,000-block / 200 ms batches.** The battlefield renders,
but a TA frame costs more than such a batch and the simulation paces off the
guest clock: no unit moves, the economy never ticks, and a pointer move only
changes the cursor. The previous version of this test did exactly that and its
"pointer response" was the cursor sprite.

## Frame counter

TA draws its 8bpp primary with Lock/Unlock and never calls Flip, Blt or
BltFast. Over a gameplay window the main thread does exactly one primary
`Lock` (returns to `0x47c211`) and `Unlock` (returns to `0x47c34a`) of one
surface per frame, and `dx_present` on presentation slot 1 fires once per
Unlock, so `--present-distinct`/`--frame-stats` count frames 1:1. From batch
4700 to 6100 (22.3 guest-s, covering the move): 321 frames, 291 changing the
picture, 14.3 frames per guest-second, interval p50 4 / p99 10 batches,
identical across runs. `--frame-stats-out=FILE` writes the raw intervals.
Evidence: `scratch/runs/20261010T0250Z-total_annihilation_demo-control-frames`.
Browser FPS is not measured.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route `total_annihilation_demo` in `scratch/runs/20261130-bench-more-apps/routes/rtb.json`. Args: `--app=total_annihilation_demo --screen=640x480 --batch-size=20000 --tick-ms-per-batch=16 --repaint-every=20`, max-batches 12000, window 5000:12000.
Inputs: DirectX warning OK 1550-1558 (360,334), Single 1900 (184,402), New Campaign 2200 (500,145), Arm 2700 (532,430), briefing Start 3700 (545,448), select tank 4905 (212,228) and move 4940 (430,390); in the window drag-select + move orders at 5300, 6500, 8500, 10500 and arrow-key scrolls at 7500 (right) and 9500 (left).
Frames: 5005 Arm base with Commander, minimap and orders panel; 8500 scrolled right to a cliff edge with unexplored black; 11300 selected group (green boxes) moving at the bottom; end the same group arriving.
Box CPU: window 28.4 s user, run ~47.5 s. Exact across D, D2, `--uop-opt=0x6ffdb7 --no-fpu-direct`, `--uop-opt=0xffdb7` (471617 API calls, end sha 0f2b12cd...).

## 2026-12-04 battlefield follow-up

See [the current battlefield note](total-annihilation-battlefield-20261204.md): original media present with exact hashes, tank movement/arrival viewed, current checkpoint retained; disk guard closed two-slot restore admission before runtime, so strategic continuation and a new strict capsule remain unverified. Frozen parent corpus preserved.

See [the strategic-order investigation](total-annihilation-strategic-order-20261204.md): decoded current memory is exactly 512 MiB and needs one slot; finite disk admission with reserves refused before guest creation, so useful strategic consequence, current restore and a strict capsule remain unverified.

## 2026-12-11 current registered default: first controlled unit

The historical fixed-20,000-block / 16ms routes above are text references,
not evidence for the current service-clock default. This investigation started
fresh from unchanged registered native-installer media, without a snapshot,
clock override, guest patch, or changed game settings. Evidence is in
`scratch/runs/total-annihilation-current-first-unit-runtime-fix-20261211T3580/`.
The 21,540,864-byte outer executable and registered TADemo.exe/HPI/readme pins
were checked before and after; no extraction or media recovery was needed.

At the previous registered 5,000 blocks/s, Single → New Campaign → default
Arm/Medium → briefing Start reached the real battlefield. Ordinary down/up
messages reached the original WNDPROC, but stationary clicks selected nothing.
The original handler at `0x40ee2a..0x40ee4a` compares the release time with the
saved down time plus 25 ticks, using the original 30Hz time conversion at
`0x47eeb0`. A stationary release at or beyond 25 ticks takes the drag-selection
path, producing an empty rectangle. The observed four-frame window retired
1,997,090 main plus 935,086 sibling-thread blocks: 2,932,176 blocks, charged as
586,435ms at the old capacity. Even one average frame greatly exceeded the
833ms ordinary-click budget. This is modeled CPU starvation, not missing
resource reads or an unacknowledged pointer event.

The registered app now specifies `cliCpuBlocksPerSecond: 5000000`, following
the existing app-specific production service-capacity policy. The same measured
four-frame workload costs 586ms. Every main/sibling block still advances the
shared clock; timer deadlines, callback delivery, audio, scheduler quantum,
renderer and cooperative threading remain unchanged. The self-contained
`test/test-total-annihilation-cpu-capacity.js` fails before this registry change,
rejects an insufficient positive capacity, and checks the paid gesture window,
aggregate ledger, non-minting reads and an unchanged one-second timer budget.
The production service-clock/audio-cursor and MM-timer callback tests also pass,
as do the Node24 locked full build and LoadPE-caller gate.

A separate fresh normal registered launch, with no CPU/clock flags, displayed
Single, New Campaign, default Arm/Medium, and briefing mission `10001ARME`.
At batch 83,500 a normal left-click selected the Stumpy at approximately
(212,228), opened the orders panel and showed its green selection box. One
left-click move to (430,390), released at 83,700, put the tank at approximately
(248,254) by 86,700, with the original “Moving to” status. Surrounding buildings
and camera stayed fixed. The run stopped there; arrival and further gameplay
were not investigated.

The actual primary was slot 1, 640×480, 8bpp, pitch 640, flags 1, with 295,487
nonzero bytes in the final 307,200-byte image. Slot 2 was a blank proxy and was
not used as evidence. In the bounded 82,800..86,700 input window, actual primary
COM calls comprised 48 main Lock/Unlock pairs (returns `0x47c211`/`0x47c34a`)
and 95 sibling-thread pairs, all returning success; the decoded primary trace
also records all 143 pairs. No Flip/Blt count substitutes for these calls.
The controller's final image was byte-identical to the raw slot-1 PNG.

Before launch used Git `54ecf70c5` / module SHA-256 `7c4477ae03f996c6ea0865f5c08aeba61a5c2497539dfb9b43174d8c6c1c08e5`.
After launch used `34ce61f20` plus the three-line registry hunk / module
`27d502876d7cad5e0b6e20cd559df4e534a7f9f515fffe430b42f8e51bc5bbab`;
the intervening committed NE-task retirement is recorded, not attributed to TA.
Both finite native receipts report guest exit 0 and no leaks. Both outer tool
sessions nevertheless returned 143, so outer-wrapper completion remains
UNKNOWN; endpoints were retired without further contact. This does not claim
a fully successful outer-wrapper lifecycle. Recovery identities, original
commands/replies, selected images, traces and failures are retained in the run.
No Boat box was created (ID/state/expiry/stop receipt are null).

## 2026-12-12 default-browser attempt: harness failure before menu

Evidence: `scratch/runs/total-annihilation-default-browser-first-unit-runtime-fix-20261212T4188/`.
This attempt does **not** close the browser first-unit gap left by 3580, and
does not establish an emulator input, simulation, renderer or resource defect.
No production code changed.

The original 21,540,864-byte self-extractor and the registered native-extracted
EXE, HPI and readme matched the 3580 pins before and after the attempt. No
extraction, download, installer/EULA interaction or media modification occurred.
The unmodified standard devserver passed a no-game preflight of 579 pinned
shared files plus three support aliases, including msvcrt.dll, stdole2.tlb and
API metadata, and a 206 range response. There was no restrictive serving
allowlist. The absent optional stdole32.tlb remained absent.

Puppeteer launch and diagnostic attachment used `defaultViewport:null`.
Geometry before, during and after attachment was identical: 937×773 inner,
945×920 outer, DPR 1, with unchanged canvas bounds. The registered app was
launched once through the ordinary Launch button in a fresh browser profile.
Worker threading, audio, clock, renderer, slice and input settings were left
at their defaults; ICE servers were empty, external requests disabled and
the supported browser time zone set to Etc/UTC. The CLI-only 5M capacity was
not applied as a browser override.

Main and sibling guest Workers instantiated. The retained startup screenshot
is black in the guest area and shows their startup log; it is not battlefield
or primary-slot proof. My added evidence capture then incorrectly called
`toDataURL()` on the renderer layer's canvas object, which does not implement
that method. This threw a harness TypeError before the launch reply was saved
and closed the browser scope. No menu route, selection click or move command
was performed. Runtime clock samples, slot-1 pixels, unit selection and motion
remain unverified. The one-initial-attempt bound did not authorize another
original run for this harness error; no candidate or stale-endpoint contact
followed.

The served module was SHA-256
`6ec34b370be429d29a8466ce598515b9ec5694e42fd43dc1d8ac0122e6526c88`
at Git `86f1acc49003cd1c79b9bb1c21103d8b3c030572`. All 581 unique served
file identities were recorded; tracked files matched that commit. Build facts
and the exact module are retained, without claiming a new build or published
compiler equivalence. This was notes-only work, so no build or runtime
regression-test success is claimed.

Native supervision ended with exit 1, no incoming signal, and `leaked:false`.
Chrome closed with exit 0 and both output EOFs; the server closed and the
owned temporary profile was removed. All 15 recorded native/receiver PIDs
were absent at closure. Guest retirement/memory-release ACKs are UNKNOWN:
the failed path closed Chrome without completing the normal host stop
handshake. The raw harness `endReason:"deadline"` field is an unset default,
not an observed deadline termination; the TypeError is the actual failure.
No Boat box was created (ID/state/expiry/create/delete/stop receipt all null).

## 2026-12-12 capture preflight and default-browser Stumpy selection

Evidence: `scratch/runs/total-annihilation-capture-preflight-first-unit-20261212T4200/`.
The concrete 4188 capture helper was repaired in this run's `browser.cjs` and
`capture.cjs`. Puppeteer screenshots the page and the currently displayed DOM
canvas clip; it never serializes a renderer backing object. Layer metadata
identifies HTMLCanvasElement, OffscreenCanvas, plain object and missing layer.
Optional diagnostics are caught and recorded without aborting the game route.
No shared product code or protected CPU-capacity test changed.

The harmless authored browser preflight first reproduces the old
`toDataURL is not a function` TypeError, then passes the corrected capture:
160×120 at (40,50), background RGBA (18,52,86,255), green patch (0,255,0,255).
Offscreen/HTML/plain-object backings, missing layer, disabled optional paths,
an intentionally failing optional diagnostic, replacement of a detached canvas
and refusal of a retired lease all pass. Screenshot operations preserve the
authored clock sentinel, focus and geometry. Attachment uses
`defaultViewport:null` and preserves geometry too. Two earlier authored-only
setup scopes failed because the test returned its throwing-getter object across
DevTools serialization; both closed before any original launch. The final
`authored-pass/checks.json` is GREEN, native exit 0, no leaks, Chrome exit 0
and both output EOFs. These are capture-helper checks, not guest clock parity.

The standard unmodified devserver passes 580 pinned files plus three support
aliases, including msvcrt.dll, stdole2.tlb and API metadata, and a 206 range
response. There is no restrictive serving allowlist. The optional absent
stdole32.tlb stays absent. Slot 1 and 2 nonblocking admission attempts refused
before the browser script; neither created a browser or guest. The actual scope
holds slot 3 for the 512MiB app. It launches the registered original exactly
once in a fresh profile, with empty ICE servers, external requests disabled,
`--bw-timezone=Etc/UTC` and unchanged production audio, Worker, clock, renderer,
slice, memory and optimizer settings. No CLI 20K/16ms or 5M capacity override
is applied. All four 3580/4188 installer/EXE/HPI/readme pins match before and
after; no recovery, extraction, new EULA interaction or media writes occur.

The actual viewport remains 937×773, outer 945×920, DPR 1. Its displayed
canvas occupies (10,198), 597×537, with the current letterboxed 640×480 game
picture approximately (10,242), 597×448. Current screenshot coordinates are:
Single (183,618), New Campaign (483,378), Start with default Arm/Medium
(508,646), briefing `10001ARME` Start (519,660), Stumpy (208,455). Exactly one
stationary balanced left-button down/up selects Stumpy: the image shows its
green box, the orders panel and “Stumpy / Standby.” The helper requests a
60ms hold; the retained native input log records WM_LBUTTONDOWN at
15:16:39.191Z and WM_LBUTTONUP at 15:16:39.227Z on HWND 0x10001. The document
observer does not retain those later mouseups; the runtime log supplies the
release evidence. This is a unit-selection change beyond cursor pixels.

At selection, actual slot 1 is 640×480, 8bpp, pitch 640, flags 1, with 295,624
nonzero bytes. Slot 2 is the blank proxy (zero nonzero bytes, flags 2050).
The default main/sibling Workers and running AudioContext are observed;
the clock sample reports the production Worker deadline backend. Captures work
with an OffscreenCanvas layer at startup and a missing layer at selection.
No layer serialization is attempted in either case.

Before the move command, the native supervisor receives SIGTERM at
15:16:53.108Z; the browser helper records it at 15:16:53.152Z. The finite runtime
deadline is 15:40:01.646Z, so this is not that deadline. Own signal-audit records
show the supervisor forwarding SIGTERM after its incoming callback; they do
not identify the sender of the incoming signal. The controller subsequently
refuses command 09 locally because the scope is terminal, before writing the
command or contacting an endpoint. **No ground move is injected.** First
displacement, released movement persistence and fixed-building/camera movement
comparison remain unverified. No second original or stale-endpoint contact
follows. Autonomous firing/explosion is visible in the selected image; there
are no attack, production or additional unit orders and no combat qualification.
This does not establish an emulator input, clock, rendering or resource defect.

The exact served module is `b8ddeeed8990a898f3c435cade0b4ed6cd61045cd3154a4a1a684a5619c569f6`
(2,795,543 bytes), verified by the page delivery guard. Source base is
`59342b23cf8f92909bac882ee1d80ca8a0bc3520` plus recorded shared WIP.
Of 158 recorded compiler inputs, two CreateDirectory source files differ from
that published base; this run preserves their relevant diff and the exact
module and makes no published compiler-equivalence claim. The 582 unique
served file identities are recorded. No new build, production code fix,
runtime regression-suite pass, exact capture, WARP, snapshot or performance
claim is made by this notes-only work.

Closure: native exit status 143, incoming SIGTERM, `leaked:false`; Chrome
SIGKILL with both output EOFs, server closed, own temporary profile removed,
and all 52 recorded native/receiver PIDs absent. Normal guest retirement and
memory-release ACKs are UNKNOWN because signal closure bypassed the ordinary
host-stop handshake. The move goal remains incomplete. No Boat box was
created (ID/state/expiry/create/delete/stop receipt all null). Tachyon remains
parked awaiting the existing owner logs; pending licences, Windows reference
requests, foreign changes and frozen actions/cleanup paths are untouched.
