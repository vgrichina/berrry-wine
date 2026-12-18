# Dungeon Keeper II: Winsock asynchronous hostname API (8168, 2026-12-18)

Purpose: Win98 emulator compatibility and the original demo's emulated local
Multiplayer/TCP/IP/Create path. Original binaries were read only to identify
what the emulator must implement. No external peers, guest patches, host DNS,
forced player count, Wine reference run or deployment was used.

Continue from [8152](dungeon-keeper2-input-8152-20261218.md), whose input repair
is already published. Reuse unchanged `scratch/runs/dk2-8120-20261218/setup2-vfs`
and `setup2-registry.json` directly; this task made zero game asset copies and
did not repeat intake or installation. Evidence is
`scratch/runs/dk2-winsock-8168-20261218/`.

## Identification and contract

`WSOCK32.dll.#00103` is **WSAAsyncGetHostByName**, not a synchronous lookup
alias. Primary ordinal evidence is Microsoft's own WSOCK32 PE export table,
downloaded without execution from the Microsoft symbol server. The exact
canonical URL is retained in `microsoft-source-url.txt`; the retained 16,384-byte
`microsoft-wsock32.dll` has SHA-256
`9c79da55300c40aa54f0013b00905376318459930e65dcaba3907d5ab1d687ff`.
`official-exports.txt` records #103 WSAAsyncGetHostByName and #108
WSACancelAsyncRequest (forwarded to WS2_32). The third-party discovery metadata
is retained separately; its expected digest differs from the returned primary
binary, so it is not asserted as a digest match or publisher reference run.
Recover/check exports with `node tools/pe-exports.js FILE --ordinal=103,108`.

