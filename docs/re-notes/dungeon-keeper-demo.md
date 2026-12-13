# Dungeon Keeper demo

## Package and installation

The local Windows demo comes from the Windows 98 A-D archive recorded in
`sources.md`. Its own readme tells the user to run `SETUP.BAT`; that batch file
runs `KDDATA.EXE -d` to create the playable files. The registered app now uses
only that installer output under `installed/`, not the separately unpacked
`Rozbaleny/` copy.

`tools/install-dungeon-keeper-demo.js` runs the original DOS PKSFX executable
inside ToyVM, exports the files the guest creates, validates the payload, and
generates the browser manifest. It does not use a host archive extractor.
The measured result is 166 files and 19,754,866 bytes; the manifest contains
the 165 companion files mounted beside the launch executable.

Pinned SHA-256 values:

- `KDDATA.EXE`: `f121c2f77583e35a258617308f609aefbd73ca249974e3cdbac7520c4cdda92a`
- installed `KEEPER95.EXE`: `4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`
- installed `MSS32.DLL`: `fe46a580452a42796461cf98a66f79c65ef8494e0977d4665ac7a81305ee9644`
- installed `LEVELS/MAP00001.DAT`: `57f068b16b43b42e268bcf03794a966debb1bf0524f6a4ce2d1f875cb60c7fa9`
- installed `SOUND/SOUND.DAT`: `13e17c1ea44edb6b9bb5894e6c314ae2bc138fe6d864bf1d91aa972b3c4d7e8e`

Run the original installer with:

```bash
node tools/install-dungeon-keeper-demo.js
```

## Distribution status

The bundled readme calls this a promotional demonstration, forbids selling or
renting it, and says copying requires Electronic Arts' prior written consent.
"Playable demo" describes what the package is; it is not a redistribution
license. The package and generated install tree therefore remain local and
gitignored. `sources.md` links the preserved original distribution so a user
can obtain it independently; Wine-Assembly does not publish the demo files.

## Gameplay route

`test/test-dungeon-keeper-gameplay.js` launches the registered app through the
headless CLI in frozen stdio-control mode. It dismisses the legal/logo screens,
waits for the main menu pixels, moves the software cursor with small relative
DirectInput deltas, and clicks Start New Game without moving the host cursor.
It then follows the portal transition into the live Eversmile dungeon and
checks the in-game tutorial panel appears while the process remains healthy.

The test uses `run.js --max-seconds` as its only process guard. It performs no
performance measurement. Screenshots are written to
`build/dungeon-keeper-gameplay/`.

Run explicitly with:

```bash
node test/test-dungeon-keeper-gameplay.js
```

## Activation gate: black screen after the Bullfrog logo (fixed 2026-09-28)

The game runs its window on its own thread (T1, entry `0x4d6c10`) and creates
the main window `WS_VISIBLE`, so USER's implicit-show chain (the CACA0001
continuation in `src/09b-dispatch.wat`) delivers the first
`WM_ACTIVATEAPP`, not the later explicit `ShowWindow` calls. The wndproc's
`WM_ACTIVATEAPP` case at `0x4d6a01` does:

```
cmp [esp+0x1c], 0          ; wParam: being activated?
jz  skip
call GetForegroundWindow   ; 0x4d6a08
cmp eax, [esp+0x14]        ; == our hwnd?
jnz skip
mov [edi+0x1c], 1          ; app-active flag
```

If the answer is not its own HWND the app never marks itself active. It then
shows the legal/logo screens and the Bullfrog vortex, but never reaches the
menu. The main thread stays in the palette-fade and `timeGetTime` pacing loops
around `0x4433a0`/`0x4d1910` and at `0x47ac51`/`0x4bbb88`. Every probe after
batch ~150 is a flat black 3.8 KB PNG, and `--no-uop`/`--no-x87-fusion` change
nothing.

