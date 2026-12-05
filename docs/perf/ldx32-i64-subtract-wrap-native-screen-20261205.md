# LDX32 i64 subtraction then wrap: rejected at native screening

T-d77a4343 / T-797f7d86, 2026-12-05. Windows 98 WebAssembly emulator
CPU compatibility/performance work. One in-memory candidate removes V8's
duplicate window-base read, but adds two Ion instructions. **Reject it** under
the required benefit check for both engines. No emulator source edit or CPU
optimization is committed.

Evidence: `scratch/runs/ldx32-i64-subtract-wrap-native-candidate-20261205T202819/`.
The [explicit-local review](ldx32-window-base-review-20261205.md),
[add/neg rejection](ldx32-add-neg-native-screen-20261205.md) and
[internal CPU census](uop-fast-internal-cpu-review-20261205.md) were read;
those candidates were not repeated. Historical sampled LDX32 shares are
attribution, not removable cost or projected speedup.

## Exact candidate and semantics

The full locked build passes. Compiling the current live source closure
reproduces control SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
exactly. Git HEAD, binary source diff, compiler facts and input hashes retain
its source identity, including untouched foreign WIP. `i64-probe.cjs` overlays
only the existing op 33 subtraction in `$uop_fast`, without new locals or
function-layout changes:

```wat
(i32.wrap_i64
  (i64.sub (i64.extend_i32_u (local.get $ga))
           (i64.extend_i32_u (i32.load (local.get $w)))))
```

Candidate SHA-256:
`c874e21fcbf71ddfb9caee2f67a27a732934ab52e6e9b0a00b0f6416f566f6e6`.
Low32(zext64(ga)-zext64(lo)) equals the original modular i32 subtraction
for all unsigned operands. The wrap occurs before the unchanged unsigned
comparison; `span-4` still wraps, including spans below four.

The original shared base load remains once at its original memory-event
position. The order remains base-cell pointer/value, index-cell pointer/value,
scale, displacement, window pointer, base, span, then on hit destination
pointer, delta, source dword and destination store. Pure extension/subtraction/
wrap cannot trap. Nothing is cached across operations, publications or helper
calls; authoritative overlapping shared heap state and aliased destination/EA
cells retain their effect. Lazy/ready commit, flags, service, budget and fault
paths are untouched. `event-proof.txt` records the ordering argument.

Control and candidate each pass 36 real helper cases in Node, V8 TurboFan
and SpiderMonkey Ion: cold and 4096 repeated hot calls, histogram off/on,
window edge, negative/high-bit operands, wrapped window, zero span, masked
scale and negative displacement, unaligned source/destination, destination
aliasing either EA input or window base, real other-instance poison/set,
and base/span/delta/source/destination traps. Host calls remain zero. These
are sequenced shared publication tests, not concurrent race stress.
`test/test-uop-fast-entry-state.cjs` also passes on both retained modules,
covering self-modification, service/resume, budget, lazy flags, histogram and
fault ordering. Source order supplies the proof where identical trap messages
cannot distinguish fault sites.

The first semantic process scope exited 1 after the Node and V8 checks passed:
the SM harness used V8's `readbuffer`, failing before SM instantiation. That
scope closed with no leaks. The preserved corrected SM-only harness uses
`os.file.readFile(path,'binary')` and passes in a fresh supervised scope.
Global emulator slots were held for module execution; no game ran.

## Fresh native evidence

Fresh x86-64 captures use actual function 1629, V8 15.7.57 TurboFan and
SpiderMonkey C158.0 Ion. `native.json` and `i64-native.json` retain versions,
flags, module/facts/native hashes and capture ranges. Capture compiles without
instantiation. `comparison.json` binds each assembly slice to its module.

| Engine | Control range | Candidate range | Bytes | Instructions |
|---|---|---|---:|---:|
| V8 | `0x50f0..0x5156` | `0x50f0..0x5156` | 102 / 102 | 25 / 25 |
| Ion | `0x6e9..0x757` | `0x6e8..0x75b` | 110 / 115 | 29 / 31 |

Ranges are end-exclusive. V8 replaces the second memory read in subtraction
with register arithmetic:

```asm
511a: mov (%r9,%r12,1),%r15d
511e: mov %r11,%rax
5121: sub %r15,%rax
```

Ion still reads the base once, but now adds `mov %edi,%edi` and
`mov %eax,%eax` around the 64-bit subtraction. It removes no memory traffic
and adds five arm bytes. Whole-function sizes remain 26,880 / 20,247 bytes;
whole-function byte identity is not claimed because of native relocations.
This establishes no measured slowdown or speedup, and fails the required
both-engine native screen.

## Strict qualification and disposition

No candidate is installed into the canonical build. The maintained
`canonical-cpu-gate.cjs` explicit source/module binding contract from
`1a7dcd3be` was reviewed; an in-memory probe is not relabelled as a bound
source build. Its candidate/preflight/run stages are not entered after this
native rejection. A finite offline call to the maintained crossbuild qualifier
also refuses this diagnostic pair: general body edits require complete
function/global identity names. The refusal is retained as **INCOMPARABLE**;
no names, layouts, hashes, snapshots or flush settings were changed to bypass it.
The prior frozen `bb1ea90e` versus current `15217e72` declaration mismatch
(17809 versus 17819 functions) remains incomparable and untouched.

There is no strict canonical FULL both-endpoint/all-memory/all-global/
all-instance acceptance or valid CPU A/B. No new capture is needed for a
rejected candidate, and no RA95/BG2/Sol timing bundle is queued. CPU is null;
no 15% median gain or <=1% per-game regression claim is made. Solitaire's
logical frames remain null; GDI changed-display publications are not frames.
No game, worker, benchmark box or deployment was created. Box ID, state,
expiry, create/stop times and stop receipt are all null.

Reproduce the locked build, then retained `retain.cjs`, `i64-probe.cjs`,
`inspect.cjs`, `inspect-i64.cjs` and `compare.cjs` from the repository root.
Run `run-checks.cjs` and the corrected `sm-checks.cjs` under an emulator slot;
`shell-checks.cjs` retains the initial SM harness error. Unique modules/native
slices and exact overlay survive in the run; Git and binary diff recover
source without a source-tree snapshot. Free `/home` stayed above 1.5 GB.
Historical automatic rejections and foreign WIP remain untouched. Ownership
and the board watcher are released on completion; `result.json` is last.
