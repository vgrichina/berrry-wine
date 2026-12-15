# Native alias context 5812

This is Windows 98 emulator guest-handle compatibility work. No real host
input, security investigation, original game, Wine reference run or remote box
is involved. The explicit assignment extends the released 5800 scope to worker
context forwarding and the filesystem's typed CloseHandle fallback.

The three released 5800 files were checked against their retained patches and
the sealed result SHA `e9250e4f923d5e4daa0bfde8cc42448422f7114fa46d48c634407c8621b4e283`
before adoption. Its native RED results and the failed diagnostic harness remain
historical evidence, not candidate successes.

Two independent repairs address the demonstrated causes:

- `PROCESS_SHARED_KEYS` forwards `duplicateSyncHandle` and
  `kernelHandleInformation`. These retain the process manager as the owner of
  real references, flags and typed-close classification in secondary contexts.
- After a failed kernel close, `fs_close_handle` asks the existing manager
  callback whether the value belongs to the issued thread allocation interval.
  Internal information operation 22 reads the existing monotonic `_nextHandle`
  high-water mark. Any skipped values were already held by synchronization
  handles; ordinary VFS allocation has a separate namespace. The high-water
  mark is already part of the threads snapshot graph. No extra tombstone state,
  guest last-error rule, thread lookup, alias allocation, scheduler or retirement
  change is needed. A classified stale reference returns failure; existing
  file/search/mapping bookkeeping and tolerated unknown-file behavior remain.

The checked-load MiniPe fixture calls public APIs from actual native TID 2:
pseudo to A, A to B, and B to C after completion. References are distinct and
manager observations identify the same TID. Queries see active DWORD 259 and
completed DWORD 12. Public flag changes stay per reference; protected close
fails; independent close A succeeds, second close A fails, and B/C remain
usable. An invalid closed-source duplicate leaves its public output sentinel
unchanged. Original CreateThread handle and contextual pseudo-handle behavior
are checked. No test inserts private thread/handle state.

Evidence: `scratch/runs/native-alias-context-20261214T5812/`.
Candidate serial and parallel runs pass with guest exit 37. The six inherited
public negative controls and an added typed-close control fail with guest exit
254 and normal cleanup. Exact independent on-disk reversions use the same
positive PE SHA `f80f201ed632f19d015e937eda4b26b8be6cedf34232b2f090b31faa63c8310d`
and module SHA `b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`:
removing just duplicate forwarding reproduces A-to-B failure in both modes;
removing just the filesystem classification check reproduces only guest
assertion 22 (double-close) in both modes. Candidate source bytes are restored
exactly afterward. Producer review companion `-zzzm.json` covers only this
task's worker-imports and manager hashes.

Focused checks cover worker forwarding/getter updates, typed aliases, independent
flags, real file duplicate/close behavior and unknown-file tolerance; existing
worker imports, VFS handles, DuplicateHandle, public flags, broad manager and
repaired named fixtures, priority, retained stacks, suspended primary state,
CLI retirement, snapshot codec/refusal and checked PE caller tests pass.
Native 5792/5760/5708/5720 positives pass in both serial and parallel modes.
The Node 24.18.1 PATH-locked physical build passes, with the same module SHA;
all eight fixture variants pass checked PE loading. The final result records
publication, artifact manifest and runtime closure.

Limits: the initial focused assertion incorrectly expected an internal -6
instead of the filesystem's existing zero invalid-source result; that test-only
expectation was corrected before the native qualification. Guest Sleep does
not promise physical Worker retirement before an in-process query, so the
released WIP's unsupported assertion of that ordering was removed. Actual
Worker exits and terminate-promise joins are retained separately; descendant
census is sampled. Some existing focused tests remove their own temporary
subcase outputs; retained outer logs/receipts and source recipes are the
available evidence for them. The five predecessor Win98 oracle files remain
unchanged; no Windows execution parity, CI, performance, browser or clean-module
claim is made. Foreign WIP and frozen/rejected continuations remain untouched.

A later passive assertion also confused manager internal index 1 with public
Win32 TID 2. That closed run had guest PASS/37 and harness failure; its logs and
closure remain under `candidate-final/`. The expectation was corrected using
the existing internal/public mapping, and independent final serial/parallel
scopes under `qualified-positive/` pass with identical PE/module bytes. There
was no production change, timeout extension or reuse of the closed scope.
