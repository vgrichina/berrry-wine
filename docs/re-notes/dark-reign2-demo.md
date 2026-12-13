# Dark Reign 2 demo

Source: [Internet Archive demo](https://archive.org/details/DarkReign2Demo),
`DarkReign2.zip`, 34,477,173 bytes, SHA-1
`0e58ef5409e5ba006e072633083b2354b7e8e1a8`.
The game log identifies build 873, dated August 16, 2000.
Distinct from the registered first Dark Reign game; not yet registered here.

Static extraction uses `7z x DarkReign2.zip`, then
`unshield -d extracted x archive/data1.cab`. The InstallShield set includes
`data1.hdr` and `data2.cab`; keep them beside `data1.cab`. The game's root is
`extracted/Files`, containing `dr2.exe`, Bink/Miles DLLs, and the mission,
world, side and base `.zwp` packs. The installer is not executed.

The bundled licence grants personal use and restricts distribution and
disassembly. Keep this an ignored private compatibility fixture; do not
publish assets. This investigation uses runtime logs/API observations only.

## Initial startup gate

On main `274902b02`, boat `bx_k7xdfrq9`:

```sh
node test/run.js --exe=/home/user/dark-reign2-demo-preflight/extracted/Files/dr2.exe \
  '--vfs-include=**/*' --quiet-api --batch-size=100000 \
  --max-seconds=20 --max-batches=30 \
  --save-vfs=/home/user/dark-reign2-demo-preflight/saved --save-vfs-suffix=.log
```

The final `dr2.log` is more useful than the secondary NULL-call crash after
the error handler exits. It rejects HAL and RGB devices for lacking floating
point transformed vertices; RGB also lacks the DrawPrimitive capability.
It then raises `0xe0000002` with “Can't start hardware accelerated DirectX 7.0.”
No menu or gameplay is reached. Exporting the log at batch 7 is too early;
use the final VFS export above.

The advertised HAL mask `0x8aea0` omits `D3DDEVCAPS_FLOATTLVERTEX` (`0x1`).
HEL mask `0x2a50` also omits `D3DDEVCAPS_DRAWPRIMTLVERTEX` (`0x400`), despite
the existing float-TL DrawPrimitive implementation. The constants are in
[Wine's Direct3D caps header](https://github.com/wine-mirror/wine/blob/master/include/d3dcaps.h).
Descriptor correction adds only those supported capability bits: HAL becomes
`0x8aea1`, HEL `0x2e51`, across legacy enumeration, D3D7 enumeration and device
GetCaps. The extended enumeration regression fails old code and passes the
fix, including nested callbacks and allocation/stack lifetime checks. Full
build, real vertex-buffer rasterization (900 indexed pixels), and the twelve
DrawPrimitive handler-arity checks pass on the temporary boat.

The fixed ordinary launch passes the hardware gate, initializes digital
audio services, finds three missions and logs in the default user. It then
shows a fatal dialog because `GetProcAddress(ws2_32, "WSAConnect")` fails.
This is the next actionable API implementation; no menu/gameplay claim.
The final game log captures the primary error. A Miles worker later exits
through NULL during shutdown; do not mistake that secondary event for the
startup blocker.

Evidence: `scratch/runs/20261011T2102Z-dark-reign2-preflight/`. The title has
no manifest candidate yet, so no result is attached to another game's card.
The first fixture also lacks `test/binaries/dlls/shell32.dll` and
`test/binaries/dlls/msvcrt.dll`; dbghelp reports failed symbol initialization.
The explicit device-rejection log is the current primary lead.

## WSAConnect implemented; event notification is next

The virtual TCP provider now exposes `WSAConnect`, sharing the existing
connection implementation with `connect`. Each entrypoint supplies its own
stack-frame size, so blocking retries preserve all seven WSAConnect arguments.
Successful TCP connections report zero callee-data bytes. Unsupported connection
data and QoS requests return provider errors; reserved group QoS is rejected.
Datagram connect is not implemented by this TCP path and returns an unsupported
operation error. This is not a claim of complete Winsock 2 support.

The old tree fails the name-resolution regression; the fixed full build and
all 50 Winsock checks pass, including TCP establishment, already-connected
errors, provider errors and three consecutive blocking retry stack checks.
Existing fragmented session and async-select tests also pass.

Ordinary replay now resolves WSAConnect and stops at the next missing symbol:
`WSAEnumNetworkEvents` in `ws2_32.dll` (`win32_socket.cpp:1796`). The fatal dialog
and final game log are recorded in
`scratch/runs/20261011T2115Z-dark-reign2-wsaconnect/`. Implement event selection,
latched network-event/error reporting and event reset semantics together;
do not add a silent empty-events stub to get past the lookup. No menu or
gameplay is qualified yet.

## Notification lifetime prerequisite

The event API audit found that `closesocket` freed the socket slot but left
its process-shared WSAAsyncSelect registration behind. A new TCP socket using
that index could post FD_READ to the previous owner's window after a partial
receive. The regression exercises close, slot reuse, a new TCP connection,
send and partial receive: the control posts an unwanted message; the fix
clears the registration before publishing the slot as free. A subsequent new
registration still announces the buffered data correctly. No notification table
is allocated merely to close a socket.

The full build and all 51 Winsock checks pass on boat `bx_k7xdfrq9`.
Evidence: `scratch/runs/20261011T2124Z-winsock-notification-lifetime/`.
This is a general notification-lifetime fix, not the missing event API itself;
Dark Reign 2 remains at the previously reviewed WSAEnumNetworkEvents blocker.

The next implementation must preserve the
[WSAEnumNetworkEvents contract](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsaenumnetworkevents):
copy selected latched events and their error slots, clear the record and reset
the optional event atomically; on failure retain both the record and event.
Keep shared-thread state and notification cancellation/reuse in the tests.

## Process-wide Winsock startup prerequisite

The event-path audit found WSAStartup's reference count in a mutable WASM
global, private to each guest-thread instance. A second instance's WSACleanup
therefore returned WSANOTINITIALISED despite two successful main-thread startups.
The count now lives in a declared shared LOCK_TABLE cell. Startup increments
atomically; cleanup uses compare-and-swap to reject zero without underflow and
only the caller releasing the final reference tears down sockets. The existing
network-pump and blocking-cancel initialization checks read the same shared cell.

A two-instance/shared-memory regression fails on the old source and passes
with the fix: one cleanup preserves a socket, final cleanup closes it, excess
cleanup fails, and startup on the other instance works afterward. All52 Winsock
checks and the full build pass. Memory-map ownership aliases were added for
the new shared cell. Evidence: scratch/runs/20261011T2155Z-winsock-process-startup/.
This is an initialization prerequisite; WSAEnumNetworkEvents/WSAEventSelect and
the event-object entrypoints remain unimplemented, and gameplay is not qualified.

## WSACreateEvent prerequisite

WSACreateEvent now resolves through the append-only API table and delegates to
the common Win32 event provider: unnamed, manual-reset, initially nonsignaled.
It requires process-wide WSAStartup and reports WSANOTINITIALISED (10093) or
WSA_NOT_ENOUGH_MEMORY (8) on creation failure. This follows the
[Microsoft contract](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsacreateevent).

The regression checks real host wait/set/reset behavior, distinct handles,
manual-reset persistence, startup from a sibling instance, failure injection,
and zero-argument stdcall stack cleanup. The old-source control fails API
lookup; the implementation passes all 53 Winsock checks. Evidence:
scratch/runs/20261011T2204Z-winsock-create-event/. This does not yet implement
WSAEventSelect/WSAEnumNetworkEvents or qualify Dark Reign 2 gameplay.

## Event signaling and reset

WSASetEvent/WSAResetEvent use the same host events as WSACreateEvent, preserving
manual-reset behavior and the scheduler wakeup used by Win32 SetEvent. Both
require process startup, return FALSE with WSA_INVALID_HANDLE (6) for invalid
or stale objects, and reject the private high-bit ReleaseMutex tag. The host
fallback and ThreadManager previously returned success for invalid events;
they now reject missing and wrong-type handles. Valid mutex release behavior
through its own API is unchanged. Contracts:
[WSASetEvent](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsasetevent),
[WSAResetEvent](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsaresetevent).

Evidence: scratch/runs/20261011T2212Z-winsock-event-change/. Old controls fail
missing API lookup and invalid-event acceptance. The new Winsock test exercises
startup/error/stack cleanup, manual reset, wrong-type and stale handles; the
ThreadManager regression checks the scheduler provider directly.

Next: WSAEventSelect/WSAEnumNetworkEvents must latch requested socket events and
reset atomically with their recorded errors. Do not hold a WAT spinlock across
a host call: a worker RPC can wait for main while main spins on that lock.
The generic fs_close_handle accepts unknown non-file handles, so event close
needs the typed provider path described below. Dark Reign 2 has not been rerun or qualified from these changes.

## Typed event close

WSACloseEvent now checks process startup and calls a typed close_event host
import rather than the permissive filesystem CloseHandle fallback. Both the
headless provider and ThreadManager verify the live object is an event before
releasing it; unknown, closed, and wrong-type handles fail with
WSA_INVALID_HANDLE (6). Browser and CLI install the same provider operation;
worker import inheritance and generated RPC signatures include it.

Evidence: scratch/runs/20261011T2219Z-winsock-event-close/. Old API lookup and
missing-provider controls fail. The regression covers startup
precondition, one-argument close stack cleanup, successful release, double
close, rejected mutex close, and inability to signal the closed object.
All 55 Winsock checks and the ThreadManager/mutex checks pass. The remaining
Dark Reign 2 blocker is still WSAEnumNetworkEvents/WSAEventSelect, not this
lifecycle prerequisite; no fresh gameplay or screenshot claim.

## Shared event-record transaction prerequisite

The host now owns one socketEventRecords map per process, inherited together
with the event validator and signal/reset callbacks. socket_event operations
are: 0 select (socket index, event, mask), 1 post (index, FD bit, error),
2 enumerate (index, optional reset event, reserved, contiguous output WASM
address), 3 cancel, 4 inherit (child index, parent index), 5 selected mask.
Supported selection bits are READ/WRITE/ACCEPT/CONNECT/CLOSE (0x3b); unsupported
bits fail with WSAEINVAL. Enum validates the 44-byte span and event first, then
resets, copies only nominated error slots, and clears the record in one
synchronous host call. No guest callback or await occurs during that operation.
Errors retain the record and leave the output untouched; NULL event skips reset.

This is a host-side prerequisite, not a newly exposed Winsock API. WAT does
not yet import socket_event, and no real worker RPC or game replay is claimed.
Next wire it through the generated import signature and public EventSelect/Enum
handlers; connect socket destroy, accept inheritance and AsyncSelect cancellation
to it. Audit local TCP close/shutdown notification paths as well as wire events.
Use existing read re-enable flags, preserve nonblocking side effects, and check
actual socket readiness through API tests before an ordinary DR2 replay.

The old control fails because no broker exists. Evidence:
scratch/runs/20261011T2225Z-winsock-event-record/. All 56 Winsock checks, worker
context inheritance, ThreadManager tests and full build pass. The new test
uses two host-import contexts sharing one process record and real event objects:
selection filtering, recorded errors, untouched unreported error slots, invalid
output/event failure preservation, clear/reset, next-event signaling, optional
reset, accept inheritance, cancellation and invalid masks are covered.

## Network event APIs and next ordinary blocker

WSAEventSelect/WSAEnumNetworkEvents now resolve through the append-only API
table and call the process host broker. Selection makes the socket nonblocking,
replaces async-window notification ownership, and reports current readiness.
Enumeration copies the record and optionally resets its event; unreported error
slots remain untouched. Accept inherits selection/nonblocking mode, and close
or AsyncSelect cancels it before socket-slot reuse. READ re-enables through
recv; WRITE re-enables after a would-block send; ACCEPT re-enables on accept.
Local TCP connect/send/close/shutdown paths now report the same events as wire
paths. The host import and its generated RPC signature are included.

All 59 Winsock checks and the full build pass, including real TCP read/write/
reset events across WASM instances, partial reads, write-buffer exhaustion and
recovery, accepted-socket inheritance/initial write, cancellation, and slot reuse.
This is not a real browser-worker concurrency or multiplayer qualification.
Unsupported event masks (outside READ/WRITE/ACCEPT/CONNECT/CLOSE) fail explicitly.

An ordinary CLI replay passes the old WSAEnumNetworkEvents lookup, then stops
at missing **WSAEnumProtocols** in ws2_32.dll, win32_socket.cpp:1799. The reviewed
640x480 error screenshot agrees with dr2.log. No menu or gameplay yet. Replay
uses the version before the final accepted-socket initial-WRITE correction;
the final build and regression logs are separate from that replay build log.
The boat was missing stdole2.tlb; copied the existing local 15,088-byte fixture
to test/binaries/tlbs/stdole2.tlb before the successful replay. shell32.dll is
still absent on the boat, and the runner reports that separately.

Evidence: scratch/runs/20261011T2233Z-dark-reign2-network-events/. Next implement
truthful protocol enumeration for the virtual TCP/UDP provider, then replay;
never return an invented empty protocol list to bypass this check.

## Protocol catalog (2026-10-11 22:46Z)

WSAEnumProtocolsA/W (and the legacy unsuffixed ANSI lookup) enumerate the
virtual TCP, UDP and IPX datagram providers, with stable catalog identities,
real address/socket/protocol attributes, terminated protocol filters, ANSI or
UTF-16 names, and complete-buffer size negotiation. IPX covers packet types
1000..1255; it does not claim protocol-zero matching. Datagram size uses the
same VLN_MAX_PAYLOAD limit as sendto. No native interfaces, QoS, multicast or
IFS handles are advertised.

Contract references: [enumeration](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsaenumprotocolsa)
and [record layout](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/ns-winsock2-wsaprotocol_infoa).
The existing Winsock suite passes 60/60 checks including short-buffer
nonmutation, filter deduplication/ranges, usable IPv4 socket tuples, UTF-16,
startup and invalid-pointer errors. Full boat build passes (1,774,919 bytes).

Ordinary replay on bx_euq6n9pm with the final built tree gets beyond the
protocol export lookup and now fails on missing WSARecv, win32_socket.cpp:1805.
The game loads its socket exports before calling them: this does not prove it
has exercised enumeration itself. Reviewed fatal-dialog capture, logs, patch
and exact module hash: scratch/runs/20261011T2246Z-dark-reign2-protocol-enum/.
Still no menu, controlled gameplay, FPS or audio qualification. Next implement
real WSARecv scatter/gather, including correct blocking/overlapped semantics;
do not disguise an unimplemented mode with success.

## Non-overlapped WSARecv (2026-10-11 22:55Z)

WSARecv now implements flags-zero, non-overlapped stream and datagram receive:
validated scatter buffers, partial stream reads, datagram boundaries/truncated
prefixes, nonblocking errors, EOF and whole-frame blocking retry. The shared
recv core takes the caller's unwind size, so a parked seven-argument WSARecv
restores 32 bytes rather than recv's 20. Temporary buffers are released before
parking. Completion-routine/overlapped and nonzero flag modes remain explicit
unimplemented traps, not successful queued operations. This is scoped support,
not complete overlapped Winsock. [API contract](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsarecv).

62/62 Winsock checks and full build PASS (1,775,476-byte WASM). A deliberate
20-byte unwind mutant fails the new full-frame assertion. Reviewed ordinary
replay now fails the next export lookup: WSASend, win32_socket.cpp:1811.
The game has not yet exercised the receive API itself. Evidence and exact
module hash: scratch/runs/20261011T2255Z-dark-reign2-wsarecv/.
No menu/gameplay/FPS/audio claim. New boat bx_gyugsep2 retains fixtures until
23:51Z; stdole2.tlb needed copying again after the fork and is now restored.

## Non-overlapped TCP WSASend (2026-10-11 23:03Z)

Flags-zero TCP WSASend gathers validated WSABUFs. Nonblocking sockets report
the accepted prefix. Blocking sockets retain scalar progress in the calling
thread's WASM instance across parking and return success only once all buffers
are consumed; temporary heap storage is released before every yield. No changes
to the caller's WSABUF descriptors. The shared stream primitive accepts the
caller's unwind size (20 for send,32 for WSASend). Flags, overlapped/completion
and connected-datagram modes remain fail-fast. [API contract](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsasend).

64/64 Winsock checks and full build PASS. The new test sends 100,008 distinct
bytes across two buffers and repeated park/drain/retry cycles, checks exact
ordering/no duplicates, partial nonblocking results, call reuse and validation
before transmission. A progress-reset mutant fails completion. Reviewed ordinary
replay clears WSASend export lookup and now stops at missing WSASocket,
win32_socket.cpp:1817. It has not exercised the new send API itself yet.
Evidence, module hash and capture: scratch/runs/20261011T2303Z-dark-reign2-wsasend/.
No gameplay/FPS/audio qualification. Next WSASocket protocol-info/creation semantics.

## Held WSASocket candidate (2026-10-11 23:21Z)

Not ready for integration. A/W/plain exports and a shared socket-creation core
pass 65 Winsock checks and the full build; a wrong frame-unwind control fails.
The candidate currently rejects every nonzero creation flag. That is incomplete:
WSA_FLAG_OVERLAPPED (1) is a valid attribute, and nonoverlapped I/O is also allowed
on such sockets. [Microsoft contract](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsasocketw).

Ordinary DR2 calls WSASocketA(2,3,1,NULL,0,1): an IPv4 raw ICMP socket with that
attribute. The candidate returns 10022. The guest then formats its 446-byte
fatal-error explanation through a 256-byte buffer and crashes at 0x0078678a in
its Sprintf error string. This is not evidence of a layout/compiler regression.
Earlier filtered traces omitted the final buffered batch; the API breakpoint
captures the actual request and WSAGetLastError result.

Matched parent exits without that crash. Keeping the new implementation while
removing only its three API registrations also avoids it. Next: correct creation
attribute handling and raw-socket capability/error semantics, with regression
coverage for this request, before another ordinary replay. Do not fake success
for raw ICMP or overlapped I/O. No new menu/gameplay screenshot was produced.
Evidence: scratch/runs/20261011T2311Z-dark-reign2-wsasocket/ (source patch, build,
unit/negative control, A/B logs, error-buffer trace and API breakpoint).

## Socket capability validation correction (2026-10-11 23:26Z)

The follow-up separates side-effect-free transport validation from allocation
and applies it before the unsupported OVERLAPPED creation path. The raw ICMP
request now correctly returns WSAESOCKTNOSUPPORT (10044): this virtual network
has no raw-socket transport. Valid OVERLAPPED creation on a supported transport
now fails fast instead of misreporting it as an invalid parameter or silently
creating a different socket. Ordinary flags-zero TCP/UDP/IPX creation and
protocol-info selection remain implemented. Raw ICMP and overlapped I/O are
still not implemented; this is an API prerequisite, not a game fix.

65/65 Winsock checks and full build pass. A/W actual raw-call cases assert10044,
unsupported family asserts10047, valid unimplemented creation traps, and none
opens the lobby. Ordinary replay now produces a reviewed fatal dialog:
"WSASocket: The specified socket type is not supported in this address family."
The previous Sprintf crash is gone. There is still no menu/gameplay/FPS result.
Evidence: scratch/runs/20261011T2326Z-dark-reign2-socket-capability/.
Next work requires real raw ICMP packet semantics and overlapped socket state;
do not turn either into success solely to get past startup.

## ICMP packet prerequisite (2026-10-11 23:33Z)

Static disassembly at 0x0051e289..0x0051e2a5 shows the socket wrapper requests
flag1 for all three branches: raw ICMP, UDP and TCP. Adding raw allocation alone
would leave the common creation-attribute requirement unresolved.

Added internal WAT Internet-checksum and IPv4 echo-reply helpers. They validate
both checksums, complete lengths, IPv4 header shape, protocol, TTL, ICMP type/code
and unsupported fragmentation/options before writing. Replies reverse addresses,
use caller-supplied IP identification, preserve ICMP identifier/sequence/payload,
and recompute both checksums. These operate on validated host-owned buffer spans;
the eventual caller must enforce room destination ownership. They do not assert
that an arbitrary destination exists or generate a reply for an absent peer.
[Packet contract: RFC792](https://www.rfc-editor.org/rfc/rfc792.html).

66/66 Winsock checks and full build pass, including an independent checksum
oracle, fixed known vector, odd/even payloads through maximum IPv4 size,
in-place operation, output guards and malformed-packet no-write checks.
These helpers are not wired to public sockets: no API capability change and no
new ordinary-run screenshot. Next: raw-packet receive queues/room frame routing,
read readiness, send/recv handlers and overlapped creation/operation state.
Evidence: scratch/runs/20261011T2333Z-dark-reign2-icmp-packet/.

## Raw receive queue prerequisite (2026-10-11 23:39Z)

Internal raw ingress validates a complete IPv4/ICMP packet, rejects foreign
destinations, and fans out to matching live AF_INET/SOCK_RAW/IPPROTO_ICMP
records. Wildcard/bound local addresses and connected remote addresses filter
independently. UDP sockets never receive these packets. Each queue preserves
the complete IP header, source address and packet boundary; readiness follows
queued bytes. Queue count and byte capacity bound delivery, so one full reader
does not prevent delivery to another. Raw rings use the datagram capacity;
stream rings retain their separate send-hold allocation.

67/67 Winsock checks and full build pass, including local/peer/type filtering,
in-place echo regression, receive-ring wraparound, queue count limits, drop
isolation, checksum corruption, foreign destination and post-close behavior.
This still uses internal seeded records in tests: public raw socket allocation,
wire routing, send/recv entry points and overlapped operation state are not
enabled. No new game replay or gameplay claim.
Evidence: scratch/runs/20261011T2339Z-dark-reign2-icmp-ingress/.

## Room wire ingress (2026-10-11 23:46Z)

VLN1 type9 carries a complete IPv4 ICMP packet with zero port fields. The room
pump checks that inner IPv4 source/destination match the outer frame identity
before passing it to the raw receive queues. Bad packets and full raw queues
are consumed without holding up later wire frames. The host wire classifies
type9 as a datagram (512-frame queue bound/drop policy) and names it ICMP in
traces. Existing TCP/UDP framing is unchanged.

Winsock tests exercise actual loopback wire endpoints and the WAT pump, including
payload preservation, identity mismatch, nonzero ports, truncation, 514-frame
queue saturation and receiver saturation. The broader wire suite exposed an
old test assumption, reproduced on the parent: accepted sockets inherit the
nonblocking listener mode. That blocking-recv test now explicitly switches its
accepted socket to blocking before asserting net_wait.

This is still only receive transport: raw creation/send/recv public handlers,
echo response routing and overlapped state remain pending. No ordinary game
replay or gameplay screenshot. Evidence:
scratch/runs/20261011T2346Z-dark-reign2-icmp-wire/.

### Raw receive core (2026-10-11)

The datagram receive core now accepts internal raw ICMP records and returns the
whole IPv4 packet, with source address and port zero. It validates the receive
buffer and optional sockaddr before consuming a packet. A short buffer receives
the prefix, discards the remainder of that one packet and reports WSAEMSGSIZE;
invalid pointers or negative lengths preserve the queue. FIONREAD excludes the
private record headers and sums queued IP packet bytes.

This is tested using seeded internal raw records, not public socket creation.
Raw creation, send routing, recv/WSARecv stream-path delegation, receive flags
and overlapped state remain unfinished; the ordinary game still stops at the
unsupported raw socket dialog. No new gameplay capture is implied. Evidence:
scratch/runs/20261011T2357Z-dark-reign2-raw-receive/.

### Raw receive dispatch (2026-10-12)

recv now delegates internal raw records to the datagram core rather than
requiring a connected stream and reading private queue headers. WSARecv inherits
that route, including multi-buffer scatter, truncated-prefix delivery and
restoring its entire 32-byte call frame on a blocking wait. recv and recvfrom
now fail fast for unsupported nonzero flags before consuming data, matching
WSARecv's existing policy; MSG_PEEK must not silently drain the queue.

Regression cases use the real recv/recvfrom dispatch wrappers and WSARecv API
dispatch with seeded raw records. Raw creation, send/echo routing, WSARecvFrom
flag/scatter validation and overlapped completion remain pending. No new game
replay. Evidence: scratch/runs/20261012T0001Z-dark-reign2-recv-dispatch/.

### WSARecvFrom validation and scatter (2026-10-12)

WSARecvFrom now checks startup/socket identity, result pointers, flags, the
entire WSABUF array and its destination spans, aggregate length overflow and
optional source-address storage before consuming data. Allocation is bounded
by the receive capacity. A truncated datagram scatters the copied prefix before
returning WSAEMSGSIZE. Unsupported flags/completion modes fail fast, and a
blocking retry restores all 40 bytes of the call frame.

Raw-record regression cases cover invalid later buffers, short source-address
storage, unsupported flags and overlapped mode without consumption, scatter,
truncation, source address and frame restoration. Public raw creation and
send/echo/overlapped implementation still remain before ordinary DR2 replay.
Evidence: scratch/runs/20261012T0007Z-dark-reign2-wsarecvfrom/.

### Raw send transport (2026-10-12)

sendto on an internal raw record now wraps the caller's ICMP message in an
IPv4 header (TTL64, DF, protocol1, valid header checksum) and emits VLN1 type9
with zero port fields. The caller's ICMP checksum and payload are preserved.
The 4096-byte frame payload leaves 4076 bytes for the ICMP message; larger
messages fail with WSAEMSGSIZE rather than silently truncating. Bad spans,
short messages, addresses outside the virtual room and shutdown sends fail.
The temporary packet is freed before either returning or parking on wire
backpressure. Nonzero sendto flags fail fast.

Tests use real sendto dispatch and two loopback endpoints, checking the complete
wire/header identity, header checksum, unchanged ICMP payload, maximum-size
boundary, invalid arguments, full-wire nonblocking error and blocking retry.
Public raw socket creation remains gated; echo response routing, connected
send/WSASend and overlapped semantics are not complete. No ordinary game replay.
Evidence: scratch/runs/20261012T0013Z-dark-reign2-raw-send/.

### Echo routing (2026-10-12)

Valid echo requests addressed to a local IP now produce a real stack reply.
Room ingress delivers the original packet to matching raw queues first, then
builds the reply in its private frame buffer and sends it back to the source.
Malformed checksums, foreign destinations and non-request ICMP do not generate
responses. A full outbound datagram queue can drop an echo reply without
stalling ingress. No absent remote host is synthesized.

Raw sendto to loopback or the process's own room address directly delivers the
request and reply locally; no wire endpoint is required. Tests verify both
routes, checksums, unchanged queued request/payload and no reply loop. Raw
creation, connected send/WSASend and overlapped semantics still gate DR2 replay.
Evidence: scratch/runs/20261012T0016Z-dark-reign2-echo/.

### Connected raw send (2026-10-12)

Raw connect now selects a room destination and receive-source filter without
sending TCP SYN or assigning a stream peer. Reconnect updates the destination;
a rejected address leaves the prior destination intact. send delegates to the
raw packet transport, and non-overlapped WSASend gathers one complete packet.
An oversized gather fails before sending, never splits into stream chunks.
Temporary address/packet buffers are freed before a blocking retry. Raw
shutdown has no stream peer and sends no TCP FIN.

Regression cases check unconnected send, peer address, connect/reconnect,
gathered payload, oversize rejection, full-frame retry and shutdown. Public
raw allocation and OVERLAPPED socket/operation state remain unfinished; no
ordinary DR2 replay yet. Evidence:
scratch/runs/20261012T0022Z-dark-reign2-connected-raw/.

### Raw binding and readiness (2026-10-12)

Raw bind is an address filter: port numbers are ignored and multiple raw
sockets may bind the same address. INADDR_ANY remains a wildcard for receive;
explicit sources must be owned by this process. Raw listen returns
WSAEOPNOTSUPP. Write readiness accepts open unbound/bound/connected raw sockets
without requiring a stream peer, and clears after send shutdown.

Tests exercise bind collisions, wildcard getsockname, foreign-source rejection,
listen rejection and select before/after connect and shutdown. This matches
the existing datagram readiness model; host wire backpressure can still cause
an individual send to wait. Public raw allocation and overlapped state remain
pending. Evidence: scratch/runs/20261012T0027Z-dark-reign2-raw-bind/.

### Synchronous raw allocation (2026-10-12)

AF_INET/SOCK_RAW/IPPROTO_ICMP is now accepted by the transport validator, so
WSASocketA/W with flags zero can create real raw records. Other raw protocols
remain rejected with WSAEPROTONOSUPPORT. Tests create both A/W sockets, bind,
connect, send an echo request and receive the full IPv4 request/reply through
public dispatch, without seeding records.

This does not enable OVERLAPPED creation: the exact DR2 flags=1 call still
fails fast at that capability check, now after successful transport validation.
No ordinary replay or gameplay claim. Evidence:
scratch/runs/20261012T0033Z-dark-reign2-raw-allocation/.

### OVERLAPPED implementation audit (2026-10-12)

The remaining creation gate is in `$vsock_wsasocket`: after successful
transport validation, any nonzero accepted flags call `$crash_unimplemented`.
The DR2 request is flags=1. Creating a socket and submitting an asynchronous
operation are separate steps; the next implementation should retain the
creation attribute and explicitly distinguish supported operation modes,
rather than changing that check into untracked success.

Existing infrastructure inspected:

- `$iocp_complete_overlapped` in `09a7-handlers-dispatch.wat` only completes
  handles already associated with an IOCP. It writes Internal/InternalHigh
  and queues a port entry; it does not maintain pending socket receives or
  signal an OVERLAPPED event when no port is associated. It cannot simply
  replace the socket handlers' current fail-fast branches.
- `socket_event` in `lib/host-imports.js` serializes FD notification records
  through the host/RPC boundary. Those records belong to WSAEventSelect and
  must remain separate from per-operation OVERLAPPED completion.
- Socket flags currently use bits0..5. Any creation attribute added there
  must survive connect retry/reset and accept inheritance, and clear on
  destruction/reuse. Socket creation alone must not signal completion.
- `WSAGetOverlappedResult` is absent from this branch's API table. Add it
  append-only if the implemented completion route needs it; do not reuse a
  stale numeric API id from these notes.

The next runtime-backed slice needs an explicit operation lifetime: validated
guest OVERLAPPED/output spans, immediate completion versus queued receive,
bounded pending records shared across guest threads, exactly-once delivery,
event/IOCP publication after output writes, and cancellation on socket close.
Unsupported completion-routine modes must still fail fast. Tests must cover
empty receive followed by arrival, immediate receive/send, invalid pointers,
close/reuse, two threads observing one completion, and no duplicate delivery
after retry. Preserve the original synchronous tests as controls.

No async implementation or runtime result is claimed by this audit. Runtime
is currently handed to launch-ux for Oni's first-level input diagnosis on
bx_y429vzbh; the DR2 source worktree remains clean after this documentation
commit, ready for the next tested implementation slice.

### Socket creation attribute and ordinary replay (2026-10-12)

WSASocketA/W now retain WSA_FLAG_OVERLAPPED in socket flags bit6 while
allocating the real transport. Connect failure preserves it, accepted sockets
inherit it, and destruction/reuse clears it. Creation submits no I/O; non-null
OVERLAPPED/completion-routine operation paths still fail fast. This supersedes
the creation gate described in the preceding audit, not its pending-I/O work.

69/69 Winsock tests, 34/34 wire tests and full build pass on bx_y429vzbh;
the new tests fail on the prior source. Tests exercise real raw echo with
flags1, A/W allocation, slot reuse, listener inheritance and unsupported I/O.

The first replay lacked test/binaries/tlbs/stdole2.tlb; restored the exact
local fixture and reran. Ordinary DR2 then passes Trying RawSocket, enters
Intro/Shell and loads missions/system/shell through SimInit to Sim. A bounded
30-second run completed 1130 batches without a trap. This is the shell world,
not a played mission; ordinary input and gameplay remain to validate.
shell32.dll is still absent from the test checkout (logged warning).
Evidence: scratch/runs/20261012T0045Z-dark-reign2-socket-attribute/.
Built module SHA256: 9e835f75dfe5d2fcfb91f592641e945f91baadcd20f6751460777f4dba888cd6.

### Accepted-main native mission check (2026-11-01)

Current registration is `dark_reign2_demo`, corpus candidate `dark-reign2-demo`,
with local root `test/binaries/candidates/dark-reign2-demo/extracted/Files`.
The registry's CLI gameplay comment has historical support beyond the shell-only
record above: commits `e7a031da3` and `fe71f8d83` report Demo Mission 1, box
selection and left-button movement against a right-button cancellation control.
Later commits also report browser/mixed-touch results. Those commits are outside
this tested main's ancestry; their referenced October 12 run and PNG/log artifacts
are absent locally. Their text is retained in this run as historical reports,
not newly reviewed gameplay evidence. No later accepted local result was found.

The named predecessor `20261101-redline-upload-internal-cause` had fresh final
records and the 06:01:14 UTC runtime/source/build release before this launch.
Tested main: `149286afdd9607776d8611d066164a72253f14e6`. All 4,389 accepted
source inputs, the prior 126 actual-read identities, region-map mirror and
module matched the predecessor's final repaired build; its locked build was
reused. Actual loaded module SHA-256:
`330b120d64cfd4aebdd945c99a95022dbd97db7ee6962d7ec534c24da466011b`.

Pinned original `dr2.exe` SHA-256:
`6aa93ded56537ff9ceb6f47d0bbe2de74b5b2b83c6932d61eb98e69d797756ed`.
Local file-manifest SHA-256:
`a01d2d77518bb1627077f474ee6ee99731df4dce404a2bb8be92a1b4b97d2e7a`.
All 29 local original/manifest files were hashed before and after; all 27
manifest entries exist with their declared sizes. Originals/configs are unchanged.
No installer or new licence acceptance was performed.

One ordinary local CLI invocation used `--app=dark_reign2_demo --no-build
--wasm=build/wine-assembly.wasm --batch-size=100000 --control-stdin --frozen`,
with quiet logging, VFS log export and a final PNG. Exact arguments are in
`command.json`. After ping, a request to step 550 batches ended at batch 10:
the guest exited with code `-536870910` (`0xe0000002`); the Node harness itself
returned zero. This is a guest failure, not a successful 550-batch replay.

**First concrete blocker:** `dr2.log`, `vid_enumdx:1164`, rejects both Direct3D
HAL and RGB Emulation with "doesn't support mip mapping." It then reports no
hardware D3D devices and raises "Can't start hardware accelerated DirectX 7.0."
The reviewed `final.png` is a solid teal 640x480 frame, with no menu or mission.
The missing-shell32/symbol warning is separate from that explicit device rejection.
No menu input, mission transition, selection or movement was reached. No second
invocation, capability inflation, generic repair or alternate backend was tried.

Identity-only observation passed actual synchronous/asynchronous WASM execution,
shared 512 MB whole-memory read-only comparison and bounded retention through
10,001 late records before the original. All 124 actual-read identities and the
actual compiled-module receipt match after execution. Runtime took 4.714 seconds;
minimum sampled free disk was 2,306,859,008 bytes, above the required floor.
Evidence: `scratch/runs/20261101-dark-reign2-native-mission/` (compressed runtime
log, saved guest log, capture, command, identities and verification).

Next bounded action: review this exact mipmapping capability rejection against
the supported native renderer contract before authorizing any implementation or
backend change. No played mission, current control response, FPS, audio or
backend parity is qualified by this run. No test box was acquired.

### Exact native mipmapping contract (2026-11-01)

The rejection is an intentional capability boundary reflecting missing sampling
implementation. It is not fixed by the accepted DD4/DD7 surface-identity repair
`149286afd`, nor by the existing mip-chain allocation and upload code.

For the pinned original above, the D3D7 enumeration callback starts at
`0x00472860`. At `0x00472885` it loads its third argument, the 236-byte
`D3DDEVICEDESC7`, into ESI. It passes that descriptor to `0x00471cd0`, which
copies it to the candidate record at `this+0x54`. After checking
`D3DDEVCAPS_DRAWPRIMTLVERTEX` and `D3DDEVCAPS_FLOATTLVERTEX`, the constructor
executes `test byte [edx+0x60], 0x3c` at `0x00471d1a`. A zero result takes
`0x00471d24` and sets the unsuitable-device flag in bit 0 of `this+0x154`.
The callback checks this flag at `0x004728e1` and branches to its rejection
diagnostics, skipping the accepted-device count increment at `0x00472a00`.

The diagnostic repeats `test byte [esi+0x60], 0x3c` at `0x00472adc`.
Nonzero jumps to `0x00472b0f`; zero logs source line `0x48c` (1164) and
`"d3d : ! doesn't support mip mapping."` at `0x00472afd`. Offset `0x60`
is exactly `D3DDEVICEDESC7.dpcTriCaps` (+60) plus
`D3DPRIMCAPS.dwTextureFilterCaps` (+36). Mask `0x3c` accepts **any** of
`MIPNEAREST` (0x04), `MIPLINEAR` (0x08), `LINEARMIPNEAREST` (0x10), or
`LINEARMIPLINEAR` (0x20). It does not query `DDSCAPS_MIPMAP`,
`dwTextureCaps`, or the DX7 stage-filter MIPF bits.

Both HAL and RGB enumeration use `$d3dim_fill_device_desc7`; GetCaps7 shares
that builder. `$fill_primcaps` supplies `0xc3`, then the D3D7 builder adds
`MINFPOINT|MINFLINEAR|MAGFPOINT|MAGFLINEAR` (`0x03000300`). The resulting
triangle filter mask is `0x030003c3`, whose intersection with `0x3c` is zero.
HAL/RGB identity and device-cap differences do not change this filter field.

The resource and sampling contracts differ:

- `$dx_create_mip_chain` in `09a8-handlers-directx.wat` creates successively
  halved surface levels, linked through `DxObject.misc0`, to 1x1 or the
  declared count. GetAttachedSurface exposes those levels for Lock/upload.
- `$d3dim_device7_load_chain` in `09aa-handlers-d3dim.wat` copies matching
  levels up to the shorter chain, with a bounded walk. The rectangular Load
  path prevalidates the chains and scales the copy rectangle per level.
- `$d3dim_set_texture` stores one stage-zero surface slot. The native
  `$d3dim_draw_tl_triangle_textured` selects MAGFILTER (16), MINFILTER (17),
  then legacy TEXTUREMAG/MIN; only value 2 enables within-image bilinear
  filtering. It does not read MIPFILTER (18) to select a level. The span
  sampler loads width/height/pitch/DIB from that single entry and samples
  that image; it has no automatic chain traversal or footprint-based LOD.
- The GPU descriptor also exposes a single image and linear flag;
  `lib/d3dim-gpu.js` lowers its sampler with `mip: 0`. This is source review,
  not a GPU execution or parity claim. GL and D3D8/9 mip paths do not establish
  the native D3D7 contract.

A coherent generic implementation needs footprint-based level selection from
screen-space texture gradients (including perspective), correct stage/legacy
filter lowering, bounded chain handling and per-level sampling metadata.
Tests must use visibly distinct levels and verify actual rendered pixels under
minification and magnification before any corresponding capability is enabled.
This spans drawing paths and is outside this bounded diagnostic task. No
capability bit, renderer state, guest file, assertion or source was changed.
Startup remains blocked; no current mission, gameplay, FPS or audio is qualified.

Evidence: `scratch/runs/20261101-dark-reign2-mipmap-contract/`, including
aligned guest disassembly, string references, reviewed source identities and
contract findings. The preceding native-mission run supplies the original
capture/log/module receipt; its solid teal frame and mipmapping fatal log were
reviewed again. This task makes no new original-execution claim.

The gate opened only after Redline's fresh final records and 06:16:10 UTC
runtime/source/build release. No tests or note edits preceded that gate.
Existing `test-legacy-texture-filter-caps.js` passed 90 descriptor fields,
36 extracted sampling cases and six mutation negatives;
`test-legacy-final-mip-bits.js` passed 90 fields, 36 sampling cases and ten
mutation negatives. These execute extracted production WAT, not the full
shipped module. `test-legacy-mip-support.js` completed its 36 backend cases
but then failed an unrelated stale texture-operation assertion: expected
`0x3ff`, actual `0x0f` at line 124. That test is unchanged; no assertion was
weakened. No full-module regression or new mip implementation is claimed.

All 4,389 predecessor source identities, all 29 pinned originals/configs,
module `330b120d…` and region mirror matched before review. This documentation
change needs no new build and runs no original or installed callback observer.
No runtime PID/group, temporary runtime directory or test box was acquired;
box ID/state/expiry are N/A.

### Native mip sampling implementation (2026-11-01)

The generic native D3D triangle path now selects and blends mip levels from the
screen-space texture footprint. `d3dim_draw_tl_triangle_textured` lowers stage
MIN/MAG/MIP and legacy TEXTUREMIN/MAG separately. The rasterizer builds planes
for U=u*rhw, V=v*rhw and Q=rhw, then evaluates quotient-rule derivatives at each
fragment. Its isotropic footprint is the larger of the two texel-space gradient
lengths; LOD is log2 of that footprint. Lookup coordinates retain the existing
perspective-correct edge/span interpolation, including level-zero rounding.
No guest state, fixture configuration or backend selection is forced.

Legacy filters 3/5 choose the nearest mip, 4/6 blend adjacent mips, and 5/6 use
bilinear filtering within each image. Stage MIPFILTER selects NONE/POINT/LINEAR
independently of MINFILTER and MAGFILTER. An explicitly set NONE overrides a
legacy mip request, including when MINFILTER itself is unset. Magnification
uses MAGFILTER; minification uses MINFILTER even with mip selection disabled.

Mip successors must be live owned surface wrappers with successively halved
width/height, valid storage and a sufficient pitch. Traversal is bounded to
16 levels, stops at 1x1, and clamps to the last valid available image on a
truncated, missing or malformed chain. Each sampled level supplies its own
size, pitch, pixel format and palette metadata. Existing allocation and Device7
Load implementations are unchanged. Keyed mip filtering retains an explicit
named unsupported error; cross-level color-key coverage is not implemented.
Ordinary level-zero keying remains on its existing path. Endpoint reset clears
the new draw-scoped sampler guard even after an unsupported draw aborts.

Only the native **D3D7 triangle** filter descriptor gains the four legacy mip
bits plus MIPFPOINT/MIPFLINEAR: `0x030303ff`. HAL/RGB enumeration and GetCaps7
share that builder. With the GPU renderer selected, its triangle mask stays
`0x030003c3`, consistent with the unchanged single-image `mip: 0` descriptor.
Line and older device descriptors remain conservative. No GPU execution or
parity is claimed.

`flock /tmp/wine-build.lock bash tools/build.sh` passed. The new
`test/test-d3dim-native-mip.js` compiles the complete production closure with
boundary adapters, without substituting the draw or sampling implementation.
It passed 38 distinguishable pixel observations: magnification/minification,
nearest and blended levels, spatially varying perspective gradients, vertical
footprints, all four legacy mip filters, stage precedence, declared/partial/
malformed chains, invalid wrappers, per-level padded RGB565 storage, and native
versus GPU descriptor bounds. Complete checker-image comparisons preserve
level-zero point/bilinear pixels. Unsupported keyed mip requests and endpoint
cleanup have explicit negative assertions. `pixels.json` and the reviewed
`pixels.png` contact sheet preserve the rendered evidence.

Existing indexed-texture rendering, Device7 Load and software GL mip tests
passed. Device enumeration passed 16 nested version pairs, 96 allocation-balanced
cycles and 32 actual x86 callback cases; only the two assertions for the new
native triangle mask were updated. The extracted legacy tests now explicitly
cover the GPU single-image boundary; point/linear assertions and mutation
negatives remain. Filter-caps and final-mip-bits tests passed. The MIPLINEAR test
passed its 36 GPU sampling cases, then retained the pre-existing unrelated
texture-operation assertion failure (`0x3ff` expected, `0x0f` actual). That
assertion was not weakened.

The predecessor's fresh final/result and explicit runtime/source/build release
opened the initial gate; the implementation baseline was main `36983f7ec`.
Two bounded local CLI startups used the pinned originals without game input.
The second followed a proven endpoint-reset defect (a failing transient-state
assertion before the fix) and loaded the final 2,026,995-byte production module,
SHA-256 `dd43e4a6624d2449d7133b731d687c32530f7fcf0041a69ba71a09f78c09aaf4`.
It exited normally after 550 batches in 17.800 seconds. The reviewed 640x480
capture shows the rendered mission-selection menu with Demo Mission 1, Normal
difficulty and Load Mission. The guest log accepts Direct3D HAL and reports
mipmap/mipfilter support; the exact mipmapping rejection is absent. No later
fatal startup rejection appeared within this bound. No mission was launched;
this establishes startup progress, without gameplay, audio, FPS or full-suite
qualification.

Evidence is in `scratch/runs/20261101-dark-reign2-native-mip-implementation/`.
The validated read-only observer exercised actual synchronous/asynchronous
module execution, preserved the entire shared 512 MiB memory and clock
identities, and bounded late-event retention. The actual loaded module, 141
runtime source reads, 4,392 source/build/test identities, all 29 pinned originals
and the 27-entry fixture manifest matched. Both startup processes/groups have
exited; no watcher, temporary runtime directory or test box remains owned.
The final run's minimum free disk was 2,436,890,624 bytes. Runtime/source/build
ownership is released with the final evidence and publication record.

### Native mission gameplay and ordinary selection (2026-11-01)

One bounded local CLI run now reaches **Demo Mission 1 gameplay** and responds
to ordinary mouse selection. The reviewed batch-1677 capture shows terrain,
soldiers, the objective “Eliminate Rumblers and Sky Sweeper tower,” 10,000
resources, command bar and minimap. This follows actual mission loading and
the opening cinematic; neither of those earlier stages is counted as gameplay.
The guest log independently records
`PreOpenMission: [missions\demo][Demo Mission 1]`, then SimInit and Sim.

The mission-selection menu was confirmed at batch 550. The first absolute
mouse move established the native DirectInput reference point without moving
the game's own cursor, so the first balanced click opened the difficulty list.
A normal relative mouse movement of (-8,+72) visibly placed the cursor on
Load Mission. The next ordinary button down/up was dispatched at batches
717/727 and started loading. Normal difficulty stayed selected. Reviewed
neutral checkpoints show Generating Environment (877), Populating World
(977), a black transition (1077), the cockpit/base cinematic (1177–1577),
then the mission HUD (1677). No guest state, configuration or backend was forced.

Right-arrow down/up reached DispatchMessageA at 1677/1718; the captures at
1677/1717/1757 show changed camera framing. Since the intro may still have
been settling, this run does **not** isolate camera causality. Instead, an
ordinary mouse drag supplies explicit mission input proof. Its native
down/move/up dispatches occurred at 1759/1761/1766. The before (1757), held
(1766), released (1771), and settled released (1796) captures show the drag
rectangle followed by selection brackets and health bars on five soldiers
and one vehicle, plus Guard/Explore commands. All observed scheduled, pending,
cross-thread and renderer queues were empty after consumption. The final PNG
was also reviewed and preserves that selected-unit view. No unit movement,
mission completion, audio, FPS, GPU parity or full-suite claim is made.

The initial scratch-only gate opened after Redline worker `01a19602-3826`
produced fresh final/result records and its 07:57:36 UTC explicit
runtime/source/build release. Actual current-main baseline was
`0da33e84b1cd2f26cd49d89e29e36cb4943e5185`. All 4,392 accepted inputs,
141 predecessor runtime reads, module and region mirror matched the accepted
`d86935e82` build, so that complete build was reused. The actual loaded
2,026,995-byte module was
`dd43e4a6624d2449d7133b731d687c32530f7fcf0041a69ba71a09f78c09aaf4`.
Post-run verification matched 142 actual runtime reads, every source/build
identity, all 29 pinned original/manifest files and all 27 fixture entries.
The read-only observer passed actual synchronous/asynchronous execution,
whole shared 512 MiB memory comparison, clock identity and emitted late-10,001
retention validation before the original ran. No source or test was changed.

Evidence: `scratch/runs/20261101-dark-reign2-native-mission-input/`, including
the exact command, normal control stream and supplemental ordinary stdin
controls, reviewed captures, input-consumption records, saved guest log,
identities and verification. The single CLI process exited zero after requested
quit at batch 1796 and 327.256 seconds; no second original was needed. Startup
free disk was 2,417,684,480 bytes and minimum sampled free disk was
2,347,634,688 bytes.
Owned runtime/driver/observer/watcher PIDs and the runtime process group are
absent; no new runtime temporary directory or test box remains (box ID,
state and expiry N/A). Native rendering only; GPU mip support remains absent.

### Ordinary selected-unit movement order (2026-11-01)

One further original Demo Mission 1 run demonstrates **selected-unit movement
following an ordinary movement order**. It reproduces the accepted menu,
loading, HUD and six-unit selection setup, then keeps the camera controls
released throughout the comparison. The bundled `readme.rtf` documents
Shift-M as Move. Shift and M down reach DispatchMessageA at batch 1901;
both releases reach it at 1906. With the game's cursor visibly on open tiled
terrain near screen (200,260), ordinary left-button down/up at canvas
(192,332) dispatch at 1911/1921. The canvas/game-cursor offset is confirmed
visually, not inferred from coordinates alone. All observed scheduled,
pending, cross-thread and renderer queues are empty after consumption;
guest post-queue and button-state coverage remain unknown.

The matched **no-order interval** is 1801–1901, with captures at offsets
0/10/15/40/100. The selected five soldiers and vehicle remain in their
original arrangement near the center. The order comparison preserves before
(1901), command-ready (1911), held (1921), released (1926), settled released
(1951), and interval-end (2011) PNGs. Its click interval uses the same
0/10/15/40/100 checkpoints. Held/released frames still show the original
positions; by 1951 the selected group is visibly displaced left over the
ground tiles, and by 2011 the vehicle and several soldiers have moved farther.
For example, the selected vehicle moves from approximately (352,288) to
(278,239), then (180,225). This is translation of the rendered unit and its
selection marks, not merely the appearance of selection brackets.

The overhead pipe, pillar, crates, right-hand ridge and unselected foreground
soldier preserve their screen locations. A bounded ±3-pixel registration of
pillar/ridge/crate patches finds its best match at (0,0) for the neutral end,
settled movement and movement end; mean absolute byte differences are
0.123/0.204/0.252, versus at least 3.74 for the next-best translation. Small
lighting/animation differences remain, so the images are not byte-identical.
The stationary neutral interval, consumed command/click, subsequent selected
group displacement and fixed world landmarks distinguish the response from
camera motion, selection effects and the prior uncommanded behavior. This
qualifies attributable movement, without asserting exact path length or
arrival of all six units. Later released captures at 2071/2171 retain the
view; 2171 also displays “Guardian has been destroyed.” No hostile impact,
combat outcome, mission completion, audio, FPS, GPU parity or full-suite
qualification is inferred from that message.

Evidence: `scratch/runs/20261101-dark-reign2-unit-movement/`. The original
Outcast launcher's interruption required the coordinator's explicit gate
rebind to recovery worker `01a196f6-9bc8`. Its fresh launcher final/result and
12:07:46 UTC runtime/source/build release opened the gate at 12:08:22.
Actual gate/prelaunch baseline was main
`84358006a197266af7bb1f17ebf80de605d5d736`. All 4,392 accepted build inputs and
141 predecessor reads matched, allowing reuse of the accepted complete build.
The actual loaded module remains
`dd43e4a6624d2449d7133b731d687c32530f7fcf0041a69ba71a09f78c09aaf4`.
All 4,444 current source/build/test identities, 29 original/manifest pins,
the complete 28-file extracted tree, 27 manifest entries and recovery manifest
match after the run; all 142 observed runtime reads match their files.

The exact observer passed actual synchronous/asynchronous execution, whole
shared 512 MiB memory comparison, native/host clock identity and emitted
late-10,001 retention validation. Coverage is synchronous readFileSync and
complete closed descriptor reads up to 24 MiB; asynchronous, streaming,
incomplete/open and oversized descriptor reads are not covered. Records flush
at normal exit; runtime WebAssembly compilation identity is not evidence of
compiler-source reads. Twenty PNGs pass chunk CRC and full IDAT/row decoding.
The sole original exited zero at batch 2171 after 216.184 seconds; sampled
runtime free disk stayed above 2,240,622,592 bytes. No second original, tracked
source/helper/test/config/registration/backend edit, synthetic state or test
box was used. Owned processes/groups and new runtime temporary directories
are checked in the run cleanup record; local box ID/state/expiry are N/A.

### Current-main blank-GL investigation (2026-12-11)

Fresh evidence is in `scratch/runs/dr2-current-white-20261211T3548/`.
The registered `dark_reign2_demo` uses Direct3D 7; `--headless-gl` selects
its WebGL GPU-stream executor, rather than a guest OpenGL API. Historical
native-mip, WebGL-mip and selected-unit results above are not current proof.

The 27-entry registered manifest initially lacked seven shipped files,
including the shell and mission packs. They were restored from the original
IA archive, SHA1 `0e58ef5409e5ba006e072633083b2354b7e8e1a8`, after checking
for an existing archive. Cabinet membership includes the empty settings and
shipped profile; no guest state was fabricated. `media-complete.json` pins
all entries; `recovery.txt` records the source and extraction recipe. The
download and temporary cabinet copies were removed after recovery.

On the existing display, the fresh default original first stalls at batch
5981 while creating its native drawable. A native V8 sample identifies
`recvmsg` under GLFW's `waitForVisibilityNotify`/window creation. There are
no D3D draws, texture uploads or shader programs at that boundary. The
wrapper's `visible:false` option is ignored by provider GLFW 7.3.1, whose
constructor unconditionally hints VISIBLE=TRUE. Set VISIBLE=FALSE in the
existing pre-window callback so headless contexts actually remain hidden.
The new bounded real-native regression fails against the old implementation
(timeout on the existing display; explicit visible=1 on a fresh display)
and passes with all 16 literal red/green RGBA pixels after this change.

That correction passes the context boundary, then the original fails at
batch 18230 because the existing display does not resize its first drawable.
A raw GLFW control stays at 1x1 after requesting 640x480 there. The identical
provider/control on a fresh task-owned Xvfb display reaches 640x480 at once.
No resize implementation change is justified by that difference. Both failed
guest scopes were closed and their endpoints were not reused. The correction
is a native headless-window contract repair; by itself it does not establish
the corpus report's white-frame cause or original gameplay success.

The producer investigation then reproduced the corpus-style **white final
CLI capture** (its chooser selected DX slot 9), while direct reads of both
the owning GL default framebuffer and render target were literal opaque
black. A chooser-selected surface is not independent proof of the displayed
front buffer. The important observation is that the producer stopped issuing
frames: at 50,000, 60,000 and 80,000 default batches the executor stayed at
37 draws, 49 uploads, one program and one present, with zero GL errors.
The default run exited normally on requested quit. Its guest log had reached
shell SimInit, and the main thread repeatedly executed Miles PCM mixing.

The fresh selective API trace shows **eight 720-byte DirectSound Locks per
GetCurrentPosition cycle**, in 4,801 consecutive main-thread cycles. A bounded
read-only host observer records 5,677–5,821 retired main-instance blocks per
cycle (median 5,756). The 44,100-Hz, stereo, 16-bit stream produces 5,760 bytes
or 32.65 ms per cycle. At the old default 5,000 blocks/s, that refill costs
1,151.2 guest ms; it cannot catch the advancing DMA cursor. This is producer
starvation, not a stale mip capability rejection or a shader failure.

Register `cliCpuBlocksPerSecond: 500000` through the existing generic service
clock policy, paying the same median refill in 11.512 ms. No clock flag,
clock mapping, audio disable, cap override, guest patch or renderer fallback
is used. The new capacity regression drives the real headless voice cursor
from the paid service ledger: the old registration fails, 150,000 blocks/s
also fails, and the registered CPU catches the cursor while charging all
5,756 blocks and adding no paused time. The fixture has no PE loader call.

The first default run after this change reaches the original Demo Mission 1 /
Normal menu at batch 40,000: 7,103 draws, 92 presents and zero GL errors.
An ordinary balanced mouse click subsequently starts the original mission;
the guest log records `PreOpenMission: [missions\\demo][Demo Mission 1]`.
Incoming SIGTERM terminated the live game, its private display and the build
shell together at 19:03:19 UTC, before their own deadlines. Sender is unknown;
terminal receipts report no leaked tracked processes. The selected loading
capture is retained, and this interrupted scope does not prove unit input.

A separate fresh ordinary scope then completes the bounded route with the
same original media and published-main module `7c4477ae03f996c6ea0865f5c08aeba61a5c2497539dfb9b43174d8c6c1c08e5`.
The original menu is visible at batch 40,002; balanced ordinary mouse input
starts Demo Mission 1 at 41,598. Loading and the opening cinematic advance to
the actual mission HUD, soldiers and vehicles at 151,502. A subsequent drag
is dispatched at 162,048 (down), 162,547 (move) and 163,212 (up). The reviewed
164,002 capture shows selection brackets and health bars on the soldiers and
vehicles, plus Guard/Explore commands; the before capture has none. Owning
WebGL counters reach 17,270 draws, 262 uploads and 562 presents with zero GL
errors. The process exits zero on requested quit at 164,002; its native scope
and the task-owned Xvfb both close without tracked leaks. This is fresh
menu-to-unit-input evidence, not reuse of the historical selected-unit run.

The final input-state query omitted its required id and returned an error;
no empty-queue claim is made. Input dispatch logs and the visible selection
response establish consumption. This task does not establish movement,
mission completion, audio fidelity, browser behavior or rendering parity;
the opening camera also shows visibly incomplete scene geometry. The white
startup report is resolved for the registered default CLI headless-GL route,
with those limits retained. The final Node 24 locked full build and focused
clock, real-native hidden-window/pixel, existing GL and LoadPe-caller checks
pass. Original failures and the interrupted build are retained separately.

### Remaining opening geometry: guest/GL boundary (2026-12-11, task 3568)

Evidence: `scratch/runs/dark-reign2-intro-geometry-runtime-fix-20261211T3568/`.
The hidden-window and registered 500,000-block CPU repairs above remain intact.
No runtime code, guest file, setting, clock policy, thread policy or renderer
was changed. The fresh registered default original uses the same module SHA
`7c4477ae03f996c6ea0865f5c08aeba61a5c2497539dfb9b43174d8c6c1c08e5`.
Ordinary balanced menu input starts Demo Mission 1 / Normal. The selected
92,002 and 101,502 captures read the owning WebGL executor canvas, not the
CLI surface chooser. The latter is byte-identical to the earlier sparse
opening view; its last owning present was at batch 100,313.

A read-only API-entry observer and GPU-stream observer delimit that present.
The original calls `IDirect3DDevice7_DrawIndexedPrimitive` 24 times, on real
thread 1, with triangle lists and FVF `0x1c4` (XYZRHW, diffuse, specular,
one texture coordinate set; stride 32). Every index is in bounds. All indexed
positions are finite, have positive reciprocal W, and already lie at
`y <= 268.807923` in the guest-supplied transformed vertices. The 22 emitted
GPU draws expand to exactly the original indexed vertex bytes, including
positions, colors and texture coordinates: 1,039 triangles, fixed POSITIONT
vertex processing, full color masks, culling NONE and zero per-draw GL errors.
The other two calls each contain 64 triangles entirely at
`z = 1.006089..1.007518`, beyond the far plane; their omission is consistent
with the shared TL depth clipper. They also supply no lower-screen geometry.
World/view/projection or lighting cannot restore missing lower geometry in
these already transformed, precolored draws. Recorded raster, texture/sampler
bindings, layouts and constants are retained with the vertex/index evidence.
This excludes GL culling or a lost/reordered vertex expansion as the cause
of the large empty lower region in this specific frame. It does not establish
that the guest's software transformation or intended scene is correct.

The independent literal native GL control uses its own shader and hand-written
triangle, with nonuniform positive W, far-plane equality, both windings with
culling disabled, nearer/farther depth overlap and near/far rejection. Its
literal pixel assertions pass without using game geometry or expected art.
The relevant primary contracts are OpenGL 2.1 sections 2.12, 3.5.1 and 4.1.6
([Khronos specification](https://registry.khronos.org/OpenGL/specs/gl/glspec21.pdf))
and Microsoft's definition of
[transformed XYZRHW vertices](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dfvf).
This is a passing control, not a RED/GREEN repair or proof of Windows parity.

No demonstrable generic GL contract fault was found, so no implementation fix
is justified. The incomplete opening geometry remains an **unqualified visual
difference**. A real Windows VM run of the original demo with default shipped
settings, Demo Mission 1 / Normal, through the sparse opening camera and next
transition is requested. Intentional scene geometry, rendering parity and an
upstream emulator fault remain UNKNOWN until that reference exists. No deeper
mission, movement, additional units or combat route was attempted.

The first display scope and its replacement received incoming SIGTERM from
an unknown sender before their deadlines; the dependent first original closed
with XIO/exit 1, and the later dependent scope was terminated and retired.
A separate preload attempt failed with observer recursion; another completed
but produced no raw vertices because of an observer buffer mistake. These
failures are retained and are not acceptance evidence. The final fresh scope
owns its Xvfb in the same native-supervise process scope and exits zero on
requested quit at 101,502, with no tracked leaks. No endpoint was reused after its failure was known.
Node 24 locked full builds pass, as do the existing registered CPU, native
hidden-window/pixel, fresh GPU depth (six executor runs), GL-error handling
(78 checks) and LoadPe-caller checks. No new tracked test or runtime source
change was made, and no benchmark box was created.

### Browser owned-unit movement observation, custody UNKNOWN (2026-12-13, task 5244)

Evidence: `scratch/runs/dark-reign2-browser-first-owned-unit-movement-20261213T5244/`.
The sole original browser scope visibly responds to one player-issued ground
order, but **does not qualify as a clean run**: its launcher returned 143 before
the fixed 12-minute deadline, with no native-supervise receipt, recorded sender,
Chrome EOF or Stop/render/audio acknowledgement. Those missing values remain
null. The Stop control file was written before discovering the failed launcher;
no endpoint was contacted after discovery. Verified surviving Chrome PID/start
identities were terminated with a separate finite cleanup guard and are absent
or terminal in `manual-cleanup.json`; the private profile was removed. Further
original runs are parked. This does not explain the earlier DR2 or SimGolf
unknown SIGTERM senders, and changes no global custody or watchdog policy.

Before launch, all 28 installed original files matched members recovered from
DarkReign2.zip byte for byte; the registered 27-file manifest was complete.
`media.json` records every file hash, the manifest, original archive URL, size
34,477,173 and SHA-1 `0e58ef5409e5ba006e072633083b2354b7e8e1a8`.
The exact license identity was recorded under the existing authorization;
there was no new installer, term acceptance, substitute media or game patch.
All original media hashes matched again after the run. The browser served
published source/compiler pins at `7369993885fb41ba9229c8e3dfe82823818d092e`,
whose relevant runtime bytes matched prelaunch published `2bd3041d4`.
Canonical module SHA-256 was
`3929c59921b0a1820da220be89352d40ca3633a96f6686125df7a56233474553`.
The physical shared build containing foreign frozen WIP was not used;
`pins.json`, `published-prelaunch.json` and `foreign-relevant.diff` retain the
distinction. This predates the later MainExitThread5232 publication.

A compact authored PE first qualified actual Chromium trusted balanced mouse
and M-key input, public guest message/key-state results, current composed
geometry, consumed messages and an empty renderer queue, with actual TIDs
1 through 16 and checked LoadPe entry. The first authored scope's receipt
writer failed with a ReferenceError after collecting results; that failed
scope closed separately. The corrected fresh `control-final` passes and exits
zero with native custody and EOF. An initial original launch guard failed
before launching any emulator; correcting its control-result path preceded
the single original scope. These helper failures are retained, not hidden.

The original used the registered defaults, fresh private VFS, 512 MiB Worker,
`defaultViewport:null`, and unchanged clock/audio/renderer settings. Actual
WebGL context creation failed and the default route logged **software executor
fallback**; the requested `webgl` field is not evidence of GPU rendering.
Ordinary public menu controls selected Demo Mission 1 / Normal and traversed
loading and the cockpit/ground introduction to the tactical HUD and live
units. A single Guardian acquired its selection bracket, cyan health bar and
Guard/Explore commands. Neutral frames held its position before the order.
One balanced ordinary ground click on visible empty floor produced consumed
WM_LBUTTONDOWN/UP on owning TID 1. The released capture still had the mouse-up
queued; the subsequent reply and settled/later neutral samples had queue,
mask and buttons all zero.

The selected Guardian's health-bar left edge moved from page x=423 to x=283
(y=515 to 516), remained there in the later fresh composition, and left its
previous floor location empty. Five static terrain patches each best matched
at zero translation in a bounded ±3-pixel comparison, supporting a unit move
rather than camera scrolling. `movement-analysis.json` records these public
PNG scalars and composition times. Named idle, selected, destination, released,
settled and later-neutral frames retain the visual evidence. No second ground
order, additional selection, combat episode, construction or mission completion
was attempted. This is a causal movement **observation with failed custody**,
not full browser acceptance or a new emulator fix. No production code changed.

The opening-art Windows reference 4374 remains pending. This task neither
continued the 3568 geometry investigation nor established intended art, GL
parity, audio fidelity, native Windows/CI parity or performance. No benchmark
box was created (box identity/state/expiry/Stop receipt all null).
