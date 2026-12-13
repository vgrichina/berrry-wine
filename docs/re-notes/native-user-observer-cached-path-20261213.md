# Native USER observer cached-path fixture (5160)

The maintained `test/test-native-user-causal-observer.cjs` failed because its
PM_NOREMOVE setup no longer selected the private pending-input cache. This is
fixture drift, with no reproduced production observer loss. Production USER,
Worker integration, observer, consumption receipts, callbacks and clocks are
unchanged.

The exact published baseline was `0146c22b15049ba241caada67f08b64d4c47e6e8`,
Node 24.18.1, using the full Git-backed production compiler closure plus the
unchanged test's exports and the actual `lib/guest-worker.js` Worker. It failed
`real cached native path`. Its retained trace has 22 ordered native records,
three host polls and 46 broker requests: the first peek emits admission and
return, the repeated peek/removal emits begin/return without event 5. The
private pending-input word was already zero. Full failure detail and module
are retained in `scratch/runs/native-user-observer-cached-path-root-cause-20261213T5160/`.

Commit `52325f85485972c05718140d2a3f2b71144bbfd8` deliberately moved ordinary
nonremoving input into the shared owner FIFO to prevent a forwarded newer edge
from overtaking it. The shared input selector handles subsequent reads before
Get/Peek's private-cache branch. That behavior explains this failure without a
lost event: event 5 describes entering the private pending-input branch, not
all repeated MSG retrieval. The old setup fabricated HWND `0x3333`, a procedure
address, focus and startup phase. `wnd_table_set` does publish creator TID 1,
so missing creator metadata was **not** the cause. The handle was nevertheless
never issued by CreateWindow, and the fixture had no loader/public initialization
or explicit condition keeping a message in the private cache.

The repaired fixture loads the existing authored PE with a checked signed
load result, initializes real register/cache arenas through `init_thread`, and
resolves USER APIs through GetModuleHandle/GetProcAddress. It creates a native
STATIC window with CreateWindowExA, verifies IsWindow and the public creator
TID, sets foreground/focus through USER and drains startup through public
PeekMessage. Get/Peek run through the loader-resolved x86 thunks with allocated
MSG/stack storage and actual stdcall returns, rather than calling handlers on
a fabricated register frame.

An ordinary-FIFO case checks repeated nonremoving peeks, one host poll, exact
MSG payloads, removal and filtered-key retention. It independently verifies
that this route emits no private-cache event 5. Private-cache cases fill the
64-entry owner ring using public PostMessage, then exhaust real allocations
through the supported `guest_alloc` harness export. The export is an allocator
pressure seam, not a replacement allocator or a write to allocator authority.
A real failed 28-byte allocation proves overflow cannot retain another entry.
USER therefore keeps its own pending input by its existing failure path. The
fixture neither writes that cache nor bypasses the FIFO. All 64 unrelated
posted messages remain unconsumed. Owned pressure allocations are released
where the owner remains live; retired/replaced cases end with their process.

The original cached-hit, matching USER end before return, no-later-endpoint,
no-repoll, PM_REMOVE, filter, GetMessage, fixed 30-second expiry, cancellation,
retirement, reinitialization, native/output overflow and default-off assertions
remain. Cached Peek and GetMessage both run before a native 300-million-iteration
busy loop. Readers require event 5 and the matching owning USER end (same TID
and API, EAX 1, no yield), in native sequence, while the call is still pending.
Atomic record publication words are checked during concurrent retained reads;
those reads issue neither Worker commands nor broker requests and never renew
the deadline. Public GetTickCount still returns the published guest tick.
Default-off and enabled cases issue identical broker-call sequences.

The observer SAB is **trace output, never a consumption receipt**. Actual MSG
payloads and API return/stack results are checked separately. Neither an event-5
observation nor an API-end trace substitutes for the production input receipt
protocol or proves a guest callback completed.

Each matrix case now runs in its own finite child process and joins its actual
Worker before physical process closure. An earlier combined-process matrix
closed with flock exit 137, no supervisor deadline/disk trigger and no tracked
leak. The underlying kill cause is unknown; it is not labeled an emulator
regression or a successful test. No endpoint from that scope was reused.
Successive 512 MiB Memory lifetimes now have process boundaries instead of
relying on prompt garbage collection. Lock-denied attempts started no fixture.

The final validation and causal mutation results are recorded with module and
source hashes in the run evidence. This task does not replay Hock, inspect its
private hit rectangle, resolve its historical SIGTERM, or establish Win98 plain
RET behavior. Hock 4128 and pending real-Windows reference 4614 remain unchanged.
There is no original-game, browser, Windows parity, performance or deployment
claim, and no Boat box was created.

Validation used Node 24.18.1 and immutable production Git graph
`e8c6a7c71336b877f6e86643b29af816a3207351`: all 27 finite actual-Worker cases
passed, including initialized TIDs 1–16 and distinct endpoint identities. The
final test's extra exports rebuild byte-identically as module
`8a83ab92f1d339455f1d8e373192143713527751777f7aba9bc49159ff8893e1`.
The locked canonical full build passed; its retained module is
`8849b026cedb091f60fd2c732764dbaedc74ef7ba0d7e85fa08bc4d8ca3422d7`,
and all 160 recorded compiler inputs match that Git graph. Twelve focused
observer, Worker, receipt, routing, clock, retirement and LoadPE checks passed.
The foreground-thread neighbor uses its unchanged assertions and supported
prebuiltModule injection from that published graph: an initial live-tree compile
had encountered another worker's incomplete GlyphIndices helper. That earlier
compile failure is retained, not counted as a pass.

The unchanged `test/test-input-retrieval-order.cjs` fails at its extraction seam
`shared_post_queue_enqueue_observed`; its seven relevant inputs match the
published graph. It remains outside this fixture repair. An initially mistyped
LoadPE-test filename was corrected and the actual classifier test passed.

Run-only causal controls restore the exact old fixture (red), drain the full
public ring before arming while using the byte-identical final module (red),
remove the completed-native-call drain doorbell (red at matching USER end), and
remove both private-cache event-5 sites (red at cached hit). The latter two
modules retain identical structural ABI and change respectively one and two
function bodies. No mutation was applied to the shared production sources.
