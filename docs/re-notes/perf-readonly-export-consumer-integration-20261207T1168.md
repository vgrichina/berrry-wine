# Optional readonly export endpoint consumer (T797 component)

This implements an optional independent consumer integration of published
`6ff93a2f1`'s exact-Wasm memory effect analyzer. It is Windows 98 emulator
compatibility/performance engineering, not a new game proof or CPU measurement.
No original game was run. CPU, FPS and game speedup remain null.

Evidence: `scratch/runs/perf-readonly-export-consumer-integration-20261207T1168/`.
The unique per-app entry is
`scratch/perf-suite/sol/readonly-export-consumer-integration-20261207T1168.json`.

## Optional interface and authority

The new memory reader kind is `full-memory-sha256-readonly-export-v1`:

```js
memoryReader: {
  kind: 'full-memory-sha256-readonly-export-v1',
  shared: ABSOLUTE_PUBLISHED_SHARED_SHA_MODULE,
  unshared: ABSOLUTE_PUBLISHED_UNSHARED_SHA_MODULE
}
```

Both scalar SHA helper modules and their published loader retain their exact
existing identities. The default portable reader, `full-memory-sha256-v1` and
`full-memory-sha256-exact-cache-v1` retain their existing behavior. This new
version does not use the exact-byte cache or its memory-sized private copy.
The consumer pins the policy, analyzer and ABI decoder sources in the native
qualification tool closure. The projection adapter already preserves optional
reader identities and these additional pins.

`tools/perf-readonly-endpoint.cjs` compiles a private copy of the exact module
bytes that it analyzes. A private WeakMap binds the actual immutable compiled
module object to its live, deeply frozen analysis. Unregistered module objects
cannot borrow another module's analysis, even when their bytes are identical.
Caller byte aliases are never compiled. Shared backing for module bytes is
refused. Names, source patterns and JSON diagnostics grant no authority.

Actual native shells execute the unchanged published analyzer and ABI decoder
sources through a narrow Buffer/crypto adapter. SHA-256 covers every loaded
module byte. The live analyzer's WeakSet authority is created in that shell;
no effect report is deserialized as authority. An analysis refusal falls back
to the complete memory reader, rather than silently certifying the export.

## Exact interval and writer custody

Every export's before observation reads complete memory afresh. Only the return
observation of that same proven export can reuse its before-memory digest.
All mutable globals of every instance are read afresh in both observations,
including globals the function writes. The ASCII crossing chain, arguments,
return values, every crossing, every endpoint and every host check remain.
`get_sleep_yielded`'s global785 write therefore remains fully observed.

The native replay creates its own private memory and every instance. Its
imports are synchronous replay handlers, not the original external host.
It launches no worker and publishes no memory to another process or worker.
During an observed native call, its other instances and JS writer are parked
on that same synchronous stack. The pinned SHA helper is read-only. This is
the actual exclusive-writer custody used here; static effect proof alone does
not supply custody. Applying this policy to an externally shared worker host
is outside this supported integration.

A proven function cannot reach an import, dynamic call, store, memory growth,
atomic instruction or unproved callee. Object arguments refuse reuse because
native Wasm coercion could execute arbitrary host writes. The observer also
checks an operation epoch, buffer identity and memory length. Imports,
other-instance calls, module compilation and instantiation change the epoch.
Traps conservatively perform a complete after-memory read, including proven
readonly traps. No digest survives the call interval: host writes, instance
start effects and memory growth between calls all precede another fresh before
observation. There is no name allowlist, dirty hint, sampling or zero omission.

The help-token export remains refused through its atomic call chain. Its before
and after memory observations are both complete. The LF20320 recorder,
transport, scanner, qualifier, producer, legacy, UT and libgdi paths were not
edited. The production loader's complete 19-part host validation is unchanged.
Perf1144 explicitly closed its final pinned native scope at 12:11:27.951 UTC
before this worker claimed or mutated the consumer dependency.

## Generated correctness controls

`test/perf-readonly-endpoint-consumer.cjs` creates fresh binary fixtures. Its
reference and optional paths compare the complete crossing chain, every
individual crossing state, all endpoints, whole-memory SHA-256 and every
mutable global in every instance. Fixtures contain 786 mutable globals,
including all four scalar types and an actual global785 reset, with two to
four instances sharing the same memory.

