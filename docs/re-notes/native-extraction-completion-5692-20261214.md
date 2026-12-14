# Native extraction completion attempt (5692)

The retained path and bounded diagnostics feature remains implemented and
uncommitted. A further post-check exception bug is repaired and tested. The
fresh Node 24 PATH-locked full build passes after producer 5672's new scoped
review companion. Two-engine proof remains incomplete: the first new V8 smoke
failed its authored function-count assertion, and dependent captures stopped.
No SpiderMonkey capture or CPU unit ran. No source was staged or committed.

Evidence: `scratch/runs/native-extraction-completion-20261214T5692/`.
This inspects Windows 98 emulator WASM compiler output; it changes no emulator
optimization, guest input behavior, or game binary.

## Source and tests

The maintained `tools/wasm-replay-native.cjs` remains imported by the public
synchronous `extract`/`extractV8` API. Caller paths resolve before the private
temporary compile cwd. Exact input bytes are SHA-pinned, copied privately,
and checked after execution. Separate raw stdout/stderr receipts retain byte
counts, bounded base64 prefixes, truncation, actual exit/close and observed
EOF. Timeout destruction does not manufacture EOF. The non-enumerable capture
property preserves the returned segment-array shape.

Source inspection found that a failed post-read in `finally` could replace
the primary engine/parser exception, or skip the other post-read. Each path
now has an independent post-read and error field. Missing/unreadable input
still prevents publication; an earlier engine/parser failure remains primary.
An actual authored child deletes the caller's input on both success and
nonzero exit. The new test initially fails; the repair passes; exact inherited
5684 helper reversion fails again and restoring the repair is SHA-verified.

The focused test also compiles an actual WATX module, resolves its exported
function index after compiler builtins, checks a canonical caller symlink,
and rejects an index outside the compiled module. Existing relative-path,
mutation, malformed segment, missing artifact, wrong SHA, engine failure,
binary/truncation, signal, cancellation, timeout, spawn failure and detached
descendant controls still pass. These subprocesses are stand-ins, not engine
qualification.

`test/test-wasm-native.js` passes its existing parser, CLI, indirect-census,
ARM/x86 bounds and GNU objdump checks. The module-facts, V8 jitdump, segment
validator and SpiderMonkey script sources are unchanged from the original
tool. No segment heuristic was relaxed. Sampled Linux ancestry remains weaker
than a complete fork census or descendant wait/join proof.

## New smoke failure and current prerequisite

A plan for one new authored-module capture per engine was saved before box
creation. The authored eight hot loops compile to a 508-byte WASM module,
SHA-256 `ce6e7255a7a4780e6098e7ec09815de9837475f0178647539af62ec5aee98bb9`.
The plan incorrectly expected eight total functions at indices 0..7. The
actual compiler emits three builtins followed by exports at indices 3..10:
eleven defined functions, no imports.

The first V8 smoke produced a native binary, then its outer assertion failed
`11 !== 8`. Its failure handler did not preserve the successful extractor
receipt before asserting; the retained failure therefore has `capture:null`.
The code artifact and actual outer exit/close/both EOF receipt are retained,
but there is no qualified native capture or retained engine-child receipt.
No inference repairs that missing evidence. SpiderMonkey was not launched.

After this first actual failure, no capture, engine process, box or cancelled
unit was retried. Local fixture preparation now obtains total function count
and exported indices from the actual compiled module. The local smoke script
also saves extraction metadata before assertions and refuses relaunch of this
terminal scope. These corrections are unexecuted remote code. The original bad
plan and failed API response are preserved. No new extraction-core defect was
established by this smoke; no parser or SpiderMonkey-offset change was made.

The current prerequisite is fresh authorization for a separate engine-proof
scope under the explicit no-retry restriction. The old foreign build failure
is resolved; it is not the reason work stopped. The missing two-engine gate
prevents the requested code commit. The foreign normal-publication blocker
was not worked around; no stage, commit, pull or push occurred in this task.

## Box custody

Only `native5692.wasm` and the actual maintained `tools/wasm-replay-native.cjs`
were uploaded. No game/PE binaries or repository copy were sent. The new box
was `bx_8q4ha8zy`, `wine-bench-nativefinish-202612140551`, AMD EPYC / four cores.
ELF64 x86-64 identities and hashes, jsvu wrappers, V8 16.1.152, SpiderMonkey
JavaScript-C163.0, GNU objdump 2.42, and `lscpu` are retained in `machine.json`.
Versions identify installed engines; they do not qualify the missing capture.

The create response reports 2026-12-14T05:51:04.847Z; final box metadata reports
creation at 05:51:04.435Z. Both are retained. TTL is 3600 seconds; the create
response's observed `archiveAfter` is 2026-12-14T06:51:04.455Z. No `expiresAt`
field is returned; expiry derived from final creation is 06:51:04.435Z. Unique results
were downloaded and SHA-verified at 05:51:16.743Z, before the stop request at
05:51:16.905Z. Final verified state is **archived**, stopped at 05:51:26.564Z;
receipt `stop_83132f4165e6c964` completed, nonforced. Delete attempt is null;
archival is not deletion.

The independent finite watchdog has an actual launching-parent wait/join,
exit/close, both EOF events, retained PID/start token, and subsequent identity
absence. This applies only to the new watchdog. Earlier 5684 missing outer
observers and 5676 stdout/watchdog-join limitations remain unchanged.
The API orchestrator itself was launched directly through the execution tool;
it has no separate outer-pipe observer or native-supervise receipt. Its
watchdog observer and remote capture observer do not repair that limitation.

No CI, performance gain, Windows parity, clean source/module, complete process
census, or two-engine qualification claim is made. Recovery is recorded Git
HEAD plus owned path diffs/new-file patches, the authored fixture recipe,
retained unique module and SHA-verified downloaded evidence.

Follow-up NativeReceipt5704 implements maintained early unqualified stage
journals and exposes compiled module facts through the public native API.
Its separately authorized, independently authored two-engine scope passes;
see `native-stage-receipts-module-facts-5704-20261214.md`. This does not
retroqualify 5692's failed capture or change its missing-inner-receipt limits.
