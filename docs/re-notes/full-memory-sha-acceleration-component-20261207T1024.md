# Standalone full-memory SHA-256 component

This task builds an auxiliary SHA-256 module for Windows 98 emulator performance
engineering. T797 remains incomplete. The frozen LF20320 recorder, transport,
scan, qualifier and projection producers are unchanged; no original game or
qualification process is run by this component task. Evidence belongs to
`scratch/runs/full-memory-sha-acceleration-component-20261207T1024/`.

## Interface and recovery

Build with absolute Node 24:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/full-memory-sha256-build.cjs OUTPUT_DIRECTORY
/home/user/.nvm/versions/node/v24.18.1/bin/node test/test-full-memory-sha256.cjs
```

The builder uses the vendored WATX compiler with `runtimeBuiltins:false`,
`standardWat:true`, `tailCalls:false`. It emits separate shared/unshared memory32
modules, each 9,906 bytes, and source/compiler/module pins. No emulator module,
guest snapshot or producer source is transformed. The common WATX source has
three functions and eight output globals owned by the auxiliary instance.
Only `input.memory` is imported. The emitted instruction audit rejects stores,
memory growth, indirect calls, extra capabilities and compiler-added allocators.
All compression state and the rolling sixteen-word schedule are locals. Padding
uses scalar byte loads and a 64-bit bit length, including the 512 MiB carry into
bit 32. Every complete block uses sixteen unaligned little-endian loads followed
by byte swaps; zero blocks follow the same compression rounds as other blocks.

```js
const sha = require('./tools/full-memory-sha256.js');
const reader = sha.create(existingMemory, {
  moduleBytes: exactSharedOrUnsharedModuleBytes,
  quiescent: true
});
const digest32 = reader.fullDigest(); // standard SHA-256, Uint8Array(32)
const digestHex = reader.hex(byteOffset, byteLength);
```

`fullDigest()` and `fullHex()` read the current memory size on every call, including
after growth. Slice endpoints are nonnegative safe integers checked before Wasm;
the raw `(i64 pointer, i64 byteLength)` ABI independently traps out-of-bounds and
negative inputs before reading. The return registers are hidden by the JS wrapper.
The module never imports or changes guest globals and never stores to guest memory.
Shared memory requires an explicit `quiescent:true` attestation: the caller must
park all writers for the synchronous call. The API cannot prove external writer
quiescence. It does not expose callbacks, source injection, eval or arbitrary
module execution: supplied module bytes are copied and checked against fixed
SHA-256 pins before instantiation. A mismatched module is refused.

Omitting `moduleBytes` selects the bounded-space portable JS fallback, retained
from the read-only portable consumer. This does not silently accept mismatched
Wasm. The same static JS source loads in Node, d8 and SpiderMonkey. Wasm imports
require a compatible declared maximum; portable mode also supports memories
without an explicit maximum. Shared writers must still be quiescent in portable
mode. Neither mode provides a coherent digest while concurrent writes occur.

Final module identities:

| Kind | SHA-256 |
| --- | --- |
| unshared | `22ba663c6a63afd1369b3238a9b64dea5b173dc52dbd3b4165588649fe730a6c` |
| shared | `6434ca94c90cddf95feabc8a98e3ac8c3ddde4d5563a29f60ebb6e9d378f1c5b` |

The WATX source SHA is
`32a29a227fc497d51f93e445ac9d3053d6a92a320b5c385276580ac0c9977656`.
Exact compiler and wrapper/test identities, native engine identities, binary
capability audits and Git/new-file recovery patches are retained with the run.
The public loader pins both module byte strings; changing the compiler or source
requires rebuilding, reviewing and validating new pins.

## Integration boundary

No existing unfrozen runner extension point admits this helper into the frozen
native consumer. Its serialized native source captures `portableSha`, and its
observer takes a byte-view hash callback without exposing the underlying
`WebAssembly.Memory` to an external accelerator. Replacing that callback through
source rewriting, monkeypatching WebAssembly, modifying serialization or injecting
code into the old scope would violate the producer freeze. None was done.

A subsequent authorized integration must explicitly create an auxiliary reader
from the actual existing memory, after restore and with writers parked, and use
`reader.fullHex()` exactly where the future producer would hash
`new Uint8Array(memory.buffer)`. Other byte arrays, including crossing-chain ASCII,
retain ordinary byte-slice SHA. The full digest must remain standard SHA-256;
all memory, every crossing, endpoints, every mutable guest global and all nineteen
host parts remain covered. This helper supplies no proof authority and mints no
qualification capability. Fresh same-live-process original observation, recording,
BOTH native qualifications and projection remain necessary under the unchanged
900-second production deadline. Retained component tests cannot substitute.

## Validation and measurements

The focused Node/OpenSSL test passes 760 vector placements in shared/unshared
memories through both the accelerated and portable paths. It covers the FIPS
empty, abc and two-block vectors; independent random, zero and all-one bytes;
padding lengths 55/56/63/64/65 and longer boundaries; misaligned and end pointers;
subnormal/NaN/signed-zero byte patterns; exact 32-byte output; growth; invalid
slices; corrupted module pins; and shared-memory quiescence refusals. The actual
emitted-opcode audit passes. The locked absolute-Node24 full build passed in
`build-v5-closure.json` with both EOFs, gzip completion and fsync. No implementation
file changed after that build.

CPU/FPS for games and full T797 qualification remain null. This is a standalone
hashing cost experiment. Final quiet-box measurements and closure follow below.

## Preserved diagnostic failures

The first quiet box used a superseded 10,880-byte build containing unused WATX
allocator helpers. Its forty successful trials remain diagnostic evidence, not
measurements of the final pinned component. Removing those helpers produced the
three-function, eight-global modules above; byte-identical recovery is verified.

The second box used the final module but attempted three hashes per timing
sample. The unchanged 900-second supervisor deadline terminated that scope with
exit 143 after twenty-seven completed trials. Both engines had already passed
all correctness cases, but remaining repeats, controls and native captures were
absent. Completed per-trial receipts are retained unchanged; active partial gzip
files are not claimed to have completed. The supervisor joined all descendants,
the driver closed both pipes and gzip streams, and all three slots were free.
Evidence was retrieved and verified before normal archive. A new task-local
synthetic fixture uses one complete 512 MiB hash per sample and five repeats;
it does not extend or retry the failed process scope.

Initial local WATX multi-result/export-syntax corrections, a mistaken build
command filename, a calibrated build-budget failure, and two local historical
receipt-checker failures are recorded in the run. The later locked build passed
without changing its budget. The 0928 recovery v6/v7 WIP, its invalid-v3 custody
history, RF0948 rejected finalizer and parts, all frozen producers and foreign
working-tree changes were preserved. No rejected action or closed runtime
endpoint was retried.

## Final quiet-box result

The final fixture completed 36 trials normally: 793 small checks per native
engine, eight full-memory correctness trials, five full-512-MiB repetitions per
variant per engine, and three zero-hash controls per engine. Independent Node
crypto digests agree exactly (zero differing digest bytes). Full shared/unshared
zero and patterned memories, first/last-bit coverage controls and a misaligned
512-MiB-minus-two-byte slice pass. Every guest byte and all four guest globals
are unchanged after hashing. All trial child processes closed both pipes, finished
gzip, fsynced logs and exited; no observed engine PID remained alive. The
optional capture helper then failed on a tier-argument ordering error, yielding
exit 1 after all 36 measurement/correctness trials had been saved. The outer
supervisor then joined without leaks and all weighted slots were free. That failed
auxiliary outcome and original logs are retained unchanged. A new offline
capture directory ran under a fresh supervised process scope, exited zero and
joined both engine/helper children. The complete
file inventory was retrieved and SHA-verified before archive.

| Engine | Portable median process CPU (ms) | Wasm median process CPU (ms) | Process ratio | Diagnostic Wasm CPU/hash (ms) | Observed conservative range (ms) |
| --- | ---: | ---: | ---: | ---: | --- |
| v8 | 29547.506 | 18629.243 | 1.586 | 2113.736 | 1649.863–2642.89 |
| sm | 40834.28 | 14252.237 | 2.865 | 2365.169 | 0–3318.349 |

CPU is wait4 user+system over the actual native engine process and all threads.
Process costs include startup, compilation, allocation, pattern initialization,
one full-memory hash and every-byte after-check. The diagnostic per-hash number
subtracts the separately repeated zero-hash control median. The range subtracts
the opposite observed control extreme from each observed variant extreme; it is
not a confidence interval. Integer-microsecond counters do not imply microsecond
measurement accuracy; kernel accounting granularity was not established. All
samples, controls, ELF/version identities and counter-source/binary hashes are
retained. The portable comparator is the unchanged frozen portable SHA function,
retained in a new fixture file with source identity. The same bytes and coverage
are hashed by both implementations.

For v8, multiplying the diagnostic accelerated per-hash estimate by 96 gives 202.919 CPU seconds (observed conservative range 158.387–253.717). This is a cost projection, not wall-clock qualification.

For sm, multiplying the diagnostic accelerated per-hash estimate by 96 gives 227.056 CPU seconds (observed conservative range 0–318.562). This is a cost projection, not wall-clock qualification.

Engine identities: v8 `V8 version 16.1.77`, ELF SHA-256 `98434314b2346c37dbaae096a8a4da7d50107c8034568cdf7207510259de2966`; sm `JavaScript-C162.0`, ELF SHA-256 `336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`. CPU/core details are retained verbatim in `environment.json` and `component-measurement.json`. Native TurboFan/Ion captures of the final pinned shared module and function-indexed disassemblies were collected in the new capture-v2 directory only after timing and closure of the previous scope; their structural inspection is recorded in `native-code-inspection.json`. No exact CPU-instruction root cause is claimed.

| Box | Created UTC | Expiry UTC | Archived UTC | Stop receipt |
| --- | --- | --- | --- | --- |
| `bx_qw7wqrms` | 2026-12-07T10:00:38.623Z | 2026-12-07T11:30:38.227Z | 2026-12-07T10:14:03.816Z | `stop_1dc9bf3db316215d` |
| `bx_y5eddb54` | 2026-12-07T10:14:07.117Z | 2026-12-07T11:44:06.775Z | 2026-12-07T10:31:18.773Z | `stop_b282f4e73a5ad215` |
| `bx_9du5s2jy` | 2026-12-07T10:31:23.159Z | 2026-12-07T12:01:22.831Z | 2026-12-07T10:45:21.416Z | `stop_cfd0e949218a375a` |

Allocation used healthy API/key state, current limits, fully paginated inventory,
the shared allocation lock and a persisted idempotency key before each POST.
Each box had a server TTL of 5,400 seconds and an independently detached cleanup
guard before creation. Boxes were sequential; each run used one weighted slot
and a finite 900-second runtime. No game binaries, repo copy or source-tree
archive was uploaded. No original game was run.

The component is usable and tested, but T797 and production qualification remain
incomplete. Game CPU/FPS are null, and no deadline-removal or game speedup is
claimed. Frozen producer integration remains the explicit future boundary above.

The measured box reports AMD EPYC and 4 logical CPUs. One SpiderMonkey zero-hash control consumed 23,812.426 ms versus 11,718.861 and 11,887.068 ms for the other controls. It remains in the raw data. Consequently its conservative subtraction range reaches zero; the median-subtracted 12.239 ratio is diagnostic and unsuitable as a precise speedup claim. The primary observed whole-process ratios are 1.586 for V8 and 2.865 for SpiderMonkey. Neither establishes the complete original qualification fits 900 wall-clock seconds.
