# Native extraction paths and failure diagnostics (5684)

Historical 5684 outcome below. The retained implementation was continued by
5692; see [native-extraction-completion-5692-20261214.md](native-extraction-completion-5692-20261214.md)
for the post-check exception repair, fresh passing full build, and the failed
new smoke's current limitation. No 5684 or 5676 receipt is retroqualified.

Local implementation and authored subprocess checks pass. The required full
build fails on foreign callback producer reviews, so this change remains
uncommitted and the new quiet-box V8/SpiderMonkey smokes have **not run**.
There are zero qualified native engine captures and zero CPU units.

Evidence: `scratch/runs/native-capture-path-diagnostics-20261214T5684/`.
The 5676 candidate and its source are outside this task; no optimization is
adopted. This work inspects WASM compiler output for the Windows 98 emulator.

## Cause and change

The old synchronous `extractV8` created `compile.js` in a fresh directory and
changed the engine's cwd there, while embedding the caller's relative WASM
path. An actual authored child reproduces the failed file read. Its stdout
contains a pre-read diagnostic, while the thrown error message includes only
stderr. Node's original `execFileSync` error may still carry an `stdout`
property; the old 5676 generated wrapper's thrown record omitted stdout.
The original error therefore has no stable bounded dual-stream receipt.
The initial RED and a second exact-original reversion both fail the two causal
checks. Restoration of the repaired file is SHA-verified.

`tools/wasm-native.js` retains its synchronous public API and imports genuine
maintained extraction functions from `tools/wasm-replay-native.cjs`. The new
helper uses only Node builtins; a remote caller needs no function serialization
or repository imports. The module-facts, V8 jitdump and segment parsers moved
without changing their source. CLI naming and disassembly remain in the
original tool.

Input/output paths resolve against the caller's cwd before any temporary
directory or engine spawn. Extraction hashes the input, copies the exact bytes
to a private temporary module, records its pre/post SHA-256, and rechecks the
original after the child exits. An optional `expectedModuleSHA256` rejects a
wrong input before spawn. The final output is written only after artifact,
segment/index and post-input checks pass. Missing artifacts and zero-exit
warning-only runs throw with their child receipt attached.

The sync API returns the same segment array, with non-enumerable `.capture`
metadata. Failures throw an Error with `.capture`; no-spawn failures have
`capture.child === null`. `capture(engine, exe, input, output, tier, options)`
provides the async maintained core and returns `{segments, capture}`.

The actual engine child receipt records separate stdout/stderr byte counts,
raw base64 prefixes, truncation flags, observed EOF, exit/signal, exit and close
events, PID/start token, deadlines and sampled custody. Retention defaults to
1 MiB per stream (maximum 4 MiB); excess bytes are counted and drained, and
truncation rejects capture. Command runtime is at most 15 seconds, with a
2-second cleanup bound. The synchronous transport has a 19.5-second bound;
if it cannot return a receipt, the transport failure explicitly reports
unknown child custody/EOF rather than fabricating a child result.

Linux custody samples process ancestry and group membership, pins start tokens,
and kills tracked survivors on timeout, cancellation or leader exit. It is not
a complete fork census. Only the direct child has observed exit/close events;
descendants have sampled identity/state observations. Non-Linux custody reports
direct-child coverage only. `cancelFile` supplies cancellation to a synchronous
caller; incoming signals also cancel the async helper. Scope wrappers use the
maintained `native-supervise.cjs` with finite epoch runtime/cleanup deadlines.

## Checks and limits

- `test/test-wasm-native-paths-5684.cjs`: real authored subprocesses exercise
  relative paths, both SM tiers, separate raw stdout/stderr on failure, binary
  bytes and truncation, missing input, expected-SHA mismatch, post-input
  mutation, six bad segment tables, missing native artifacts, engine nonzero,
  signal, timeout, cancellation, spawn failure and an observed detached
  descendant retaining the pipes. These are authored stand-ins, not V8/SM
  compiler captures.
- `test/test-wasm-native.js`: existing parser, module naming, malformed input,
  CLI/indirect-census caller, ARM/x86 attribution and actual GNU objdump checks
  pass. Parser source equality is recorded separately in the evidence.
- Node 24.22.1 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
  fails at `callback-census`: changed `lib/thread-manager.js:host-file` and
  `lib/worker-imports.js:host-file` producers require reviews. Compile was
  cancelled. These files/reviews belong to other work and were not repaired.

The build gate prevents the planned new one-per-engine quiet-box smokes and
any code commit. No box was created: box ID/state/expiry/stop receipt and
watchdog join are null; no stop or delete was attempted. No git stage, commit,
pull or push occurred. The existing foreign publication blocker remains.

The SpiderMonkey skew heuristic is unchanged and unqualified against a new
real engine here. Real engine ELF/version/tier/function-byte validation remains
unmet. Extraction elapsed time is diagnostic wall time, never whole-engine CPU
or guest performance evidence. No CI, performance, Windows parity, complete
process-tree custody or clean-built-module claim is made.

NativeReceipt5704 adds optional `{stageJournalPath}` to the existing extraction
options. The parent directory must exist. Each attempt reserves a sibling
`.pending` directory exclusively before launching its engine; an existing final
path or reservation rejects the attempt. A bounded (12 MiB) JSON file is linked
atomically into the final path without replacement, then the reservation is
removed. It records `phase: engine-observation, qualified: false`, separate raw
bounded child streams, actual exit/close/EOF observations, consumed-module SHA,
compiled-module import/body/export facts, and parsed native bytes/SHA/segments
when available. It is persisted before post-read validation and output
publication. A successful engine observation can therefore coexist with a
FAILED outer caller; it never replaces the final extraction/qualification
receipt. Parser failures remain failures and retain their actual offending
indices when parsed. `moduleFunctionFacts(bytes)` is now exported by the public
`wasm-native.js` API; its parser is unchanged.
