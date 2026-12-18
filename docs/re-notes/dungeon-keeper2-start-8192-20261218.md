# Dungeon Keeper II original demo: Start and Leave, 8192 (2026-12-18)

**UNREADY for playable-map acceptance and performance.** The causal Leave
blocker is repaired. Two owned, unchanged demo instances now perform ordinary
Create, address-book discovery, Join and ready/Start into Creation's map loader.
Both then draw a black view with a keeper cursor. No visible keeper action or
normal Quit of that pair was earned. A separate repaired original run completes
Leave and actual normal Quit/confirmation/ExitProcess(0).

This is Win98 emulator game/input/network compatibility work. Original guest
code was inspected read-only to determine the API and thread behavior the
emulator must implement. No guest patch, fake player count, forced AI, service
success bypass, external peer or public network was used.

## Correcting the boundary

The [8168 note](dungeon-keeper2-winsock-8168-20261218.md) labels decimal EIP
9152572 as weanetr+a43c. That decimal is **0x8ba83c**, or weanetr+**a83c** at
this run's 0x8b0000 load base. +a43c is a separate pointer/list getter, not the
shutdown wait. Read-only disassembly of that helper is retained separately.
Do not propagate the old address conversion into another diagnosis.

Fresh baseline `scope1` separates the actions. Create reaches local10.0.0.1;
Change Map commits Creation; bottom-right tick changes readiness. Further lone
host ticks toggle readiness while main continues rendering and dispatching
input. Leave X dispatches the actual button edge, closes socket0x53000000,
then main loops at +a83c waiting for object+0x17e to become -1. It instead
contains thread7's handle0xe100c. Thread7 repeatedly parks in the public select
thunk (yield8), with a closed socket still in its fd_sets. Its timeout is
10 seconds. Thread8 exits; there is no critical-section owner/bad-leave signal
supporting a lock diagnosis. This is teardown after Leave, not evidence that
Start waits for an external peer or service.

## Emulator repair and validation

