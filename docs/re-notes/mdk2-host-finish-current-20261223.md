# MDK2 retirement-aware caller and fresh original, 2026-12-23

**The caller correction passes its controls. The amended fresh original earns
tutorial/grenade/platform and post-game attract reload, but full Quit and
successful host finish remain blocked by title caller sequencing.** After a
second attract return, the unchanged clean-title helper waited behind a stale
Pause menu and timed out without sending its final Escape. Both failed scopes
are permanently closed. This is a demonstrated caller precondition failure,
not a demonstrated emulator defect.

Evidence: `scratch/runs/P1-mdk2-host-finish-current-20261223/`. See
`caller-proof.json`, `title-proof.json`, `transaction-retirement-proof.json`,
`runtime-audit.json`, `route-audit.json` and each scope's `closed-scope.json`.
The [recovery recipe](../perf/recipes/mdk2_demo/host-finish-current-20261223/README.md)
retains the corrected caller and transaction controls. Ordinary guest controls
and read-only original Lua/state inspection are Windows 98 emulator
compatibility engineering, never real-user capture or security research.
No production emulator change or new physical build is claimed.

## Retirement caller correction

The [previous original](mdk2-current-tutorial-reload-20261223.md) reached original
ExitProcess0 at12:04:00.896–.898 and natural guest/render Worker detach by
12:04:01.611. Caller114 attempted a guest menu read at12:04:25.668. Its absent
Worker assertion failed the queue, leaving final host memory release,
forced-retirement state and separate finish unobserved. That failure and the
first scope's missing direct host ACKs remain unknown/failed.

The new run-local browser uses `retirement-caller.cjs` for every worker read.
It first observes page-owned lifecycle flags and attached-Worker bookkeeping.
A stopped, retired, released or absent guest is observed through that host-only
path. Final Yes latches host-only observation immediately, including any
promotional interval before guest exit. The retirement state path reads no
guest exports, memory buffer, audio analyser or performance counters.

The maintained normal quit check uses the same complete predicate: stopped,
nonrunning, exitCode0, guest and render retired, memory released, main Worker
absent, no attached Workers, no retirement error/pin, and unforced retirement.
The client must separately finish its queue after that predicate succeeds;
finish-request text alone is never completion evidence.

Before either original, the proof exercised the **actual browser workerRead
wrapper** in a VM with injected host and guest transports. All13 cases pass:
retired/absent Worker produces zero guest reads; live game and live reload each
produce one; final-Yes/promotional state produces zero. Nine incomplete or
failed retirement controls refuse completion. ROOT independently reran the13
cases before its13:51 revalidation. These are actual caller controls, not
original runtime retirement receipts or an emulator regression suite.

## Authentication and unchanged runtime contract

