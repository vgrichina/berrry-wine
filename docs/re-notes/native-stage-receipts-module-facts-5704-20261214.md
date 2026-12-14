# Native stage persistence and compiled module facts — NativeReceipt5704

Scope: maintained native extraction for the Windows 98 emulator's WASM
engine output. No CPU benchmark, optimization, original game, input capture,
or Windows parity claim. Evidence:
`scratch/runs/native-stage-receipts-module-facts-20261214T5704/`.

5692's failed V8 caller expected eight segments for eight authored WATX
functions. Actual compiled WASM contained eleven bodies: three compiler
builtins plus exports at indices 3–10. Its native binary alone did not qualify
the capture; the successful inner receipt and streams were lost before the
outer assertion. That old run remains failed and is not retried or qualified.

The optional `stageJournalPath` extraction option now reserves an exclusive
attempt, writes a bounded complete JSON observation, and atomically links it
without replacing any existing path. It records the actual child exit type,
exit/close/EOF observations, separate raw bounded streams, consumed module SHA,
compiled function/export facts and parsed code bounds/SHA/bytes. It is written
before post-read checks and output publication, explicitly
`phase: engine-observation, qualified: false`. Later assertions or post-read
failures can still make the complete capture FAILED. Existing primary-error
preservation and independent caller/consumed-path post-read checks remain.

The public `wasm-native.js` API now exposes the existing
`moduleFunctionFacts(bytes)`. The parser, V8 jitdump parser, SpiderMonkey
extraction script/offset heuristic, name parser and segment validator are
unchanged. Expected native body counts and export mappings must come from the
compiled module, including imported indices and compiler helpers.

Local causal tests use actual child processes. Successful inner extraction
followed by a wrong outer count assertion reproduces the lost-journal failure;
the fix retains an unqualified stage. Exact inherited-core reversion fails and
SHA restoration succeeds. Controls cover exclusive-path collision, invalid
actual function index with retained offending bounds, zero-exit/no-artifact,
missing code, mutation, both consumed/caller post-read failures with an earlier
nonzero child exit, separate raw streams, timeout, cancellation and sampled
escaped-descendant cleanup. Actual WATX eight-authored/eleven-total and an
independent imported corpus establish different correct export mappings.

Remote proof and final publication status are recorded below after execution.

Fresh two-engine proof passed on `bx_vyu2fygc`
(`wine-bench-nativereceipt-20261214060608`). New independently authored five
hot loops compile to eight bodies, exports `mix0`–`mix4` at indices 3–7;
actual local results match a separate JS calculation. Module SHA-256:
`1db8104eefcf28913bf03b600ac749459737e8d4c42d9c3686d2aafb79b2b6fd`.

- V8 16.1.152, TurboFan: 1,152 artifact/function bytes, all eight native
  indices; each exported body is 192 bytes.
- SpiderMonkey JavaScript-C163.0, Ion: 4,096 artifact bytes, 608 bytes in
  eight function bounds; each exported body is 108 bytes. The unchanged
  offset heuristic yields starts 192, 336, 480, 624 and 768 for exports.
  Disassembly shows the expected accumulator, multiply/XOR/decrement and
  loop/return structure in the admitted ranges.

Both engines have ELF64/x86-64 identity/version/SHA, exact consumed module
SHA and independent post-read hashes, zero actual child exit/no signal,
exit/close/both EOF, no tracked surviving identity, raw streams, native
artifact SHA and function bounds. Each early journal remains explicitly
unqualified, separately from its final PASS receipt. Outer caller processes
also have actual exit/close/both EOF and parent wait observations. No engine
unit was retried. The old 5692 failure remains unqualified.

Local focused and existing native suites PASS; a final Node 24 PATH-locked
`flock /tmp/wine-build.lock bash tools/build.sh` PASS follows exact reversion
and SHA restoration with stable helper source. One attempted wrapper reused
an existing supervisor receipt and was refused before launching its target;
a separate build admission lost a nonblocking slot and launched no build.
Neither is hidden as a successful run. Sampled ancestry is not a complete
fork census or proof of arbitrary descendant joins. Historical 5684 outer
observer gaps and 5676 stdout/watchdog limits remain unchanged.

Evidence copyback SHA verification: 2026-12-14T06:06:17.885Z. Stop requested
2026-12-14T06:06:17.980Z; archived 2026-12-14T06:06:24.149Z, nonforced completed
receipt `stop_0e44af836324ba2c`. Created 2026-12-14T06:06:08.656Z, TTL 3,600s,
derived expiry 2026-12-14T07:06:08.656Z; deletion attempt null. Watchdog actual
parent wait/join, exit/close/both EOF and PID/start-token absence pass. Archive
is not deletion. There are zero CPU/performance/optimization claims.

The owned feature is ready for an explicit-path commit. The result file
records the actual immediate normal strict-SSH pull/push outcome; foreign
host/src13/test-run and snapshot integration edits remain outside this task.
