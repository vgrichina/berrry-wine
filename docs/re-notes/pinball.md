# Space Cadet Pinball mobile presentation

## Canvas constructor restored; visible play and strict replay retained (2026-12-05)

Evidence: `scratch/runs/pinball-canvas-restore-visible-play-20261205T195504/`.
The maintained renderer adapter now exposes `canvasCompat`, the complete
authenticated original compatibility module, alongside its selected CLI
imports. The runtime loader forwards that module instead of a
`{createCanvas}` facade. Original host and renderer imports both construct
`Canvas`; none of the original source bytes are changed.

Nine focused checks exercise the 606x460 constructor, stable 2D context,
edge pixels, ImageData, cropped blits, PNG encode/decode, Image identity,
clear/resize and registerFont. An actual original sleeping-CLI fixture
normally saves and restores GDI surface 6356994 at those dimensions and
reads back the exact authored RGBA pixels. Its persistent nonce replies,
balanced input, max-five-step ACKs, tiny END, writer descriptor closure
before quit, exit 0 and both EOFs pass. Three earlier harmless fixture
failures remain recorded: accessing memory before allocation, an undeclared
fixture snapshot read, and seeding pixels after the snapshot memory phase.
The final fixture seeds during the original GDI settle phase; no snapshot
file is edited. Focused resolver/renderer tests and the locked build pass.

The **single fresh game** normally restores original batch 2301, all 19 host
parts, then displays the retained 31,750 score, Field Multiplier 2x and
Re-Entry Training prompt. Personally inspected Z and slash captures show
the respective raised flippers. Ordinary Space and flipper input moves the
ball and increases the score to 54,250, 131,500 and finally 141,500 on ball 2
with Awaiting Deployment. These are visible gameplay consequences, not a
mission-completion claim. Commands ACK at most five guest steps each.

The normally saved batch-3000 checkpoint matches WARP SNAP in every memory
page and all 4,411 globals of its one instance. Heavy-sync WARP 3000..4000
contains END and covers **10,987 actual guest milliseconds**, 1,000 run calls,
42,065 export crossings and 70,176 import crossings. Fresh V8 15.7.57 and
SpiderMonkey C158 strict FULL verification passes all 512 MiB and all globals
at **both endpoints**, with no settings, flush or loose mismatch allowances.
The exact snapshot-wrapped module is recovered through the authenticated
original prepareModuleBytes function and matches the WARP header.

**This is not canonical performance admission.** The original CLI's GDI
display audit was not enabled, so its DirectX presentation counters remain
zero and no GDI presentation denominator was retained. The capture also
lacks an observed writer-FD-closed-before-quit receipt and ordinary quit ACK.
The native overall deadline sends TERM then KILL during shutdown; both EOFs
and no leaked processes are recorded. The requested 600-second runtime was
not independently enforced by the harness: original --max-seconds=600 in
frozen mode did not stop the route within 600 wall seconds. Native custody
closed at 763 seconds, within the 780-second overall limit. This timing
violation is disclosed, not treated as an authorized longer runtime.

Heavy recording used the original supported set-batch-size input at batch
3070 (50,000 to 2,000) and later to 500. Original launch argv remains intact,
but the executed workload changed; the exact transcript and timings are
retained and no equality to the original 50,000-block workload is claimed.
An external reply-file reader initially saw a partial JSON write; it resumed
reading completed replies without repeating a game command. An orphan quit
request file was subsequently written after the closed-scope guard rejected
the receipt check; the controller was already absent and it was not delivered.
No closed endpoint was reopened or retried. Static alignment attempts against
an incompletely flushed live WARP and an old receipt filename failed first;
their logs remain alongside the successful closed-file comparison.

The supplemental perf entry records these precise exclusions. No canonical
loadRecipe/projectCapture claim, CPU measurement or benchmark box exists.
Original 270 sources plus scanner 271, all 67 media files / 134 aliases,
both genuine DLLs, module, original save, recipe and argv remain unchanged.
Historical UNKNOWN results, helper-observed SHA null and rejected actions
remain unchanged. Future admission needs a GDI display ledger, independent
600-second custody from game start, and writer closure/quit evidence. All
owned scopes, socket roots and locks are cleaned; no workers or boxes were
created (box id/state/expiry/stop receipt null).