Both originals admitted published main
`b3e3356e8631bced298357644d39a025d565d36c`. All27 original payloads plus the
registered EXE anchor, original88-byte config and3,760-byte manifest match the
[permanent pins](../perf/recipes/mdk2_demo/published-tutorial-20261223/README.md#retained-original-recovery-pins).
The29 payload/config/manifest rows were reauthenticated after both closures.
No asset edits, Lua/state injection or clock override occurred.

Published source matched all188 historical compiler reads,165 WAT facts and
the compiler inventory for the referenced2,950,067-byte module, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Actual browser compiled bytes matched it in both scopes. This is module/source
equivalence by reference, not a fresh compile/full build. Dirty build and held14
were excluded. All16 foreign tracked files and their binary diff are unchanged.
The combined offline audit verifies200+201 served responses, reconstructed WAB1
bundles,28+25 actual source reads and17+119 completed queue exchanges.

ROOT admitted sole serial-heavy only after DisciplesII's actual terminal and
physical closure, then explicitly amended the task after the first failure.
Guardian279405/1215 was revalidated through15:15:19.500Z; the author rechecked
its identity, roster, expiry, resources and locks before the amended original.
Both scopes held the heavy lease and all3 emulator slots. Limits stayed
2400+20, RAM2.5GB/disk6GB and256MiB output; default Workers,512MiB memory,
640×480, Medium/default quality, original render/audio/clocks and default64MiB
software Device policy stayed unchanged. Startup/evaluation/command limits
were unchanged. Route captures used the byte-identical published DisciplesII
file-backed helper; complete PNG bytes never entered ACKs.

## First scope: failed before New Game

`original/` ran13:51:35.525–13:54:15.853 UTC. Initial attract reached `l1`,
consumed playdemo after load, and rendered Kurt. The original Demo overlay in
`03-initial-attract.png` belongs only to that initial attract.

Response017 at13:53:22.295 shows clean title readiness, idle0.455. Helper018
was armed13.2 seconds later, after the original10-second idle transition had
started another attract. Its first poll sees `l1`/playdemo1/load1; the last sees
playdemo nil/load0. All170 polls survive; `normalTrustedKey=false`. The30-second
helper expires without New Game Enter. A later queued read is refused before
reaching the browser. No tutorial or Quit credit comes from this scope.

ROOT's13:56:40 amendment authorized one bounded cancel/title/readiness/capture/
fresh-recheck/key transaction and one new namespace after physical closure.
`title-transaction.cjs` passes8 controls, including the old13.2-second model gap,
loading, capture staleness, selection change, retirement and key release on
failure. It preserves the30-second deadline and original idle timer. It begins
at a reviewed exit dialog; it does not normalize every possible stale menu.

## Amended original: earned route

`original-transaction/` ran13:59:03.733–14:15:06.789 UTC. The bounded transaction
cancelled the reviewed initial exit dialog, captured clean New Game readiness,
rechecked it and immediately sent Enter. Its New Game-ready image was reviewed
after automatic Enter; no prior human review of that exact frame is claimed.
The resulting selected Medium image was reviewed before confirming Medium.
Original comic/cinematic screens were reviewed before their ordinary Escapes.
Response032 establishes completed `l1`, game scheme, playdemo nil/load0.

Generation-checked reads and native640×480 captures retain the route:

| Observation | Actual evidence |
| --- | --- |
| Movement and targets | Responses034/037 show earned forward movement;040 has both live targets, state4. |
| First removal | Response052 has dummy2 absent, dummy1 still live, state4/tasks1. Earlier hitcount9/knockback is not a removal. |
| Both removed | Response055 has both absent, state5 and the spawned grenade at(0,117,.5). |
| Pickup | `21-grenade-collected.png` shows inventory;064 has pickup absent;066 reaches state6/tasks1. |
| Original Equals | Command068 is balanced Equals400ms; `23-equals-throw.png` shows the throw pose. No instantaneous projectile/blast or exact inventory decrement in that frame is claimed. |
| Explosion consequence | Response071 remains state6/tasks1;074 reaches state8b without another item/input operation. Original `OnShotExploded(OBJ_GRENADE)`/timer3 and state6→7→8→8b explain the consequence. State7 itself was between samples. |
| Next platform | Original movement/Mouse2 reaches(20.698385,138.786835,4.178355), HP100, response088. Response089 is state9, lowest platform `playeron=1`. This is not completion of all four platforms. |

Screenshot names are intentions, not assertions: `17-first-target-removal.png`
was captured while both targets were still live. `29-pause-menu.png` follows
an Escape consumed by pointer-lock release and shows no menu. The next Escape
opens actual Pause. Those navigation mistakes remain in the command archive.

Advancing, running nonzero waveform samples include command035 at
178.43955s, peak.23448/RMS.0730, and038 at202.83791s,
peak.07824/RMS.02655. These are real guest audio observations, not silent
AudioContext existence or speed/perf qualification.

## Original Pause Quit and attract reload

`30-original-pause.png` shows Pause, `31-pause-quit-selected.png` the selected
Quit, `32-pause-quit-confirmation.png` original No, and
`33-pause-yes-selected.png` reviewed Yes. Original Enter103 naturally reloads.
Response104 shows startscreen/load1. Response107 shows a new `l1` level
139542544, playdemo1 **while load1**;110 shows the same level with playdemo nil,
load0 and no pending scheme. Original `mdk2.lua` line448 clears playdemo
immediately after starting playback. `36-postgame-attract-loaded.png` and
`37-postgame-attract-advancing.png` visibly differ after an input-free wait.
No literal Demo overlay is required or claimed for these images.

## Final Quit blocker and actual closure

Escape114 returned to a clean title: response116 at14:12:15.044 shows selected0,
showmenu0, load0, no freeze/pending, idle3.836. Capture117 was reviewed, but a
subsequent operator/compaction gap missed the original10-second title window.
Response118 at14:14:18.957 already sees another completed attract `l1`.

Ordinary Escape119 at14:14:24.703 returned toward title. Helper120 was queued
immediately, **without first observing and normalizing the stale Pause state**.
Its first retained poll at14:14:26.206 sees startscreen/load1, pending title,
current Pause and showmenu1. Subsequent polls reach title/load0; freeze is
initially1 then nil, but current Pause/showmenu1 persists and idle stays0.
The helper requires showmenu0, so no poll is ready. All143 rows survive in
`39-final-quit-dialog-title.json`; `normalTrustedKey=false`. At14:14:56.228 it
expires. No final title Escape, visible final Yes, final Enter, guest ExitProcess,
host retirement or separate finish was achieved. The queue is failed, never
repaired. A future caller needs a reviewed ordinary-control transition out of
this demonstrated stale Pause state before arming the clean-title helper;
the title readiness handoff must also avoid another model/tool delay. No clock
change, speculative delay or new run is claimed here.

Both scopes have actual native/client exits1, controller SIGTERM, direct Chrome
join0/both EOFs, failed queue with both EOF/gzip/fsync receipts and a disposed,
fsynced signal receiver. Each independent closure checks26 known PIDs,2 owned
process groups, owned TMP removal and4 free leases. Guard triggers are null.
The amended run's minimum available RAM was2,791,706,624B and disk6,814,617,600B;
maximum combined evidence/TMP allocation54,935,552B. Physical cleanup does not
supply missing successful host-finalization receipts. No endpoint was contacted
after either failure; there is no further native run.

The original task's host exit contract remains open. Busy speed, full perf entry
and full P1 release also remain open. No box, public deployment or `/dev/shm`
scratch was created; box id/state/expiry/stopReceipt are null. Evidence
`result.json` is written last after own publication and preservation, then this
single-task worker releases ownership and stops.
