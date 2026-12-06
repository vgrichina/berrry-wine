# Solitaire (NT debug build in Entertainment Pack)

## Canonical replay attempt: observed score120, recording incomplete (2026-12-05)

Run `scratch/runs/solitaire-canonical-legal-gameplay-20261205T184953/`
restored original S1131 in one fresh native-supervised session. Both the
harmless persistent-pipe nonce exchange and the actual driver's preallocation
exchange passed. Original media/module/save and all16 input pins matched;
211 of212 source identities were unchanged. The sole intentional fresh pin
was current `test/run.js`, including published END-order repair `a8b36457b`.
Reversing exactly that repair in memory reproduces the original runner hash.
The213 explicitly prepared source records include the lazy recorder scanner;
snapshot/recording module preparation completed before guest admission.
Undeclared parent imports fail explicitly, and native Workers use the prepared
loader without a live-source fallback. No maintained code was changed.

I personally inspected the score105 restore, performed and inspected the
3♦ foundation move (score115), and moved3♣ onto4♦, exposing4♥. New
`gameplay.wasnap` saved at1171: one instance,19 host parts. Its maintained
memory/global codec roundtrip exactly reproduces all512MiB and4410 saved
mutable globals, matching the original WARP SNAP memory/global values; the
additional replay run-depth global is zero. This is an **offline codec check**,
not a normal new guest restore, host-part adoption or both-engine qualification.

Inside the recording, a stock draw exposed3♥. I dragged it from waste onto
the exposed4♣ in tableau column4 and personally inspected
`after-fresh-legal-move.png` at1211: score **115→120**,3♥ on4♣,4♠ now
exposed in waste. All dependent commands received sequential ACKs. Three early
step commands mistakenly used `count` instead of `n`, each running one batch;
a subsequent `n:17` reached the intended1150 board. The actual command log
retains this correction. A later attempted replacement of an already queued
100-step request lost the consumption race: the ACK proves100 steps executed,
not the replacement save. No score120 checkpoint is claimed.

**Canonical goal failed.** The configured WARP window1171..3171 was stopped
early. Only its original start boundary exists (guest clock5850ms); actual
window duration remains null. `--gdi-display-audit` was omitted, so there is
also no qualifying presentation denominator. The task-local controller ended
driver input immediately after quit ACK at1312. Driver EOF sent SIGTERM to
the supervisor, whose five-second grace expired while recorder finalization
was still unfinished; the guest received SIGKILL and launcher exited137.
WARP has no END or final report. It must not be replayed, repaired into a
measurement, or counted as full-state endpoint qualification. Future controller
closure must await native exit and both drained streams before ending driver
input, with its independent finite deadline retained. No closed endpoint was
contacted and no second game was started.

The maintained perf-suite loader accepts only the run's separate preparation
recipe. Supplemental
`scratch/perf-suite/sol/canonical-legal-gameplay-20261205T184953.json`
records `EXCLUDED_INCOMPLETE`, CPU null, absent end/presentation denominators
and no V8/SpiderMonkey qualification. The original0025 recipe still hashes
to `e30045ae0c3c07ca57199b79910956e0686ece4f2540646b139cda5e3bf5f033`.
Eight startup tests pass. No code commit/build, benchmark box or worker was
needed. All recorded native/driver PIDs are absent, both streams drained,
supervision reports no tracked leaks, and owned slot3 was available afterward.
Minimum sampled free disk was4,769,693,696 bytes. Original media, module,
save and recipe, foreign WIP, historical UNKNOWN and rejected0117/1146
scopes remain untouched. Box id/state/expiry/stop receipt are null.

## Original S1131 onward legal move, 2026-12-05 18:19 UTC

Run `scratch/runs/solitaire-onward-legal-gameplay-20261205T181823/`
used the recovered persistent controller and complete lexical bootstrap through
`tools/solitaire-runtime-startup.cjs`. All original 212 source and 16 input
pins matched before and after the single fresh game. Both a harmless no-game
nonce exchange and the actual driver's bidirectional exchange passed before
guest allocation. Identical original args/module restored S1131 without steps.
I personally inspected the restored board, repeated the known 3♦ foundation
move, and inspected the resulting score115 board at batch1150.

