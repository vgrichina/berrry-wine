# LDX32 window-base local reuse: no native improvement

T-d77a4343 / T-cdda2617 / T-797f7d86, 2026-12-05. Ordinary Windows 98
WebAssembly emulator CPU/memory compatibility engineering. **No repository
source change is justified.** One explicit-local diagnostic was compiled in
memory and rejected at native screening. No optimization was committed.

Evidence: `scratch/runs/ldx32-window-base-shared-optimization-20261205T195040/`.
The preceding [internal CPU review](uop-fast-internal-cpu-review-20261205.md)
remains historical attribution. Its LDX32 shares, 2.8204% V8 / 2.5313% SM,
are neither removable cost nor projected speedup.

## Current source and native bodies

The full locked build passes. The live source closure reproduces the retained
control module exactly: SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
`control-facts.json`, source input hashes, Git commit and binary WIP diff
record the actual build, including foreign WIP without editing it.

Source op 33 (`src/07d-uop-engine.wat:3123`) has **one** window-base load.
Fresh V8 15.7.57 TurboFan, x86-64, function 1629, nevertheless emits:

```asm
511a: mov (%r9,%r12,1),%r15d
511e: mov %r11d,%r15d
5121: sub (%r9,%r12,1),%r15d
```

Fresh SpiderMonkey C158.0 Ion reads the base once at `0x716`, then subtracts
the register at `0x71c`. These are current captures of the actual module,
not offsets inferred from historical profiles. Versions, commands, tiers,
function ranges and hashes are in `native.json` and `local-native.json`.
No assertion is made about newer deployment engines.

## Bounds, traps and shared state before the probe

`semantics.cjs` adds exports to the binary export section only, exposing the
actual `$uop_fast`, `$uop_window_poison` and `$uop_window_set_raw` bodies.
It executes 22 cases against the control, then the same 22 against the local
diagnostic; all pass, with zero host calls. The existing real-module
`test/test-uop-fast-entry-state.cjs` also passes on both modules.

The original memory-event order is: base-cell pointer and value; index-cell
pointer and value; scale; displacement; window pointer; window base; span;
on hit only, destination pointer; delta; source dword; destination store.
Arithmetic is modulo 2^32, including the masked shift count. The check is
unsigned `(ga-lo) > (span-4)`. It cannot silently acquire a new `span>=4`
condition: an actual zero-span record with `ga==lo` currently hits because
`span-4` wraps. A wrapped window (`lo=0xfffffffc`, `ga=0`, `span=8`) also
hits. The last valid dword hits; one byte beyond misses even with an invalid
destination. Invalid base, span, delta, source and destination accesses trap
without publishing the destination value. These tests complement the source
ordering proof; they do not distinguish two otherwise unobservable traps by
their JavaScript exception text.

The record is shared memory, not immutable metadata. A destination aliased
to its window base changes that base and makes the very next LDX32 miss.
A second instance's real poison helper makes the reader miss; its real
window setter republishes a mapping which the reader then uses successfully.
Those are sequenced, real shared-helper counterexamples to retaining a base
across operations or calls. They are not a probabilistic concurrent-race
test. The source rewrite below preserves the same single shared read at the
same position in the memory-event sequence, including under concurrency;
only a pure local read moves relative to it. It introduces no atomicity,
snapshot-of-record assumption, load hoisting across operations, or reuse
after a helper changes the record.

## The one probe and why it stops here

`local-probe.cjs` compiles the live closure twice in memory and first requires
the control bytes to equal the retained locked build. The only diagnostic
change adds `$ldx32_lo`, assigns it from `(i32.load (local.get $w))` immediately
after loading `$w`, and uses the local in the existing subtraction. It keeps
the original comparison, miss branch, access ordering and store unchanged.
`local-probe.json` retains the exact arm replacement, local declaration,
source hashes and module hashes. No shared source file was edited.

The actual LDX32 native arms are byte-identical:

| Engine | Range, end exclusive | Bytes | SHA-256, both sides |
|---|---|---:|---|
| V8 | `0x50f0..0x5156` | 102 | `33c37746a9e099319fdf9495c47b6a643dbe52f5723c7b77742c1acee6181f8a` |
| Ion | `0x6e9..0x757` | 110 | `226f23a763724cf9823424c74939e049ef9f50353bd6113bacfc4f52e36a2246` |

In particular, V8 retains all three instructions above. Function sizes stay
26,880 / 20,247 bytes. Whole-function byte identity is not claimed: captures
contain address-dependent relocations. The explicit local does not influence
the relevant lowering. The duplicate itself has **not** been optimized away.
There is no reason to carry this rewrite into the repository or benchmark it.

The next narrowly supported candidate is a different LDX32 subtraction
lowering: express the same modular arithmetic as `ga + (0 - lo)` to test
whether V8 avoids the redundant trapping load plus folded memory subtraction.
Support is the exact native sequence above, not a CPU benefit prediction.
It was not attempted here. It needs its own semantic and native screening,
including whether V8 canonicalizes it back to this same code; no speedup is
promised. No other hypothesis was explored.

## Scope, recovery and cleanup

No canonical recipe or corpus capture changed. FULL both-endpoint/all-instance/
all-global qualification and quiet CPU A/B were not run because native
screening rejected the probe. No 15% improvement or <=1% per-game regression
claim is made. CPU measurements are null. No game session, worker, benchmark
box, remote endpoint or public deployment was created; box ID, state, expiry,
create time, stop time and stop receipt are null.

Reproduce the build with `flock /tmp/wine-build.lock bash tools/build.sh`,
then run the retained `retain.cjs`, `inspect.cjs`, `semantics.cjs`,
`local-probe.cjs`, `inspect-local.cjs` and `compare.cjs` from the repository
root. Pass `local` to `semantics.cjs` for the diagnostic module. Pin the
existing entry-state test with `UOP_ENTRY_WASM` to each retained module.
Run module execution under a global emulator slot. Unique modules and native
segments remain in the run; Git plus the recorded binary diff archives source
identity without a source-tree snapshot.

A generated native-capture script initially had a JavaScript syntax error
before it could execute. The original error log is retained separately; the
corrected capture passes. No emulator/game runtime failed, no automatic
review rejection occurred, and no rejected historical action was retried.
Owned native temporary files and the board watcher are removed/stopped on
completion. Free disk remained above the owner's 1.5 GB floor.
