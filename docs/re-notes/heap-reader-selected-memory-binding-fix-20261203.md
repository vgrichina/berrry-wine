# Heap reader selected-memory binding fix, 2026-12-03

This task addresses the demonstrated construction binding defect in passive
Windows 98 emulator heap compatibility diagnostics. It does not grant runtime
participant authority, external-instance adoption, or allocator/reclaim permission.

## Construction binding

Published `6eb9761c030ab049ef87e615eda12281cdeeb0ef` validates
`o.imports[module][name] === o.memory`, then passes the original mutable import
object to `WebAssembly.Instance`. An accessor can return a different Memory to
the engine. The adapter then pairs actual instance Globals with unrelated memory.

The correction captures the selected Memory and import root once, resolves only
declared imports, caches each module namespace and import name once, and constructs
from plain null-prototype objects containing those captured values. It compares
the captured memory import against the retained selected Memory. This also handles namespace
and options accessors and unusual names without enumerating arbitrary caller keys.
Other supported import kinds retain their actual values and normal engine checks.

Construction remains effectful: active data/element initialization is allowed,
and registration is not an inspection/attach operation or a rollback transaction.
Only subsequent observation is passive. Capturing a binding does not authenticate
participant exclusion or prevent a host getter from changing other host state.

## Production controls and validation

The retained `control.cjs` reconstructs the small authored fixture generator from
Git in memory, adds an active data segment writing `0x78563412` at offset 20000,
and loads the actual production reader. It saves no source-tree or game module
copies. `before.json` uses published `6eb9761c030ab049ef87e615eda12281cdeeb0ef`;
`prior-correction-before.json` uses `f40513af1f75922c0544d02baec78d776cc953ab`.
Both demonstrate memory/namespace/import-root getter lookup twice, alternate
memory initialized, selected word and accepted sample zero. The stable positive
control initializes and samples selected memory correctly. The explicit
`EXPECT_BOUND=1` baseline check fails as expected (exit 1).

`after.json` records those same controls passing against the corrected reader:
each accessor is resolved once, selected memory receives the initialization,
alternate memory stays zero, and the passive sample returns the initialized
word. A changing selected-memory options getter is also captured exactly once.

The maintained reader suite passes **131** actual Memory/Global cases. Eight new
positive groups cover stable imports, memory/namespace/options accessors, another
import getter mutating the caller's memory property, ordinary function/table/
immutable Global imports with shifted global indices, duplicate function imports,
and literal `__proto__` namespace/name imports. Guest bodies trap and imported
functions are never invoked. Selected memory hashes remain equal across
observation, and all positive groups also run the production classifier.
Three added refusal controls check missing import, invalid Memory before resolving
imports, and bounded getter exceptions before active initialization. Existing
wrong-memory, ordinary direct/sparse, shared-memory, growth, lifetime, topology,
budget and release-accessor recovery controls remain intact. The preceding
owner's release-method capture correction is unchanged.

`node test/test-heap-arena-ownership.cjs` passes **101** maintained classifier
cases. The ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passes,
including a final repeat after adding refusal controls and preserving
short-circuit ordering (wall-only budget warning). The new maintained getter
control fails against the preceding published reader at selected active-data
initialization, as expected. Logs, relevant binary Git diff, owned new-note patch and exact
publication receipts are retained in the run directory. No tracked tests read
retained run evidence.

Evidence: `scratch/runs/20261203-heap-reader-selected-memory-binding-fix/`.
Source/test ownership was claimed only after the preceding owner's explicit
02:10:18 release and rereading its published correction. No build/publication
lock was held while waiting. Only the reader, maintained test and this note are
committed; evidence stays ignored, with `result.json` written last.

Peer ownership remains UNKNOWN and releasePermitted remains false. Runtime
exclusion integration remains missing. No game/emulator/browser/original binary,
full-sized module, benchmark, download, fixture search or box is used. No action
was automatically rejected. Box ID/state/expiry/stop receipt are all null.
