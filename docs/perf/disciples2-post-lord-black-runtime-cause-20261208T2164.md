# Disciples II: pending Lord continuation starved by Miles timer (2164)

The 2148 black state has a concrete native dependency:
**D2-LORD-CONTINUATION-WINDOW-TIMER-STARVED-BY-MILES-SLOT0-2164**.
Lord acceptance was processed. The game deliberately suppresses Lord drawing and
input while waiting for window timer **(HWND 0x10001, ID 2, 100 ms)**. That timer
remains overdue while the published emulator repeatedly produces the earlier
Miles callback timer. Initial map behavior remains unproved. No emulator code,
guest state, return value, or clock was patched.

The affected function and its callers already contain foreign WIP, including an
edit to the exact timer scan. This task preserves it and closes with the native
predicate/producer blocker; a corrected timer-selection implementation and an
ordinary initial-map run are still required. This is a causal runtime diagnosis,
not an accepted performance window or a completed fix.

## Actual source and restored state

Evidence: `scratch/runs/disciples2-post-lord-black-runtime-cause-20261208T2164/`.
The source published by strict-SSH `ls-remote` was
`eb3d51490de23363c4c011b5c27cfff52c3d3d96`. Reused 2148 artifacts:

- Canonical module SHA-256
  `065bad1a3c00863aa1ee71a61572cab5eeca871f16863343092e2720b5f358f6`;
  its previously proven snapshot twin is `1952fc87831dab3efb7976194c98c3e9f3cd95de1c2b632c5ed829907ece81bb`.