I then selected a new legal move: **3♣ from tableau column two onto 4♦ in
column seven**, descending with alternating colors. Ordinary down(151,230),
move/up(561,229), with 5/5/10 batches between edges, received sequential ACKs.
I personally inspected `after-new-legal-move.png` at batch1170: 3♣ now lies
on 4♦ and **4♥ is fully uncovered in column two**. Score remains **115**.
Run-local checks confirm changed source/target piles and unchanged foundation
and score pixels. This is further observed legal gameplay, not a new score gain.

CLI quit was acknowledged. Controller EOF then signalled the supervisor;
the actual guest terminated with SIGTERM and launcher/driver exited143, with
both streams at EOF. This is controlled closure, not guest-native ExitProcess.
All recorded PIDs are absent, the native receipt reports no tracked leaks,
and owned slot3 was available afterward. One-slot admission was bounded180s;
internal/runtime/cleanup guards were580/590/600s, overall780s. The actual game
scope lasted about45s. Eight startup tests, run-local ACK/pixel/pin/closure
checks and the locked build passed. Minimum sampled free disk was5,828,526,080 bytes,
above1,560,000,000. No compatibility defect was demonstrated or code changed.

The supplemental perf entry
`scratch/perf-suite/sol/onward-legal-gameplay-20261205T181823.json`
preserves all original0025 recipe fields; its separate onward result retains
CPU_NULL and no performance qualification. Original recipes, pins and all
historical rejected/UNKNOWN scopes remain untouched. No snapshot, WARP,
source/media copy, benchmark box or worker was created. Box id/state/expiry/
stop receipt are all null. Recovery, closure and validation are in the run.

## Original S1131 observed foundation move, 2026-12-05 17:57 UTC

`scratch/runs/solitaire-persistent-control-gameplay-20261205T175533/` fixes
the predecessor's launch mistake with a persistent controller that owns the
driver's writable input pipe. A separate harmless nonce handshake completed
without a game, exited zero and drained both streams. The actual game driver
then independently acknowledged its socket-backed stdin before guest allocation.
No commands were written through `/proc` or detached stdin.

One fresh native-supervised run used the unchanged published startup helper,
all **212 selected source pins and 16 original input pins** (matched before
and after), and the original tested module. It restored the original S1131
snapshot without stepping. The restore ACK names batch1131; the parked PNG
reports batch1130, the runner's before-next-batch convention. I personally
inspected `restored-board.png`: score105, exposed 3♦ in tableau column four,
and 2♦ on the diamond foundation. The chosen legal move dragged 3♦ onto 2♦
using ordinary down(315,300), move/up(397,102), with 5/5/10 batches between
edges. Every command received its ACK before the next dependent command.
I personally inspected `after-legal-move.png` at batch1150: 3♦ is on the
foundation, 4♣ is exposed in column four, and score is **115**.