## Finite NE companion preparation; restore canvas contract stops play (2026-12-05)

Evidence: `scratch/runs/pinball-ne-companion-runtime-play-20261205T194159/`.
Published resolver preparation `33dfa4c40` executes authenticated original
`findRuntimeDllBytes` / `findHostFileCi` offline before guest allocation.
It follows NUL-terminated ASCII/UTF-16 DLL literals (including native FT
companions absent from PE imports), resolves new candidates to a fixed point,
and follows real `prepareNeSources` dependency inspection. It authenticates
all existing expected inputs and accepts only genuine ENOENT negative paths;
subsequent file and directory probes revalidate the finite observations.
Unknown paths, changed bytes/inodes/realpaths, changed directory listings and
non-ENOENT errors reject. This prepares known literal/dependency closure; it
does not claim arbitrary computed guest DLL names are statically enumerable.

The actual original context prepared **15 candidate names, 52 absent paths,
167 positive inputs and 6 directory observations**. All four COMMCTRL search
paths are absent. Both genuine DLL identities, all 120 saved clean VFS paths,
original 270 sources plus scanner 271, 67 media files / 134 aliases, module,
checkpoint, original recipe and original CLI options remain unchanged.
Focused tests cover real NE dependency traversal and case-insensitive lookup,
identity/directory changes and forbidden unknown fallback; locked build passes.
The first added NE test exposed a cross-VM Uint8Array fixture mismatch;
`focused-initial-ne-realm-failure.log` is retained. Supplying the host typed
array constructor to the extracted resolver fixes that fixture contract.

The fresh harmless original CLI preflight passes allocation, two persistent
nonce replies, balanced A down/up, four single-step ACKs, PNG, a normally
saved snapshot and complete tiny WARP END. The WARP writer FD is closed
before quit; native and driver both exit 0 with both EOFs. This preflight's
sleeping EXE does not exercise snapshot restoration of saved GDI surfaces.

The **sole fresh game** passed the former COMMCTRL lookup/COMCTL32 initializer
failure and reached normal restore of the exact original checkpoint. It then
exited 1 on `snapshot gdi: gdi_surface_create(6356994) failed on restore`:
`Canvas is not a constructor` for the 606x460 offscreen surface. Offline
contract inspection identifies the private bootstrap's `lib/canvas-compat`
facade: it returns only `createCanvas`, while the authenticated original
host imports destructure `Canvas` and construct it during restore. The
original compatibility module exports the raster-canvas API. This is a
preparation facade omission; no emulator or game regression is established.
A separate authorized fresh attempt must preserve the complete authenticated
canvas compatibility exports and prove the GDI restore constructor contract
before allocation. This task did not retry or change the closed game scope.

No CLI command was ACKed by the game before restore failed. No table was
personally observed, no game input was delivered, no settled checkpoint was
created, and the 32-byte WARP has no END (window 3000 was never reached).
Gameplay, FULL V8/SM endpoint verification and canonical new capture validation
are therefore **not qualified**; CPU remains null. All owned native processes,
threads, socket roots and watchdog are cleaned up, both EOFs are recorded and
the one weighted emulator slot is released. No workers or boxes were created
(box id/state/expiry/stop receipt null). Historical UNKNOWN results, helper
observed SHA null, and every closed/rejected scope remain unchanged.

## Exact negative lookup adapter; actual mounts pass, initializer stops (2026-12-05)

Evidence: `scratch/runs/pinball-negative-lookup-runtime-play-20261205T192239/`.
Published adapter fix `efdfb050f` authenticates the 13 exact absent startup
DLL candidates with `lstat`, accepts only ENOENT, revalidates every negative
probe, and rejects undeclared paths. A present file or dangling symlink is
refused. Both `worker_threads` spellings use the prepared Worker boundary.
Focused negative-input tests, renderer/timing fixtures, 39 queue checks and
the locked build pass.

Before allocation, the authenticated original CLI resolver callback selects
both exact COMCTL32/MSVCRT DLLs. Comparing the resulting VFS by **path and
bytes**, rather than a hash inventory, matches all 120 saved clean inputs,
including the four DLL aliases. The harmless allocation fence passes.
Two subsequent harmless CLI recorder fixtures fail because the first segment
output probe was undeclared (the second also retained an old output stem);
both scopes remain recorded. A fresh corrected fixture ACKs four single
steps, writes END, closes its WARP descriptor before quit, exits all five
scanner Workers, and drains both native/controller output streams with exit 0.
These are fixture results, not gameplay results.

