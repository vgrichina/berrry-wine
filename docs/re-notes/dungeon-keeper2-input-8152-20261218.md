# Dungeon Keeper II original demo: input notification repair, 2026-12-18

Run: `scratch/runs/dk2-input-8152-20261218/`. Continues
[8120's installation](dungeon-keeper2-demo-8120-20261218.md) without repeating
intake or copying the installed assets. This work concerns Win98 emulator
input/message compatibility. Guest tracing/disassembly identifies required
emulator behavior; it does not capture real users or target real systems.

## Cause and repair

The original menu was rendering, while its dedicated input worker had already
exited at EIP zero. The overlooked `game8` startup record names
`prev_eip=0x5d6bfc`, `prev2_eip=0x5d6975`, and a null ECX. Fresh canonical
`diag1` reproduced the worker loss. Later thread ID reuse must not be mistaken
for survival of that first input worker.

`di_set_event_notification` selected the event and immediately called SetEvent.
That woke the demo's reader before acquisition and callback registration had
finished. At `0x5f8f30`, the original reader requests 32 records and retries
only INPUTLOST. With NOTACQUIRED, the correctly preserved count remains 32;
the demo then consumes records that were never filled. The keyboard dispatch
at `0x5d6bd0` reaches an uninitialized callback. The failure is the premature
notification, not Acquire's OK/repeated S_FALSE or the early GetDeviceState
NOTACQUIRED answers. No HRESULT, failed-output/count or guest code was changed.

The host now only selects/removes the notification handle. Existing renderer
input changes continue to signal it. Microsoft's
[SetEventNotification contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417927(v=vs.85))
describes notification for device changes or acquisition loss; selecting a
handle is not such a change. The existing acquired-handle replacement guard
is retained. General per-device event ownership limitations are unchanged.

`input-reader-disassembly.txt` retains the bounded original reader/dispatch/
wait-loop listings. `diag1` and predecessor `game8` logs retain the actual
failure. After the host-only repair, the original first input worker survives
and calls GetDeviceData on real pointer/button edges.

## Original menu and local Create

Fresh `game2` uses the unchanged 8120 VFS and registry, ordinary threaded CLI
launch, real ticks, and the same `83122f21…` module. Normal physical mouse
input opens Options and its tick returns to the main menu. It then reaches
Multiplayer Game → Select Service → Winsock TCP/IP Internet Connection →
TCP/IP-Internet. Selected screenshots are `game2-options.png`,
`game2-back.png`, `game2-network.png`, and `game2-after-service.png`.
The last screen has No Sessions Available and a Create action. No external
peer or service was supplied for this investigation.

Clicking Create reaches an actual emulator blocker:
`UNIMPLEMENTED API: WSOCK32.dll.#00103`, return address `0x8b5862`, followed
by the unimplemented-API trap. `game2` closes with child exit 1, both output
EOFs/fsynced logs and no remaining descendants; its controller outcome is
UNKNOWN, not successful game completion. It was never contacted again.
There is no earned map selection, keeper gameplay or local start result.

The installed original `readme.txt`, sections 3.i, 3.viii and 3.x, documents
2–4 network players, each player's ready tick, and a Map Select list filtered
by the number of players in the game. This is the documented multiplayer-map
constraint. It does not prove which maps this demo offers to a lone host or
whether local start accepts one player. Installed map families include
Creation, Conquest and Greenman; presence of their files does not establish
their runtime availability. The ordinal blocker occurs before that question
can be answered. No live-service requirement is inferred.

## Validation and recovery

`test/test-directinput-event-registration.js` uses an authored PE, public COM
and Win32 event/wait APIs, production input and both direct/worker-RPC paths.
It covers keyboard/mouse, auto/manual reset, replacement, preset event state,
no fabricated registration wake, acquired rejection, real input delivery,
disable/release, and unchanged failed-read guards. The canonical baseline
fails the registration assertions; the repair passes all 725 checks. The
existing event-acquired test passes 28 checks. The new `.js` test is discovered
in the normal unit tier.

An extra focus-acquire test reports 16 first-Unacquire-after-focus-loss
failures, identically on baseline and repaired host (`focus-comparison.json`).
These are retained as an unrelated existing failure, with assertions intact.

Locked full `tools/build.sh` passes all gates and budget (`build4.log`):
352.4 MB compiler peak, 55 processes. The first attempt required the mandatory
host-file census review. An intervening build exceeded RSS with the ignored
source-view preload retaining every unchanged input buffer; releasing those
redundant references restored the budget without changing compiler/build
limits or sources. The resulting module SHA-256 remains
`83122f21321bec7ae46fccbb69bb08eb2be0a47228383092cad6d9698b70cd04`.

Source recovery is pinned Git `bc0c4c770972095a721b78d023647b3f8d87afa5`
plus this task's explicit committed paths. The ignored `source-view.cjs`
selects those Git bytes and only the owned host patch; actual-read manifests
record hashes. Rebuild under `/tmp/wine-build.lock`, rather than adopting
foreign shared-tree WIP. Game executable SHA-256 remains
`856c8f441d5599a0103971d5847f1ed1db99347a956079cb606279382c49343c`.
Retarget the retained finite controllers and use the original 8120 installation
paths directly; do not make an asset/source-tree copy.

All failed scopes remain terminal: `diag2` failed RAM admission before guest
launch; `game1` closed after an invalid screenshot command. `game3` remained
responsive but its first absolute pointer move established a relative origin
offset; it opened Options rather than Quit. Escape did not return from that
menu. Its acknowledged control Quit is harness closure only. `game4` initializes
the physical pointer origin, then follows the normal Quit confirmation route.
`game4-quit-hover.png` shows the selected Quit action and `game4-confirm.png`
shows its confirmation. Clicking the tick triggers the guest's ExitProcess(0).
The existing controller's natural-exit mode records PASS/process-exit/child0,
both EOFs and fsynced logs. Every guest thread finishes in exited state; the
native supervisor records exit 0 and no leaked descendants. No control Quit,
WM_CLOSE or forced success substitutes for this original game closure.

Performance remains **UNREADY**: no earned gameplay WASNAP/WARP, restore
verification or CPU measurements. Real-ticks runs are not snapshot eligible;
no refusal was bypassed. No benchmark box was created: box ID/state/expiry/
stop receipt are all null.
