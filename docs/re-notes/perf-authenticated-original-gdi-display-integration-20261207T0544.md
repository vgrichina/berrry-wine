# Authenticated original GDI display integration

Task T-797f7d86; evidence:
`scratch/runs/perf-authenticated-original-gdi-display-integration-20261207T0544/`.
Windows 98 emulator compatibility and performance engineering, using small
authored fixtures and an authored x86 PE. No original game, retained corpus
replay, Wine, Python, worker, worktree, Boat box, heavy capture, profile or
benchmark is involved. CPU and FPS remain null.

## Runtime interface

`tools/perf-original-observer.cjs` accepts an optional production display:

```js
const observation = create({
  sourceBytes, memory, input, sourceFiles, registry,
  startBatch, endBatch, serializedWriters: true,
  display: { renderer, ctx, host, gdi }
});
```

Instantiate the actual original interpreter through this adapter. Register
the production host parts, including the version 1 `renderer` part, before
the first boundary. Supply snapshots and ordinary boundary packets as in the
0472 interface. Do not supply `presentation.gdiDisplay`: the observer obtains
both cursors directly from the installed original renderer ledger. An already
wrapped or fabricated renderer is refused.

The new `tools/perf-original-gdi-adapter.cjs` installs the existing
`lib/gdi-display-audit.js` interface and listens only within the actual
production repaint/composition/publication transaction. It retains every
completed publication, including unchanged displays, in original order.
Windowed interval events must exhaust the start/end cursor range and match
the renderer's publication sequence. Missing, extra, reordered, relabelled
or altered events fail validation. The adapter independently obtains the
production canonical renderer serializer and compares its complete encoded
state with the registered part and both saved HOST chunks. The cursor,
baseline pixel hash, exact dimensions, renderer sequence and version are
bound to those canonical endpoints.

The ledger's identity includes a fresh observation session, the original
input/source/module pins and the exact batch interval. Its sources and
adapter are hash-pinned. The counter reader accesses the verified actual
mutable global directly; it does not add an unobserved getter call to the
separate recorder execution. The frozen ledger, recorder, transport, scanner
and qualifier producers are unchanged.

After `finish()` and writing the evidence in a new directory, `release()`
returns the renderer and interpreter to ordinary execution for normal guest
shutdown. This cannot extend the sealed observation. Guest inputs are never
held by these fixtures.

## Explicit acceptance and trust boundary

Use a new request with `kind: 'compressed-gdi-endpoint-request'`. The GDI
loader retains the compressed consumer's complete memory, all mutable globals
of every instance, every import/export crossing, input coverage, canonical
host schema, snapshot fingerprint, instance identity and 8..12 guest second
requirements. Its sole denominator branch requires zero DX frameEnds at both
endpoints, zero mixed publications and a positive authenticated count of
changed GDI-only display composites matching `work.presentedFrames`.

The frozen legacy consumer remains strict and does not admit a GDI request.
The new loader reuses its unchanged grammar audit, native source generator
and native result validator. Both distinct actual native engine families,
their binaries/versions, exact tool pins, complete state proofs and normal
closure with BOTH EOFs remain mandatory.

Supply the **actual unchanged object** returned by the original observer as
`originalObservation` to `qualifyNative` and
`perfSuite.projectCompressedQualification`. This is an in-process capability
checked against the observer's private output registry and complete output
digest. It is not a caller-selected signing key or a claim that hashes alone
prove an honest renderer. Copied JSON, reconstructed objects, replay outputs,
modified live observations and historical artifacts cannot mint the
capability. Retained artifacts remain inspectable after restart; fresh
acceptance requires a new live original observation. The disk observation
must also equal the live capability exactly.

The suite projection reports the ledger source, changed-display denominator,
separate `directXFrameEnds: 0`, and null logical frames. It explicitly states
`original-display-ledger; no replay rerasterization`. A WARP replay does not
run the compositor. Hidden, offscreen, occluded or identical writes do not
become changed displays; any DX/GPU/DirectDraw mixed scene is excluded.

Projection is qualification only: `measurementReady: false`, `cpu: null`,
`fps: null`. Transport-host-and-native-shell CPU remains incompatible with
engine-process CPU. This introduces no measurement, speedup or admission to
the comparison gate. Legacy native calls retain their 300-second bound;
the explicit authored GDI full-state fixture may request a finite native
deadline up to 900 seconds, independently supervised under two weighted slots.

