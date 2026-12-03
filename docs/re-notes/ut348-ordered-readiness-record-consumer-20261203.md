# UT348 ordered readiness record consumer

Evidence: `scratch/runs/20261203-ut348-ordered-readiness-record-consumer/`.
This is a bounded pure-JavaScript diagnostic of copied emulated guest observations
for Windows 98 game compatibility. No game/emulator/browser/original-module run,
fixture search/fetch, snapshot, replay, timing, benchmark, box or key is used.
The original route remains closed at missing canonical stdole32. Earlier failure
and the existing fixture request stand; selected Fire execution, its particular
store, descriptor ownership, Timer and countdown remain **UNKNOWN**.

Read with the [store boundary](ut348-selected-fire-readiness-store-observation-20261203.md),
[static script](ut348-fire-script-readiness-static-20261202.md),
[released ordered producer](value-probe-bounded-ordered-records-20261203.md)
and [actual expression grammar](../tracing.md).

`tools/ut-readiness-records.cjs` exports `consumeReadinessRecords(input, config)`.
Input is an actual `ValueProbe.recording()` object, or `ValueProbe.report()` with
its `recording` member; histograms are deliberately unused. File use is:

```sh
node tools/ut-readiness-records.cjs REPORT.json ROLES.json
```

The CLI bounds report/config JSON to 1 MiB/64 KiB. Data problems produce explicit
UNKNOWN diagnostics; invalid role configurations throw (CLI exits 1). CLI success
means the diagnostic ran, never that a guest executed. No new producer, guest
reader, callback token, store hook or control-run integration is added.

## Roles and a practical tuple recipe

Config has `generation` (the positive current arm generation), `expected` with
nonzero u32 `function`, `state`, `object`, `property`, and exactly three `roles`.
Each role has exact `spec`, zero-based `probe` and count `slot`. Derive these from
the **current arm**, including preceding plain count slots. The expected pointers
are inputs from independently validated current loaded selection/descriptor work;
they do not certify names, BoolProperty class or PlayerPawn ownership/inheritance.
There are no supplied historical loaded addresses or default UT pointers.

| Role | Values, in exact expression order |
|---|---|
| `selection` | Function, current state node, actor/object |
| `before` | frame, frame node, frame object, property, Offset, BitMask, destination, full old DWORD, RHS |
| `after` | frame, frame node, frame object, property, Offset, BitMask, destination, full new DWORD |

Specs use `SITE@expr|expr`, with actual freshly verified loaded block-entry sites.
At the documented selection return, the tuple expression recipe is
`eax|[[esi+0xc]+0x18]|esi` (Function/current state/object).
At the documented RHS-return boundary the before tuple recipe is:

```text
esi|[esi+4]|[esi+8]|ebx|[ebx+0x48]|[ebx+0x5c]|edi|[edi]|[esp+0x14]
```

The post-token-return ABI must be independently validated before choosing its
frame expression; do not assume EBX/EDI still hold the descriptor/destination.
For example, let `F` denote that validated frame expression and `P` a **freshly
validated current loaded** descriptor literal known before this single arm.
Substitute their expression text into this after template before parsing:

```text
F|[F+4]|[F+8]|P|[P+0x48]|[P+0x5c]|[F+8]+[P+0x48]|[[F+8]+[P+0x48]]
```

`F` and `P` are documentation placeholders, not grammar identifiers. A literal P
does not observe descriptor ownership or lifetime. If it is unavailable before
the arm, or the return's frame ABI is unvalidated, that premise remains missing;
rearming after the before hit changes generation and cannot repair this pairing.
The authored test uses preserved registers at both observation sites solely as
an authored ABI control, with no assertion about the real return registers.

