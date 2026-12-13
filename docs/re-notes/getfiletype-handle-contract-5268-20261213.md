# GetFileType live file-handle contract (5268, 2026-12-13)

`handle_GetFileType` classified every handle rejected by the pipe and console
resolvers as DISK. Independently authored public PE calls reproduced this for
an unknown scalar and a disk handle closed with `CloseHandle`. Both returned
1 instead of UNKNOWN (0) with `ERROR_INVALID_HANDLE` (6).

The repair changes only `handle_GetFileType` in `src/09a0-handlers-base.wat`.
It preserves the existing `pipe_slot`, `console_handle_resolve`, and
`console_buffer_record` classifications. The fallback now calls the existing
`fs_file_size_result` metadata bridge, which checks the process VFS's
`getOpenFile`. That bridge does not require read/write data access, fetch file
contents, or seek. Its status is separate from the size, so a size whose low
DWORD is `0xffffffff` is not an invalid-handle sentinel. Success returns DISK;
failure returns UNKNOWN and publishes the provider's error. Successful known
types keep the previous LastError policy. No import or handle-manager change
was needed. GetProcAddress and the exit-code query pair are unchanged.

## Reference and scope

Microsoft's [GetFileType contract](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfiletype)
defines DISK=1, CHAR=2 and PIPE=3. UNKNOWN=0 can mean failure or an unknown
valid file type; LastError distinguishes these. This emulator pass requires
the existing invalid-handle error, [ERROR_INVALID_HANDLE=6](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--0-499-).
The page does not specify LastError after a successful known classification;
the test checks preservation of the existing emulator policy with seeds 0 and
`0x76543210`, without making a Windows preservation claim.

[CreateFileA](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilea)
permits zero desired data access for metadata queries.
[GetStdHandle](https://learn.microsoft.com/en-us/windows/console/getstdhandle)
returns the current process table entry, including redirection; closing that
entry does not replace the stored scalar with a new binding. Literal PE
expectations and separate creation, I/O, cursor, buffer, wait and closure
controls are the primary evidence. Read-only host observations additionally
compare console state (including the active display and standard bindings)
and VFS handle identities, access, lifetime and cursors around 242 queries.
No observation writes a private registry.

This is public Windows emulator compatibility work, with no original games,
private binary analysis, Wine, native Windows execution, or Windows 98 parity
claim. The current Microsoft documentation is a contract reference, not a
historical device oracle. Named-pipe creation is absent from the current API
table; `PeekNamedPipe` is tested on supported anonymous pipes. NUL/LPT and
other devices, sockets, legacy remote flags, and a valid UNKNOWN-type object
are explicit unqualified boundaries. Separate screen-buffer duplication is
also outside the existing DuplicateHandle implementation; console stream
aliases and file/pipe duplicates are exercised. Numeric handle recycling by
other providers is not redefined; the existing console alias generation
contract is tested directly. Process/thread pseudo-handles are rejected as
file handles, and real event/thread handles remain usable after rejection.

## Public qualification

`test/test-getfiletype-handle-contract.cjs` builds compact PE32 fixtures with
`MiniPe`, validates every load with `checkLoadPeEntry`, and uses ordinary IAT
calls. The main matrix covers:

- Disk read/write, read-only, write-only and zero data-access opens; literal
  byte counts/content, file size, shared seek position, surviving duplicates,
  closed originals, and all three disk-redirected standard slots/duplicates.
- Console input/output/error, active and inactive screen buffers, independent
  cursor/text controls, alias closure/survival, closed alias generations,
  detached console handles, and restoration of standard bindings.
- Both anonymous pipe ends, duplicates surviving original closure, queued
  data/peek/read controls, pipe redirection including stderr, and valid ends
  with a closed peer. Queries do not consume the queued bytes.
- Zero, INVALID_HANDLE_VALUE, both pseudo-handle scalars, unknown, closed,
  valid event and real thread handles. Public SetEvent/wait controls verify
  the rejected event is still usable.
- Fifteen actual public CreateThread calls, observed GetCurrentThreadId values
  2 through 16, queries from every caller, joins, and the original main TID 1.

The explicit `--child-host` case launches authored parent/child PEs through
the real `test/run.js` CreateProcess path. Both guests exit 0. Child stdin,
stdout, stderr and duplicates are PIPE; aliases survive original closure.
The parent sends a live parent-only disk HANDLE as bytes over its public pipe;
the child rejects it, then independently reads and replies with `ABCD`.
The parent file and pipe reader remain valid after child completion. This
qualifies separate process tables and supported pipe inheritance, without
extending process query or lifecycle semantics.

## Retained evidence and limits

Evidence: `scratch/runs/getfiletype-whole-handle-contract-20261213T5268/`.
Baseline module SHA-256 starts `73a3a2c5675f`; candidate starts `6ede1442f779`.
Compiler facts show exactly one changed input, `09a0-handlers-base.wat`.
Exact changed-function reversion rebuilt byte-for-byte to the retained baseline
module and reproduced RED. Four in-memory, function-only mutants are killed:
skip VFS validation, omit failure LastError, classify PIPE as DISK, and classify
CHAR as DISK. Overlays never modify the shared source tree.

The initial candidate harness bound synchronization callbacks after native
instantiation and failed the independent SetEvent control. It was corrected
before the successful fresh run; that failed receipt remains retained. One
nonblocking slot denial launched no emulator. These are not production fixes.

Full Node 24 locked builds, focused regression receipts, exact module/source
pins, source diffs, PID closure checks, artifact hashes and final publication
details are recorded with `result.json` written last. Shared builds include
foreign frozen WIP; their fingerprints are retained and they are not described
as clean published-source builds. Frozen continuations and their files/runs
were not retried, edited, reverted, committed, released or cleaned up. No
CI, native parity, game, performance or deployment result is claimed. No Boat
box was created (box ID/state/expiry/create/delete/stop receipt are null).

Reproduce the public tests with Node 24 and a current successful locked build:

```sh
node test/test-getfiletype-handle-contract.cjs
node test/test-getfiletype-handle-contract.cjs --child-host
node tools/check-load-pe-callers.js
```

On the shared ops box, run these under finite `tools/native-supervise.cjs`
custody and nonblocking emulator slots; the child-host case reserves two slots.
The test accepts `WINE_TEST_WASM` for an explicitly pinned module. It never
reads retained run directories itself.
