# MDK2 archive seek: emulator contract coverage — 2026-12-04

**The established seek contract already has production implementation and
maintained production-path coverage. No concrete defect was found; stop here.**
This review uses the [original archive seek contract](mdk2-archive-seek-leaf-20261204.md)
only to identify Windows behavior the emulator must implement:
`SetFilePointer(H, offset, NULL, origin)`, with conditional `GetLastError`
when the low return is `0xffffffff` and no caller-side error clear.
No original binary was inspected or decoded again.

## Source inspection

- `src/09a7d-handlers-shell-file.wat:6–13` calls the actual
  `$host_fs_seek_result` and assigns its error result to `$last_error`
  unconditionally. Success therefore clears stale errors, including sentinel
  success. The handler also pops the four arguments and return address.
- `lib/filesystem.js:3214–3224` implements that host import. With NULL high
  pointer, `BigInt(low | 0)` sign-extends the offset; with a high pointer it
  combines signed high and unsigned low. It stores the low result in EAX,
  returns the operation's error separately, and writes high output only on
  success. The NULL-high result range is capped at `0xffffffff`.
- `lib/filesystem.js:945–967`, `setFilePointerResult`, selects BEGIN/CURRENT/END
  bases, computes the exact target with BigInt, returns error 131 before
  cursor mutation for a negative target, and returns error 0 after a valid
  cursor update. Invalid handle/origin return 6/87. The convenience
  `setFilePointer` wrapper at 940–943 does not itself carry last-error state;
  the reviewed Windows handler uses the result-bearing import above.

## Existing actual-production coverage (read, not rerun)

`test/test-worker-resource-read.js` is the decisive maintained test. Its
`extraWat` calls the production API dispatcher; actual Node OS Workers
instantiate the production module and invoke production file imports through
`lib/guest-rpc`'s singleton filesystem broker (lines 14–109). The local `seek`
helper defaults its high pointer to zero and checks the stdcall frame.

| Contract | Existing assertion |
| --- | --- |
| Signed NULL-high offsets | Lines 132–143 seek −17 from END and CURRENT, expecting `size - 17`; END success also expects error 0 after earlier error 23. |
| Negative target preserves cursor | Lines 144–147 seek −1 from BEGIN with NULL high, expecting return −1, error 131, and the previous cursor `size`. Lines 148–150 also preserve it for invalid origin/error 87. |
| Sentinel success versus failure, stale error replaced | Lines 151–155 follow the error-87 failure with explicit high=0 and low=−1, expecting return −1, error 0 and high output 0. This exercises the same production handler/import/error channel, with no intervening `SetLastError(0)`. The preceding NULL-high −1 target is the error case. |

The sentinel-success fixture intentionally supplies a high pointer to request
the unsigned distance `0xffffffff` from BEGIN. It is not a NULL-high −1 BEGIN
success: that offset is signed and must fail. A distinct NULL-high operation
whose *result* lands at `0xffffffff` is not explicitly asserted in this file;
source inspection shows both forms share low-result/error handling. This is
not evidence of an uncovered defect and does not justify another matrix.

`test/test-file-information-boundaries.js:41–46, 237–265` additionally calls
the actual SetFilePointer handler and production VFS on provider-backed large
files. It asserts split-page high-word inputs/outputs, a CURRENT carry from
`0x1fffffff0` to `0x200000020`, exact ESP, and invalid-handle error 6 with
unchanged high storage. It is useful high-pointer boundary coverage, not the
NULL-high signed-offset proof.

`test/test-vfs.js` supplies broader actual VFS file-position/lifetime coverage;
`test/test-vfs-handle-sign.js` asserts production positive signed handles.
`test/test-legacy-file-seek.js` checks other seek APIs with a replaced host
import; it is not substituted for the actual SetFilePointer coverage above.

## Execution and limits

This task executed **zero controls, tests, builds, WASM modules, game/browser
routes, probes, downloads, benchmarks or workers**. Existing assertions were
inspected, and no new passing test result is claimed. No code/test changes or
new coverage matrix were needed. The established caller contract is compatible
with the inspected implementation; original MDK2 runtime behavior, selected
offsets/origins, archive loading, rendering and gameplay remain **UNKNOWN**.

Evidence: `scratch/runs/20261204-mdk2-seek-emulator-contract/`. `inspection.json`
pins the inspected commit and source/test hashes; relevant foreign WIP is
preserved as an exact Git binary diff. Only this note is committed and
published; its patch is retained for recovery. Disk remains above 6 GiB.
No box was created: box ID/state/expiry/create/stop receipt are all null.
Ownership is released and `result.json` is written last.