`handle_select` previously skipped invalid socket members during readiness
filtering. It could return zero/repark indefinitely after another thread closed
the socket. The public contract requires SOCKET_ERROR and WSAENOTSOCK10038
when an fd_set contains a non-socket. See Microsoft's
[select contract](https://learn.microsoft.com/en-us/windows/desktop/api/winsock2/nf-winsock2-select)
and [error definitions](https://learn.microsoft.com/en-us/windows/desktop/WinSock/windows-sockets-error-codes-2).

The repair checks all three sets before readiness can rewrite any set. It also
runs on retry of a parked call and clears the pending-select marker on error.
Valid readiness and timeout behavior remain covered. This changes generic
Winsock behavior; it contains no DK2-specific condition.

The new `test/test-select-invalid-socket.js` uses a generated PE importing real
WSOCK32 public thunks and x86 stdcall frames. It covers invalid members in
each set, mixed live/invalid members, closed descriptors, unchanged sets on
error, guards/nonvolatile registers/stack cleanup, valid polling/readiness,
and closure while an actual select call is parked followed by retry of that
same frame. The predecessor module fails the invalid-member assertion; the
repaired production module passes. Unit-tier discovery is verified.

The existing Winsock suite's incorrect ignore-invalid expectation was corrected.
Its added test-only lookup strings also exceeded the production string pool
(9456 versus9248 bytes), so its compile transform reserves0x2800 bytes only in
the fixture. No production region was enlarged. The rerun passes **69/69**.
Both locked full builds pass; final build log is `build-final.log` (273.1MB
compiler peak). No benchmark or CPU-gain claim is made.

Repaired original `scope2` follows Create → Change Map → Creation → ready ticks
→ Leave. It returns to TCP/IP discovery; thread7 exits. Ordinary Back → Back
→ Quit → confirmation reaches original ExitProcess(0), all final guest threads
exited, child/native0, both EOF/gzip/fsync and no leaks. This is the runtime
regression proof for the repair, separate from the pair's later blocker.

## Two unchanged originals

The demo readme documents network2–4 players and each player's bottom-right
ready tick. An owned pair tests that route without assuming the documentation
alone explains the prior wait. `pair-driver.cjs` uses the existing ProcessHub
from `lib/vlan-wire.js`, as `tools/vlan-pair.js` does, with private process/VFS
state and 10.0.0.1/10.0.0.2. Only IPC virtual-LAN frames cross between the two
owned unchanged demos. No new network framework was added.

Host ordinary Create shows Creation, maximum2. In joiner's Address Book, click
the first IP cell, type10.0.0.1, Return, then tick. The discovery row shows
Name /1 of2 /Creation /Demo. Selecting it and Join transitions to a lobby
with red and blue keepers. Clicking each instance's bottom-right tick takes
both into the map loading screen. Thus a second owned player advances the
normal Start route; local discovery/Join do not require an external service.
The earlier lone-host wait was not a reason to synthesize another player.

Both instances progress beyond loading into active 3D rendering, but captures
remain black except the moving hand. Read-only diagnostics narrow the next
boundary:

- Instance1 has52,272 software GPU-stream draws and1,130,251 triangles in one
  sample; instance2 has51,720 draws and1,230,253 triangles. Readback and flip
  counters continue. These are diagnostic counts, not performance results.
- Both virtual wires continue sending/receiving hundreds of frames, no dropped
  frames in the inspected sample, no queued backlog. Main EIPs vary in guest
  rendering; this is not the +a83c teardown loop.
- Both640×480 render targets have **zero RGB pixels**, independently of the
  compositor capture. This rules out merely capturing the wrong visible layer
  as the explanation for these samples.
- All89 inspected decoded textures in instance1, and all inspected instance2
  textures (73), have zero-filled levels. Of512 inspected128×12816bpp
  video-memory surfaces per instance,510 are zero; two contain some nonzero
  bytes in the later sample. A128×128 system-memory surface contains nonzero data
  (instance2 slot1116 has17,757 nonzero bytes).

This establishes empty texture population upstream of the black draws as the
next concrete investigation boundary. **The API call or implementation that
loses/omits the texture data is UNKNOWN.** Texture::Load/Blt/lock population
must be traced in a separately authorized fresh scope; the present evidence
does not justify an untested graphics repair. No invisible click is counted as
an owned keeper action. Escape and ordinary Alt-F4 input did not establish a
normal game Quit. Both pair instances were then closed through acknowledged
control Quit; child0, native receipt0, EOF/gzip/fsync, no leaks. The outer tool
session reported143 although native root receipt records0; this is retained
without relabeling the pair as normal game exit. All21 PIDs tracked across
this task's native receipts are absent. Closed endpoints must never be reused.

## Recovery and evidence

Run: `scratch/runs/dk2-start-8192-20261218/`. See `diagnostic-index.json`, queues,
per-command replies, selected named screenshots, compressed logs, native and
controller receipts, `closure.json`, regression logs and source manifests.
`result.json` is written last after publication and Telegram reporting.

Reuse `scratch/runs/dk2-8120-20261218/setup2-vfs` and
`setup2-registry.json` directly, as the [existing recipe](../perf/recipes/dungeon_keeper2_demo/intake-8120/README.md)
describes. All428 installed files /54,309,028 bytes reverify with zero hash
mismatches. No immutable asset was duplicated. The EXE remains SHA-256
`856c8f441d5599a0103971d5847f1ed1db99347a956079cb606279382c49343c`.

Rebuild pinned Git `9d5e75ab5dd69b410d517db77767c646c7cbbc2d` plus this
commit's `src/09d-winsock.wat`; the canonical source preload excludes other
workers' WIP. Retained `candidate.wasm` is2,873,815 bytes, SHA-256
`d357ee1a1808302286624db95468a1cc88cc0c9343272442f25a795fe02b747c`.
Retarget every driver scope/queue/log/deadline before any new run. Pair takes
two weighted emulator slots; this task used locks1+2,512MiB per app, finite
native supervision and1.55GB disk guards. No guard fired. No benchmark box
was created: box ID/state/expiry/stop receipt are all null.

The existing perf-suite preparation remains **UNREADY**: no playable keeper
action, earned WASNAP/restore verification/WARP or CPU timing. These real-tick
networked runs do not establish hermetic snapshot eligibility.
