# LF2 bounded synchronous consumer events (2026-12-25)

**Unpublished code WIP:** required final physical FULL has no passing result.
The implementation and tests remain uncommitted in the shared tree; this note
records the reviewable result and exact blockers.

The existing owning collector has a bounded consumer-event extension for
the seven named AI/preparation/interaction/parent gates, repeated selected
callee CALL/RET pairs, and eleven reset/transition cutpoints. **Qualified
updates remain 0; complete read/call/callback/epoch coverage remains unproved.**
This is a partial observation implementation, not a completed combat-update
certificate or a busy-rate measurement.

The contract is the [original decision analysis](lf2-guard-decision-light-20261225.md)
(`357efaf33`) and [existing collector](lf2-normal-observer-light-20261225.md).
Evidence is `scratch/runs/P1-P2-lf2-consumer-events-light-20261225/` (`D`).
This is original guest Windows 98 compatibility engineering, not real-user
capture or security research. Only authored x86 executed in maintained Wasm;
no LF2 game, browser, native desktop fixture, WARP, capture, benchmark or box
was run. The original executable was read for byte/call-path evidence only.

## Extension of the existing collector

All implementation is in `src/05d-lf2-normal.wat`. The existing
`lf2_normal_at/cut/call/return` hooks are the integration seam. No decoder,
ALU, shared Worker, SEH, core handler, compiler or foreign source was edited.
Nothing arms the observer by default; no debug guard, pacing, chaining or
execution-tier configuration was added. Existing unsupported-uop invalidation
remains active.

The original ten-row export and its capacity, invocation arithmetic, committed
entry/final return requirements, overflow behavior and transient fixture remain
intact. The old fixture's authored pause witness is still 1, final pause 0,
paired candidate 1, qualified 0 and coverage gap 1. It is not original gameplay
and has not been relabelled as evidence of an original skipped consumer.

The extension records these executed gates:

| Gate start | Compare / second compare | Work / skip destination | Retained operand |
| --- | --- | --- | --- |
| `41bf49` | `41bf49` / `41bf52` | `41bf5b` / `41bf6a` | immediate 1 |
| `41bf84` | `41bf8f` / `41bf93` | `41bf9b` / `41bfa5` | live ECX versus EAX |
| `41a770` | `41a77b` / `41a77f` | `41a78b` / `41a9e5` | live EDX versus ECX |
| `42f011` | `42f01c` / `42f020` | `42f028` / `42f042` | live EDX versus EAX |
| `42195c` | `42195c` / `421964` | `42196c` / `421973` | memory versus live EDX |
| `421995` | `421995` / `42199d` | `4219a9` / `421a3a` | memory versus live EDX |
| `421a77` | `421a77` / `421a7f` | `421a87` / `421adc` | memory versus live EDX |

Register comparisons retain the value actually in the loaded register at the
compare cutpoint. They do not reread backing memory and call that the earlier
operand. Direct-memory comparisons use an adjacent synchronous resident
pre-instruction sample. This seam does not provide an atomic fence against
another Worker writing memory between the marker and the guest instruction.
Actual memory-read attribution/fencing is therefore still a coverage blocker.

Each occurrence opens a decision with its actual ESP and callee ID, records
the compare operand, records a second compare only if executed, and checks
the reached original work/skip destination against those operands. Reaching
work clears the open decision; later reaching its shared skip join does not
invent a second decision. Missing compare/order, unexpected cutpoint, wrong
destination, changed ESP/callee or a return with an open decision invalidates
the stream. Nonzero pause or an executed nonzero step comparison sets guard
invalidity even when it takes the work arm. Absence of a conditional event is
never interpreted as proof that the original gate was unreachable.

Selected committed direct calls retain their actual stack return and receiver:

| Callee | Original caller(s) | Accepted RET source(s) | Cleanup |
| --- | --- | --- | --- |
| `41bc70` | `41f769` | `41bfba` | 8 |
| `41a630` | `42109c`, `42144a` | `41ae27` | 0 |
| `42c370` | `421119`, `4213d2` | `42f46c`, `42f505` | 4 |
| `4341f0` | `42147a` | `434dc3`, `435566`, `435578` | 8 |

Each call gets a monotonic ID, with a retained parent ID and four-deep bounded
stack. Returns check actual committed kind, source, target, pre-ESP and
post-ESP before restoring the enclosing call. Repeated helper calls and
repeated gates within a helper remain separate events. Authored nested paths
exercise diagnostic parent identity; that does not establish that the nested
path belongs to the original CFG. An outstanding selected call at parent
entry/epilogue, unmatched return or incomplete disable invalidates the window.

Reset-path cuts are `42b84f`, `42c110`, `431517`, `4335b4`, `434e84`,
`437ac6`, parent wrap `4239b6`, constructor state store `41bfcd`, context
initialization `424dca`, stage screen-alias store `43556c`, and stage ending
clear `434dd5`. They set invalid bit 128 on every occurrence, including a
timer zero-to-zero event. Rows retain the old timer, source store operand and
effective destination, including actual EDX/EDI/EAX pointer destinations.
These are pre-store control-path observations: they reject the window without
claiming the store subsequently committed. This is a concrete exclusion list,
not an alias-complete reset/epoch proof.

## Export, capacity and loss

