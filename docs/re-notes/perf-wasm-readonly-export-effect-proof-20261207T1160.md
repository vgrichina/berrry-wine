# Conservative Wasm export memory effects (T797 component, 2026-12-07)

Implemented `tools/wasm-export-memory-effects.cjs`, with generated focused tests in
`test/test-wasm-export-memory-effects.cjs`. This is Windows 98 emulator
compatibility/performance engineering. It is an implemented static component,
not a real-game production entry, runtime integration or performance measurement.
CPU/FPS, throughput and game speedup are null. No original game was run.

Evidence: `scratch/runs/perf-wasm-readonly-export-effect-proof-20261207T1160/`.
Per-game component entry:
`scratch/perf-suite/sol/wasm-readonly-export-effect-proof-20261207T1160.json`.
The LF20320 recorder/transport/scan/qualifier and producer freeze, perf1144's
producer/test/run/snapshot files, consumer and cache were left untouched.
Historical failures, rejected actions and their parts were not retried or edited.

## Exact compiled module result

The full locked absolute Node 24 build passed. Its unchanged canonical module is
2,649,814 bytes, SHA-256
`ed2fda46078a2214c7b74229b93ee93c4d28c4430eb98038fa8b4694c9371454`.
The run retains that exact module, complete export census and build closure.
Of 2,500 function exports, 1,093 prove memory-readonly and 1,407 refuse.

| Actual dominant export | Retained Sol10s calls (historical) | Current binary proof |
|---|---:|---|
| `get_yield_reason` | 40,015 | Memory-readonly; no global writes |
| `get_eip` | 8,008 | Memory-readonly; no global writes |
| `get_sleep_yielded` | 5,993 | Memory-readonly; may write global index 785 |
| `get_help_macro_suspended_token` | 9,993 | Refused: transitive atomic opcode |

The last refusal's function-index witness is
`12786 -> 12724 -> 12723 -> 517`; the final body reaches prefix `0xfe` at
body offset 28. The component refuses **all** atomics, including loads. It
makes no stronger assertion about that function's complete effects after the
first refusal. The other three getters account for 54,016 historical calls.
This is useful classification, not a measured reduction in hashing, a hit-rate
estimate, or permission to apply this current-module proof to another module.
The historical 215,026 full-memory observations/115.44 TB per engine remain
unchanged. No observation, crossing, endpoint, host check or global was removed.

`census-summary.json` lists every refused `get_*` export and its first refusal
witness; `current-census.json` lists every other refused export too. Refusals
include `get_mmx` and `get_edit_text` (stores), plus atomic-bearing DLL,
window/menu/title/client-rect, help, DirectX, TLS, logical-frame and timer
getters. They continue to require ordinary complete observation. A getter's
name is never proof.

The canonical module has 6,208 globals and exports none of them. It was
classified statically, not executed as an all-global native game proof. The
separate native correctness fixture exposes **all five of its globals**
(four mutable and one immutable) and has 128 KiB of memory. Its results cannot
be relabeled as a 512 MiB/6,208-global original-game proof.

## Proof boundary and API

`analyze(exactBytes)` copies the input, requires `WebAssembly.validate`, uses
the maintained `tools/wasm-abi-diff.js` metadata decoder, and independently
walks a conservative supported instruction subset. No source grep, name
allowlist, module mutation, instance binding, guest writes or guest calls are
used to analyze a module. SHA-256 includes **every module byte**, including
custom sections. Shared backing for the module bytes is refused.

The effect walk accepts scalar control/numeric/load/local/global operations
and direct calls. It checks signed and unsigned LEB bounds, instruction
immediates and complete body consumption. It follows direct callees, unions
possible global writes, and rejects cycles with an iterative graph traversal.
Stores of every scalar width, memory growth, bulk operations, all SIMD and
atomics, imported calls, indirect/ref/tail calls, unknown instructions and
unsupported features fail closed. An unsupported body refuses itself and
its callers; a malformed/unsupported module refuses the entire analysis.
An unused unsafe import does not certify anything about calls through it.
The ABI decoder's permissive SIMD walker is not used as the effect proof.