- Original `discipl2.exe` SHA-256
  `adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
  All 128 media files and two metadata pins still matched; see `admission.json`.
- Newest diagnostic save: 2148 `diagnostic-restore2/end.wasnap`, batch 4054,
  SHA-256 `dcb1d997974751c19685636d451faaf08cb97b1b5b4ddbf0e488b4ad302cfac8`.
  No new route or seed was minted.

The runtime uses the same maintained observation overlay as 2148, through
`9c6fcf3db`, explicitly distinct from published emulator semantics. Immutable Git
blob reads, the runtime manifest, recipe and source-read audit bind the actual
execution; foreign source and the two foreign CLI hooks were excluded. The
execution fingerprint retains default service5000, batch100000, live-present,
repaint1, entropy42, 512 MiB and cooperative guest threads. Registry weight is ONE.

Two fresh restores (`baseline3`, `trace1`) passed all checks **after every host
serializer and before STEP**: all 512 MiB including absent/zero pages, every
actual META instance (main plus three cooperative instances), all 4 × 4442 mutable
globals by actual ordinal, and all 19 complete canonical HOST JSON values and
every blob. Fresh start and +40 endpoint chunks match byte for byte, including
all globals/host parts; only META `savedAt` differs. PNGs match exactly.
`restore-plus40-comparison.json` and both `load-proof.json` files retain the proof.
4054..4094 advances 75,942 guest ms; this is diagnostic execution, not gameplay
or FPS. The only extra execution is a two-batch read-only trace, 4094..4096.

## Native predicate and required producer

All addresses below come from the restored original guest and original EXE
disassembly, solely to implement Windows 98 emulator compatibility.

1. `CMenuPhase` at `0x0ae16b78` still owns `CMenuLord` at `0x0ad8a8f8`
   (RTTI verified); phase enum is 16. Lord data is `0x0ae1d2e0`.
2. Byte `[LordData+0x6c]` is **1**. The acceptance path writes it at
   `0x4cd712`, then requests a 700 ms fade continuation at `0x4cd733..4cd73a`.
   Lord draw method `0x4cd4cb` returns without drawing when that byte is set;
   `0x4cd763/0x4cd780` similarly reject input. Thus the black frame follows a
   native accepted-transition state, rather than proving a DirectDraw defect.
3. Fade singleton `0x0ae16ba8` / data `0x093cd450` is mode3, duration700,
   with completed callback/active ID both zero. Its continuation `0x4cd79d`
   registers a 100 ms UI callback (`0x4cd82f` via `0x5453fb`).
4. The retained Lord token points to ID **2**. The actual controller map node
   `0x0af51758` has key2 and callback object `0x0af51338`: its `this` is the
   actual Lord object and its function is **`0x4cd890`**. This callback cancels
   its token and calls `0x4cd8a9(true)`. That schedules a subsequent callback
   `0x4cda3d` which performs the next phase work. Those later paths were not
   forced or executed for proof; their eventual success is unknown.
5. Registration `0x546039` calls the original SetTimer import with HWND, native
   ID, interval and null callback. The missing producer is consequently a
   **WM_TIMER for window0x10001/ID2**, dispatched through the normal window
   procedure and controller to `0x4cd890`.

Published `src/09a-handlers.wat:578` (`$timer_check_due`, blob
`aaa377160ee198f6a931fd58a10d0e793daf9e7c`) starts every scan at slot0 and breaks
on the first due timer. PeekMessage's timer path is in published
`src/09a5-handlers-window.wat:6704`. All three installed timers belong to main
native thread ID1:

| Slot | HWND / ID | Period | last_tick at 4054 | last_tick at 4094 |
| --- | --- | ---: | ---: | ---: |
| 0 | null / 0x1001, Miles callback0xc8f4b0 | 50 ms | 207674631 | 207750581 |
| 1 | 0x10001 / 1 | 200 ms | 98827500 | 98827500 |
| 2 | 0x10001 / 2, pending Lord continuation | 100 ms | 111032639 | 111032639 |

Published host-clock readings at those boundaries are 207674859 and 207750801.
Timer2 is overdue by 96,642,220 and 96,718,162 ms respectively. The main instance's
cached `tick_count` is separately recorded: the timer scan refreshes it from the
host, so a stale cached tick is not treated as the current producer clock.
Slot0 advances while both later timers remain untouched. In the two-batch trace,
all **11** unfiltered removing PeekMessage results and dispatches are Miles
WM_TIMER0x113 / ID0x1001 / callback0xc8f4b0; no window timer2 is generated.
This establishes fixed-slot timer starvation under the actual default clock.

Windows documents expired timers as messages generated by GetMessage or
PeekMessage, with null-callback window timers handled by the window procedure.
The APIs do not specify an exact ordering among timers; the causal failure here
is the observed persistent exclusion of an overdue peer, not an asserted exact
Windows scheduling order. See [Microsoft WM_TIMER](https://learn.microsoft.com/en-us/windows/desktop/winmsg/wm-timer).

The render/update owner continues executing the native controller traversal
`0x5475f8..0x547655`; DirectDraw Flip calls continue and return zero. Main is
actively executing the Miles timer, not parked on its stale wait fields. The
two live Miles threads use short 5/15 ms waits; the Bink-start thread is exited.
No active map-loading producer is established. Renderer/scheduled/cross-thread
queues and every native post queue are empty; all 256 physical/async keys are UP,
buttons0, active input event null. No further input was injected.

## Remaining work, lifecycle and recovery

The required fix location collides with existing foreign modifications to
`src/09a-handlers.wat`, `src/01-header.wat` and
`src/09a5-handlers-window.wat`. `causal-proof.json` records actual working-byte
hashes separately from published Git hashes. No foreign WIP was adopted, staged,
cleaned, or changed. No code change means no code build/test claim. A future
authorized owner must resolve that overlap, test fair timer delivery without
changing clock or guest behavior, run the locked full build, and prove the
ordinary initial map transition. Fixing starvation alone is not proof of the map.

The first diagnostic attempt refused an authored `--value-probe` fingerprint
before VM execution. A separate fresh attempt timed out before PE boot because
the task's observer lacked a main-thread guard in a desktop Worker. Both closed
runtime1/noQuit; the observer was corrected and subsequent fresh scopes passed.
Offline checker setup failures (HOST prefix, stripped names, direct-window
limit, one wrong native offset, cached versus published tick, and META savedAt)
were corrected without changing runtime/guest state. None is called an API fault.

Both successful scopes acknowledged ordinary CLI Quit, runtime/supervisor0,
stdout/stderr EOF and gzip finish/fsync. Failure scopes, all tracked processes,
slot releases and the finite board watcher are accounted for in lifecycle receipts.
The original rejected1380/index ownership and old board-read finalization remain
untouched in every part. There was no heavy capture, WARP, benchmark, transfer,
new box, Wine reference run or worker spawning. CPU/FPS/guestFPS remain null.
Box ID/state/expiry/create/stop receipt are all null. Heroes capture goes first.

Recovery uses the retained 2148 module/media/4054 seed and its Git identities;
own `preload.cjs`, `prepare.cjs`, `launch.cjs` and `run.cjs` reproduce a bounded
fresh restore plus40, then `trace1` adds only two diagnostic batches.
`causal-proof.cjs` reads the retained native memory and checks the concrete
predicate, callback object and timer state. Hash/fsync and removal receipts
precede cleanup of redundant own snapshots; the original seed is never removed.