First bad commit (bisected on box 3 with the gameplay test's menu gate):
`aba07804 fix(user): track accepted foreground independently of z-order`. Before it,
the host's `foreground_window` answered the topmost visible top-level window.
Since then it returns only a window passed to `host_activate_window`. The
explicit first-`ShowWindow` chain (`09a5-handlers-window.wat`) makes that call,
but the `WS_VISIBLE` implicit-show chain set `$active_hwnd` without it. So
`GetForegroundWindow` fell back to the desktop (`0x10000`). Fix: the
implicit-show chain now calls `$host_activate_window(main_hwnd)` right where it
sets `$active_hwnd`. `test/test-created-dialog-main-promotion.js` checks the call.

Debug recipe for this class of bug:
`--trace-host=activate_window,foreground_window` (no `activate_window` line at
all while `foreground_window() => 0` repeats is the symptom), and
`--trace-at=0x4d6a01` (ESI = 0x1c confirms the message).

## Page cursor never moved: semaphore starvation (fixed 2026-10-10)

In the browser the menu rendered but the game's own cursor (an imp, kept at
`0x761378`/`0x76137c`) never moved, and the menu idled into the credits; the
CLI route was unaffected. The 2026-10-03 headful run saw the same thing.

The game has no DirectInput. Its window thread handles `WM_MOUSEMOVE` at
`0x4d6a63` -> `0x4d2110` -> `0x4d2020`, which (flag `0x51b674` set) turns each
position into a delta from the last one (`0x762b70`) and recentres with
`SetCursorPos` near the `GetClipCursor` edges. The delta is committed by
`0x4d0220` -> `0x4d0440` (clamped to the box at `0x761360`), but only after
`0x4d7600` takes lock `0xE0003` with `WaitForSingleObject(h, 5)`; on failure
the move is dropped.

`0xE0003` is a semaphore the render thread waits on and releases around every
frame. In the cooperative scheduler a parked waiter was only re-polled later,
so the render thread, which waits again in the same slice, took every released
unit back: a page capture counted 3,832 render-thread acquires and 3,881 polls
by the window thread, none of which found the unit free. The fix
(`lib/thread-manager.js` `_grantParkedWaiters`) gives a released unit straight
to a worker parked in a plain single wait, as Windows does.
`test/test-semaphore-release-grant.js` covers it.

