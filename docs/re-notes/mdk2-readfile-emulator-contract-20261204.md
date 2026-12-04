# MDK2 archive ReadFile: emulator contract coverage — 2026-12-04

**Existing production-path assertions are sufficient for this boundary; no
concrete reachable defect was established. Stop without new controls.** This
is original-game Windows API compatibility engineering. The [archive input
callback note](mdk2-archive-input-callback-20261204.md) establishes only a
conditional static route to `ReadFile(H,D,N,&count,NULL)`, followed by BOOL
selection and GetLastError on failure. Callback request, capped stream
request, descriptor API request and returned count are distinct. No selected
runtime invocation or completed archive input follows from that route.
The [completed seek review](mdk2-seek-emulator-contract-20261204.md) is not
repeated here; no game binary was inspected or decoded.

## Actual synchronous production boundary

`src/09a7d-handlers-shell-file.wat:959–1023`, `$handle_ReadFile`, checks pipes
first. For an ordinary archive disk handle and NULL OVERLAPPED, its IOCP
branch is bypassed. Lines 1011–1023 forward H, D, N and count unchanged to
`$host_fs_read_file_result`, set EAX to `(error == 0)`, and advance ESP by
24 bytes. A completed nonzero error updates `$last_error`; success preserves
the previous error. Internal lazy-fill result 997 parks/retries via
`$io_block(24)` rather than completing a guest failure or short read.

`lib/filesystem.js:2978–3082` implements that result-bearing host operation:
it zeroes a non-NULL count output before access checks, reads across guest
mapping pieces, accumulates actual `bytesRead`, and stops successfully when
a piece returns fewer bytes than requested. Its return is an error code,
**not** the byte count or Windows BOOL. Completion writes actual count on
success, zero on failure. `readFile` at lines 794–883 caps each read by
available bytes and advances the cursor by that actual count. EOF succeeds
with zero bytes. Access/lock failures occur before byte/cursor mutation;
provider faults are distinct from EOF. The wrapper at 3818–3844 holds a
range reservation through lazy parks and preserves the operation result.

Failure does **not** imply universal buffer or cursor rollback. If a later
mapping piece fails after an earlier piece copied bytes, the host reports
count zero but retains that copied prefix and its cursor advance. A pending
lazy fill instead rewinds the visible cursor to the operation start and
retains internal progress for retry. These are implementation facts, not a
new claim about real Windows failure-side guarantees.

## Existing assertions inspected, not rerun

The decisive maintained test is `test/test-worker-resource-read.js`. Its
lines 14–113 route generated data through the production dispatcher, actual
WAT handlers, OS Worker imports and singleton filesystem RPC broker. The read
helper seeds the output with `0xdeadbeef`, passes NULL OVERLAPPED, and checks
ESP `0x700018`. It does not replace the file operation with a mock.

| Question | Exact existing assertions |
| --- | --- |
| Requested versus returned count | Lines 127–130 expect BOOL 1, count `size`, unchanged error 23, payload hash equality and cursor `size`. Lines 137–140 request 32, expect BOOL 1/count 17, exact final 17 bytes and an untouched 15-byte destination suffix. |
| Successful EOF and zero request | Lines 132–133 request 1 at EOF and expect BOOL 1/count 0/error 23. Lines 141–143 expect BOOL 1/count 0 for request 0; the following CURRENT-relative assertion also establishes the cursor remained at `size` after the short and zero reads. Lines 159–160 expect BOOL 1/count 0 beyond EOF. |
| Completed failure and last error | Lines 162–167 expect BOOL 0/count 0/error 5 for denied access and BOOL 0/count 0/error 6 for an invalid handle. Lines 164–165 distinguish each caller's GetLastError. Lines 175–180 expect a later successful read to preserve its caller's previous error 6 and advance the shared cursor by actual length. |

Supporting production Node/VFS assertions already answer the remaining
cursor/output qualifications:

- `test/test-vfs.js:70–96` checks denied reads for counts 0 and 2, error 5,
  unchanged destination `[7,7]` and cursor 1. Lines 110–115 assert actual host
  import error 5 even with an invalid destination and no pending operation.
- `test/test-file-read-invalidation.js:28–49` uses real VFS for the first
  split-mapping piece and **injects** the second-piece outcome. Lines 42–49
  assert result 997/0/30, copied prefix, unchanged suffix on non-success,
  exact invalidation, and cursor 0 for pending, 4 for success, 2 for failure.
  This is actual import behavior under controlled lower-layer outcomes,
  not an independently induced natural provider failure. Lines 67–72 and
  87–89 assert split-page count 4, zero-request count 0, and delegated scalar
  writes `[count,0]` then `[count,1]`.
- `test/test-vfs-lazy-entry.js:188–194` asserts VFS EOF is successful/count 0.
  Lines 373–386 assert actual host import lazy parks report count 0, then
  complete with full count/payload/cursor at EOF. Lines 426–435 assert a
  truncated provider response becomes error 30 with cursor 0, rather than a
  successful short read. Lines 468–482 assert host-import eventual error 30,
  cursor 0, output count 0, and fault status 2.

This covers the meaningful distinction between a legitimate EOF-short file
read and an incomplete lazy provider fill. No duplicate matrix or additional
Node control is warranted. No tracked tests or production files changed.

## Evidence and limits

Evidence is `scratch/runs/20261204-mdk2-readfile-emulator-contract/`.
`inspection.json` pins the inspection Git commit and source/test/prior-note
SHA-256 values; `relevant-wip.patch` records relevant foreign Git differences.
The note's new-file patch is retained with a recovery check. This task ran
zero controls, tests, builds, WASM modules, emulator/game/browser routes,
probes, downloads, timed runs, Boat boxes or workers. Existing assertions
were read; no fresh passing execution is claimed. Original MDK2 guest BOOL,
count, cursor, chosen branch, archive success and gameplay remain UNKNOWN.

The global evidence checker reports foreign run findings, retained in its
log; no foreign artifacts are repaired. Only this note is committed and
strict-SSH published. Owned watcher cleanup, source preservation, recovery
and publication checks are retained before ownership release and the final
`result.json` write. Free disk remains above 6 GiB. Box ID/state/expiry/create
and stop receipt are all null. The worker then stops.
