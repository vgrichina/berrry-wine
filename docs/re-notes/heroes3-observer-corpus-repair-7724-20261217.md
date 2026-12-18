# Heroes III complete-effects observer repair, 7724 (2026-12-17)

This is emulator compatibility/performance work. Guest input and memory
observation serve emulator testing. Evidence is task-owned
`scratch/runs/heroes3-observer-corpus-repair-20261217T7724/`.

## Authenticated starting point

`authentication.json` streams SHA-256 checks of 151 retained input/recovery
paths. The [7200 recipe](../perf/recipes/heroes3_demo/branch-clock-7200/README.md)
remains unchanged: source `b9e4a2f2fa92284855885d66dbde3697530996f8`, original
native module `225c6d8279a5e95b89492ebf487bad873df234c769fa3c255a17bbc568abcb7d`,
recorded twin `7712222ef9379cc58279ba2c648f8ab67052bbe376ce87543016195cc06b1fc1`.
Its 2025..2145 route has 121 marks, 12000 guest milliseconds, 13 presentations
and 360 run exports. Its full-state proof covers all 512 MiB and 7003 raw
globals across eight actual instances, FP99/raw80, and actual lifecycle closure.
These are old evidence identities, not a current-source acceptance claim.

[7408](heroes3-uopgate-7408-20261217.md) genuinely failed its unchanged
2400-second complete-effects/crossings capture: SIGTERM then five-second grace
SIGKILL, outer 137, BOTH_EOF, no leaks. The last dispatched input was 2100;
END, awaited recorder close and Worker exit/join evidence are absent. This
task preserves that closed failure and does not contact its endpoints.
`53cdb75ff` proves seven atomic loads, but NetHack7712 subsequently failed its
180-second original scope at 147. Neither result qualifies Heroes III.

## Causal source changes

The original producer already admits a narrowly proved read-only return under
serialized writer custody. The complete-effects recorder instead scans all
memory both before and after even such exports. Its older bounded-footprint
grammar cannot prove scalar/atomic metadata loads; crossing mode deliberately
ignores bounded footprints. A static audit of the authenticated old twin and
old call census identifies 21548 of 24108 exports with source read-only proofs,
or 11568494411776 potential redundant return-read bytes. This is a static
cost explanation, not current runtime or measured CPU improvement.

The recorder now offers opt-in `completeEffectsSerializedWriters: true` for
crossing mode. A live binary analysis binds to a privately copied compile,
captured import bindings and the exact imported memory. The CLI uses that
compile for its original main/cooperative Module identity and enables custody
only with no guest, render or tile Workers; foreign Module
identities retain full synchronization. A successful proved body has no
memory writer, imported/reentrant call or unknown instruction. Its return
therefore needs no duplicate shadow-memory absorb. Every entry still scans
complete memory, including nested calls and raw aliases. Unknown writers,
traps, foreign modules, absent custody and changed buffers retain full scans.
Every WARP crossing and global observation remains present. Marks mode does
not acquire this return-reuse authority.

Two additional metadata costs are removed: static proof eligibility resolves
once per private Module/export, including negative decisions; and the raw
global export census indexes aliases in one pass rather than filtering the
entire export table for each cell. Neither cache stores observed state. Every
mutable/immutable cell and every alias is still read and checked at observation.

## Source controls

Discovered unit tests `test-perf-observer-metadata.js` and
`test-wasm-replay-readonly-absorb.js` exercise authored actual Host/GDI/desktop
registry callbacks, nested writes, transient state, traps, raw aliases,
coercion, pure and unknown/reentrant exports. The independent full-scan recorder
and repaired recorder emit exactly the same 488 WARP bytes; all 13 before
diffs remain, four proved return absorbs disappear, and an identical-byte
foreign Module gets zero reuse. Both tests are discovered in the unit tier.

Node 24.18.1 source controls pass, including the unchanged 295-check strict
effect grammar. Retained RED substitutions of each old implementation fail
the corresponding new control; current versions pass. The same recorder control also passes with the actual full 512 MiB,
including the last byte, exact 488 WARP bytes, all 13 full before diffs and
four proved redundant absorbs avoided. Its supervised scope actually closed
with BOTH_EOF and no leaked processes. These controls and the static audit do
not establish game completion or performance.

The Node 24 locked full build passes. Actual supervised V8 and SpiderMonkey
controls pass independently against their complete same-engine reference:
97 small checks and 73 full-512-MiB checks each. All scopes closed with
BOTH_EOF, no leaks and absent tracked PIDs. An extra cross-engine whole-proof
comparison **failed** and remains preserved: a fresh small diagnostic observes
raw trap text `unreachable` in V8 and `unreachable executed` in SpiderMonkey.
The observer includes that text in its chain. Neither messages nor hashes are
normalized, and no cross-engine proof equality is claimed. This is authored
fixture correctness, not a genuine Heroes III native qualification.

## Unmet original-corpus prerequisite

The genuine new original is **NOT STARTED: failed storage admission**. After
actual Sam/Spel closures and the admitted correctness/build phase, available
disk is 1513082880 bytes against the unchanged 1500000000-byte floor. The
current enforced whole-task cap remains 1048576 bytes. Just twelve comparable
retained 7200 recording files total 154008536 bytes; a conservative 200 MiB
fresh-root reservation plus remaining peer caps would leave 1302581248 bytes,
below the floor. `original-storage-prerequisite.json` records the actual
preflight. The 200 MiB figure is a proposed safe reservation, not a measured
minimum size of a new run. No original was launched on an unsupported smaller
retention assumption.

Consequently there is no new original/recorded/BOTH-native/fullstate/work/
lifecycle acceptance or current perf-suite measurement. The
[7724 recipe](../perf/recipes/heroes3_demo/branch-clock-7724/README.md) records
the unchanged route and missing prerequisite, without inventing an entry.
Old7200 remains unchanged; 7408 remains a closed failure. No performance gain,
gate policy, deadline, route or observation-domain change is claimed. All
heavy/build reservations are released for ready Spel Classic/HD. Box ID, state,
expiry and stop receipt are null.