Microsoft documents the five-argument stdcall ABI, request handle and later
window-message completion in
[WSAAsyncGetHostByName](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsaasyncgethostbyname).
See also
[hostent](https://learn.microsoft.com/en-us/windows/win32/api/winsock/ns-winsock-hostent),
[WSACancelAsyncRequest](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsacancelasyncrequest)
and [WSACleanup](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsacleanup).
The nonzero return admits a request; it does not announce a successful lookup.
Completion wParam is that handle; lParam packs the error in the high word and
result/required buffer size in the low word. In particular WSAENOBUFS needs an
error completion and the required size, rather than a successful partial result.

## Implementation

Append-only API IDs 5039/5040 add WSAAsyncGetHostByName and
WSACancelAsyncRequest. Both generators were run, and the Winsock ordinal map
adds 103/108. There are no GetProcAddress string-transport changes.

Sixteen process-owned requests share the existing socket asynchronous state.
Each admitted request gets a distinct handle and copies a bounded input name;
completion runs on the later existing socket pump, with no direct wndproc call.
The resolver shares the existing gethostbyname model: numeric IPv4 and the
emulated local name `PC` resolve within that model, other names complete with
WSAHOST_NOT_FOUND. No remote DNS or host networking was introduced.

The caller's buffer contains the complete 32-bit hostent, empty alias list,
NULL-terminated address pointer list, network-order IPv4 bytes and NUL name.
All result pointers refer inside that buffer. Short/negative capacities report
WSAENOBUFS without writes. Overflow, unmapped, inaccessible input and unwritable
output spans report WSAEFAULT. Sparse-page protection checks include cross-page
and unaligned spans. Completion goes to the HWND's owning emulated thread;
a full queue retains the request for retry. Cancellation and final WSACleanup
retire pending requests silently, and destroyed HWNDs cannot retain a buffer
lease. A completed/already cancelled request cannot be cancelled successfully.

The WATX string pool grew by 32 bytes for the two names; its generated map and
the new request-layout offsets are updated. Existing region bases and frozen
layouts are unchanged.

## Verification and original route

The new discovered unit test `test/test-wsa-async-hostname.js` uses authored x86
programs importing the public names and genuine ordinal IAT entries (WSOCK32
103/108 and WS2_32 103). It checks stdcall ESP/nonvolatile registers, pre-start
errors, unique handles/admission exhaustion, copied query lifetime, exact
hostent layout/guards, exact/short/negative/invalid/protected buffers, unknown
names, numeric address bytes, cancellation, message timing and dispatch,
foreign-thread ownership, destroyed HWNDs, nested/final cleanup and restart.
`focused2.log` passes against the final module, native exit 0/no leaks.

`build7.log` is the passing locked full build, with canonical source reads pinned
to Git `b6a0f3f52be5e0cacf09dfe1c4ef94436609ffbb` plus only this task's owned
code/test paths. The actual-source manifests exclude all foreign WIP.
Final `final.wasm` is 2,873,489 bytes, SHA-256
`d58e0b41210bc3f01c6d3b179ee48d8dc9971d4661d5fd04c7189fba1d415e6d`.
Closed source manifests are losslessly gzipped; `compressed-source-manifests.json`
indexes original digests and `recover-manifest.cjs` restores and verifies one.
Earlier development modules/build failures remain labelled separately.
The 8152 focus-acquire test's 16 baseline-identical failures remain unchanged;
this task neither edits its assertions nor claims they passed.

Final-module original `game2` verifies main menu → Multiplayer → Select Service
→ TCP/IP → Create. Create now returns a local lobby at **10.0.0.1**, rather
than an unimplemented ordinal trap. Trace records the real call with HWND
0x10003, message 0x401 and 1024-byte buffer, returning request 0x54000001.
A later cancellation of that completed request returns SOCKET_ERROR, as allowed
by the documented cancellation contract. This trace alone is not a successful
lookup assertion; the public regression verifies result/error messages.

Normal Change Map opens Map Select and selecting Creation shows its **2-player,
60×40** preview. The keeper's own ready checkbox visibly turns green. Start
has not reached keeper gameplay: the one-host lobby remains visible. Final
screens can still show Conquest (max 4); do not infer a committed map change
from the Creation preview alone. Earlier `game1` did show Creation in the lobby,
but used the earlier development module, and is labelled accordingly.

The next reproducible boundary is the lone-host lobby's Start/Leave sequence:
after the ready/start attempt and the ordinary bottom-left X, the lobby remains
on screen. Repeated read-only main-register samples report runtime EIP
**weanetr.dll+0xa43c** (original VA 0x1000a43c), with live network/input threads;
no new unimplemented API is reported. `game2-queue.jsonl`, replies and selected
screens retain the precise input sequence. `game1` eventually sampled
weanetr+0xa83c; unchanged-binary disassembly/imports show that location in a
critical-section/Sleep(5) loop waiting for an object field at +0x17e to become
-1. The final run's +0xa43c sample is a different helper; its sampled EDI is
not proven to be that loop's object, so the diagnostic field read is **not**
evidence for the wait condition's value or root cause.

The readme specifies 2–4-player network play. A second-player requirement,
network-worker teardown defect, and any external peer/service requirement
remain **UNKNOWN** at this boundary. No player-count bypass was attempted.
`game2` is terminal: acknowledged control Quit, process/native exit 0, both
EOF/fsynced, no leaks. Do not reconnect to its retired scope.

Separate final-module `game3` verifies normal main-menu Quit → confirmation tick:
actual **ExitProcess(0)**, process/native exit 0, all guest threads exited,
both EOF/fsynced and no descendants. `game1` instead ended at the 480-second
CLI bound with exit 0; that is harness clock closure, not normal Quit.
All recorded native-run PIDs are absent. Runs used slot 1, bounded deadlines,
RAM admission and the 1.55 GB disk guard; no guard fired.

## Recovery and performance status

Retarget the retained game drivers, queues, source-manifest prefixes and finite
watchdogs for a fresh scope; keep the same original installed assets. Recover
source from Git plus the explicit own-path patch, never from the shared dirty
tree. The retained canonical preload/config documents source selection. A failed
or closed run is terminal. Do not treat main-register samples or screenshots as
proof of gameplay, and do not infer CPU performance from these real-ticks runs.

Existing performance preparation remains **UNREADY**: no earned gameplay
WASNAP/WARP, restore verification or CPU timings. No benchmark box was created;
box ID, state, expiry and stop receipt are all null.
