# MDK2 host-finish caller recovery, 2026-12-23

The corrected retirement caller passes13 controls, and the bounded title
transaction passes8 controls. The amended original earns tutorial/grenade/lowest
platform and Pause Quit attract reload, but **neither scope finishes successfully**.
The second scope fails on a stale Pause/title precondition before final Quit.
See the [finding](../../../../re-notes/mdk2-host-finish-current-20261223.md).
Evidence is `scratch/runs/P1-mdk2-host-finish-current-20261223/`.

The earlier [tutorial/reload run](../current-tutorial-reload-20261223/README.md)
is permanently closed. Its missing first-run host ACKs and second-run failed
queue finish remain unknown/failed. Never resume any closed endpoint.

## Corrected retirement caller

The correction is in the caller, not the emulator. `retirement-caller.cjs`
checks host lifecycle state before allowing optional inspection of a live guest.
A stopped, retired, released or absent guest is observed through page-owned
flags only. Accepting final Yes latches host-only observation immediately,
including the original promotional interval before ExitProcess. Do not query
menu, actors, Lua or any Worker after that point. Host retirement observation
must not read exports, the guest memory buffer or performance counters.

Completion requires stopped/nonrunning, ExitProcess0, guest and render retired,
released memory, no main Worker, zero attached Workers, no retirement error or
memory pin, and no forced retirement. Physical PID absence is additional
closure evidence; it does not substitute for those host receipts.

`prove-caller.cjs` exercises the **actual browser workerRead wrapper** with
injected host/guest transports. Retired-host/absent-worker and final-Yes cases
must perform zero guest reads; live game and live reload must still read their
live guest. Nine incomplete/failed retirement controls must refuse completion.
Run it beside the new run's adapted `browser.cjs` and this module. Helpers are
JavaScript and are not standalone tracked regression tests or emulator tests.

## Input and source admission

