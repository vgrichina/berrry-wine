# Heroes III exact dispatch source target, 2026-12-05

**Retained function 1618 is exactly `$uop_fast` in
`src/07d-uop-engine.wat`. The concrete target is its repeated histogram-enable
global read.** Cache that flag at entry and refresh it after either SSE helper
returns. This is a proposed source change, not an implemented optimization or
a speedup claim. The immutable capsule cannot admit this edit under the
existing comparison contract.

Evidence: `scratch/runs/heroes3-dispatch-target-20261205T0106/`.
This continues the [same-process native profile](heroes3-native-profile-20261205T003731.md).
Disassembly is solely Windows 98 emulator compatibility and performance
engineering. No original-game patch, game-media inspection, guest route,
profiling rerun or local benchmark was performed.

## Exact binding, including the compiler recipe

The fixed recipe remains
`scratch/runs/20261203-heroes3-post-gate-repair-movement/heroes3_demo/recipe.json`
(SHA `5fd61dd0d2e552d988bfed126cccb617475bcb7d5a5a1d2f16f9a73abd347732`).
Its source is commit `f40513af1f75922c0544d02baec78d776cc953ab` plus retained
`source.patch` SHA
`e60ac052933aeea3ee3e7a1e04fee7762020137f8a8e3a84132789d4bb93c870`.

`bind.cjs` reconstructs those Git blobs and applies patch hunks **in memory**,
checking every context line. All **152** input hashes match the retained
`watx-facts.json`, including `src/07d-uop-engine.wat` SHA
`29e30261de7bbbd38050fced8046d3ecfc3fa44eeefc6bc3b11faf941d3b6791`.
The four historical compiler stages reproduce compiler fingerprint
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`;
the seven byte-producing build dependencies reproduce build fingerprint
`ff91f594b6ff9153d607b9372c378c1876319f6952c7164647611e15967cbcf1`.
These are checks against retained facts, not current-tree assumptions.

The historical `watx-closure.js` prepares protected exports and compiles with
production/standard-WAT, runtime builtins disabled, strict declarations,
tail calls enabled and canonical regions. Its historical layout stamper
produces the canonical module. The historical snapshot transform
`lib/snapshot/wasm-state.js::prepareModuleBytes` then produces the recorded
runtime twin. Neither generated module is written or substituted into a pin.

| Reproduced bytes | Size | SHA-256 |
|---|---:|---|
| Canonical module | 2,624,624 | `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f` |
| Snapshot twin, byte-identical to retained file | 2,680,309 | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` |
| f1618 body, including locals | 13,645 | `18dbf2851a095ced206d5f7711a4787a58a8aa5955761f89f43a8597d1edf490` |

There are 310 function imports; f1618 is defined-body ordinal 1308 (zero based).
The rebuilt compiler resolves it as `$uop_fast(pc:i32,budget:i32)->i32`.
Its canonical byte interval is `[365031,378676)` and its twin interval is
**`[420689,434334)`**. Every original function body is byte-identical between
canonical and twin; the snapshot's added wrapper does not change this body.
`exact-binding.json` records these independent structural/body checks.

This closes the historical source-name question for this exact module. It
does not attest the producer's historical runtime-read journal, qualify the
current tree, or map another module's numeric index. Guest map-controller
CPU, individual uop costs and guest-PC attribution remain **unknown**.
The previously measured 47.90% V8 / 39.51% SM shares can now be named
`$uop_fast` for this module only; they do not price the proposed operation.

## One smallest conservative change

In that exact source, `$uop_fast` starts at line 2845. At line 2852 its loop
reads `$uop_hist_on` before every dispatch. The decoded global-get operand is
at twin byte 420707; global index 2032 is the instance-private mutable i32
`$uop_hist_on`. Its sole Wasm setter is the protected implementation of
`set_uop_hist_enabled`. Snapshot also exposes the mutable global, so a host
callback must not be assumed incapable of changing it.

The emitted direct-call graph is small and exact:

| Caller | Direct callees | Indirect calls |
|---|---|---|
| f1618 `$uop_fast` | f1615 histogram note; f1607 SSE register helper; f1608 SSE memory helper | none |
| f1615 `$uop_hist_note` | f1611 `$uop_hist_inc` | none |
| f1611 `$uop_hist_inc` | none | none |
| f1607 / f1608 SSE helpers | none | one each, `$handler_t` |

None of these five bodies writes global 2032 or directly calls an import.
The histogram path cannot reenter the host. The SSE helpers' indirect targets
were **not** proved callback-free; an entry-only flag cache would therefore
make an unsupported assumption. This matters even though nearby source prose
describes the fast arms as call-free: the retained emitted code has those
two helper calls.