## Validation and recovery

`test/perf-original-gdi-adapter.cjs` exercises the actual production compositor
and canonical GDI surfaces. It checks coalescing, identical/hidden/offscreen
writes, changed visible composites, canonical renderer endpoints, forged hooks,
tampering and real DX/GPU/DirectDraw exclusions. Its 8x8 surfaces are TEST DATA.

`test/perf-original-observer.cjs --interpreter --gdi --native` executes an
authored PE's real GetDC/SetPixel/ReleaseDC path on the shipped interpreter.
Separate raw, observed original and recording executions compare complete
memory, every mutable global in two actual instances, and the complete ordered
crossing chain. The actual original renderer displays the red guest pixel.
Both native replay engines validate the independent original state before
explicit suite projection. The authored ten-second clock/schema assertions
are TEST DATA, never gameplay or a performance result.

Use the absolute Node 24 binary and a NEW fixture directory:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node --expose-gc test/perf-original-gdi-adapter.cjs --out=/absolute/NEW-renderer-fixture
/home/user/.nvm/versions/node/v24.18.1/bin/node --expose-gc test/perf-original-observer.cjs --interpreter --gdi --native --out=/absolute/NEW-pe-fixture
```

Set `WARP_D8` and `WARP_SM` to actual native binaries and SpiderMonkey's
`LD_LIBRARY_PATH`. The task-owned detached controller provides finite
900-second no-preemption queues, weighted shared flocks, independent finite
supervision, disk floor, bounded outputs, child joins and fsynced gzip EOF
receipts. No remote box is created: box ID/state/expiry/create/delete/stop
receipt are null.

The first PE fixture passed the original/raw/separate-recording state
comparisons, then correctly failed the original crossing-count guard because
the audit's native getter calls added two recorder-only exports. Its original
guests had already called normal ExitProcess. That failure and its artifacts
remain unchanged. The new fixture uses direct verified-global reads; the
inverse edit in `pe-v1-observer-recovery.json` reconstructs and hash-checks the
earlier observer source. No failed runtime or closed endpoint is contacted
again. No automatic-review rejection occurred in this task.

A later integration fixture correctly rejected a missing host part before
native replay, but its test assertion expected `host part` instead of the
qualifier's `host-part` diagnostic. That authored assertion failure is also
retained unchanged. A new fixture corrects only the assertion; it does not
relax the guard. All three guests in each failed fixture had already exited
normally. Neither failed scope is used as positive qualification.

Exact runtime recovery is in `runtime-source-identities.json`: Git base plus
binary patches reconstruct all 68 runtime/tool pins. The build receipt and
compiler patch reconstruct all 153 WAT inputs, and the retained base module
and prepared snapshot twin are checked byte-for-byte. This includes relevant
foreign WIP without committing or changing it. The failed first observer is
reconstructed by its explicit inverse correction, and the failed assertion
has its own Git base and patch. No source-tree copy is retained.

To repeat the offline recovery verification, use a new receipt filename:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/perf-authenticated-original-gdi-display-integration-20261207T0544/recovery.cjs verify NEW-recovery-receipt.json
```

The private Git indexes are deleted after verification; the shared checkout
and real index are untouched. Native engine versions, executable hashes and
retained complete state proofs are in the two compressed qualification
receipts. Recover engines through jsvu and require those exact identities.

Final counts, exact source/module recovery, publication and custody receipts
are recorded in the run's `result.json`, written last, and its uniquely named
`scratch/perf-suite/tooling/authenticated-original-gdi-display-integration-20261207T0544.json`.

Final validation passed: compositor 27 checks; small observer plus both native
engines 184; authored PE GDI integration 19; suite 71; WARP adapter 30;
runner 11; comparison 58; and the locked build. The PE's raw, observed original
and separate recording agree on 16 crossing states, full 512 MiB endpoints,
and all 4,418 mutable globals in each of two instances. Actual native V8
15.7.57 and SpiderMonkey JavaScript-C158.0 validate that same state chain.
The explicit suite projection accepts one changed GDI-only publication,
zero DX frameEnds, and null logical frames, CPU and FPS. All three guests
exit normally after the sealed interval. The detached controller closes
normally, joins both EOFs through gzip finish/fsync and releases both slots.
