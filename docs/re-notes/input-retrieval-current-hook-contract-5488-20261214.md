# Maintained retrieval harness: current keyboard-hook contract (5488)

The unchanged `test/test-input-retrieval-order.cjs` reproduces 5484's
`unexpected seam keyboard_hook_installed` with Node 24.22.1. This is an authored
extraction boundary repair following 5172, not a production input defect or an
established PocketTanks cause. Production functions, queues, clocks, observer,
Worker integration and receipt protocol are unchanged by this task. The work
concerns only emulated Windows 98 guest keyboard/message-hook compatibility;
it captures no real-user input and runs no original game or browser.

## Explicit current contract

The fixture now extracts `keyboard_hook_installed`, its process-wide head
lookup, and the ordinary local/global selection and dispatch-entry functions.
The production predicate normalizes and ORs the local procedure and process-wide
WH_KEYBOARD head. `hook_head_get(2)` selects the thread chain before the process
chain. `hook_dispatch_enter(2)` records the actual node, increments dispatch
depth and returns that node's procedure. These are verbatim production bodies,
not an unconditional false predicate or an invented callback address.

An authored publication seam writes two disjoint HookNode records using the
actual layout and publishes the local head/procedure or atomic global cell.
It does not execute SetWindowsHookEx or claim installation/lifecycle coverage.
The former hook-frame cases now publish a matching local node rather than
setting only the old cached procedure while a callback import invents a target.

Six added groups compare observation off/on for Get/Peek with local, global,
and simultaneous hooks. Two queued hardware edges retain their FIFO order
around an unrelated post. Repeated PM_NOREMOVE invokes HC_NOREMOVE (3), retains
the oldest MSG and leaves retrieved-key state released. Removal invokes
HC_ACTION (0), consumes exactly one edge and updates pressed/released state.
Posted key-shaped messages remain outside WH_KEYBOARD. The ordinary no-hook
paths also require zero callback depth.

Each hook entry checks the selected procedure/node, depth, exact nine-DWORD
frame, MSG payload/time/point, queue count, and absence of an early consumption
receipt. The explicit callback-execution seam pops the stdcall callback frame;
production `keyboard_hook_finish`, dispatch leave/reaping and
`getmessage_hook_begin` then restore caller EIP, BOOL and USER stack cleanup.
No WH_GETMESSAGE registration exists: its `getmessage_hook_take` seam returns
zero, exactly the inspected begin function's immediate-return branch. Stack
and MSG guards, completed-return receipts, actual queue exhaustion, lock depth,
deterministic clocks and observer off/on equivalence remain checked. This does
not execute x86 KeyboardProc code, validate its nonzero-result filtering, or
establish Windows parity.

A second missing required seam surfaced at `input_idle_queue_wait` when the
foreign poller parks. The fixture extracts that function and
`msgwait_queue_bits` verbatim. It supplies disjoint input-idle state and timer
scratch; `nc_flags_scan` returns zero because no nonclient paint is registered,
alongside the existing absent paint/timer/tracking seams. A new group checks
empty-queue publication, pending-post and incoming-send exclusions, and the
latched state. Unknown imports still fail closed.

## Validation and limits

All original 40 groups and their FIFO/cache/filter/repeat/hotkey/receipt controls
remain; the repaired test has 47 groups. Exact harness reversion and omission
of the installed-function extraction fail at the required seam. Run-only
mutations of installed absence/global lookup/nCode/continuation cleanup/idle
publication fail semantic assertions. A false-positive installed predicate
also fails the ordinary no-hook frame assertion. No mutation edits production.

The Node 24 locked full build, LoadPE caller gate, worker receipt test,
maintained observer's 27 cases (one required real expiry), and authored
poll-flood's three modes pass. The latter still reports selection unimplemented;
no trace capacity or overflow assertion changes. Four unchanged neighboring
filter tests fail at their own extraction seams: hardware and both timer tests
at `user_queue_status_observe`, posted-filter at
`shared_post_queue_enqueue_metadata`. Those failures remain outside this repair.

Evidence is in
`scratch/runs/input-retrieval-current-hook-contract-20261214T5488/`, with source
and module pins, Git-backed diffs, full logs, mutation failures and finite
native-supervision receipts. Earlier harness-control errors are retained and
disqualified: a missing process-helper method, a mutation-induced missing
publication global, and an empty-function extraction anchor. Initial direct
extraction probes have tool completion, not the later supervision receipts.
Supervised scopes record actual child closure and pipe EOF; process discovery
remains sampled. The observer test joins its actual Workers. No browser Stop
ACK, CI result, clean published module, original-game acceptance, Windows
oracle, performance result or remote box is claimed. Publication outcome and
final evidence hashes are recorded separately in `result.json`.
