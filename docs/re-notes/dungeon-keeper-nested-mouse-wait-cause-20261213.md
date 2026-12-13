# Dungeon Keeper: actual nested GUI returns and bounded early ledger (4704)

Run: `scratch/runs/dungeon-keeper-nested-mouse-wait-cause-20261213T4704/`.
Guest callbacks and read-only synchronization samples are Windows 98 emulator
compatibility work, with no host input capture or external target.

**The authored public nested GUI path, compact early-acquisition ledger and
extended controller custody passed. Exact nested deadline/release eligibility
remains unqualified, so there was no original launch, move, LEFT or core fix.**
The original synchronization-unavailability cause and holder remain UNKNOWN.
The earlier raw Wait5 result 258 does not itself establish a kernel defect.

The canonical checked PE creates an actual unnamed semaphore with initial and
maximum count 1. Real `CreateThread` instances execute TIDs 1..16. Each acquires
the token before a display-like callback, makes a public synchronous USER call,
and performs a 5 ms wait inside its guest procedure while the outer token is
still held. The executed control uses `SendMessageA(EM_GETCHARFORMAT)` with a
valid authored buffer: this handler calls the recursive sender. Plain
`CallWindowProcA` tail-calls guest code without increasing recursive depth on
this implementation and was not substituted as nested-wait evidence.

All eighteen callback paths observed recursive depth 1. They sampled actual
EAX/PC after the wait returned, then the method RET16, WNDPROC RET16/public-send
continuation and display RET20, with independent stack-cleanup checks. API log
exit is not used as guest-return proof. The sixteen outer-token-hold waits
timed out normally. Two additional public races reverse waiter/releaser TIDs
1 and 2, using guest Sleep(0) and Sleep(20). Their releases are not labelled
before/after the exact deadline from those requested durations.

The early observer is installed through Worker initialization before the
fixture's first creation. Creation return identifies the new handle and
generation; actual constructor return verifies the field association before
the first acquisition. Its separate HOST SAB retains creation, first acquire,
first frame, current unmatched candidate and accounting counters. Completed
balanced cycles are suppressed with counts rather than replacing retained
records. The compact control includes 300 additional successful public
wait/release cycles: 337 actual wait returns, 320 successful acquisitions and
320 releases, final accounted count 1, eighteen frame starts, and 52 retained
records of the unchanged total cap 256. Overlapping cross-Worker intervals
explicitly make holder history UNKNOWN. A semaphore row is never treated as
an OS owner field.

The original startup configuration and controller extension are prepared but
unexecuted. They select creation through actual continuation `4d7591`, field
`7614e8`, constructor caller `4cf8fe`, and the audited frame wait continuation
`4d031e`. This is not a claim that original startup/frame history was captured.
The inherited hand/camera and menu observers are byte-identical to 4692.

## The remaining deadline boundary

The published `lib/guest-rpc.js:waitSharedSyncObjects` keeps its actual nested
deadline in the local expression `Date.now() + timeoutMs`. Its loop attempts
token consumption before checking expiry. Neither the existing WASM wait
exports nor the BASE-derived SYNC_TABLE/THREAD_RPC layout publishes that local
deadline or its consume decision. The WAT wait fields and ordinary broker
`waitStartedAt` belong to different paths. Import entry plus five, guest
logical ticks, public Sleep duration and ordinal proximity cannot replace it.

`deadline-surface-audit.json` therefore retains null for the actual deadline
and UNKNOWN for release eligibility. A clarification requested permission for
a bounded read-only hook at the actual deadline assignment and decision sites;
no such hook was installed or executed. The current restriction to existing
read-only exports or BASE-derived state prevents closing that qualification
gap. No original is admitted while it remains open. There is no eligible-token
timeout RED, lost-permit RED, Windows timing-parity claim or semantic repair.

## Validation and closure

Final `qualified-compact16`, `qualified-record-cap16` and `qualified-numeric-cap16` scopes
pass on published source `6786b73eb7ce987567a22055f4fcb076d1388f78`, module
SHA-256 `38c887eeb7e6462cc496310f25ed742ccc169b9029999d9ad701f74449080baf`.
All 160 compiler-input hashes match that commit and the tree. The full locked
Node 24.18.1 build, checked-load-PE callers and four focused cursor/renderer/
semaphore/nested-wait suites passed. Actual served Git/module/observer hashes
are retained. Existing broad ABI preflights were not repeated.

The same normal native custody driver executes the extended positive and
overflow controls. Stop memory ACK and server closure are durable before the
controller's native terminal receipt and both stdout/stderr EOFs; all precede
Chrome close. Browser exits are zero with both EOFs. Close/cancel controller
guards reject endpoint requests locally, and late diagnostic notifications
cannot append retained records. Pending 8, API/trace 20,000, host 2,048, audit
512, sixteen TIDs and closing reserve 32 remain unchanged. Literal ledger
controls and false-proof mutations reject wrong handle, stale generation,
API-exit-as-RET, late-release-as-early and uncounted overflow claims.

The initial exploratory scope failed because only the creator Worker had its
display trace armed; its TID 2 observation was correctly refused. Fresh scopes
arm each actual Worker's trace before its outer acquisition. This was an
observer wiring failure, not an emulator RED. Earlier exploratory and old-module
controls are retained separately from final qualification.

The closure audit checks all 30 native receipts as finished with no leaked
processes and all 339 recorded unique PIDs absent. The three final custody
scopes preserve controller terminal/EOF ordering, Stop memory ACK and server
closure; late notification counters also prove the retained banks stay frozen.

All 230 sealed predecessor artifacts and 168 original/installer/manifest pins
were rechecked unchanged. Frozen review actions, including ProcAddress4696,
were untouched. Individual render/audio ACKs remain null. No original run,
snapshot, WARP, performance run, capture bundle, deployment or Boat box was
created; Boat ID/state/expiry/create/delete/stop receipt are all null.