`readonlyExportProof(report, exportName, expectedModuleSha256)` requires a
live, deeply frozen analysis and the exact module SHA. Deserialized JSON is
only diagnostic and is rejected as authority. A supported report can still
contain refused exports; callers must request the specific export's proof.
`globalWrites` is a conservative transitive set, not permission to stop
observing globals. A refused export has `globalWrites: null`.

A future consumer may use the proof to reuse a **previously proved memory
digest only across one uninterrupted proven call**, including a trap, while
holding an exclusive parked writer for the complete interval. It must bind
the proof to the exact loaded module bytes, retain all crossings/endpoints,
observe all globals afresh and preserve host checks. This tool performs no
runtime binding or caching. Host JS writes, imported reentrancy, another
instance's interleaved calls, concurrent writers, instantiation/start effects,
or writes before/after that interval are outside the proof. Shared memory
requires actual exclusive writer custody; static analysis cannot supply it.

## Validation and custody

The focused test passes 229 checks. Generated modules cover all scalar load
and store families, signed constant boundaries, float immediates, branches,
loops, direct/transitive calls, global changes, cycles, direct/imported export
calls, hostile import names and actual reentrant host writes. Bulk init/copy/
fill/drop, growth, SIMD load/store/lane/constant, atomic load/store/RMW/CAS/
notify/fence, dynamic/tail calls, unknown opcodes, truncation, module identity
changes, mutable caller buffers and forged/deserialized analyses refuse.
Small raw binary fixtures cover instructions outside the maintained WATX
assembler's supported surface; valid fixtures also pass engine validation.

The exact emitted native script was executed in Node before native admission
(230 checks including the serialized control). Both actual V8 15.7.57 and
SpiderMonkey JavaScript-C158.0 pass 1,310,818 assertions each. For ten calls,
the reference hashes complete memory before/after, compares **every byte**,
and reads every global before/after. A comparison path retains the same
20 crossing observations and all global changes while reusing only the
individual call's before-memory digest. Global 0 resets from 77 to 0;
global 1 changes from -1 to 123456789012345. Those changes remain observed.
A proven trap is covered; refused guest stores and host writes independently
invalidate the whole-memory reference. The consumer/cache are not integrated.

ONE finite 900-second queue admitted ONE weighted slot after actual H31152
slot-release receipt, without preemption. The detached controller survived
foreground return. V8/SM and their outer supervisor exited normally with
zero status, no signals/leaks, both pipe EOFs, gzip finish/fsync, child joins
and slot release. Native fixture inputs/PNG/control endpoints are absent;
there was no original-game attempt, capture/profile/timed benchmark or box.
The minimum sampled native free space was above 6.84 GB, above the 1.5 GB floor.

Before native admission, ordinary offline fixture development encountered the
absent optional wabt package and WATX syntax differences (wrapper, folded forms,
named locals/labels, separate exports, passive data/table operations). The
final test uses the maintained compiler and small explicit binary fixtures.
These were development diagnostics, not automatic-review rejections or failed
native/game scopes. No closed endpoint was contacted or retried.

## Recovery

Git is the source archive. `source-recovery.json` records the exact source
commit, per-file hashes, relevant tracked binary diff and owned new-file
patches. It also names the tested module, compiler facts identity, fixture
WAT/binary, exact native script and independent reference JSON. The recovery
check reconstructs the source bytes from Git plus those patches using a
private index; it creates no checkout/worktree or source archive.

Focused reproduction:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/test-wasm-export-memory-effects.cjs
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  tools/wasm-export-memory-effects.cjs build/wine-assembly.wasm
```

To emit a fresh native fixture, add `--emit=NEW_DIRECTORY` to the focused test.
Run its exact `native-controls.js` under finite native supervision and a weighted
slot on each pinned engine. Do not reopen a retained runtime. The build is
`PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH flock /tmp/wine-build.lock bash tools/build.sh`.
No optimization variant or native-disassembly performance claim is made.
Box ID/state/expiry/create/delete/stop receipt are all null; no box was created.
`result.json` is written last after publication and custody checks.