A 5 ms wait can still time out while the render thread is mid-frame, so a
single absolute mouse jump may be dropped; continuous motion (a real mouse
under Pointer Lock) gets through. The page route therefore steers: read the
cursor from guest memory, send small `handleRelativeMouseMove(dx, dy,
{guestCounts: true})` steps to Start New Game (guest ~250,126), then press and
release at the renderer's current point. Debug recipe: page snippets reading
`sharedRenderer.wasm.exports.guest_read32(0x761378)`, and a `--before-launch`
wrap of `ThreadManager.prototype.waitSingle` counting results per thread.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route `dungeon_keeper_demo` in `scratch/runs/20261130-bench-more-apps/routes/rtb.json`. Args: `--app=dungeon_keeper_demo --batch-size=200000 --tick-ms-per-batch=100 --repaint-every=1 --screen=640x480`, max-batches 650, window 400:650.
Inputs: Esc (Win32 + DirectInput) every 10 batches 20-100; `130:mousemove:172:116` then relmousemove -10,-10 x20 and 0,-10 x5 to hover Start New Game; `160:mousedown:190:66` / `163:mouseup` (the host point must equal the renderer's resulting mouse position so the Win32 click has zero delta; `di-mousedown` alone does not press the button). In the dungeon: relmousemove sweeps at 360-429 and short edge scrolls (+-300/400 px, held 3 batches) at 450/500/550/600 -- long dwell scrolls into darkness.
Frames: 405 dungeon heart pulsing with keeper hand; 525 camera panned, "Claimed area" tooltip; 625 wall corridor, "Wall" tooltip; end same corridor, gold-seam tooltip. Tutorial text panel and 5000 gold throughout; no creatures seen.
Box CPU: window 39.0 s user, run ~72 s; 28.5M API calls in 650 batches (very call-heavy). Exact across D, D2, `0x6ffdb7 --no-fpu-direct`, `0xffdb7`.

## Treasure Room objective attempt (2026-12-05)

[Current ordinary attempt](dungeon-keeper-treasure-room-objective-20261205.md)
verified all166 original files and the current module, then personally viewed
one placement (5000→4950, ×0→×1) and touching green floor. A disk guard stopped
the sole fresh run at402 before another placement or camera scrolling. This
adds no progress beyond the prior two connected placements; batch288FAIL
bottomOrange262 remains. Exact disk-stop/native closure limits and the
unexecuted ordinary left-edge next control are recorded in the note.

## Fresh current-main first creature pick/drop (2026-12-11)

Evidence: `scratch/runs/dungeon-keeper-current-first-control-runtime-fix-20261211T3608/`.
The original installed demo reaches the first dungeon and accepts a genuine
Imp pickup and drop at registered defaults. No emulator repair was justified.
Original binary/input observations here concern only the emulated Win98 guest.

The 166 installed files total 19,754,866 bytes. All members match the sizes and
CRCs in the pinned original `KDDATA.EXE` catalog; the documented installer,
KEEPER95, Miles, first-map and sound SHA-256 anchors match. The run retains all
166 current SHA-256 pins. This was read-only verification, with no extraction,
recovery, media substitution or guest writes.

`final-original3/launch.json`, `commands/` and `ledger.jsonl` retain the complete
fresh ordinary menu route. Launch used Node24, current built module, default
1000-block batches, service clock/5000 blocks per second, cooperative threads,
software rendering and actual registered audio/media. No historical module,
snapshot, private-state replay, guest patch or clock/capacity override was used.
The runtime Git base was `5eab0017968effc77aae9a1376ff7e4bc865a49e`;
`runtime.diff` records the unrelated foreign Red Alert registry hunk.

After Escape dismissals, ordinary relative movement and a balanced left click
at host320,130 select Start New Game. Level initialization is substantial:
the apparent portal stall at main EIP0x47969c is a finite terrain-table lookup,
not an established optimizer or timer defect. Another15,000 default batches
completed initialization; all eight multimedia timer slots were empty during
the lookup. Do not infer a CPU-capacity fix from the unchanged portal image.

In the fresh dungeon, the empty hand hovers owned Imp19 at guest200,320
(host200,250). One balanced left press/release at26656/26756 produces hand
index19, flags15→29 and creature state14→38, first observed at27256. A relative
move0,-70 puts the cursor over owned claimed slab41,63 (kind11). One existing
ordinary `rclick:200:180` at27656 empties the hand; at27856 the same living
Imp19 has flags15, dropping state91 and position32128,48768,1024, changed from
32128,48512,256. A repeated zero-step read confirms this world state. Input is
released, gold remains5000, and the task quits at this first drop response.
Ground contact is deliberately unobserved. The final PNG is the last natural
presentation, which can lag the read-only simulation observation; native
identity/state/position changes establish the actual pickup/drop, rather than
cursor movement alone. No dig, room placement, portal construction or later
objective was attempted.

Two earlier scopes remain recorded: the first acknowledged normal guest Quit
but its task controller failed joining log streams (`map(finished)` passed an
index as options); the second proved pickup but closed after unsupported
`rmousedown` admission. That command exists only in older unpublished notes,
not current main. Neither closed endpoint was reused. The final fresh run uses
current main's existing `rclick`, with game/controller/native/outer exit0,
both log EOF and no tracked process leak. The Node24 locked full build and
LoadPE-caller gate passed. No RED/GREEN repair or new tracked test is claimed
for this working route.

## Default-browser startup; pickup/drop parked (2026-12-12)

Evidence: `scratch/runs/dungeon-keeper-default-browser-first-control-runtime-fix-20261212T4276/`.
One fresh registered `dungeon_keeper_demo` browser launch reached the actual
initial dungeon: the heart, keeper hand, claimed floor, tutorial and 5000 gold
were visible. No startup blocker was reproduced and no core fix or new build
was justified. **Browser creature pickup/drop remains unverified.**

All 166 installed files (19,754,866 bytes) matched 3608's SHA-256, size and
original KDDATA catalog CRC pins; the installer anchor and browser manifest
were unchanged. No recovery, substitute media/DLL, installation, new terms
acceptance or physical configuration writes occurred. Generated state stayed
in the run's private VFS/registry. All 752 served source/support/media/module
pins matched the preflight. The loaded module was
`269a44ff34e8f1cc1f601e2b733e7e6b14ae2e4a02c37c10830f1b8b64e7666f`,
with all 158 recorded compiler inputs matching launch HEAD
`5e7fdc114cc632333f1abba0bed57ef4d99fdce3`.
`source.patch` retains unrelated peer JS work present at preflight; later peer
publication does not make this a test of a later HEAD.

Main and two secondary guest Workers, deadline clock, audio, threads,
renderer and Skip intro were left at browser defaults. The observed backend
was 2D DirectDraw with an OffscreenCanvas layer and the HTML presentation
canvas; the GPU dropdown alone is not evidence of WebGL. No audio-quality,
performance or Windows-parity claim is made. Capture-helper controls and all
three structured exception-collector positives passed, including the
String-only negative control and unchanged `defaultViewport:null` attachment
geometry. Twenty protected test hashes were unchanged; they were not rerun.

Escape dismissed the copyright/logo screen. Ordinary small DOM mouse
movements steered the visible software cursor; the first menu click produced
no visible transition, the menu naturally idled into credits, and Escape
returned to it. A second visibly aligned Start New Game click produced the
portal and then the actual dungeon. Pointer lock remained absent; no forced
focus, host/guest warp, renderer input call or private game-state read was
used. This does not reclassify 3608's finite terrain initialization as a
CPU/optimizer defect.

The independent board watcher's native supervisor received SIGTERM at
17:08:28.281Z, before its deadline. Its receiver identity was
`1777148:92123263`; Node exposes no sender siginfo, so the sender and cause
remain UNKNOWN. The watcher/native tool scope exited 143 with no tracked
leak. When that receipt was discovered after the initial-dungeon capture,
the assignment was stopped and further runtime parked under the owner's
unknown-SIGTERM rule. No two stationary dungeon views, qualified Imp hover,
pickup or drop was attempted/completed; no ground contact is claimed.
Natural heart animation and creature autonomy during unpaused observation
are not player orders. No dungeon gameplay action or deeper objective was
issued, and there was no retry.

The original browser scope then closed normally at 17:09:44Z: native/tool and
browser exit 0, both output EOFs, memory released, all three guest Workers
destroyed, collector flushed before close, zero collected exceptions,
server/profile/temp removed and slot 1 released. Dedicated Worker retirement
ACK envelope remains unknown despite the visible destruction and memory
release. All 39 recorded native receiver/descendant PIDs were absent. This is
a notes-only startup observation with an operational stop, not successful
browser pickup/drop qualification. CI is unverified; pending licences and the
real-Windows reference requirement are unchanged. No Boat box was created.

## Fresh browser primary-scope lease; hover qualification limit (2026-12-12)

Evidence: `scratch/runs/dungeon-keeper-primary-scope-first-control-20261212T4288/`.
The new owner assignment superseded only 4276's overbroad auxiliary-watcher
stop interpretation: an independent optional watcher ending does not revoke a
positively live primary game/controller/native/browser lease. Actual primary
termination, deadline, disk pressure, controller failure, memory release,
closed endpoint and explicit owner cancellation still stop the scope. No
watchdog or global cancellation code changed; no signal was ignored. This run
used bounded board reads and launched no auxiliary watcher. Historical 4276
receipts and unknown sender attribution remain unchanged.

One fresh default-browser launch reached the initial dungeon. Two stationary
views show the heart, owned floor, tutorial and 5000 gold. Sixteen pre-command
runtime observations retained a running, memory-owning host and active main
Worker endpoint 1; the controller also checked pinned native/controller/browser
PID/start identities. There was no incoming primary signal or cancellation.
The run ended at its own hover-qualification limit, **not** because an optional
watcher failed.

Ordinary paced DOM movements steered the visible menu cursor. The first menu
click produced no transition; after further visible alignment, the orange
outline/white Start New Game text qualified the second click, which produced
the portal and then the dungeon. Finite terrain initialization completed
without CPU, clock, batch, memory, audio, optimizer, renderer or threading
overrides. All browser defaults, including Skip intro, remained unchanged.

In the dungeon, floor/heart tooltip feedback and the empty hand were visible,
but no owned Imp tooltip together with a pickable hand state was qualified.
Further ordinary pointer movement caused unintended edge scrolling; one
inward pointer correction did not restore a reliable view. The task then
stopped at 17:22:55Z. No dungeon button press, pickup or right-button drop was
attempted. **Browser pickup/drop remains unverified; no held-creature,
empty-after-drop, release-persistence or ground-contact claim is made.** No
dig, slap, attack, room, portal or objective input was issued. The Imps and
heart animated autonomously during observation. The camera drift is disclosed
as an unintended input response, not gameplay progress. Pointer lock remained
null; no forced capture/focus, guest cursor warp, private creature fields,
guest disassembly, dumps or patches were used. This evidence does not establish
an emulator defect or justify a repair or second original run.

All 166 originals (19,754,866 bytes), KDDATA catalog CRCs, installer anchor and
manifest remained unchanged, with no recovery, substitute DLL/media, installer
or new terms acceptance. Generated state was private VFS/registry state. All
752 served pins matched preflight. Launch HEAD was
`16c13282e1de1fba24f1f4d3b10456faf0a71bda`; the actual module SHA-256 was
`87f87644b208fb7b9c8a5027e0a9382b16991e60dba6325a3c669abe5869d50a`.
All 158 compiler inputs matched disk at preflight; the compiled dispatch file
included the peer MoveFileEx4280 WIP, so this is not a clean published-HEAD
build claim. Its exact source diff and compiler hashes are retained, alongside
unrelated peer JS changes. No build or core change was made by this task.

Capture-helper controls and all three structured exception-collector positives
passed, including String-only RED and unchanged `defaultViewport:null`
geometry. Twenty protected test hashes remained unchanged; they were not
rerun. Main and two secondary guest Workers used the default deadline clock,
audio and 2D DirectDraw OffscreenCanvas/HTML presentation. No WebGL,
audio-quality, performance or Windows-parity claim is made. External browser
networking was blocked, ICE servers were empty and timezone was Etc/UTC.

Browser, native supervisor and outer tool exited 0 with both output EOFs,
memory released, three guest Workers destroyed and the collector flushed
before close with zero collected exceptions. The separate Worker retirement
ACK envelope remains unknown. Server, profile and task temporary files closed;
native tracked processes were absent and the owned slot was released. This is
notes-only evidence of a healthy primary scope with an unresolved visible
input qualification, not successful pickup/drop. CI is unverified. Pending
licences, real-Windows references and the Tachyon/TA/AoE2/RA parks remain
unchanged. No Boat box was created (ID/state/expiry/stop receipt all null).

## Offline browser pointer boundary and authored regression (2026-12-12)

Evidence: `scratch/runs/dungeon-keeper-browser-pointer-cause-20261212T4292/`.
This task launched **zero original games** and never contacted 4288's closed
endpoint. Browser Imp hover, pickup and drop remain unverified. No source
correction or calibrated original-game steering path was established.

The retained DOM records and public renderer samples narrow the boundary.
The viewport is 937×773, the logical canvas 640×480, and both canvas element
boxes are (10,198), 597×537. Production Fit computes a 597×448 image at output
(0,44). Input first floors CSS coordinates into the logical canvas, then maps
through that physical presentation viewport. Applying this independently to
commands 3–17 matches thirteen of fifteen retained renderer samples exactly.
The two exceptions are command3 and command16, both sampled at (320,240).
No CSS offset, letterbox or double-scaling defect was reproduced. The paced
run-only helper issued ordinary CSS-pixel positions, with no pointer lock;
its dx/dy arguments were not guest mouse counts.

Command15 ends at DOM (264,590), mapping to guest (272,372). Command16's twenty
steps end at DOM (369,655), mapping to (384,441), but its later public renderer
sample is (320,240). Command17 starts with DOM (369,648): an upward physical
step of seven CSS pixels, mapping to guest (384,434). After a virtual recenter
to (320,240), that absolute point is 194 guest pixels **downward**. Subsequent
absolute samples end at (384,292), exactly the command17 renderer sample.
This explains a concrete mechanism by which an inward physical correction
can initially oppose the virtual cursor's motion; it does not prove which
messages the original consumed or its software hand position.

`test/test-dungeon-keeper-pointer-web.js` exercises Chromium's trusted DOM
MouseEvents, the production browser bridge, production Fit calculation,
production renderer and ordinary WM_MOUSEMOVE queue at that geometry. Two
authored scopes reproduce commands16/17's twenty-step paths, paced at 100 ms,
with and without one modeled SetCursorPos callback between commands. All 82
moves have the independently expected client coordinates, no held buttons
and no pointer lock. The single-warp control changes the first inward sample
from -7 to +194 relative to the virtual cursor; stationary observation adds
no move. This is a renderer-boundary fixture, with explicit guest-export
stubs and no PE, guest memory or invented thread IDs. It does not simulate
the game's mouse algorithm, scheduler, creature state or edge-scroll policy.

The canonical path passes. Independent in-memory mutations dropping the CSS
left offset, dropping the physical letterbox viewport, or treating unlocked
DOM movement as relative counts each fail the coordinate oracle. These are
test sensitivity controls, **not** baseline-defect/candidate-fix evidence;
corrective RED/GREEN/exact-reversion results are inapplicable because no core
or helper correction is justified. The Node24 locked full build, focused
pointer/capture regressions and LoadPE-caller gate are recorded with the run.

The precise unresolved boundary is after mapped WM_MOUSEMOVE publication:
4288 did not retain ordered SetCursorPos callbacks, guest message-consumption
and synthetic-warp-message timing, semaphore success/timeouts, or the game's
own visible-hand trajectory for every step. Historical documentation says
this guest derives deltas from WM_MOUSEMOVE, recenters near clip edges and
can drop a move after a 5 ms semaphore timeout; it does not use DirectInput.
The current public automatic capture heuristic requires repeated recenters
or an exclusive DirectInput device. Sparse renderer snapshots do not establish
whether that heuristic should have fired. No threshold, capture profile,
focus rule, edge scrolling or registered default was changed. Normal game
edge scrolling, sparse-recenter absolute-input mismatch and dropped-message
contributions cannot be separated from these retained records. Further
original execution was therefore not justified by this task's evidence.

Validation limits: the five initially completed tracked pointer/capture suites,
tracked clip-edge suite, new browser regression, locked full build and
`tools/check-load-pe-callers.js` pass. The existing **untracked**
`test/test-relative-absolute-transition.cjs` fails its first post-lock-loss
DirectInput delta assertion against unchanged production files: observed
(-16,+13), expected (+4,+3). Its absolute cursor and WM_MOUSEMOVE coordinates
agree. This unrelated lock-loss/DirectInput boundary is retained as a failure,
not silently repaired, promoted or counted green; the remaining untracked
lock-release fixture was not reached. Original Dungeon Keeper uses neither
DirectInput nor pointer lock in 4288. All 166 installed originals, installer
and manifest retain their prior hashes. Authored browsers closed, profiles
were removed and native receipts report no tracked leak. Guest memory/Worker
retirement ACK is inapplicable to this no-PE renderer fixture; the original
4288 scope's separate retirement-ACK unknown is unchanged. No Boat box was
created (ID/state/expiry/create/delete/stop receipt all null).

## 2026-12-13: executed software-cursor consumer controls (4640)

[Ordered guest callback/RET, recenter and semaphore controls](dungeon-keeper-software-cursor-consumer-cause-20261213.md)
qualify an independently authored PE through the production browser path.
DispatchMessageA API-exit precedes actual WNDPROC entry; it does not prove a
guest return. Recenter/no-recenter controls distinguish physical up 7 px from
calculated +194/-7 virtual Y, and timeout/explicit-center controls distinguish
consumption from hand updates. The original recenters before its semaphore
wait, unlike this model. Original-specific consumer/hand/camera observation
remains unqualified: zero original runs, no Imp interaction claim and no core
fix. Sealed 4288/4292 evidence is unchanged.

## 2026-12-13: original cursor observer qualification (4644)

[Original wrapper, cursor guards and corrected recenter-before-wait controls](dungeon-keeper-original-cursor-observer-20261213.md)
add six authored controls and 38 genuine callback return pairs. Timeout,
disabled and inhibited hand cases still recenter; explicit centers have zero
delta and are not suppressed. The original also has a secondary cursor
rollback path and two WNDPROC return frames. Exact original ABI and independent
hand/camera frame observation remain unqualified: zero original launches,
no Imp interaction claim and no emulator fix.

## 2026-12-13: cohesive cursor observer controls (4660)

[Exact ABI, secondary rollback, independent GDI frames and numeric hook limits](dungeon-keeper-complete-cursor-observer-20261213.md)
passed together on the pinned published module: twelve positive browser paths,
ten targeted negatives, 156 actual RET16 frames and 42 display RET20 frames.
The inferred extra width-threshold hypothesis was discarded by the coordinator;
the actual audited inner-lock rollback is covered. One original reached only the
normal menu, so no causal observer was armed, no dungeon/Imp action occurred and
original execution remains unproven. Stop memory ACK passed; outer closure143
has no native/browser/EOF receipt and remains unknown. No core change or retry.

## 2026-12-13: original move consumer and menu-scene boundary (4676)

[Actual WM/RET chain, Wait5 rejection and menu-only observation](dungeon-keeper-menu-input-consumer-cause-20261213.md)
retains one default original with one trusted move and zero clicks. Actual TID 2
consumed WM_MOUSEMOVE through the same wrapper/virtual method and both RET16
frames; raw Wait5 returned 258, updating the reference while leaving the software
hand fixed. The hover capture showed credits instead of the reviewed menu, so
New Game hit testing and the candidate frontend consumer remain unknown. No
emulator RED/fix or original retry. Stop memory/server ACK, native controller
receipt and EOFs were durable before final Chrome close; browser and outer native
exit 0 with no tracked leak. The sealed 4660 closure unknown remains unchanged.

## 2026-12-13: mouse synchronization lifecycle audit (4692)

[Semaphore creation, cross-frame token lifetime and observer admission limits](dungeon-keeper-mouse-wait-lifecycle-cause-20261213.md)
proves initial/max count 1 and the split frame acquire/release path. The earlier
Wait5 unavailability cause remains UNKNOWN; nested callback/deadline qualification
was incomplete, so this task made no fresh original launch or core change.

## 2026-12-13: actual nested GUI control and compact early ledger (4704)

[Public nested callbacks, actual RET chain, early ledger and custody controls](dungeon-keeper-nested-mouse-wait-cause-20261213.md)
pass on sixteen real TIDs, including 300 counted balanced cycles within 52/256
records and native controller receipts/EOFs before browser close. The exact
nested deadline is private JS state absent from the permitted read-only surfaces;
eligibility and original startup history remain unqualified. Zero original
launches, no synchronization cause claim and no core fix.

## 2026-12-13: actual nested deadline diagnostic (4716)

[Bounded actual deadline/consume/expiry observations](dungeon-keeper-deadline-diagnostic-20261213.md)
qualify public nested callbacks on sixteen real TIDs, with sampled before/after
release cases and unchanged default-off behavior. The single original closed
during pending DLL startup after an erroneous controller lease check: zero
input, no original semaphore history, no retry or kernel repair. The earlier
original mouse-wait cause remains UNKNOWN.

## 2026-12-13: pending startup controller (4724)

[Pending-to-ready lease correction and actual startup controls](dungeon-keeper-pending-startup-consumer-20261213.md)
correct the run-only controller's premature `running=true` assertion. Authored
browser/Worker controls qualify slow DllMain pending and terminal handling;
exact old-lease reversion fails. A later authored deadline-selector mistake
ended in actual native SIGTERM, so runtime work was parked with zero original
launches. Original menu/semaphore cause remains UNKNOWN; no kernel fix.

## 2026-12-13: selector qualification and early original ledger (4736)

[Four compact startup controls and one bounded original](dungeon-keeper-selector-menu-consumer-20261213.md)
close the run-only selector gap on the published module. The original records
creation, association and first acquire of dynamic semaphore generation 1, then
stops on the second neutral image's credits transition with zero move/LEFT.
The unmatched TID 1 interval is a candidate, not an OS owner or a proved leak.
Original mouse callback/deadline/menu acceptance remains UNKNOWN; no kernel fix.

## 2026-12-13: timely menu move and actual frame display RET (4748)

[Timely consumer evidence](dungeon-keeper-timely-menu-consumer-20261213.md):
one default original, Main Menu samples 275 ms apart and one trusted move
389 ms after the first stable sample. Actual owner TID 2 returned raw zero from
Wait5 and both callback RET16 frames; the hand changed to `(639,478)` from an
initial zero reference. TID 1's dynamically validated frame display target and
17 actual return pairs are retained. The depth-zero broker path emitted no
nested deadline records; prior timeout cause and New Game acceptance remain
unknown. Zero LEFT, normal Stop, no kernel fix or original retry.