The **sole original game session** acquires slot 1, answers two nonce probes
on its detached persistent controller, and actually mounts both genuine DLLs.
`actual-runtime-vfs.json` proves all 120 saved clean paths and all four DLL
aliases match in that actual runtime. COMCTL32's DllMain then stops at an
undeclared dynamic probe for `test/binaries/dlls/commctrl.dll` through native
FT/NE companion preparation (`prepareNeSources` / `findRuntimeDllBytes`).
Fresh read-only `lstat` confirms that exact candidate is absent. This is a
later runtime lookup closure gap; the 13 startup negatives did not cover it.
The normal snapshot restore and actual CLI control readiness were never
reached. Do not treat successful mounts as a successful restore.

No table, input, visible consequence or checkpoint was reached. The game WARP
is only a 32-byte header, has no END, and reports “window start batch 3000
never reached”; it is excluded. No strict FULL V8/SpiderMonkey qualification,
new canonical gameplay recipe, guest-duration or CPU result exists. A future
separately authorized scope needs authenticated finite runtime NE companion
lookup preparation, not a filesystem fallback. This process is closed and
was not retried.

Original 270 source identities plus the explicitly pinned scanner candidate,
67 media files / 134 aliases, module, save and recipe are unchanged. Historical
timing-helper observed SHA remains null; all earlier UNKNOWN and rejected
scopes remain untouched. Both actual native/controller EOFs and all recorded
PID absences are retained. The game's direct exit bypassed bootstrap cleanup
callbacks, so individual game Worker exit callbacks were not collected; its
entire process/thread scope is gone. Owned socket roots, watcher, watchdog
and locks were cleaned. No workers or boxes were created; all box fields and
CPU remain null.

## Exact DLL recovery; boot selection still refuses restore (2026-12-05)

Evidence: `scratch/runs/pinball-exact-dll-restore-play-20261205T190527/`.
Both genuine saved DLL versions are already retained locally at
`test/binaries/dlls/comctl32.dll` (577,808 bytes, SHA-256
`28a41e6a35c4509924a32a99841a815cf49e1d3ee6912ec26a823e45472edfa4`)
and `test/binaries/dlls/msvcrt.dll` (278,581 bytes, SHA-256
`887eb5ce93edb7192ca3e9220f07f9ca0f94db02af5862ebcbdfcb852db99fd1`).
Fresh hashes, sizes, realpaths and inodes authenticate both `test/binaries/`
and `binaries/` spellings. No download, substitution or media mutation occurred.

All 120 saved clean identities have matching available bytes when these DLLs
join the original media, system/font/TLB data and generated modules. The
offline fixture also verifies the original DLL mount helper produces all four
required root/system aliases. **This is an inventory/helper check, not proof
that the actual CLI selects those mounts.** The allocation fence did not catch
that distinction. The authenticated lazy snapshot/inspection/recorder modules
load, and a tiny imported-memory recorder fixture executes its pinned scanner
Worker and closes with exit 0. Renderer contracts, 39 queue fixtures and the
original timing-loader fixtures pass. Earlier fixture failures and a duplicate
receipt launcher refusal remain disclosed; the initial fixture output logs
were inadvertently overwritten, so its retained receipt is not a complete log.

The sole game session acquired slot 3, answered two persistent-process nonces
and installed actual CLI stdin. It exited 1 during normal restore with the
same clean `c:\windows\system\comctl32.dll` mismatch. Its authenticated read
audit contains **no reads of either recovered DLL**. The generated system
COMCTL32 is still 1,024 bytes (SHA-256
`291d4789d4b7ecfe223f24a5052953479e22143226804e542faca15079ab05cc`).
The remaining blocker is actual boot selection/mounting of the saved clean
DLL baseline, not unavailable DLL media. The subsequent offline original-graph
fixture reproduces the cause: `findHostFileCi` first probes absent app-local
DLL paths, where the guarded filesystem throws `UNPREPARED_EXISTS`. The
original graph resolver catches these errors and silently selects no DLLs.
`negative-lookup-diagnosis.json` enumerates 13 exact absent candidates; allowing
those negative observations makes the unchanged resolver read both exact DLLs
and the unchanged mount helper match all four saved aliases. This is a tested
offline preparation correction, not a second runtime restore. A future
separately authorized run must declare and revalidate those exact negative
lookups and prove the actual complete pre-restore VFS mapping, rather than a
set of available hashes. Do not retry this closed process or bypass restore
validation.

