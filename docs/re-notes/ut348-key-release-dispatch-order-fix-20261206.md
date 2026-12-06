# UT348 input dispatch investigation: reproduced USER queue overtaking repaired

Run `scratch/runs/ut348-key-release-dispatch-order-fix-20261206T060935/`
repairs a reproduced emulator input-queue defect. It does **not** establish
that the historical UT348 dispatch order violated its actual retrieval
filters, or that its continued movement/Falling is resolved. No original game
was launched. This is original Windows input compatibility inside Wine Assembly.

## Historical evidence and limits

The predecessor is
`scratch/runs/ut348-grounded-pillar-clearance-20261206T054939/`.
Its `game/command.json`, `game/commands.jsonl`, `game/stdout.log`,
`route-evidence.json` and `result.json` were read directly. The command used
cooperative `--no-threads`, the retained original module, frozen stdin control
and input-dispatch tracing. All 58 sends have ACKs. In particular:

| Observation | Batch | Guest milliseconds |
|---|---:|---:|
| Down40 request ACK |1665|not supplied by wire ACK|
| Down40 host dequeue, focus0 / route0 |1665|149884930|
| one-step completion ACK |1666|not supplied by wire ACK|
| Up40 request ACK |1666|not supplied by wire ACK|
| Up40 host dequeue, focus/route0x10003 |1666|150005639|
| Up40 DispatchMessageA entry |1666|150005640|
| Down40 DispatchMessageA entry |1666|150005671|

The requests were serially awaited, with press before release. Host dequeues
also preserve that order. This excludes reversed controller submission in the
retained wire evidence. Guest-clock observations increase, but are published
clock observations, not immutable event timestamps. Dispatch tracing explicitly
has unavailable correlation and records entry, not wndproc completion.

The focusless polling route is consistent with `input_route_to_owner`
forwarding the earlier press from a helper thread to the foreground window's
owner. That queue path and the filter-retention path both have a reproducible
overtaking defect. The original trace does not record Get/PeekMessage HWND and
range arguments, the originating thread, or the queued MSG contents at that
instant. A release-only filter could legally retrieve the later release
first. Therefore historical dispatch order alone is insufficient to identify
an illegal original retrieval. No trace artifact, completed-wndproc order or
causal explanation of Falling is claimed.

Microsoft documents retrieval of the first matching queued message and
intentional bypass through filters:
[PeekMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea),
[message filtering](https://learn.microsoft.com/en-us/windows/win32/winmsg/about-messages-and-message-queues#message-filtering).
The repair enforces order only among matching retained hardware input and
newer host input. It preserves disjoint HWND/range selection and existing
hardware priority over ordinary self-posted work.

## Reproduction and repair

`node test/test-input-retrieval-order.cjs` compiles the actual production
Get/Peek fetch, owner routing, shared ring/overflow producer/consumer,
keyboard-state and keyboard-hook-frame functions into a small authored
128KiB fixture. No game, application module, guest binary, real input capture
or Windows/Wine reference execution is involved. Host FIFO, window metadata,
allocator, clock and unrelated message sources are explicit test seams.

The old mechanism delivers a new host release before an earlier matching
retained press, leaving production retrieved-key state pressed. A negative
control disabling only the new early input read reproduces that final state.
The repaired path returns press then release and ends released. Twenty-six
grouped cases also cover repeated presses/typematic, filtered retrieval,
nonremoving peeks, widening a release-only filter, sibling-forwarded releases,
ordinary posts, ring/heap overflow, canceled guarded predecessors, and exact
nine-word WH_KEYBOARD continuation frames without premature return ACK.

Get/Peek now check for older **matching hardware-flagged** entries before
polling newer host input. The existing queue selector gains an input-only
mode while retaining HWND/range predicates, flags, cancellation validation,
locking, overflow compaction and removal semantics. A successful direct
PM_NOREMOVE retains its edge in that same queue; allocation failure preserves
the private cache and its existing first-retry behavior. No new globals or
imports are introduced. This is not a general concurrent-producer total-order
or allocation-exhaustion qualification.

The same focused test passes on both the shared working tree and the exact
Git HEAD plus only this task's source patch. The locked full build passes.
The build's required callback review is anchored separately for the published
change. Only the matching PeekMessage row in the existing untracked mixed-tree
review bridge is adjusted locally; no unrelated code or review is adopted.

## Preserved scope

The predecessor's normal S1658 and supported S1665 checkpoints and their
verification/recovery JSON are unchanged. S1665 remains full512MiB,
four instances with4411 saved globals and19 host parts. Its exact recovery
recipe, retained module and historical `--save-vfs` path are preserved in
`supported-lateral-verification.json`; no replacement recipe is invented.
The S1643 predecessor chain is likewise untouched.

There was no original restore, fixture CLI process, emulator-slot acquisition,
guest write, delay/extra-release workaround, WARP, module/media copy, box or
benchmark. Earlier automatic rejections, including the whole UT050430/035109
metadata/cleanup scopes, remain in force; no part was retried or modified.
Box ID, state, expiry and stop receipt are null. Perf-suite was not run and no
performance result is claimed. Original-game resolution remains unverified.