The proposed edit is precisely:

```wat
;; Add one private local beside the other uop_fast locals:
(local $hist_enabled i32)
;; Immediately before (loop $L):
(local.set $hist_enabled (global.get $uop_hist_on))
;; Replace only the loop's enable condition:
(if (local.get $hist_enabled)
  (then (call $uop_hist_note (i32.load (local.get $pc)))))
;; Immediately after EACH existing call to uop_sse_rr / uop_sse_mem,
;; before the PC advance and backedge:
(local.set $hist_enabled (global.get $uop_hist_on))
```

This removes repeated global reads between entry/helper-return refreshes,
while retaining the branch and exact histogram accounting. Every return to
`$uop_run` discards the cache; a new invocation reads the flag again. Every
potential indirect callback inside this function is followed by a refresh.
Memory writes by operation arms cannot alias a defined instance-private
global. No opcode is cached across a store; no uop arm, guest PC, budget,
flags, memory guard or service protocol changes. This is distinct from the
older [opcode-cache candidate](../perf/uop-fast-shared-optimization-20261202.md).

## Matching native causal evidence

`analyze.cjs` reassembles **all bytes** from each already-retained selected
objdump listing, checks contiguous addresses and the exact code extent, and
verifies both assembly and native-code hashes against the same-process
metadata. No raw archive member was extracted or new native code generated.

| Engine / optimized tier | Original PID | Code bytes | Code SHA-256 |
|---|---:|---:|---|
| V8 16.1.70 TurboFan, x86-64 | 7263 | 26,816 | `33715b1e5fb624be745919653cb489304ae1f5be04c4e14c627c724b7829a8f0` |
| SM C163.0a1 Ion, x86-64 | 8188 | 20,819 | `bd1538914e26929e042ef798772f75594384d898a334c778355e727c46659e63` |

V8 loop header `+0x61` compares the global backing slot with zero and `+0x69`
branches to histogram work. SM `+0x3b` loads the global-cell pointer, `+0x42`
loads its value, `+0x44` tests it and `+0x46` branches. Their normal operation
arms return to the loop header, so these flag reads recur. These native
instructions corroborate a surviving source operation; they establish no
latency, iteration count or savings. In particular SM's samples at `+0x44`
and V8's opcode-load/compare samples at `+0x12fb/+0x12ff` cannot price the
flag load or turn this proposal into a speedup estimate.

Both engines retain stack-held PC/state. A new live local can spill, extend
live ranges or increase code size. The proposed local may therefore fail to
reduce total native work. No candidate native listing or CPU result exists.
Engine ELFs, flags, module and tier identities remain those in the predecessor's
`native-verification.json`; `causal-evidence.json` pins the reused metadata.

## Remaining barrier and validation boundary

No production edit was applied. The maintained
`tools/perf-crossbuild-qualify.cjs::compatible` requires byte-identical local
declarations, then complete original function/global name maps for a general
body edit. This proposal adds a local; the exact retained module is also
stripped. Reproducing the source does not waive either rule. No duplicate
qualification inventory/audit or refused replay was run, and names were not
added to or substituted for the qualified original.

To implement this exact proposal against this capsule, the comparison contract
would first need explicit support for a private added local and the proved
historical declaration binding, while preserving all original input bytes and
strict FULL endpoint/crossing checks. Alternatively a separately authorized
new named baseline could support a different qualified comparison; it would
not be this retained capsule. Neither contract extension nor new capture is
part of this task.

Required implementation checks remain: histogram off/on, enable transitions
between invocations and during both SSE helper callbacks, memory/service
retries, focused interpreter tests and the locked full build. Any performance
claim additionally needs original/candidate strict FULL controls for the same
300 calls, 101 MARKs, 10,000 guest milliseconds and eight presentations;
quiet-box repeated CPU A/B; and both matching candidate/control native
disassemblies. The predecessor's successful original controls cannot validate
an unbuilt candidate.

The two evidence scripts pass their exact recipe, byte-reproduction,
instruction-graph and native-hash assertions. This tracked change is
documentation only; no full build or guest test was needed or claimed.
No benchmark box, emulator slot, endpoint or worker was created. Box ID,
state, expiry and stop receipt are all null. All qualified/open inputs and
the compact archive remain in place; nothing was replaced or archived.
New local evidence stays below 200 MB and actual `/home` free space above
6 GB. Git and the owned note patch retain this documentation; ownership release
and resource checks precede the final `result.json`.