No table was inspected, no guest input succeeded, and no new checkpoint or
game WARP was produced. CPU is null; V8/SpiderMonkey gameplay equivalence was
not run. Original 270 source pins, module, save, 67 media files / 134 aliases
and recipe remain unchanged; the scanner is one additional authenticated Git
candidate, not a historical observation. Timing-helper historical SHA remains
null. No maintained code changed. Native close, both output EOFs, Worker exits,
PID absence, socket cleanup and slot release are retained. Historical unknown,
helper-null and rejected scopes are untouched. No workers or boxes were
created; box ID/state/expiry/stop receipt are null.

## Complete startup data and original snapshot admission (2026-12-05)

Evidence: `scratch/runs/pinball-complete-system-startup-play-20261205T185400/`.
All 270 source pins and 67 original media files / 134 exact aliases are
retained. The authenticated original mount selector prepared all 27 present
system/font/TLB inputs together. Fresh local `stdole2.tlb` is 15,088 bytes,
SHA-256 `db456130e4b131aff27a6a3179464a28c9452f06eb6f2081d2aea38128d31895`;
optional `stdole32.tlb` is explicitly absent. These are fresh provenance
observations; historical timing-helper identity remains null.

An initial harmless CLI fixture refused an undeclared self-process identity
read and closed. A fresh corrected fixture explicitly allowed self stat and
boot ID metadata and reached the original WebAssembly.Memory allocation fence
after startup mounts, without allocating guest memory. Both scopes retain
close/EOF/PID evidence. Renderer, queue and timing-loader focused tests pass.

The sole game session acquired slot 3, completed two nonce replies on the
same persistent process, loaded the original PE/media and installed the actual
stdin handler. It exited 1 during restore admission: clean
`c:\windows\system\comctl32.dll` boot bytes differ. No successful control
reply, restored table, inspection or launch/flipper consequence occurred.
The closed process was not retried or contacted again.

An offline audit compares **all 120 saved clean file identities** against
prepared media/data and the authenticated original generated Win16/DirectX
modules. It identifies two missing genuine DLL identities, each needed at both
root and system paths: COMCTL32, 577,808 bytes, SHA-256
`28a41e6a35c4509924a32a99841a815cf49e1d3ee6912ec26a823e45472edfa4`;
MSVCRT, 278,581 bytes, SHA-256
`887eb5ce93edb7192ca3e9220f07f9ca0f94db02af5862ebcbdfcb852db99fd1`.
The former differs from the original generated 1,024-byte placeholder; the
latter is also required by the saved baseline. Recover both exact inputs and
all four mount aliases before any future separately authorized session.
These hashes come from the retained save, not invented historical observations.

Original module, save, media and recipe remain exact. CPU is null. No
maintained code defect was established or changed; no build was required for
this documentation-only publication. All owned processes and four desktop
Workers closed, both native output EOFs arrived, sockets and slot were released.
No workers, quiet boxes or public deployment; box ID/state/expiry/stop receipt
are null. Historical rejected and unknown scopes remain unchanged.


## Authenticated CLI media aliases (2026-12-05, system-data fence remains open)

Evidence: `scratch/runs/pinball-authenticated-media-visible-play-20261205T184854/`.
Fresh recovery retained all 270 source pins from `e160282aa`'s context,
including the original 242. Both exact executable spellings and every other
original game-media spelling were authenticated together: 67 files, 134
explicit paths under `binaries/pinball/` and `test/binaries/pinball/`, matching
original SHA-256, size and each pair's device/inode. No media bytes changed.

The sole fresh harmless full-CLI fixture passed the original executable read,
then exited 1 at `UNPINNED_RUNTIME_READ test/binaries/tlbs/stdole2.tlb`
(`test/run.js:3110`). It never reached the WebAssembly.Memory allocation fence.
This process scope is closed; no endpoint retry, game admission, guest memory,
snapshot restore, table inspection or launch/flipper input occurred. Useful
gameplay consequence remains unobserved in this task.

