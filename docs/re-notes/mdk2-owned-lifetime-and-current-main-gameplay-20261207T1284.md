# MDK2 detached lifetime and current-main loading, 2026-12-07

Evidence: `scratch/runs/mdk2-owned-lifetime-and-current-main-gameplay-20261207T1284/`.
This is Windows 98 emulator compatibility and ordinary guest-input engineering.
No guest code, Lua, memory, media or launcher configuration was patched.

## Historical lifetime investigation

The actual 1264 second launcher ran attached to tool session 6747, created
at 13:50:25 UTC. It was never polled afterward. Its outer controller recorded
incoming SIGTERM at 14:01:36.532 and a successful forwarding attempt; the
native receiver recorded the same millisecond, before its own deadline.
These records establish the attachment and upstream cancellation boundary,
but **do not identify the original sender or prove tool-session termination**.
The accessible ops watchdog event log ends at 08:41 that day; an unprivileged
journal query supplied no matching event. No sender attribution follows.
`lifetime-inspection.json` records exact source/receipt hashes and limitations.
No maintained supervisor defect was causally demonstrated or patched.

The fresh scratch launcher uses the maintained process-group / available
`setpriv --pdeathsig KILL` layer. Its detached keeper has PPID 1 and its own
PGID/SID, independent finite runtime and cleanup deadlines, and a separate
finite watchdog. Original, outer and keeper stdout/stderr are joined through
gzip completion and fsync. Board watchers and watchdogs are stopped and joined.
This removes a tool-cell parent from the fresh scope without claiming the
historical sender was that parent.

## Source and current main

Pinned Git main is `1f071a6dcb4c8695db42d7b3186162af701060e3`.
The in-memory Git-only loader supplies all 6,152 recorded source blobs and
153 WAT compiler inputs, including inherited runtime sources in Node workers.
The freshly compiled canonical module is 2,645,132 bytes, SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
At first original admission, actual HEAD was `e123cf051dbce3beba95cb9c1311c252264de18d`;
the recorded pre-spawn diff found no runtime-source changes from the pin.
Foreign WIP was excluded, preserved in place, and recorded as a binary diff.
This is not a full shared-working-tree build qualification.

The already recovered 86,442,069-byte source installer still matches SHA-1
`981cd1f0774c6dae690cdf97bf08d975a43f8e81` and SHA-256
`2e79797c00038b3c02f9536c5e9cd1e32f13950557b4a59db970bdaf0bbac25f`.
All 26 original payload files remain byte-identical to the authenticated
1264 Minimum/english extraction comparison. The inventory, original executable
and separate 88-byte launcher configuration retain their recorded hashes.
No media was replaced, re-extracted or copied. The registered route runs
`mdk2Main.exe`, guest working directory `c:\mdk2demo`, relative original assets,
software OpenGL, cooperative threads and a 20-ms batch clock.

## First fresh original

Latest Heroes owner h31280 was observed RELEASED before slot 2 admission at
14:16:24 UTC. The actual memory is 536,870,912 bytes with no registry bigMemory
flag: one global weighted slot, with a finite 900-second admission and native
runtime envelope, no preemption, and a sampled 1.53-GB free-space guard.

The original reaches frozen title at 780, reviewed unlocked New Game at 1000,
and reviewed Medium at 1085. Only balanced ordinary WM VK13 edges select and
confirm it. No VK28 scan-code typo is repeated. Four edges have ordered native
dequeue and DispatchMessage evidence. The corrected passive observer records
36 actual pressed and 60 released Enter returns across the observed intervals.

**Correction to 1264's poll counts:** its audit counted raw DirectInput
physical-query `-1` as positive because it was nonzero. That return requests
the fallback; it does not prove a key is down. Its reviewed Medium image and
menu transition remain evidence, and all old files remain unchanged. The new
observer pairs the actual native fallback `peekAsyncKeyState` return, adds no
polls, and distinguishes pressed from released. Authored return-preservation
and no-extra-poll checks pass.

After Medium confirmation the native level becomes `l1`. At 1705 the selected,
personally reviewed frame shows the original HECTIC loading comic; native
scheme is game, pending scheme game, loadFlag 1. No actual world, movement,
jump, fire or encounter consequence is established.

The scratch controller then reaches its explicit 790-second adaptive-wait
guard. It closes the scope with `finite adaptive deadline`; CLI shutdown exits
zero but **ordinary Quit is absent**, and controller/native/outer status is
failure. The attempted later plan submission was refused locally after reading
the closed receipt, before any plan write or endpoint contact. No stale endpoint
is contacted. All first-scope output streams have EOF/gzip/fsync receipts and
native tracking reports no leak. There is no unexpected incoming signal in
this fresh scope; that does not retrospectively explain 1264.

## Later finite admission scopes; no second original

The separately detached next launcher has a 300-second finite admission wait,
900-second native envelope and independent finite watchdog. It rereads the
latest Heroes OWN/request before admission and fails closed when uncertain.
The corrected driver retains every command and ACK durably, uses the already
tested menu route, and returns through normal Quit at its finite wait limit.
It neither extends the native envelope nor restores old state.

That queue closes at 14:36:30 UTC with status `queue-timeout`, exit 75 and
no slots or native original. Latest owner h31300 is pending. Its pair is
subsequently admitted at 14:36:48, so one separate final 30-second admission
scope is prepared for the still-unused second original. It also fails closed
and expires at 14:38:01 without acquiring a slot or launching an original:
the priority scope's completed native fixture receipt makes its state uncertain.
The later Heroes note confirms its fixture failed before any original and
a fresh preflight remains pending. Neither closed queue is extended or reused.
Both keepers, native launcher children, board watchers and watchdogs close;
their stdout/stderr EOF/gzip/fsync receipts are retained. The corrected second
game driver is **not executed against an original** and is not qualified as a
successful normal-Quit or gameplay result. Total actual originals: **one**.

Remaining blocker **MDK2-CURRENT-MAIN-GAMEPLAY-AFTER-LOADING-20261207T1284**:
the actual original reaches loading comic but no responsive world; the first
scope ends at its own adaptive guard without Quit, while later fresh admission
fails closed on the current Heroes priority request. No causal emulator defect
or unexpected signal in the fresh original is established. The historical
1264 incoming signal's original sender remains UNKNOWN. A separately authorized
fresh original must continue from ordinary loading to world movement/jump/action
and encounter consequence, then produce ordinary Quit and the release evidence.

## Release limits

Nine maintained menu/relative-input checks and six maintained native lifetime,
sender-audit and bounded-controller checks pass against the pinned Git sources.
There is no production code change or full working-tree build claim.

The unique per-app entry is preparation only; measurement admission is refused.
CPU and FPS are null, with no promotion. Responsive gameplay, a quiet current
gameplay save, strict full-memory/all-globals/all-instances/all-19-host-parts
restore, complete input-bearing FULL WARP with presentation denominators,
repeated V8/SpiderMonkey quiet-box CPU, browser input/audio and render/distribution
parity remain unproved. No snapshot, WARP, full-memory hash, heavy capture,
timed benchmark, Wine or worker spawn occurred. No temporary box was created:
box ID/state/expiry/create/delete/stop receipt are all null.

Git is the source archive; exact Git/source/media verification, relevant foreign
diff, owned new-file patches and recovery checks accompany the selected evidence.
Old failed scopes and protected rejected actions AND parts remain untouched.
`result.json` is written last.
