# Heap reader construction/observation review, 2026-12-03

Two defects are demonstrated. The one narrow correction fixes release cleanup:
a throwing `release` accessor could escape the diagnostic API and permanently
leave `running` true. A separate construction-time import getter can defeat the
selected Memory identity check; that finding remains open under this task's
one-correction scope. No allocator policy or live-instance integration changes
are made. This is Windows 98 WebAssembly emulator allocator diagnosis for
Arcanum compatibility.

## Reviewed source and boundary

The immutable review target is `6eb9761c030ab049ef87e615eda12281cdeeb0ef`,
`tools/heap-arena-reader.cjs` (Git blob
`fb2792c812e4cd68dde3ff41278fc6b5ea639a5b`, SHA-256
`d4bc94c881b7baa5aa0db50abbbfbbf33c37e10a720333fdc30ab7e184526aeb`)
and `test/test-heap-arena-reader.cjs` (blob
`2debf84518533520f77bd5d2e3db6a6994f0ce58`). Initial reads preceded evidence
inventory creation. The relevant dependencies match the published revision;
the inventory and Git diffs record the actual sources consumed. The prior heap
classifier review is not repeated. Its call interface and fixed summary are
read only to follow production adapter behavior.

Read the [adapter note](arcanum-passive-heap-reader-adapter-20261203.md),
[quiescence plan](arcanum-passive-reader-quiescence-plan-20261203.md), project
index/workflow, memory-map and build instructions. Followed only the parser,
snapshot transformation (`addRunDepth`, `gexport`), classifier interface and WAT
translation expressions needed for this boundary.

Registration at lines 43–182 copies/hash-checks selected bytes, checks facts,
derives the finite semantic map, reconstructs the exact snapshot twin, rejects
a start function and constructs its own instance. Global references come from
that instance's exports and their indices/types from selected declarations.
Existing-instance/module adoption refuses. Caller-supplied matching hashes bind
artifacts, not compiler provenance or schema review. Region facts remain selected
metadata; they are not independently recoverable from an arbitrary module.

**Construction is effectful.** The active data segment in the independent
352-byte authored control changes its newly supplied Memory at offset 20000
from zero to `0x78563412` during registration. The trapping `run` body is never
called. Data/element initialization and import access happen at construction;
registration refusals after instantiation are not rollback transactions. This
confirms the documented construction-only contract, not a passive attach bug.
Passing already-live memory as an inspection operation is unsupported. This
documented limitation does not account for the import identity defect below.

Observation at lines 184–311 checks the selected module/instance/memory/buffer/
lifetime/map/hash references, retired state, and actual intrinsic buffer identity
and length. It samples retained actual Global objects through the intrinsic
getter, not guest helper exports. Acquisition precedes enabling readers;
reentrant acquisition/release refuses. Reader access is disabled before release.
Every reader step and the final pre-release result check test retirement/growth.
Unshared `grow(0)` replaces the buffer and is refused, as is positive shared
growth in the maintained controls. `invalidate()` is an owner integration duty;
there is no automatic disposal detector. Release can resume the outside world:
the result describes the held observation, not an enduring post-release state.

The four-byte direct translation performs modulo-2^32 arithmetic, checks the
whole direct span and intrinsic memory bounds; sparse translation checks its
PTE cell, present bit, full backing address and sentinel. Address alignment,
unsigned end and page containment are checked. DIB/shared-system addresses
refuse before a PTE lookup, including direct overlap. These are conservative
supported ranges, not a claim to implement every guest translation helper.
The unsigned rounded/capped virtual minimum matches the WAT expression. No
fault service, flushing census or guest allocation helper is invoked.

Artifact/parser caps bound selected byte/vector inputs; runtime reader steps
have their own 1..1000000 bound, separate from classifier record/link/header/
step limits. Output has fixed shapes and a BigInt-aware 256..16384-byte budget;
refusals suppress exception text. Host callbacks must themselves terminate
synchronously: these bounds cannot interrupt arbitrary host JavaScript.

## Findings and one narrow correction