The subsequent static audit inventories all 28 startup system/font data paths
and the original runner's filesystem-read sites. All 26 tracked data files
match original Git bytes. The present local-only `stdole2.tlb` has fresh
SHA/inode provenance, but no historical observed pin; it was not admitted.
Optional `stdole32.tlb` is absent. Next preparation must authenticate this
complete startup data inventory explicitly, then prove the full CLI allocation
fence in a separately authorized fresh context. No generic filesystem read
fallback was added, and static coverage is not runtime closure proof.

Original module/save/media pins and recipe remain unchanged. CPU and the
historical timing-helper observed SHA remain null. Native target close, both
EOFs, two original desktop Worker exits, socket removal and all 23 recorded
PID absences were verified. No maintained code changed; the renderer contracts,
queue-adapter fixtures and timing-loader tests passed. No game slots, additional
workers or boxes were created; historical closed/rejected scopes were preserved.

## Complete CLI preparation attempt (2026-12-05, preguest fixture refused)

Evidence: `scratch/runs/pinball-complete-cli-visible-play-20261205T183741/`.
Fresh reconstruction retained all 242 prior prepared pins and authenticated
28 additional dependencies from original Git base `6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7`
plus the recorded original patches as data. The 270-entry Map includes
`tools/wasm-replay/wasm-sigs.js`; an AST audit records 574 literal edges and
37 computed require/import/Worker expressions, including explicit COM source
names, media imports and GPU backend choices. New candidate provenance remains
distinct from historical observed identity. Disabled optional native packages
and Worker paths are recorded, not claimed as runtime coverage.

One fresh native-supervised harmless full-CLI fixture imported the original
runner, then refused `UNPINNED_RUNTIME_READ binaries/pinball/pinball.exe`
at its executable read (`test/run.js:1926`). The allowlist named
`test/binaries/pinball/pinball.exe`; `binaries -> test/binaries` is the current
explicit symlink, and postflight verified both spellings address the same inode
and original executable hash. No arbitrary filesystem fallback was allowed.
The intended Memory-constructor boundary was **not reached**, so complete
preguest bootstrap remains unproved. Per this task's stop condition there was
no retry, game-slot admission, guest allocation, restore, table view, ball launch
or flipper consequence. This is a run-local media-alias preparation defect;
no maintained emulator change was established.

Next fresh preparation must authenticate both exact media path spellings against
the original pins and prove the full CLI reaches its allocation fence before
admission. Both original desktop Workers exited; supervisor/target close, both
EOFs, all 14 recorded PID absences and socket removal were observed. Original
module/save/media pins and recipe remain unchanged. Supplemental T-797f7d86
CPU is null; historical timing-helper observed SHA remains null. Historical
and rejected scopes were untouched. No boxes or additional workers were created.

## Original visible-play attempt (2026-12-05, blocked before guest allocation)

Fresh evidence: `scratch/runs/pinball-original-visible-play-20261205T181733/`.
Published `3e44c9131` queue/renderer APIs consumed authenticated original0025
sources in private Maps. A harmless canvas and original authority/bridge startup
completed; two nonce replies used the same persistent process before admission.
This verifies the selected bootstrap, not the complete CLI dependency closure.
The first preflight's erroneous CommonJS check of a browser ES module failed
and closed; its evidence remains in `preflight-esm-failure/`.

The sole admitted CLI start took weighted slot 3, then stopped at
`UNPREPARED_IMPORT lib/snapshot/wasm-state.js -> ../../tools/wasm-replay/wasm-sigs.js`.
No guest allocation, restore, table view, input or gameplay consequence occurred.
Next: recover and explicitly authenticate that original dependency and its
closure, then prove full CLI imports before a separately authorized game run.
This is a run-local recovery gap, not an established emulator defect; no
maintained code was changed. Actual child close, both EOFs, two original Worker
exits and recorded PID absence were observed; slot 3 was released. Original
media/module/save pins passed postflight. Original recipe fields remain unchanged;
the supplemental T-797f7d86 entry has CPU null. The timing helper's historical
observed SHA remains null. Historical closed/rejected scopes were preserved.