Use the [permanent original pins](../published-tutorial-20261223/README.md#retained-original-recovery-pins):
27 payloads, registered `mdk2Main.exe`, original88-byte `save/config.lua` and
3,760-byte candidate manifest. Authenticate before and after the route. No
asset edits, Lua injection, guest function calls, driver or clock overrides.
Ordinary guest controls and read-only original Lua/state inspection are Windows
98 emulator compatibility engineering, never real-user capture/security research.

The referenced canonical module is2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`,
at `scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`.
Reuse only after checking all188 actual historical compiler reads,165 WAT
facts and the compiler inventory against current published main. Each scope's
`compiler-equivalence.json` records that check. Exclude dirty build, held14 and
foreign WIP. Serve published Git bytes and pinned media, and verify actual
browser compiled SHA plus served responses afterward.

Adapt the previous bounded browser/native/client helpers as knowledge into a
**new namespace**, with no old endpoint. Apply this guard to every worker read
and the maintained quit check. Use the byte-identical published
[complete file-backed native capture helper](../../disciples2_demo/current-reviewed-quest-20261223/capture-file.cjs),
whose ACK carries dimensions, hash and filename instead of inline PNG bytes.
Do not change command/evaluation/startup/output limits to accommodate captures.
The ignored run preserves the exact adapted browser, menu/stage/player readers,
source admission and native/client helpers with hashes; Git is the source archive.

## Ownership, bounded transaction and route

Require ROOT's named sole serial-heavy grant, revalidated guardian and actual
predecessor terminal/physical closure. Take the heavy lock and all three emulator
slots; run one model and no other heavy work. Keep RAM2.5GB, disk6GB and actual
combined evidence/TMP allocation guards. Use task-owned disk-backed `/tmp`,
never `/dev/shm`. Runtime remains2400 seconds plus20 cleanup; startup15 seconds,
launch120 seconds, title helper30 seconds, evaluation7500ms, ACK160000ms,
reply1MiB, controller log8MiB, maximum650 commands and evidence256MiB.
Default Workers,512MiB memory,640×480, Medium, original audio/render/clocks,
and the default67,108,864-byte software Device budget remain unchanged.

Freshly boot the registered original. Inspect actual original menus with
reviewed ordinary controls. `title-transaction.cjs` begins only at an original
reviewed exit confirmation: balanced Escape cancels, current title readiness is
polled, the native frame is captured, readiness is read again, and the requested
key is sent immediately inside the same30-second transaction. There is no
intervening model/tool hop, timer reset or guest function call. Retain all rows
in `finally`. Its actual New Game-ready image in this attempt was reviewed after
automatic Enter; selected Medium was reviewed before confirmation. Do not claim
prior visual review of that exact New Game frame. `prove-title.cjs` verifies the
actual import/command wiring and8 transport controls beside adapted browser.

Skip only reviewed original comic/cinematic screens with Escape. Require
completed `l1`, game scheme and nil playdemo before claiming gameplay. Use
original arrows/mouse/Mouse1 to remove both targets; distinguish knockback
from completed removal using generation-checked actors and stage5. Collect the
spawned grenade, require pickup removal/inventory/stage6, then ordinary Equals.
Require the explosion consequence through original `OnShotExploded(OBJ_GRENADE)`/
timer3 and subsequent tutorial state. Read-only original scripts are compatibility
evidence; distinguish directly sampled state from transitions between samples.
Do not claim a visible projectile/blast without reviewing it. Reach the next
platform instruction and use original Mouse2/movement; record actual resulting
position/platform state. Retain two advancing running/nonzero waveform samples.

Original Pause/Quit/Yes must naturally reload attract. Observe new `l1` and
playdemo1 **while loading**, then consumed-to-nil after load0, as original
`mdk2.lua` line448 clears the flag immediately after `mdkPlayDemo`. Retain
rendered autonomous progression. Do not demand playdemo1 and load0 together
or invent a literal Demo overlay. Preserve navigation mistakes.

Return to actual title controls and inspect the actual menu before arming any
clean-title helper. A stale Pause menu can persist with title/load0/showmenu1;
waiting for showmenu0 cannot dismiss it. The bounded transaction above starts
at exit confirmation and does not normalize that Pause state. Keep any later
readiness-to-key handoff in one bounded transaction too. Use original title
Escape, visibly selected original Yes, then the new caller's balanced `finalyes`.
It latches host-only state before Enter. Permit the original promotional interval;
poll only host state/waits within the existing overall deadline. No attract
or clock adjustment.

After the complete host predicate passes, request **separate client.finish()**.
The maintained queue closes admission and sends the driver's normal quit;
that quit independently rechecks the host predicate. Do not send early quit or
treat finish-request ACK text as success. Require joined queue report, actual
native/client/controller/Chrome exit statuses, both pipe EOF/gzip/fsync,
disposed/fsynced signal receiver, all tracked PID/PGID absence and owned TMP
removal. Failure or UNKNOWN closes that scope permanently.

## Actual attempts and precise blocker

First `original/` failed before New Game: readiness017 at13:53:22.295 was
followed by a13.2-second model/tool delay before helper018. Original10-second
idle attract had already started; all170 polls survive and no Enter was sent.
ROOT explicitly amended the task13:56:40 to permit the new transaction and one
fresh namespace after physical closure. Its8 controls include that gap, loading,
capture staleness, selection changes, retirement and key release.

Amended `original-transaction/` completes the two removals, pickup, Equals,
original explosion consequence and lowest platform (state9/playeron1).
Original Pause/Quit/Yes reloads a new `l1`, playdemo1 while load1, then nil/load0
with visible autonomous advancement. This is earned reload, not initial attract.

Clean title116 at14:12:15.044 was missed across another operator/compaction gap;
118 at14:14:18.957 already sees another attract. Escape119 returns toward title,
and helper120 is armed without observing/dismissing its stale Pause menu. Its
first poll is loading/pending title/current Pause/showmenu1; subsequent polls
reach title/load0, but Pause/showmenu1 persists. All143 rows survive; no final
Escape was sent. The unchanged30-second helper expires14:14:56.228. Its failure
closes queue/runtime. There is no final Yes/Enter/ExitProcess0, complete host
retirement ACK or successful queue finish from either scope.

Both failed scopes preserve actual native/client1, controllerSIGTERM, Chrome0,
EOF/gzip/fsync, receiver disposal and independent PID/PGID/TMP/lease closure.
Never contact their endpoints. A future caller needs a reviewed ordinary-control
transition out of this demonstrated stale Pause state before using clean-title
readiness. No timer change, speculative delay, additional run or emulator defect
claim is supported here. Old failed results remain unchanged.

Retain exact Git/binary diffs, own new-file patches, selected named screenshots,
input/source/module pins, joins and closure receipts. Publish explicit own paths
and write result.json last. No box was created: box id/state/expiry/stopReceipt
are null. Busy speed/full perf/full P1 release and host finish remain open.