The small controls cover host writes before and after calls, another instance's
stores, an import that writes and reenters another instance, object argument
coercion, unproved guest stores, atomics, proven and writing traps, JS and guest
memory growth, new-instance start writes, externally compiled module identities,
caller byte aliases, forged/frozen/JSON proof reports and wrong module SHA.
Independent Node crypto digests verify initial and final complete memory.

The bounded large controls allocate actual 536,870,912-byte memory, separately
shared and unshared. They execute readonly global changes, host writes, a
refused guest store and a trap, compare all crossing states/endpoints/globals
against the full-memory reference, and check every final byte against the known
reference. Their independent expected SHA values are generated by streaming all
512 MiB through Node crypto, not by relabeling the small fixture.

Both actual V8 15.7.57 and SpiderMonkey JavaScript-C158.0 pass 97 checks in
the small controls and 73 in the large controls. Each small unshared/shared
case avoids 14 full hashes (51→37 / 53→39), retaining 48/50 crossings and
three endpoints. Each actual 512 MiB unshared/shared case avoids six full
hashes (18→12), retaining all 16 crossings and two endpoints. These are
executed component counts, not measured game hit rates.

The actual optional `nativeSource` compressed replay also passes on both
engines, with all 24 crossings, both endpoints, every instance/global and
all six transport segments retained. Its proof is identical to the portable
reference; it avoids four hashes per engine. Changed endpoint memory and
each endpoint global are rejected. This separate fixture has 128 KiB of
memory and eight mutable globals per instance; it is not the 512 MiB fixture
or a 19-part game proof.

The detached controller survived foreground return and admitted two slots
only after H31176's actual slot-close receipt. Admission was bounded to 900
seconds, without preemption. All native, transport and outer scopes exited
normally with both pipe EOFs, gzip finish/fsync and child joins; both slots
were released. Final native results and stream/process custody are recorded
in the run.
No timing, throughput or native-disassembly performance claim is made; there
is no interpreter or SHA Wasm optimization variant.

## Retained Solitaire accounting

The exact retained Solitaire module is SHA-256
`c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`.
It was analyzed independently rather than borrowing a current-module proof.
Its retained call counts classify 74,299 export return observations as statically
eligible. Under uninterrupted custody for every such call, 140,727 fresh whole
512 MiB hashes would still remain: 75,552,232,833,024 bytes per engine. All
215,024 crossings and two endpoints would remain in the proof. Globals and
host checks would remain fresh at every observation.

**Actual hashes avoided in a new native game replay: zero.** These retained
counts are offline eligibility arithmetic, not executed digest reuse or game
performance. The retained recording used `sync=heavy`; it is not upgraded to
a new `sync=all` production input-coverage or 19-part game proof. No predictably
oversized full-game qualification was attempted. T797's authentic real-game
entry, both-engine game proof, same-live-original projection and quiet repeated
CPU measurements remain outstanding.

## Recovery and reproduction

`source-recovery.json` records exact Git base `50118182159ffec02d1cc859a43b37fd47e7b3fa`,
source hashes and binary/new-file patches. Recovery has been checked by applying
the patches in a private Git index and comparing every recovered byte; no
checkout, worktree, source-tree copy or archive is required. Generated native
scripts, unique fixture modules and SHA identities are retained in the run.
Rebuild fixtures in a NEW directory using absolute Node24:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/perf-readonly-endpoint-consumer.cjs --emit=NEW_DIRECTORY
```

For actual large controls, add `--large --prepare-only` and run the emitted
`native-controls.js` on each actual native engine under finite supervision,
TWO weighted slots and complete stream/process custody. For the actual optional
compressed nativeSource integration, use `--prepare-only --native-replay` with
`--emit=ANOTHER_NEW_DIRECTORY`, `WARP_D8`, `WARP_SM` and SpiderMonkey library path.
Do not reopen any retained runtime or endpoint.

The locked absolute Node24 build passes with canonical module SHA-256
`ed2fda46078a2214c7b74229b93ee93c4d28c4430eb98038fa8b4694c9371454`.
Its first invocation passed gates/compilation but failed the existing normalized
compile CPU budget (374.94 versus 354.53 calibration units). An identical second
invocation passes; the failure is retained, and no budget was changed.
An initial offline retained-accounting script had a relative require-path error;
its fresh v2 correction passed. Neither was an automatic-review rejection or a
failed native endpoint. Historical failures and rejected actions/parts remain
unchanged. No box was created: box ID/state/expiry/create/delete/stop receipt
are all null. `result.json` is written last after publication and custody checks.