## Original0025 desktop queue preparation (2026-12-05)

The preserved original authority/client queue loader is implemented and tested;
see [the queue loader notes](../pinball-timing-loader.md#original-authorityclient-desktop-queue-2026-12-05-completed).
The actual original desktop authority and client bridge Workers execute from
authenticated private source Maps with shared backing retained. Finite guest
export fixtures prove FIFO retry, generation rejection, retirement, capacity
and authentication behavior. Final evidence is
`scratch/runs/pinball-original-queue-implementation-20261205T180356/queueclosed.json`
(55 checks, 21 native scopes), with original renderer/I/O regressions and closure
evidence alongside it. This is preparation for the existing original0025
T-797f7d86 recipe. Full original game execution and CPU measurement remain OPEN;
the historical timing helper's observed hash remains null. Historical qualified,
UNKNOWN, refused and rejected evidence is unchanged. No game or emulator slot
was allocated.

App `pinball`, executable `test/binaries/pinball/pinball.exe`.
Investigation: 2026-09-10, local LAN8088 isolated branch; not production.

## Original GDI publication and recorder shutdown (2026-12-05)

Evidence: `scratch/runs/pinball-gdi-presentation-capture-fix-20261205T202425/`.
`tools/pinball-presentation-capture.cjs` connects the authenticated original
renderer observer after normal restore validation. It preserves a restored
observer baseline and chain when installing hooks. The original CLI's default
headless mode does not composite each batch: the adapter now drains scheduled
GDI repaint at subsequent completed batch tops before the recorder mark.
This counts actual changed display publications, not uploads, screenshots,
logical game frames or physical FPS. Original sources and launch argv remain
unchanged. Adding the old observer flag would fail the old fingerprint; no
fingerprint or host-part validation was bypassed.

Harmless actual-original-CLI fixtures prove normal restore, GDI publications,
both 512 MiB / 4,411-global endpoint states, END, actual writer FD closure
before ordinary quit, quit ACK and native exit 0 with both EOFs. A second
fixture restores a nonzero observer ledger and preserves its baseline/cursor.
Focused negative tests reject an END-complete but open writer and mismatched
endpoints. A separate controller timer starts at admission and enforces the
600-second runtime; 180-second admission and finite outer custody remain.

Exactly two game scopes ran. First: normal S3000 restore, new quiet S3000
save and WARP3000..4000, **10,007 guest ms, 10 changed GDI publications**.
All screenshots contribute zero changed publications. END and writer-FD-closed
receipt precede ordinary quit ACK; native exit 0 and both EOFs arrived within
the runtime limit. Strict FULL V8/SpiderMonkey verify all memory/globals of the
single instance at both endpoints; the saved S3000 matches WARP SNAP exactly.
The declared supported 100-block budget underfeeds gameplay: a visible ball
and raised left flipper were reviewed, but score remains 131,500 and only
38/40 queued key edges were consumed. This capture is **not canonical gameplay**.

Second: declared 500-block budget, normal restore of that new S3000 completes
all 19 parts, then observer activation refuses its already-restored ledger
before control startup. The maintained fix is subsequently verified only by
the harmless nonzero-ledger fixture; no third game was run. Useful score
progress at the corrected 500-block budget remains open. CPU is null; no
unchanged-work or performance claim. Historical captures, unknown/rejected
scopes and timing-helper observed SHA null remain unchanged. No workers or
boxes were created.

## Startup clipping

Actual Chrome touch viewport 375x628: window 606x460 at (17,-9), client
600x415 at (20,32), virtual desktop 400x670. The single-app compositor bounded
its source to the desktop, yielding only 383x451 at (17,0). Thus Fit lost the
top and right BEFORE scaling. The old fractional mobile crop was measured
against that truncated image, and became wrong when the full scene existed.

The executable contains `-fullscreen` and `-quick`. A browser launch with
`-fullscreen` confirmed a native 641x481 display at (0,0), without caption or
menu. `test/test-pinball-fullscreen-menu.js` also exercises the native
WM_COMMAND 403 toggle and restoration of the menu when leaving fullscreen.

The registry now supplies `singleAppArgs: '-fullscreen'`; browser-shell
selects it only for single-app launches. Ordinary desktop and CLI defaults
are unchanged. This is guest fullscreen, not permission to force Safari's
browser fullscreen API.

## Normal and Table views

Normal (`fit`) contains the entire native scene, including the score panel.
Table (`zoom`) contains native rectangle (32,32,352,449), preserving its aspect
and both ends of the table rather than forcing an aspect-fill trim. The
registry fractions are relative to the 641x481 native display. Pinball's
mode-button labels name the destination: Table / Normal.

Fullscreen rotation initially still failed: the generic single-app maximizer
and `handleScreenResize` treated the game like a maximized desktop window,
changing its width from 641 to 844. The fractional crop then included part of
the score panel. Exclusive games now retain their selected native geometry
through host viewport changes; only presentation is resized.

Touch regions are table-relative in both modes. In Normal they occupy the
table subrectangle, not the score panel; in Table they use the presented
table itself. Existing Z, slash and Space held-key behavior is unchanged.

## Coverage and limits

`test/test-single-app-mode.js`: native dimensions survive rotation, complete
Normal scene, identical contained Table crop in portrait and landscape,
aspect preservation, phone-only startup configuration.
`test/test-touch-controls.js`: table-relative zones and destination labels.
Adjacent keep-aspect and browser touch-input suites also pass.

The browser probe uses the real executable on LAN8088 and captures Normal
and Table in both orientations. Chrome touch emulation is not an iPhone
acceptance test. If the user manually exits native fullscreen via Pinball's
own toggle, the old windowed compositor clipping path is still a separate
general fixed-window issue; the phone profile avoids it at startup rather
than changing desktop placement semantics.

## Fullscreen-menu regression harness correction (2026-09-18)

The release check initially failed 3/4 assertions, identically before and
after the Diablo changes. In Chrome, F4 enters fullscreen and a second F4
restores the caption and menu. The CLI recipe was sending commands too early
(batches 20/30), and its generic `post-cmd` menu-owner lookup falls back to
the first/helper HWND once fullscreen removes the game's menu. Pinball's game
window is the second HWND, so the exit command could go to the wrong window.

The test now uses `wait-title-command` to target the game window explicitly,
after startup at batch 60 and after the transition at batch 100. The menu is
examined at batches 140/150. All four assertions pass: SetMenu detaches then
restores handle 16782948; Options opens with eight entries including Players
and Music; no crash. No emulator change was needed for this reported failure.

## Modal controls and high-score entry

Flipper hit regions now have equal half-table widths; the smaller plunger
region overrides the lower-right lane. Zone borders/backgrounds are invisible
idle, with only a faint pressed highlight. Native modal dialogs hide/release
game controls and fit their complete rectangle, retaining the game view mode.
`dialogbox_hwnd` reads SHARED_DLG_PUMP_HWND for guest DialogBoxParam dialogs;
the existing `modal_dialog_hwnd` remains specific to WAT common-dialog input
routing. Do not conflate these two pumps.

Original EXE VAs: viewer 0x01005412(table), entry
0x01005452(table, score, rank, name), shared dialog proc 0x010051b5.
Entry flag 0x01028270, score 0x01028268, rank 0x01028274, name pointer
0x01028278. Entry initialization enables and focuses EDIT 601+rank; the
viewer intentionally has no caret. Probe the entry branch during the single
real WM_INITDIALOG, not by sending initialization a second time.

Confirmed drawing bug: the entry EDIT overlaps the earlier static name label.
Implicit dialog sibling clipping left only the edit's first three pixel rows
visible, so WM_GETTEXT returned "Mobile" while its glyphs were absent.
`dc_exclude_siblings_for_clip` now lets native controls without explicit
WS_CLIPSIBLINGS draw over siblings in Win32 as already done for Win16.
Custom painters retain their dialog exception (CD Player LED / WEPUTIL).
The real browser probe now shows the text; window-surface tests cover both
the implicit exception and explicit clipping contract.

The mobile proxy also tracks focus obtained outside a gesture. A later tap
can blur/refocus once if the keyboard never appeared, instead of treating DOM
focus as proof Safari opened its keyboard. Visible keyboards are undisturbed.
Browser bridge/unit tests cover this retry; real iPhone acceptance is pending
because no live phone session was connected during this verification.

## Headless play, control response and frame counter (2026-10-10)

CLI route at `--args=-quick --batch-size=50000 --tick-ms-per-batch=10`. The
table reads "Awaiting Deployment" by batch 1000.
- **Plunger:** hold Space for **2 guest-s** (b1000-1200). A 1 s hold lifts
  the ball up the lane and it falls back, which is what the older captures
  showed as "no verified ball movement". After a 2 s hold the ball scores
  (8250 by b1535).
- **Flippers:** Z changes 704 bottom-left pixels and 0 bottom-right; `/`
  (VK 0xBF) changes 728 bottom-right and 0 bottom-left.

Two `--input` runs give byte-identical captures.

**Frame counter.** Space Cadet draws with GDI, so `--present-distinct` sees
nothing. One render pass is `GetDC` (returns to `0x01003454`), then that
frame's dirty-rect `StretchDIBits` (returns to `0x010046e4`; the moving
ball is an 11x11 rect), then `ReleaseDC` (`0x010046ff`). The call chain is
main loop `0x01021109` -> `0x01008a32` -> `0x01014cbd`. Over batches
1200-1800 (6 guest-s) there are 1831 passes. That count is the same at 100k
blocks per batch (1829), but rises to 2422 when batches are 5 ms instead of
10 ms. The loop is the famously uncapped one: it renders whenever its clock
moves, so the headless rate follows the batch-clock granularity and is not an
FPS.
Evidence: `scratch/runs/20261010T0555Z-pinball-control-frames`.