The parser supports nested u32 `[expr]`, byte `b[]`, word `w[]`, f64 `d[]` and
selector-aware integer loads, and `+ - * >> << &` **left to right**, without
parentheses. The templates above use real supported nesting. The consumer checks
expression ASTs: node/object are full u32 loads at frame+4/+8; Offset/BitMask are
full u32 loads at property+48/+5c; the full DWORD is exactly the u32 load of the
destination expression. Partial/masked/f64 substitutions are rejected. This
validates tuple structure, not the original site's ABI or trustworthy provenance.
The roles must use distinct slots and probe indices, and records must match their
exact spec/slot/probe/configured site **and observed EIP**.

## Candidate semantics and limitations

The consumer accepts at most 256 records, enforcing production first-N counter
relationships. It never silently truncates. It retains copied producer payloads,
including unreadable/nonfinite markers, plus decoded tuples and error reasons.
There are at most 256 before-candidate groups. Multiple compatible later after
records are retained as alternatives, with at most 16,384 before/after edges for
256 records. It never chooses a stack return or creates an invocation token.

A candidate requires a preceding validated selection and a later same-generation
record with equal frame/node/object/property/Offset/BitMask/destination. Node and
object must match the selected expected Function/actor; property must match the
expected current descriptor. Destination must equal actor+Offset without u32
wrap and fit the whole DWORD range. BitMask must be a nonzero single-bit u32;
before RHS must be exactly 1. Comparisons use unsigned DWORD arithmetic:

```text
after == (before | mask) >>> 0
(after & ~mask) >>> 0 == (before & ~mask) >>> 0
```

`checks` exposes expected-after, true-bit-after, neighbor preservation, assignment
arithmetic and unchanged value separately. A unique clean tuple match is
`paired-candidate`, meaning only a data relationship. Repeated selections,
multiple compatible before/after records, nested/interleaved before records and
intervening return/selection observations are `ambiguous`. Invalid/unreadable
identities, unmatched observations, missing
roles/values, false RHS, changed neighbor bits, mismatching arithmetic, suppression,
missing/duplicate/reordered sequences, counter inconsistency or any reset/rearm
make the affected candidate UNKNOWN. A final generation change invalidates even
an earlier retained clean triple. Invalid observations within an interval remain
explicit and prevent promoting its otherwise matching endpoints. Raw tuples are
still retained when pairing fails. Even sequential repeated same-pointer calls
can stay ambiguous; address reuse is not an invocation identity.

**Invocation pairing cannot be justified by this primitive:** ValueProbe has no
immutable invocation-pairing token. The result always reports invocation pairing,
store execution, Timer/countdown and guest execution qualification as UNKNOWN,
with the missing premises. Ordered observations have no interior-entry coverage,
loaded-byte verification, descriptor ownership, selected-object lifetime or
observer completeness guarantee. Disarm intervals do not advance generation and
are not discoverable from these records. A matching pair, even a changed bit,
does not prove a particular store executed; an unchanged true bit is equally
compatible with no store and an already-true store. Zero hits prove no absence.

## Validation and publication

`test/test-ut-readiness-records.cjs` drives the actual maintained ValueProbe
constructor/parser/evaluator/onTag/report/recording using authored JS memory and
exports. It covers unsigned high/low masks, positive candidate, unchanged true,
independent true/neighbor checks, suppression before/after a retained pair,
actual reset/rearm, unreadable fields, every selected identity, property/offset/
mask changes, wrapped destination, nested distinct/same frames, duplicate
selection/afters, altered transport order/metadata, strict full-DWORD AST roles,
empty/bounded/malformed input and CLI roundtrip. Transport corruption controls
modify copies of actual producer output; the producer schema is never fabricated.
Tracked tests read no retained run directory and introduce no game execution.

Focused consumer and maintained producer tests and the required ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` run before the explicit own-path
commit, followed immediately by prescribed strict SSH pull/push. Exact outcomes,
Git identities, owned-file patches and small log artifacts are in the evidence;
`result.json` is written last. No shared producer or runner files are modified.
Box ID/state/expiry/create/delete/stop receipt are all null.