**Open: selected Memory can differ from the actual instance's import (P2).**
Published lines 151–157 read `o.imports[module][name]` for the identity check,
then pass the original import object to the engine, which reads that property
again. The independent module control uses an ordinary accessor that returns
the selected Memory first and another actual Memory second. Both have the
required limits. Expected: registration refuses the mismatch, or construction
uses the validated Memory. Observed: registration accepts, the active data
segment writes `0x78563412` into the alternate Memory, selected memory remains
zero, and the adapter successfully samples zero from selected memory. Its Global
objects belong to the newly constructed instance, while its raw memory reader
does not. No guest function executes and no excluded participant is needed to
produce this mismatch. The same result is asserted against both published and
release-corrected sources in `importIdentityConcern` in the receipts.

This is a demonstrated construction binding bug, not merely a missing runtime
hook or evidence that a different instance can be adopted. Ordinary stable data
properties do not trigger it. A future narrow correction should capture the
selected Memory and the actual import bindings before construction, construct
from those captured bindings, and maintain a control with distinguishable active
data initialization in two actual Memories. No such second correction is made
here because the task authorizes one narrow correction. The adapter must not be
treated as generally proving selected import identity in its present form.

**Corrected: release property failures poison lifecycle cleanup (P2).**

At published lines 267 and 297–301 the adapter read `hold.release` during
validation and again outside the protected release call in `finally`. An
accessor throwing either initially or on a subsequent lookup escaped the API,
exposed its error text, and skipped `running = false`. This is an implementation
failure in error cleanup, distinct from unavailable runtime integration.

The correction resolves and validates the release function once inside the
protected acquisition path, retains that exact function, and invokes it with
the original hold as receiver using `Reflect.apply`. Cleanup performs no second
property lookup or function-prototype validation. A getter failure yields a
bounded UNKNOWN result and leaves the adapter reusable. There is no callable
release to invoke when retrieving it initially fails; the malformed host
acquisition contract remains responsible for any resource it acquired.

| Actual production control | Expected and observed published behavior | Expected and observed corrected behavior |
| --- | --- | --- |
| Ordinary release | sample succeeds; next sample succeeds | same |
| Throwing release function | `boundary-release-failed`; next sample succeeds | same |
| Ordinary function returning Promise | `boundary-release-failed`; next sample succeeds | same |
| Throwing release getter | private exception escapes; next sample `reentrant-observation` | bounded `reader-registration-or-boundary-error`; next sample succeeds |
| Getter returns function once, throws thereafter | second access escapes; next sample `reentrant-observation` | original function called once; sample and next sample succeed |
| Reentrant release | nested observation refuses; raw readers disabled | same |

The evidence control asserts these expectations against the immutable published
adapter loaded directly from Git in memory and against the corrected production
adapter. No fixture module or source tree is copied. The authored input generator
is retained as its recovery recipe, with base/twin/facts hashes in both receipts.
All six release controls compare actual memory hashes and all 41 actual Global values
before/after observation. Construction writes occur before those passive pins.
Independent growth-zero and retired-lifetime controls refuse as expected.

Five maintained control groups use the existing authored module and production
adapter, checking exception suppression, one release lookup/call, receiver
identity, promise/throw failure, reentrancy with disabled readers and subsequent
successful recovery. The focused test passes **120** actual Memory/Global cases,
including the existing translation, identity, growth and finite-budget cases.
It does not read retained runs. The separate classifier suite is not rerun.

## Validation and limits

Evidence: `scratch/runs/20261203-heap-reader-construction-observation-code-review/`.
`before.json` and `after.json` identify exact adapter source and authored module
hashes; `focused.log` records maintained coverage. The full ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` passed with exit 0 before
publication, with a wall-time-only budget warning. Its final receipt is retained
alongside the own-file diff and publication receipt. Origin's HTTPS URL is
rewritten to SSH command-locally so the prescribed BatchMode, strict known-host
checking and identity apply to both immediate pull and push.
Only the adapter, its maintained test and this note are committed. Evidence is
ignored, with `result.json` written last.

Caller-established participant exclusion remains an external premise: topology,
callback type and repeated equal reads prove no such exclusion. Peer ownership
stays UNKNOWN and releasePermitted stays false. No reclaim/free/coalescing policy,
original gameplay, current-build admission or performance conclusion is drawn.
No runtime hook, foreign source/coverage edit, game/browser/emulator execution,
historical module, snapshot restore/replay, benchmark box, key, download or media
search is involved. No action was automatically rejected. Box ID/state/expiry,
creation/deletion times and stop receipt are all null. Ownership is released
after strict own-path commit/pull/push and evidence sealing.
