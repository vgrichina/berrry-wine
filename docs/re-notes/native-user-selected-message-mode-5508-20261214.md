# Bounded selected USER message producer (5508)

This implements the optional mode left unresolved by 5484. It observes emulated
Windows guest USER APIs and authored callbacks only; no physical user input is
captured. The old poll-flood test remains an overflow characterization, not the
feature acceptance test. No original game, PocketTanks, browser, Wine, Windows
oracle, remote Boat box, deployment, Telegram, CI or performance claim is involved.

## Contract

`configuration(capacity, 'selected-message')` creates a separately versioned
extension of native causal ABI 1. Arm the actual owning Worker with the usual
single-use 64-bit nonce and `selector:{hwnd,message}`. Both selector values are
exact unsigned DWORDs, and HWND must be nonzero. The extension requires
`native_user_selected_abi() === 1` plus its arm/status exports; missing or
mismatched support is an error before arm. No silent fallback is provided.
The ordinary `configuration(capacity)` and native ABI 1 remain all-event mode.

The native producer omits polling events before its 64-row capacity check and
clock doorbell. The JS import wrapper counts omitted entries/exits/errors before
SAB admission. Neither buffer is enlarged. A successful completed 32-bit
GetMessage/PeekMessage wrapper checks the *actual* returned MSG's HWND/message,
then retains all seven MSG DWORDs, native TID, API, removal flag, return value,
and an immutable retrieval identity. A requested filter alone admits nothing.

An x86 DispatchMessage entry copies that MSG before transferring to the existing
WndProc. Its retrieval link requires the same MSG pointer, native TID, and all
seven exact DWORDs from the most recent selected retrieval. Missing/replaced
context is counted and linked as zero. Equal payloads do not establish unique
queue-message identity or consumption: a repeated nonremoving peek has its own
retrieval identity, and only the recorded removal flag describes that API call.
A dispatch of a copied/older MSG remains observable with uncaptured retrieval
context. No callback is substituted and no guest stack or return address changes.

Up to 16 selected/nested x86 callback contexts are held in per-instance globals.
Nested SendMessage into a different HWND retains its own arguments and parent
identity. The existing threaded, folded, cached and uop return seams match both
entry ESP and return PC before publishing the actual EAX DWORD. Ordinary deeper
returns do not complete the WndProc. Frame overflow, return mismatch, counter
exhaustion and either output capacity fail closed. Call/return chaining stays
enabled under its ordinary predicates; only existing observation seams gain a
selected-context condition. No queue, public return, guest clock, readiness,
callback ordering, interpreter setting or scheduling rule changes.

The filtered snapshot explicitly retains mode, extension version, exact selector,
separate native/import omitted counts, relevant overflow and context failure,
and an uncaptured-context scope/count. Its absence never proves nonexecution.
Poll internals, imports, non-x86 callback routes and redirected retrieval
continuations are outside complete selected history. The context count measures
observed missing/redirected context, not a census of every uninstrumented route.
Trace presence alone is not a consumption receipt. The source deadline remains
30 seconds, with unchanged exact endpoint owner, current-instance exports,
single-use nonce, cancellation/reinit/retirement and late-publication fences.

## Record schema

Native rows remain 17 DWORDs inside the existing 24-DWORD SAB rows. In selected
mode fields 0..16 are: sequence, event, API, actual TID, transaction ID, parent
callback ID, exact recent retrieval ID (or zero), removal flag, seven MSG DWORDs,
public/guest-return DWORD, and entry callback depth. Event 9 is retrieval, 10 is
x86 callback entry, and 12 is its paired native return. APIs 1/2 mean Get/Peek,
3 means Dispatch, and 4 means nested SendMessage. SendMessage has four argument
DWORDs and three zero MSG metadata DWORDs; these are not a returned MSG. Return
records preserve the entry transaction/context fields. Native sequence orders
rows; the enclosing SAB row retains host observation time and publication samples.
Header extension fields 6/7 are context-failure/version; 10..15 are mode, HWND,
message, native omissions, import omissions, observed uncaptured context. The
ordinary ABI's fields and deadline at bytes 32..39 remain unchanged.

## Validation

`node test/test-native-user-selected-message.cjs --all-tids` is independent
feature acceptance. It uses the validated authored loop from 5484, actual public
USER thunks, two publicly created HWNDs, a real Node CPU Worker, 20,000 unrelated
empty polls, interleaved unrelated posts, two PM_NOREMOVE peeks, removing
GetMessage, Dispatch and nested SendMessage with known handler DWORDs. It checks
all MSG words, immutable transaction pairing, queue FIFO/removal, registers,
stack/MSG guards, ticks and absence of fabricated host-input receipts. Callbacks
are warmed 160 times before arm without a CPU-tier override. Off/default/selected
result storage is byte-identical across actual TIDs 1..16. Default still overflows
at 16,384 rows before the selected post; selected retains the transaction plus an
honest omission summary.

The same test exports observer configuration/import-flood/output-overflow/counter
and late-publication checks. Native failure controls are separate diagnostic-state
probes, not evidence that a guest callback ran. Maintained observer regressions
cover the real 30-second deadline and existing default lifecycle contracts.
Exact source reversion and selector, payload, retrieval-owner, nesting-parent,
return, early-overflow and native-counter mutants are recorded in the run.

Evidence, source/module pins, process receipts, remaining limitations and final
build/publication outcome are recorded in
`scratch/runs/native-user-selected-message-mode-20261214T5508/result.json`, written
last. The fixture module includes test exports and the physical shared tree; it
is not represented as a clean published module. No remote box was created:
box ID/state/expiry/create/delete/stop receipt are all null.

Final validation also runs the independent `USER_SELECTED_UOP=1` variant with
512 warmups under the same policy for off/default/selected, requiring actual uop
entries before arm; all 51 cases pass at TIDs 1..16. An initial 160-warmup uop
probe correctly failed its execution-coverage assertion before any observed
transaction (the normal hot threshold is 256); it is retained as a qualification
harness failure, not an emulator regression or a successful uop test. Ten focused
checks including the current 5488 retrieval contract and caller classifier pass.
The Node 24 locked full build passes on pinned shared sources. Publication and
process-custody outcomes are recorded in the final evidence result.
