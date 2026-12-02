# Caesar III service scheduling and occupied housing, 2026-12-02

**Static result: construction allocates state 3; simulation phase 40 promotes
3 to active state 1; phase 28 of a later cycle runs the Well pass. A house's
signed 16-bit field at `B(i)+0x16` is its resident count: positive selects the
occupied-house panel; zero selects the vacant-lot path.** Neither relationship
was observed executing in a live city in this investigation.

This is bounded inspection of the original Windows executable solely to learn
what the Windows 98 WebAssembly emulator must implement. No emulator/game,
browser, native guest, build, replay, snapshot, timing, download, box or worker
ran; no guest memory, input, hooks, hittest or clipboard code changed. Only this
note is published. Evidence and authored controls are in
`scratch/runs/20261202-caesar3-service-scheduling-occupancy-static/`.

The [previous water mapping](caesar3-water-service-predicate-static-20261202.md)
remains the basis for radius and requirements. The
[sampled-release diagnostic](caesar3-sampled-release-diagnostic-20261202.md)
retained 37 sends/36 replies, step-720 ACK expiry after batch 3070 and orderly
shutdown at 3640, before its proposed gesture or trace boundary. There was no
cancellation observation. This task did not retry that route or contact its
closed scope. No automatic-review rejection occurred here.

## Identity and evidence limits

Original installed `test/binaries/candidates/caesar-3-demo/installed/c3.exe`:
1,343,488 bytes, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
`c3.eng`: 121,860 bytes, SHA-256
`9cf68b9bc3a03b998907ded54bde688a81fa6cf7fbfda7674e6483936d3d2f82`.
Every address below is an **original PE virtual address**, image base
`0x400000`; cited text file offset is VA minus `0x400c00`. These are neither
WASM offsets nor newly measured loaded addresses. `B(i)=0x7daae0+0x80*i`
is original game record arithmetic, not an emulator region constant.

`input-pins.json` pins 24 read inputs, including the requested notes, CLAUDE,
owner AGENTS, Dashboard requests, helper sources and both predecessor results.
Read predecessor artifacts match their recorded size/hash; all 17 predecessor
code-range hashes match this executable. `r-*.json` retains bounded half-open
ranges with original bytes, file offsets, hashes and disassembly; `x-*.json`
contains only heuristic hit lists, never a PE object or media copy. Initial
exploratory starts sometimes landed inside instructions or padding (the
find-function heuristic also mistook operand bytes for returns). Those ranges
are retained as exploration, not proof; the supporting `aligned-*` ranges and
explicitly decoded instruction starts below supersede them. Xref `kind` labels
also misclassify some comparisons as stores: decoded opcodes govern claims.

## Construction to service pass

The normal placement path at `0x45ec18–0x45ec77` passes type argument
`[ebp+0x20]` unchanged to `0x40225c` at `0x45ec55` except for three explicit
other-type cases (`0x28/0x2c/0x2d`). Thus type `0x5c` reaches
`0x40225c → 0x451701`. This allocator scans IDs 1..1999 for state zero,
skips IDs refused by `0x401695`, writes **state 3** at `0x451752`, writes
its supplied type to `+0xa` at `0x45178d`, and eventually returns the ID.
Coordinates `+6/+7` are written at `0x451b81/0x451b90`. Its type-`0x5c`
placement branch at `0x45f95b–0x45f992` supplies that record to footprint
helper `0x4012df`, then joins the placement tail. This maps an ordinary
construction path, not an assertion that any previous click reached it.

The immediate post-allocation call `0x40164f → 0x472020` records the original
128-byte record in a bounded 50-entry bookkeeping buffer; the inspected helper
ends at `0x47211d` plus its final return. It does not activate the record.
The material activation writer is **`0x43de9e`**, inside `0x43de59`: while
scanning IDs 1..1999 it converts state 3 to state 1. Its later deletion and
housing branches do not negate that preceding unconditional 3-to-1 conversion.
This function is reached through `0x401a05` from phase **40 (`0x28`)**.
The bounded direct-state-writer hit list found the allocator's state-3 store
and this conversion; it is a candidate census of one encoding, not a proof
that every possible indirect writer has been found.

The service dispatcher **`0x43d7e9`** reads dword **`0x81adc0`**:

| Phase before call | Decoded action |
|---:|---|
| 28 (`0x1c`) | `0x43d9ab → 0x402d1a → 0x441d82`, water pass |
| 40 (`0x28`) | `0x43da83 → 0x401a05 → 0x43de59`, state maintenance |
| Any valid phase | `0x43daf8–0x43db1e` increments counter, wraps at 50 to 0 |

Initialization at `0x43d76e` writes phase zero. The water pass first requires
state 1 (`0x441dbd`), then queues type `0x5c` (`0x441dd1`). State 3 is skipped.
As previously mapped, it clears active housing F/W, derives fountain access,
and applies queued Wells' radius-two square coverage to W. Housing discriminator
`+5` remains unrelated to positive residents. Queue saturation remains a caveat
for large numbers of Wells; this task did not observe a live queue.

Consequently a newly allocated state-3 Well needs phase 40 **before** its
qualifying phase 28. For an unchanged record created before a dispatcher call
whose phase is `q` in 0..49, and with no intervening removal or other state
mutation, the first qualifying call is ordinal
`((40-q+50)%50)+39`: **39..88 accepted dispatcher calls**. In particular a
state-3 Well present at phase 28 does not serve in that pass; state maintenance
is still ahead. This is ordinal static deduction, not game time, elapsed
seconds, frames, host batches, or a guaranteed live wait bound.

## Why ordinary waiting may not advance this handoff