The run acknowledged CLI quit. Closing the controller input then triggered
the driver's EOF handler to SIGTERM the supervisor; the guest and launcher
exited zero with both streams drained. This is not a guest-native ExitProcess
claim. All recorded PIDs were independently absent, slot3 was available after
closure, and the native receipt reports no tracked leaks. Deadlines were
580 seconds internal, 590 runtime and 600 cleanup; sampled minimum free disk
was 5,900,181,504 bytes against the current 1,560,000,000-byte floor.
Eight focused startup tests, the run-local transport/ACK/pixel/closure
checks, and `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The original0025 perf recipe records this actual endpoint;
CPU remains null and no performance qualification is added.

Historical timeout remains **UNPROVEN**. Rejected1146 finalization and
older0117 cleanup remain untouched in every part, as do original, qualified,
OPEN and UNKNOWN evidence and peer WIP. No new snapshot, WARP, media copy,
source-tree copy, benchmark box or worker was created.

## Original S1131 attempt, 2026-12-05 17:51 UTC

`scratch/runs/solitaire-original-legal-gameplay-20261205T175023/` freshly
matched all 212 selected source pins and 16 original input pins, before and
after its single native run. The published selected-source transfer installed
212 records; original CARDS initialized successfully (`cdtInit=1`, 71×96).
The eight focused startup tests passed. This does **not** prove restored play.

The outer launch omitted persistent stdin, leaving the driver fd0 at
`/dev/null`. The tool refused the attempted stdin write; a subsequent local
fd0 write went to `/dev/null`, never to the runner. No control request or ACK,
snapshot restore, step, capture, personally viewed board, input gesture or
score consequence occurred. Actual endpoint: frozen startup, batch **0**.
The worker sent SIGTERM to its supervisor and closed the scope without retry.
Guest and launcher exited 0 with both launcher streams at EOF; tracked PIDs
and driver were absent, and weighted slot3 was released. Native supervision
used the current 1,560,000,000-byte floor, sampled minimum 5,814,874,112 bytes,
and finite 590/600-second runtime/cleanup deadlines; no disk guard triggered.

The original T-797f7d86-2926-4c12-9343-2d1e89762b43 perf recipe retains its
preparation status and now records this unsuccessful attempt. CPU is null.
Historical timeout cause remains UNPROVEN; rejected1146 finalization,
older0117 cleanup, original/qualified/OPEN/UNKNOWN evidence and peer WIP were
preserved in every part. No new snapshot, WARP, media copy, box or worker.
This is a launcher control-channel blocker, not a demonstrated emulator defect.

2026-09-10 mobile assertion diagnosis; no runtime fix implemented.

`sol`, `test/binaries/entertainment-pack/sol.exe`, preferred/runtime base
`0x01000000`. This is a debug build with native Assertion Failure dialogs.
Existing `test/test-solitaire-drag.js` even dismisses initial assertions;
that is not evidence that the underlying assertion cause was fixed.

## Real iPhone capture: util.c line125

Authenticated local debug hub8088, stable worktree
`/private/tmp/wa-idle-integrate-20260910`, commit8cd29260. Real iPhone Safari
iOS17.6.1. Live session d6b7bbf3 returned the native assertion stack while
the user left the dialog open. Do not confuse stale sessions or automated
Chrome sessions with the phone. Temporary server/probe scripts:
`/private/tmp/sol-phone-server.js`, `/private/tmp/sol-assert-probe.js`.
The server uses the existing dev-server/agent-remote/ctl protocol; the
credential is passed in the explicitly shared bootstrap URL fragment, not
embedded in publicly served HTML. No COOP/COEP added, no production deployment.

Main window400x757, client392x711. Assertion dialog305x214 at22,66. A later
viewport read was375x628 CSS pixels (Safari toolbar/viewport state can change).
Native stack:

- `0x01003165`: assertion return, args source pointer0x010012f0 (`util.c`),125.
- `0x01004fa1`: erase helper return, rectangle args **81,0,0,0**.
- `0x01005ad2`, `0x01006959`, `0x01007ac3`, `0x01007dea`,
  `0x01004f23`, `0x01008307`, `0x01009408`, `0x01003d45`,
  `0x0100283c`, `0x010020ef`.
- Outer wndproc frame: hwnd65537, **WM_COMMAND0x111, command1000** (new game).

`0x010030f0` is the background rectangle painter. It checks HDC at line120,
then **left <= right** at `0x0100314c..0x01003160` (line125), then
top <= bottom (line126), before PatBlt. The screenshot was this guest
assertion, not a browser/WASM trap.

`0x01004f50` erases the uncovered part beside/below a card. At the captured
call its pile pointer was0x01284ae4; pile bounds at+8,+12,+16,+20 were all0.
The card point pointer0x01284d70 held10,5; card dimensions at0x0100f180/184
were71x96. Consequently left = cardX10 + cardWidth71 =81, but the pile's
right bound was0. This is an uninitialized/reset layout rectangle, not merely
an otherwise valid rectangle slightly outside the phone viewport.

Game object0x012855f4 had13 pile pointers at+0x6c; current spacing global
0x0100f164 was11. Do not make a production fix that suppresses this assertion
or clamps its invalid PatBlt: the pile geometry itself must be valid.

## Native sizing and the relayout gate

Startup `0x01001a8d` computes:

```
spacing = floor(cardWidth / 8) + 3 = 11
clientWidth = 7 * cardWidth + 8 * spacing = 585
clientHeight = 4 * cardHeight = 384
AdjustWindowRect(..., WS_OVERLAPPEDWINDOW, hasMenu=1)
CreateWindowExA(..., computed width/height)
```

Observed usual outer size593x431. The phone shell subsequently sends
SC_MAXIMIZE and gives it a400px-wide guest desktop, producing392px client.
Cards do not shrink; portrait columns are visibly lost (see mobile-game audit).

Solitaire's WM_SIZE arm starts0x01001e7e. It computes requested spacing
`trunc((signedClientWidth - 7*71)/8)` and minimum spacing11. If requested
spacing is below minimum AND stored spacing already equals11, it **skips**
the layout call. Otherwise it clamps spacing to minimum as needed, stores it,
and calls pile-layout routine0x01006d50 at0x01001f04.

Thus a392px client produces requested spacing-13, stored/minimum11, and
does not rebuild pile bounds. This is a concrete mechanism capable of leaving
the captured zero bounds intact. **The precise startup/reset ordering that
left those bounds zero is not yet proven.** Early auto-maximize versus initial
WM_SIZE is a hypothesis, not a measured race. No claim that saved window
preferences caused it has been established.

Constructor0x01006aa0 allocates the game and piles, initially passing zero
rectangles to0x01004e10. Besides WM_SIZE,0x010097ff calls layout after an
Options-triggered recreation. Inspect this ordering for a full repro.

The application's message dispatcher has no dedicated WM_GETMINMAXINFO0x24
case; it falls through to its default handling. Its initial requested width
is a useful fallback here, not a declared tracking constraint.

Fresh-profile Chrome probes (canonical and forced compat) at390/640px CSS
widths did not reproduce with stock clicks, command1000, a card drag, repeated
stock clicks and rotation. An8x CPU-throttled375px probe likewise did not
reproduce through its initial actions. These negative probes do not negate
the real phone stack above. Full Safari startup ordering remains to capture.

## Generic window-manager gap

The inspected resize/maximize paths do not negotiate WM_GETMINMAXINFO / use
MINMAXINFO tracking constraints. That deserves a generic implementation,
not a per-app maximum-size list. Tracking minima/maxima and maximized bounds
are distinct members/semantics. WM_WINDOWPOSCHANGING can also alter a proposed
window size.

Microsoft contract references:
[WM_GETMINMAXINFO](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-getminmaxinfo),
[MINMAXINFO](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-minmaxinfo),
[Window Features](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features).

For this Solitaire build, honoring the generic contract alone will not create
an app-specific minimum it never reports. Use a safe logical desktop/window
presentation policy (preserve meaningful requested size, scale presentation),
with measured per-app minimum-client fallback only when necessary. Keep the
layout-initialization assertion investigation distinct from visual clipping.

## Startup-size floor implementation (2026-09-10)

The single-app shell now captures the eligible unowned, non-popup main
window's size immediately before host auto-maximize. The page scales its
logical desktop uniformly to at least that size before sending SC_MAXIMIZE.
Rotation always recomputes from the physical viewport and the saved natural
size, not the previously expanded desktop. Dialogs, children, popup splashes
and fixed-size windows are not auto-maximized; exclusive fullscreen retains
its own presentation. Desktop/multi-app sizing is unchanged.

Verified locally on the SAB-unavailable browser path at375x844 CSS pixels:
Solitaire requests593x431; maximized client585x1289 on593x1335 backing.
Landscape844x390 gives933x431 backing and925x385 client; returning to
portrait restores593x1335 with the original593x431 floor unchanged.
All seven columns are visible. New-game commands and rotation produced no
assertion or page error in this check. This is not real iPhone verification
and does not prove the earlier zero-pile-bounds assertion fully resolved.

Coverage is in test/test-single-app-keep-aspect.js, alongside existing
single-app mode and touch controls tests. Generic WM_GETMINMAXINFO negotiation
remains a separate native window-manager gap; this change does not invent
tracking constraints or hardcode a Solitaire minimum. Games whose initial
request is itself too small still need investigation/configuration.

## CARDS initializer interrupted by resource retirement (2026-10-14)

The release candidate at `0e7ebe1e1` rendered Solitaire in a tiny window and
FreeCell, Cruel and Golf without cards. CARDS!cdtInit stopped immediately after
LoadBitmapA: EAX was a bitmap handle (`0x410001`), its output dimensions were
0x0, and the interpreter reported halt=3/yield=5. Releasing the resource
reader's DLL pin requests a retirement pass. `callDllExport` ran only one
interpreter slice, so it abandoned the initializer's stack at that pause.

The export runner now isolates the caller's yield state, services DLL unload
requests, and resumes ordinary scheduling pauses with a bounded retry count.
The real initializer completes with return value 1 and dimensions 71x96.
No card image, guest binary or app-specific geometry was changed.

`test/test-solitaire-deal.js` passes all 12 checks (including initializer
dimensions and redeal pixels); `test/test-freecell-move.js` passes all seven.
DllMain completion and all six DLL retirement-reader scenarios also pass.
Chrome desktop Worker captures of all four games were visually reviewed in
`scratch/runs/20261014-cards-after`; the cooperative FreeCell baseline is in
`scratch/runs/20261014-cards-before`. These built-in apps have no candidate
manifest IDs. Safari and full-game completion were not tested.

## Fresh visible progress and normal restore (2026-12-05)

[Visible progress evidence](solitaire-visible-progress-20261205T0025.md)
records a fresh bounded opening: J♠→Q♥ and 2♠→3♦, separate manual flips
exposing 3♦/9♥, score 0→10, and a batch-181 snapshot whose normal restore
and five-batch continuation reproduce the saved PNG bytes exactly. Empty
foundations and CLI quit are explicit limits; the closed December 1 scopes
were untouched. No production change or performance measurement.

[S181 continuation to S232](solitaire-foundation-20261205T0058.md) adds
6♦→7♣ and a manual flip exposing 6♠, score 10→15. New S232 normal restore
and matching five-batch continuation have byte-identical PNGs. Foundations
remain empty; original guest controls only, no production change.

[S232 continuation to S283](solitaire-progress-20261205T0115.md) draws from
stock and legally places 10♦ onto J♠, score 15→20. New S283 normal restore
and five-batch continuation reproduce the original PNG bytes exactly.

[S283 continuation to S384](solitaire-progress-20261205T0123.md) places
3♣ from waste onto 4♥ after two stock draws, score 20→25. One preceding
invalid red-on-red attempt changed nothing. New S384 normal restore and
five-batch continuation match the original PNG bytes exactly.

[S384 continuation to S495](solitaire-progress-20261205T013014.md) places
5♥ from waste onto 6♠, score 25→30. One invalid black-on-black attempt was
unchanged. New S495 normal restore and five-batch continuation match their
original PNGs exactly. Game menu has no save entry; menu-dismiss repaint
differences between checkpoint and continuation are explicitly retained.

## Original-board attempt, 2026-12-05T1710

Run `scratch/runs/solitaire-original-board-input-20261205T1710/` read
the 1610 preparation as data, recovered small helpers into a fresh scope,
verified 212 current dependency candidates and the original module/media/save
pins, and launched one native-supervised frozen runner. The prepared argv
used a 580-second internal limit, external expiry at 590 seconds and cleanup
at 600 seconds, with one global weighted slot and the actual 6 GB disk floor.

The runner exited 1 after about five seconds with `Process desktop: ETIMEDOUT`
at `lib/process-desktop.js:123`, before restore or any board capture. The
subsequent attempt to write the first snapshot-load command was refused by
the local execution transport because stdin was closed; no command ACK or
restore occurred. This launcher invocation omitted a PTY, so its live stdin
was unavailable independently of the desktop startup failure. No runtime was
restarted and no stale endpoint was contacted. There is no newly viewed board,
legal gesture, visible board consequence, or demonstrated maintained input/drag
bug. Startup cause remains unknown; peer startup WIP was untouched.

The native receipt reports exit 1 and no tracked leaks. Launcher stdout and
stderr reached EOF; launcher, supervisor and tracked guest PID identities were
absent afterward. All three global slot locks were available after exit.
The launcher did not record which one it acquired, so the exact slot number
is unknown. No CPU gameplay measurement or performance claim is made.

Original `scratch/perf-suite/sol/visible-progress-20261205T0025/sol/recipe.json`
is linked to **T-797f7d86-2926-4c12-9343-2d1e89762b43** by this note and
`closure.json`; it remains historical evidence, not fresh qualification.
Original modules/saves, every qualified/OPEN/UNKNOWN scope, rejected1146
finalization and older0117 cleanup were untouched in every part. No new
snapshot, WARP, media copy, box, build or production code change.

## Lightweight desktop Worker source transfer, 2026-12-05T1726

`tools/solitaire-runtime-startup.cjs` transfers caller-admitted, SHA-256-verified
source bytes into native Workers, following the published BG2 startup approach.
Install it **after** original input/source admission and **before** importing
modules that capture `Worker`. Its `install(records)` API takes absolute `file`,
`base64` and `sha256` rows, preserves the original `workerData` and shared backing,
and removes inherited `execArgv`/`NODE_OPTIONS` from those Workers. `restore()`
belongs after Worker closure. Recovery and qualification remain the caller's
responsibility; this helper does not admit a game or load WASM, media or saves.

Worker imports execute only prepared bytes. Missing entries/dependencies,
duplicate/corrupt identities and unreviewed Worker options fail explicitly.
Package resolution may inspect Node metadata, but cannot execute an unprepared
package. JSON BOM handling, CommonJS cycles and cache identity are retained.
Parent imports keep ordinary Node resolution while mapped extensions compile
verified bytes. There is no live-source fallback inside Workers.

Install in a fresh process: an already cached admitted module now fails with
`SOLITAIRE_ALREADY_LOADED` before any global hook changes, since cached modules
bypass extension hooks and may retain the original Worker constructor. After
the caller has prepared and verified `records`, the empty-desktop integration is:

```js
const {install} = require('./tools/solitaire-runtime-startup.cjs');
const held = install(records);
let desktop;
try {
  const {ProcessDesktop} = require('./lib/process-desktop.js');
  desktop = new ProcessDesktop({endpoint: null, observeDirectory: null});
  desktop.snapshot();
} finally {
  try { await desktop?.close(); } finally { held.restore(); }
}
```

Use this inside an async function. The caller must close every owned Worker
before restoring hooks. This is a startup helper, not a standalone launcher;
it deliberately supplies no default admission, argv or game route.

Evidence: `scratch/runs/solitaire-worker-startup-fix-20261205T1726/`.
Small preparation helpers were recovered into this fresh scope; closed scripts
were read as data, never executed in their closed directories. All original
212 current-source prerequisite pins matched (zero drift). A fresh census took
1745.82 ms. The full inherited original prerequisite then took 2424.11 ms in
the parent and 1879.96/1791.90 ms in its desktop Workers. Empty desktop startup
and snapshot **succeeded**, taking 3739.75 ms total. Each synchronous wait has
its own 3000 ms deadline: that total is not an observed timeout. Consequently
repeated inherited preparation is a demonstrated cost, but the historical
1710 ETIMEDOUT cause remains **unproven**.

With the same 212 admitted source rows transferred in memory, a separate fresh
child completed empty desktop hello/snapshot in 149.37 ms, after one parent
prerequisite of 1749.96 ms. Only the parent reported prerequisite execution.
Both child streams closed, exit was zero, its PID was absent by `/proc` and
ESRCH, and the task-owned desktop directory was removed. These are startup
wall times on the shared box, **not gameplay CPU or benchmark results**.

`node --test test/test-solitaire-runtime-startup.cjs` exercises real Workers.
A deliberately controlled 3300 ms inherited preload reproduces the original
desktop constructor's ETIMEDOUT; the same module succeeds with transferred
sources and no Worker preload execution. This controlled reproduction does
not establish what caused the historical failure. Other tests cover actual
shared workerData, immutable records, positive JSON/cache behavior, real
Worker missing-import failure, identity/options rejection, mapped parent
compilation and restoration. Child deadlines and directory/PID checks bound
cleanup; tracked tests do not read retained runs.

No game, guest allocation, snapshot/WARP creation, media/source-tree copy,
emulator slot or box was used. Full guest-module startup and restored gameplay
remain untested. Original modules/saves, peer WIP, qualified/OPEN/UNKNOWN scopes,
rejected1146 finalization and older0117 cleanup remain untouched in **every
part**. Historical recipe
`scratch/perf-suite/sol/visible-progress-20261205T0025/sol/recipe.json`
remains linked to **T-797f7d86-2926-4c12-9343-2d1e89762b43**, solely as recovery
evidence. CPU is unmeasured (`null`).

Completion evidence: `scratch/runs/solitaire-startup-completion-20261205T1746/`.
The released 1726 result and recovery manifest were read as data. Additional
tests cover nested native Workers, prepared package resolution with deliberately
different live bytes, rejection of unprepared packages, and late/corrupt install
without global-hook mutation. The actual desktop controlled-preload test and
the BG2 startup regressions were rerun alongside these checks. This completion
does not qualify guest startup, restored gameplay or the historical timeout
cause, and preserves every earlier rejected/OPEN/UNKNOWN scope.

## S1171 normal restore with GDI auditing, 2026-12-05T190439

Evidence: `scratch/runs/solitaire-complete-gdi-replay-20261205T190439/`,
task T-797f7d86. The preserved S1171 recovery save from
`solitaire-canonical-legal-gameplay-20261205T184953` now restored through the
normal host session, with its exact execution fingerprint, original module
and media, one instance and 19 host parts. This is separate from the earlier
offline codec check. Personally inspected the restored score115 board, drew
the stock, then dragged waste3heart onto the exposed tableau4club. At1211 the
visible settled board has score120, 3heart on4club and waste4spade.

Two diagnostic fixes permit this old save to start with display auditing:
the exact `--gdi-display-audit` flag is excluded from execution fingerprints;
its empty observer is non-enumerable until the first completed publication,
so installing it does not change a legacy renderer part digest. Once active,
the normal renderer snapshot retains the full audit baseline and chain.
`test/test-snapshot-gdi-audit-admission.cjs` checks exact flag matching,
legacy renderer restore equality and active ledger restoration. Existing
compositor, snapshot-input, startup, recorder progress and scanner cleanup
checks passed, as did the locked full build.

The fresh task-local recorder protocol publishes completion only after
`mark(to)` returns from END write, flush and writer close. Its controller
waits for launcher closure and drained output before closing its input after
quit. The lazy scanner closure, exact context and harmless CLI allocation
fence passed preflight. The first launcher nevertheless rejected my equal
native/cleanup deadlines before starting a guest; that scope closed. Corrected
strictly ordered deadlines and rejection of unsolicited launcher-close events
were preflighted before the second scope.

The second scope restored and played, but its outer controller terminated
with status143 after the last ACK at1411, during the next200-step request.
Controller, driver, native supervisor and guest were absent immediately
afterward. The sender and cause remain UNKNOWN. No native receipt or separate
inner-stream EOF callbacks survived. The maintained static WARP walker reports
`truncated producer payload`; there is only one original boundary row and no
END/writer-completion/report artifact. Consequently there is no complete
guest-clock duration, GDI presentation denominator, strict V8/SpiderMonkey
endpoint qualification or canonical loadRecipe artifact. CPU remains null.

Both allowed scopes are closed; no stale endpoint was contacted afterward.
All recorded PIDs and the board watcher are absent. The uniquely attributed
startup desktop root had no kernel socket and only its stale socket and empty
directory were removed. Owned locks are released; free disk remained above
the owner floor. No workers or boxes were created (box ID/state/expiry/stop
receipt all null). Original source fingerprints are retained; only the
explicitly admitted fresh runner and these two diagnostic modules differ.
Original media/module/save/recipe fingerprints match. Historical UNKNOWN and
every part of rejected0117/1146 remain untouched. This is observed legal
gameplay plus a concrete incomplete-capture blocker, not a canonical replay.

## Complete persistent gameplay replay, 2026-12-05T191754

Evidence: `scratch/runs/solitaire-persistent-complete-recording-20261205T191754/`,
task T-797f7d86. One fresh session restored the original S1171 normally,
including all 19 host parts, using the original module, media and execution
arguments. Personally inspected the score115 board, drew the stock and
dragged waste3heart onto tableau4club. At1211 the settled board shows score120
and waste4spade. The later post-END PNG shows time15 and score118; it is
outside the presentation denominator. This is representative gameplay, not
a completed Solitaire deal.

A detached controller retained the driver's writable input pipe across tool
calls. Actual nonce/CLI-ready handshakes preceded restore. A harmless actual
CLI fixture first proved balanced mouse/key input, PNG, snapshot, authenticated
scanner startup, END, closed writer descriptor, quit and both output EOFs.
The maintained Solitaire loader already handles both Worker import spellings;
the fresh 213-source closure explicitly pins `scan-worker.js`. No shared
recorder or other maintained source was changed. The 212-source original
preparation remains recoverable; only the previously admitted runner END fix
and two GDI diagnostic modules differ. All fresh source pins and original
module/media/save/recipe pins matched afterward.

Small sequential ACKs (at most25 batches after the gesture) reached3171.
The original boundary clocks prove **10000 guest milliseconds**, with2000
replayed `run` calls and2001 contiguous batch marks. The original renderer's
hash-chained ledger proves **two changed GDI display publications**, zero
mixed/DirectX publications and no inferred logical-frame count. Ordinary
input schedule, renderer dequeue and DispatchMessage observations are retained;
raw-MSG enqueue IDs and dispatch correlation are not inferred for gestures.
END, the writer-completion receipt and the closed writer preceded orderly
quit. Native and driver exited0, with both streams drained to EOF.

Direct V8 and SpiderMonkey verification both pass strict FULL replay with
no settings, loose mismatches or cache flush. Each engine independently
matches all536870912 memory bytes and all4411 mutable globals of the single
instance at **both1171 and3171**. The final sparse-memory artifact also
matches every original page hash and the full-memory hash. Verification
used two global slots and `now()=>0`; no replay timing or CPU measurement
was collected. Ten focused startup/GDI/CLI-END tests passed.

Canonical recipe:
`scratch/perf-suite/sol/persistent-complete-recording-20261205T191754/sol/recipe.json`.
Both maintained `loadRecipe` and `projectCapture` pass, including the original
GDI ledger denominator. Local artifact hard links retain the existing payloads;
Git plus relevant patches and pinned npm recovery cover sources. An initial
projection rejected root-level receipt names; placing pinned receipts under
`logs/` satisfied its required suffix convention without changing capture data.

All recorded native/controller/driver/verification PIDs and native Worker
threads are absent. Both owned desktop socket inodes/paths, the board watcher,
end gate and watchdog owners are gone; inherited lock holders are absent.
The native disk guard observed a minimum4230463488 free bytes on `/home`.
No second game session, workers or boxes were created; box ID/state/expiry/
stop receipt are null. CPU remains null and no final performance rate is
claimed. Earlier UNKNOWN outcomes and rejected0117/1146 remain untouched.

## Fresh board: three visible legal changes, 2026-12-06 09:23 UTC

Run `scratch/runs/solitaire-compact-fresh-legal-board-progress-20261206T090703/`
reused the retained a69b module/c161 facts and compact prepared-source runner.
All 217 runtime and 32 input pins matched before admission. One actual slot2
followed the bounded queue and local Heroes III priority. The sole harmless
fixture passed balanced mouse/key dequeue and dispatch. No historical save,
WARP, module/media copy, worker or box was created.

Personally inspected two captures of fresh deal19264, batches40 and70.
Ordinary guest down/move/up placed6♦ from column6 onto7♣ in column1.
A separate down/up turned the uncovered card into6♠; another drag placed
J♠ from column7 ontoQ♥ in column3, uncovering a facedown card. These
three visible board changes establish progress independently of score0→5.
A fourth choice clicked stock but produced no visible waste change; it is
not counted as progress. Total original advances70, choices4, each request
at most five steps, all gameplay responses before55 seconds.

Closure is incomplete: request20 (quit) has no ACK. The original guest's
native receipt records exit0, no leaks and minimum free3,201,716,224 bytes,
but the driver exited143 without its final journal/closure and its original
gzip contains only a header. The cause of driver termination is UNKNOWN.
Retained request/response files and the two reviewed PNGs prove gameplay;
no complete original diagnostic log, drained-stream claim or quit ACK is
inferred. No retry or second original. No compatibility fix was justified.
