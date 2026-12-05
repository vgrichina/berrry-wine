# LDX32 add/neg subtraction: rejected at native screening

T-d77a4343 / T-cdda2617 / T-797f7d86, 2026-12-05. Ordinary Windows 98
WebAssembly emulator CPU/memory compatibility engineering. The single
`ga + (0 - lo)` diagnostic does **not** justify a source rewrite or benchmark.
V8 emits the exact original LDX32 arm, including its redundant trapping read.
Ion changes arithmetic instructions but removes neither a load nor an instruction.

Evidence: `scratch/runs/ldx32-add-neg-native-screen-20261205T195952/`.
The [preceding explicit-local review](ldx32-window-base-review-20261205.md)
is retained unchanged; that variant was not repeated. Historical LDX32 CPU
shares are attribution, not removable cost or projected speedup.

## Exact diagnostic and memory semantics

The locked build passes. Compiling the current live source closure reproduces
control SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
exactly. `control-commit.txt`, `control-source.patch`, `control-facts.json`
and the probe's source-input hashes retain the actual source identity,
including foreign WIP. No shared source file was edited.

`add-neg-probe.cjs` overlays only op33 in `$uop_fast`, in memory:

```wat
;; original
(i32.sub (local.get $ga) (i32.load (local.get $w)))
;; diagnostic
(i32.add (local.get $ga)
  (i32.sub (i32.const 0) (i32.load (local.get $w))))
```

There is no new local. The diagnostic module SHA-256 is
`1b49a988db704568e9e10bb262966d499e75d5fc8f4450a79de0aa3cdabddf2e`;
its layout matches control. Both expressions produce the same result modulo
2^32 for every `ga` and every value returned by the original shared load.
The additional constant and arithmetic cannot trap or access memory.

The original memory-event sequence remains: base-cell pointer/value;
index-cell pointer/value; scale; displacement; window pointer; window base;
span; on hit, destination pointer, delta, source dword, destination store.
The base read remains exactly once in source at its original position,
including under concurrency. No base is cached across operations or helper
calls. The unsigned `gt_u` check and `span-4` remain unchanged, including
zero spans and wrapped windows. `event-proof.txt` records the ordering
argument. This does not assume immutable metadata, atomic record publication
or a coherent snapshot of the record.

`semantics.cjs` adds exports only to expose the actual `$uop_fast`,
`$uop_window_poison` and `$uop_window_set_raw` bodies. All 22 cases pass
on control and all 22 pass on the diagnostic, with zero host calls.
They cover unsigned wrapped windows, zero span, last-dword hits and misses,
base/span/delta/source/destination traps, a destination aliasing its window
base, and another instance's real poison/set helpers on the same memory.
The two-instance checks are sequenced publication tests, not concurrent race
stress. The existing real-module `test/test-uop-fast-entry-state.cjs` also
passes on both modules, covering dispatch self-modification, service/resume,
budget, flags, histogram and fault ordering.

Execution used one global emulator slot (slot 2), with no game run. An earlier
480-second slot-1 admission queue expired before any module execution;
the subsequent any-free-slot admission succeeded. No emulator runtime failed,
no stale endpoint was contacted, and no automatic review rejection occurred.

## Fresh native captures

Both captures use the retained actual modules, x86-64, `$uop_fast` function
1629, V8 15.7.57 TurboFan and SpiderMonkey C158.0 Ion. `native.json` and
`add-neg-native.json` record hashes, versions, tiers and exact capture flags.
The helpers compile without instantiation or guest execution. Separate
LDX32 binary/assembly slices retain the reviewed arms; `compare.cjs` checks
their module and native-body identities.

| Engine | Range, end exclusive | Control / diagnostic bytes | Finding |
|---|---|---:|---|
| V8 | `0x50f0..0x5156` | 102 / 102 | Byte-identical, redundant read remains |
| Ion | `0x6e9..0x757` | 110 / 110 | Same one base read, no instruction reduction |

V8's arm hash is unchanged:
`33c37746a9e099319fdf9495c47b6a643dbe52f5723c7b77742c1acee6181f8a`.
It still emits:

```asm
511a: mov (%r9,%r12,1),%r15d
511e: mov %r11d,%r15d
5121: sub (%r9,%r12,1),%r15d
```

Ion control loads the base into `%edi`, moves `ga` into `%eax`, then
subtracts `%edi`. The diagnostic loads the base into `%eax`, negates it,
then adds `ga` from `%ecx`. It has the same byte length and instruction count,
with a serial load/neg/add dependency. Its arm hash changes from
`226f23a763724cf9823424c74939e049ef9f50353bd6113bacfc4f52e36a2246`
to `29941367b92ac0855e65c222403cbd5f012964d9b6a5fd16b428b454e35bb430`.
This is not a measured slowdown, and no native improvement is established.
Whole-function sizes remain 26,880 / 20,247 bytes; whole-function byte
identity is not claimed because native captures contain relocations.

## Decision and next candidate

Reject this diagnostic. There is no optimization commit, canonical or corpus
FULL qualification, quiet-box CPU A/B, 15% median improvement claim or <=1%
per-game regression claim. CPU results are null. No game session, worker,
benchmark box, remote endpoint or public deployment was created. Box ID,
state, expiry, creation, stop time and stop receipt are all null.

The next specific candidate, proposed only, is widening the subtraction to
`i64` and wrapping its result back to `i32`: zero-extend `ga` and the value
of the same original `i32.load`, subtract with `i64.sub`, then
`i32.wrap_i64` before the original unsigned comparison. Support is V8's
unchanged 32-bit memory-subtraction fold, while Ion demonstrates that a
different arithmetic lowering can retain one base read. This would test
whether the wider operation avoids that fold; it may canonicalize back or
cost more instructions. It needs a separate authorized semantic/native
screen, must preserve the same original shared read and event order, and
promises no CPU benefit. It was not compiled or executed here.

Reproduce the locked build, run `retain.cjs`, then `add-neg-probe.cjs` from
the repository root. Run `run-checks.cjs` under a global emulator slot;
run `inspect.cjs`, `inspect-add-neg.cjs` and `compare.cjs` for native captures.
Git plus the recorded binary diff and diagnostic overlay recover source;
unique modules and native slices remain in the run without source snapshots.
Owned native temporary files and the board watcher are cleaned up, and the
emulator slot is released. Free `/home` space remained above 1.5 GB.