The dispatcher has one decoded direct caller through its thunk `0x401b04`:
`0x4a9df0` in update routine `0x4a9dd5`. Dword **`0x8689f4` must equal zero**
at `0x4a9de7`; otherwise that caller skips dispatch. The flag's full meaning
and all its writers are not inferred from its xref labels.

Outer routine `0x4a9cb0` obtains an update quota through
`0x4020db → 0x4acb3b`, then calls `0x4020ae → 0x4a9dd5` in its quota loop
at `0x4a9d02`. The quota helper can return zero based on speed-derived value,
byte `0x57eb28`, current mode/table tests, dwords `0x868a68` or `0x580ecc`,
and a clock-delta threshold. On the nonzero branch its inspected return is
`0x2710`; byte `0x580805` can terminate the outer loop early. These facts
explain why the dispatcher count cannot be identified with display frames or
fixed host batches. Their live values, time source behavior and the complete
UI scheduling contract remain **UNKNOWN**. No cancellation/input analysis or
control variant is prescribed by this map.

## Positive occupied-house predicate

Define `N(i)=signed16(B(i)+0x16)`. Three independent consumers support naming
this the resident count rather than capacity, housing type, service or city
population:

- House renderer `0x4c5e3b` tests **N>0** at `0x4c5e95–0x4c5e9e`.
  Nonpositive takes `0x4024d7 → 0x4c7618`, whose title uses ENG **128/0,
  “Vacant lot”**. Positive continues the normal house panel and its needs.
- Common house panel helper `0x4b9c4f`, called through `0x402dba` at
  `0x4c7299`, prints N (`0x4b9cb6`) and then ENG **127/20, “occupants”**
  (`0x4b9ced–0x4b9cf1`). The ENG file offsets are respectively `0x17e27`
  and `0x15f22`, resolved with the predecessor's validated language table
  scheme; selected strings and hashes are retained in `checks.json`.
- The current/next housing-requirement caller at `0x43e091` guards its work
  with the same signed **N>0** test at `0x43e09c–0x43e0a7`, before the
  earlier mapped `0x4010a0` requirement calls. Another guard repeats at
  `0x43e14c`. A bounded writer example at `0x4523d2–0x4523f6` accumulates
  a donor house's N, zeroes it and marks its record state 5; another at
  `0x45244b–0x45245c` adds an argument to the target N. This is arithmetic
  on residents, not a boolean building-class discriminator. It does not
  establish when immigration occurs.

For a future read-only selection use a **valid identified housing record**
(ID 1..1999, state 1, housing discriminator `+5 !=0`) and require **N>0**.
The panel's count must agree with the identified record. State/class are
selection guards; positive occupancy comes from N. N=0 is an empty plot even
with `+5 !=0`, W=1, a positive city total, or a Well's “houses in range” text.
Negative/high-bit N values do not pass the signed predicate and must not be
reinterpreted as large unsigned populations. Positive N in an inactive or
nonhousing record is insufficient to identify the occupied house for this check.
No capacity, road, labor, desirability or immigration requirement is inferred.

## Exact-byte anchors and authored verification

| Original PE VA | Exact bytes | Meaning |
|---|---|---|
| `0x451752` | `c6 81 e0 aa 7d 00 03` | Allocator state 3 |
| `0x43de93` | `83 fa 03` | State-3 comparison |
| `0x43de9e` | `c6 80 e0 aa 7d 00 01` | Promotion to state 1 |
| `0x43d9a2` | `83 3d c0 ad 81 00 1c` | Phase 28 comparison |
| `0x43d9ab` | `e8 6a 53 fc ff` | Call water thunk |
| `0x43da7a` | `83 3d c0 ad 81 00 28` | Phase 40 comparison |
| `0x43da83` | `e8 7d 3f fc ff` | Call state-maintenance thunk |
| `0x43db05` | `83 3d c0 ad 81 00 32` | Wrap threshold 50 |
| `0x4c5e95` | `0f bf 88 f6 aa 7d 00` | Signed resident word load |
| `0x4c5e9c` | `85 c9 7f 0a` | Test and signed-positive branch |
| `0x4b9cb6` | `0f bf 82 f6 aa 7d 00` | Display resident word |
| `0x4b9ced` | `6a 14 6a 7f` | Occupants resource 127/20 |

`node scratch/runs/20261202-caesar3-service-scheduling-occupancy-static/checks.cjs`
passed 24 exact-byte anchors, nine relative thunks, seven authored house cases,
eight positive/negative scheduler controls, all 50 initial-phase handoffs, and
17 predecessor range readbacks. Controls cover occupied/vacant, signed negative
and high-bit words, inactive/nonhouse positive counts, blocked dispatch,
wrong-type Well rejection, preactivation failure and counter wrap. These are
pure JavaScript transcriptions of extracted predicates, **not guest execution
or a test of the emulator**. They neither observe a resident nor establish
water delivery, evolution, a rendering fix, gameplay success or promotion.

Git identity, relevant binary diff, owned-note patch, input/artifact hashes and
publication receipts are retained. No shared source/test/TODOS/media/config
edits or build were needed for this documentation-only result. New evidence is
below 10 MB; observed disk stays above 6 GB. `result.json` is written last after
publication and artifact verification, then board ownership is released and
this worker stops. Box ID/state/expiry/create/delete/stop receipt are all null.

**One conditional next observation:** once ordinary UI cancellation is resolved
separately, compare the **same identified occupied house's readable occupants
and needs panel before and after a normally constructed covering Well has
passed state 3→1 and a subsequent phase-28 service pass**. Require N>0 at both
observations. If its initial need is primitive water (ENG127/71), observe whether
that exact message is replaced by the actual next requirement/status, consistent
with W becoming 1; retain the before/after N, W, F, model and reason bytes to
bind the panels to that house. This single read-only comparison does not demand
evolution or assume fountain satisfaction, road access, labor or gameplay success.