## Headless route, plunger A/B and the frame counter (2026-10-10)

`node test/run.js --app=pinball_plus95 --tick-ms-per-batch=5`: the table is up
by batch ~8000 ("Awaiting Deployment"). Holding Space for ~200 batches and
releasing deploys the ball ("Hit Mission Targets To Select Mission"); without
input the panel still reads "Awaiting Deployment" at the same batch. At the
default 200 ms/batch a short press appears to do nothing: a frame costs ~2.4
batches, so the game sees about two frames per guest second.

Frame counter: every `StretchDIBits` returns through `0x40e3bd` (one dirty
rectangle per call) inside the flush called from `0x415b12`; count frames at
its landing `0x415b17` (`--count=0x415b17`; `0x4151e2` agrees), not
`StretchDIBits` calls (253 frames vs 340 blits in one window). The rate is
interpreter-bound: 253 vs 234 frames for the same 600 batches at a 5 and a
10 ms tick (84 vs 39 per guest second), 186 with the ball in play. Evidence
`scratch/runs/20261010T0705Z-pinball_plus95-control-frames-w6`.

## Benchmark gameplay route (branch clock, 2026-11-30)

`--app=pinball --args=-quick --batch-size=50000 --tick-ms-per-batch=10`
plus `--branch-clock --quiet-api --stuck-after=0 --no-close
--max-batches=50000`, window `--cpu-window=6100:50000`. Input from
`scratch/runs/20261130-bench-more-apps/scripts/rta-gen-pinball.js 1000 4 600 50000`:
600-batch slots from 1000; each slot taps Enter (closes the game-over High
Scores dialog, whose OK is default -- without it the first game over parks
the run on that dialog), every 4th slot taps F2 (new game), then holds Space
200 batches (plunger; redeploys a drained ball), then alternates Z / `/`
taps every 40 batches. Route entry: `routes/rta.json` in that run folder.

Frames (`verify/pinball/`): b6105 ball 1 just launched ("Hit Mission
Targets"); b28050 ball 1 in play, 4250; b45610 "Re-Deploy", 17000; end ball 2
after a drain ("Crash Bonus 10000"). Box (i9-13900): window 20.1 s user,
whole run ~23 s. Stats `6322654 API calls, 50000 batches` and end-PNG sha
`a04df0d8...f579` equal across two plain runs, `--uop-opt=0x6ffdb7
--no-fpu-direct` and `--uop-opt=0xffdb7`.

## Ordinary score progress (2026-12-05)

[Fresh ordinary opening](pinball-score-progress-20261205T0025.md): Space
plunger and Z / slash flippers increased score **0 → 9,250 → 31,750**;
Field Multiplier 2x and Re-Entry Training ramp prompt appeared. Saved batch
2301 normally restored 19 parts/one instance and continued to 2302 with the
same score/objective panel. No completed-mission, WARP or CPU claim.