Arm/disarm through the existing owned `configure_lf2_normal` interface. Read the
new stream together with the whole existing status, whose owner, generation
and thread bind the armed instance:

```js
const count = exports.lf2_consumer_status(0);
const events = Array.from({length: count}, (_, row) =>
  Array.from({length: 12}, (_, field) =>
    exports.lf2_consumer_field(row, field) >>> 0));
```

Consumer status fields 0..3 are retained count, callee serial, open call depth,
and open gate ID. Event fields 0..11 are kind, site, owning invocation serial,
callee ID, ESP, ECX, live EDX, `[ESP]`, operand value, compared operand, target,
and parent callee ID. Owner/generation/thread remain in the existing immutable
armed status. Event kind 1 is pre-load pause, 2 compare, 3 executed step compare,
4 reached destination, 5 committed direct CALL, 6 committed RET, 7 reset cut.
CALL value/operand are target/return; RET value/operand are pre-ESP/kind;
reset value/operand/target are old timer/store value/effective destination.

Capacity is 32 retained immutable events and four selected call frames. Rows
live in instance-local globals, not guest/shared memory or a host event feed.
Reads never drain. Overflow, serial overflow and nesting loss set existing
invalid bit 4 for the entire armed stream. Re-arm clears counters and open
state only after the existing owner/generation checks succeed. The old ten-row
capacity still limits this to a diagnostic bounded invocation; no smaller
accepted window is extracted from overflowed observations. The paired-candidate
counter is diagnostic and never overrides a later invalid bit.

## Exact remaining seams

The new rows do not close these obligations:

- Complete attribution of every actual guard read, including aliases and
  concurrent memory, and every original control decision outside these seven
  gates. Input/reset requests, loading, ending/screen/debug paths and the late
  clock require a complete executed path certificate.
- Complete direct/indirect/API call and callback closure. The existing LF2
  call hook is in `th_call_rel`; indirect `th_call_ind` and optimized handler
  140 `th_call_ind_ro` do not supply the LF2 call event. Their Disciples hooks
  are not adopted. Reaching a known callee without its observed CALL fails
  provenance, but that is not complete attribution of arbitrary opaque calls.
- Actual initialized match/roster/mode and monotonic original epoch binding;
  configuration generation is still not the game's match epoch. Exceptions
  and nonlocal/callback reset paths need complete lifetime attribution.
- Full normal-tier marker/call coverage. Uop execution stays enabled and
  invalidates through the existing unsupported hook; lost markers do not
  become qualified observations.
- Owning-Worker execution-time bounds, original positive/negative controls and
  same-work observer-off/on cost. No speed or overhead acceptance follows.

Qualified status field 9 remains hard zero and coverage-gap field 10 remains
hard one. Additional owned seams would be needed to close these obligations;
no foreign source or tier suppression is used to imply completion.

## Validation and closure

`D/original-evidence.cjs` verifies 55 exact original anchors, selected call and
return paths, reset stores, and seven independently decoded bounded ranges.
Original LF2 SHA-256 is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The new standalone `test/test-lf2-consumer-events.js` is discovered in UNIT;
its fixtures are authored x86, independent of original game files and scratch
evidence. The old test only exports its existing fixture helpers and runs its
unchanged assertions when invoked as before.

Initial normal physical locked FULL passed. The first focused test found an
implementation error: a separately marked register load incorrectly fell into
the open-gate missing-cut check. That was corrected by returning after the
load event. Subsequent resource-stop scopes and their passing prefixes remain
failed, with SIGTERM/no leaks; no stale process endpoint was reused. Complete
final focused and FULL outcomes are recorded in the closure receipts.

The final candidate, SHA-256
`e12cc98a52e3cd4571deb916fc499ce0fe41377c908c259af6d0b611b5e75d5d`,
compiled from 167 published-Git WAT inputs with only the owned collector overlay.
`focused-last-window` passed all **31 groups** under heavy/build/emulator locks,
with native exit 0, no leaks, minimum disk 6,038,552,576 B and available RAM
3,894,210,560 B. Raw synchronous event rows are retained in its log. Earlier
27-group candidate success is distinct from this final-source success.
The original observer suite passed 23 groups and committed-return suite passed
17 within an earlier regression scope whose later resource stop remains failed;
the old transient witness assertions were unchanged. A final old-suite rerun
was refused by the hard disk floor before any child started.

No final physical FULL passed. Final attempts were either disk-guard stops,
admission refusals, or the ROOT-owned callback-review gate failure (subsequently
fixed by ROOT). The last serial FULL admission was refused for insufficient
40 MB temporary-artifact headroom above the unchanged 6 GB hard floor. The
initial physical FULL predates final code and is not final acceptance. Therefore
source and tests are retained as uncommitted WIP, never published as passing code.

Recovery is Git plus the exact owned patch and recorded foreign binary diff,
not a source-tree snapshot. Evidence retains failures and distinguishes the
physical shared-WIP build from the published-Git source view plus only the
owned collector overlay. No manual disk/session recovery occurred. ROOT
guardian `3370277/start201240116`, expiry `11:12:42.043Z`, is read-only checked
and untouched. Box ID/state/expiry/stop receipt are all null. Final artifacts
and closure receipts precede `result.json`, written last; ownership is released
and this single-task worker stops at its deadline.
