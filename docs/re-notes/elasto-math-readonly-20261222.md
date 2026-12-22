# Elasto math readonly-return proof blocker, 2026-12-22

No math callback is qualified. The existing producer and observer mechanisms
cannot establish the required exact live builtin provenance for `math_sin`
and `math_cos`. Investigation stops at this proof blocker without changing
code, guest math behavior, recorder authority or coverage.

Evidence: `scratch/runs/P2-elasto-math-readonly-20261222/`.
Source inspected after a strict-SSH pull under `/tmp/wine-git.lock`:
`dff5c7ab6c2cf3a8fc9f2ef0aa16aa106a54a685`. This is Windows 98 emulator
numerical API compatibility and recorder correctness; no real-system input,
guest patching or original-game execution occurs.

## Exact producer and observer path

`lib/host-imports.js` assigns `math_sin: Math.sin` and
`math_cos: Math.cos` inside `createHostImports`. Those are property reads at
each host-table construction. The returned function identity is whatever
that realm's mutable Math property supplies at that moment. There is no
maintained math function definition or authenticated pristine-intrinsic
reference in this producer.

The generated import signatures are `(f64) -> f64`. The original observer
copies the actual import table, captures each supplied callback as
`original`, builds its own invocation/result-coercion wrapper and records
the wrapper-to-original identity in its private `importOwners` WeakMap.
That map proves which callback the observer invokes. It does not prove that
the supplied callback is a builtin or that it has no effects.

The existing `eligibleImport` delegates only to the maintained empty-MIDI
and CLI keyboard predicates. Neither supplies math provenance. The existing
`perf-readonly-endpoint.cjs` authority analyzes exact loaded Wasm bytes and
export effects; it supplies no proof of a JavaScript callback's body.
The consumer's custody, reentry-epoch, buffer-identity and buffer-length
checks bound an eligible call's reuse interval. They do not authenticate
the original callback or establish its purity.

The [published keyboard change](elasto-readonly-host-return-20261222.md)
owns the maintained function definition and checks its exact live read
dependencies. Its precedent supplies no authority for a function obtained
from an ambient Math property.

## Why qualification stops

Equality with current `Math.sin` or `Math.cos` would also accept a replacement
installed before construction. Capturing those properties at module load
only moves that trust boundary earlier. Recording such captured functions
in a private ownership collection would preserve the same unproven premise.
A data descriptor or a non-Proxy check alone cannot distinguish an ordinary
replacement, forwarding closure, bound function or decorated callback from
the required builtin. A property getter can itself supply a different
function. Names and native-looking `Function.toString` text are not proof.

Restricting arguments to primitive numbers would avoid argument coercion
callbacks for this f64 signature, including for NaN, infinities and signed
zero. It cannot prove the callee's body. A replacement can write memory,
grow it, reenter, throw or return an object whose result coercion invokes
code. No weaker function/name/property test is introduced. No new intrinsic
attestation framework, replacement math implementation or realm change is
attempted under this assignment.

These are source-path findings, not a live replacement-function experiment.
No exact-live positive proof was obtained. No candidate was implemented,
so authority-disabled equivalence, genuine-callback scan savings, negative
scan controls and numeric-edge execution tests are **unrun**. There is no
claim of an optimization or of passing qualification.

## Preserved scope and closeout

The retained ORIGINAL observer-cost file is 65,368 bytes and ends with
`observer-cost-limit`; its last retained batch is 1160. It contains actual
`math_sin` and `math_cos` cost rows. Those cumulative/nested observations
are neither CPU measurements, terminal progress nor current performance.
The earlier game's closed endpoint is never contacted.

No source or tracked test changes occur. Full512 including zeros, every
actual instance/global/host part, crossings, input coverage, endpoints,
throw/reentry/memory-growth/custody controls and the digest/coverage grammar
retain their existing implementation. The fourteen foreign modified files
are recorded and preserved byte-for-byte; replay-core, CPU folds, Win16 and
laptop-owned files are untouched.

No native test, build, emulator, browser or heavy stage starts, and therefore
no such admission or stage guard is exercised. No full build is claimed or
needed for this documentation-only publication. The board watcher is the
only owned continuing process and is retired at closeout; the Git lease is
released after publication. No worker, deployment or benchmark box is
created: box ID/state/expiry/stop receipt are all null. Evidence includes
the exact Git base, inspected-input identities, relevant empty code diff,
foreign WIP patch, owned documentation patch and terminal publication
receipt. `result.json` is written last. The full owner goal remains active.
