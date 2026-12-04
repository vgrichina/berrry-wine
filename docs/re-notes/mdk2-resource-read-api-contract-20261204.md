# MDK2 conditional resource read contract — 2026-12-04

The stream alternative of the conditional worker read reaches **kernel32
`ReadFile`**, with `GetLastError` on failure. No emulator defect is established
by the identified contract. Archive/resource helpers remain separate from OS
calls; their unexpanded leaves remain **UNKNOWN**.

This is static original Windows 98 guest-game compatibility engineering:
disassembly identifies file behavior the emulator must implement. No emulator,
WASM execution, game, browser, download, build, benchmark, box or worker ran.
Production, media and prior runs stayed read-only. The [closed startup
scope](mdk2-launch-log-open-repair-20261204.md) retains UNKNOWN original exit,
both EOFs and completed batches. Nothing here retries it or establishes request
selection, worker execution, a conditional hang, rendering or gameplay.

Evidence: `scratch/runs/20261204-mdk2-resource-read-api-contract/`.

## Identity and connected stream path

Original file: `test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
**761,856 bytes**, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`,
PE image base `0x400000`. All addresses below are original VAs. `static-checks.json`
binds claims to raw offsets/bytes and resolves both import names through the
containing `kernel32.dll` descriptor, lookup array, hint/name and IAT bytes.

The [prior bounded analysis](mdk2-post-context-startup-static-20261204.md)
established the conditional publication tuple request/record/completion at
`0x4b87cc/d4/d0`. Its retained worker listing shows `0x451f49` calls
`0x4520b0(R)` before `0x451f51` stores completion 1. This task does not repeat
the settled record scan or GL lookup inventory.

| Original boundary | Byte-backed contract |
| --- | --- |
| `0x4520b0`–`0x4520ca` | If `[0x5ce090]` is nonzero, call `0x47ef70([R],1,[0x5ce080],[0x5ce090])`: destination, element size, element count, stream-like object. These are resource/CRT arguments, not a Win32 HANDLE. |
| `0x47ef70` → `0x47ef9f` | Wrapper forwards four arguments through the core at `0x47ef88`, preserving its result around unexpanded calls `0x4802b2`/`0x480304`. Their semantics remain UNKNOWN. Core multiplies size by count; zero total returns zero. |
| `0x47ef9f` → `0x481eef` | Core can consume buffered bytes. Its direct-read alternative at `0x47f02f` passes stream field `+0x10`, destination, count to a descriptor wrapper. Refill `0x481e13` and copy `0x482130` are unexpanded leaves. The direct-read alternative is conditional. |
| `0x481eef` → `0x481f54` | Check descriptor against `[0x5f2800]` and open flag 1 in the table based at `[0x5f2700]`, stride 36; valid descriptor calls core at `0x481f27`. Invalid descriptor writes 9 through an unexpanded CRT-error accessor, clears another error cell, returns −1. Descriptor synchronization helpers remain UNKNOWN. |
| `0x481fbf`–`0x481fce` | `ReadFile(H, D, N, &localCount, NULL)`, IAT **`0x48c124`**, raw call bytes `ff1524c14800`. H is the descriptor-table entry's first dword, D the adjusted destination in EDX, N `[ebp+0x10]`; local count is `[ebp-0x0c]`. This is a synchronous read at the handle's current file position, with a writable byte-count output. Text-mode preprocessing can adjust D/N before this call; actual descriptor flags and counts are unknown. |
| `0x481fd4`–`0x482010` | Nonzero BOOL branches to `0x482011` (success tail unexpanded). Zero calls **`GetLastError`**, IAT **`0x48c0f8`**, bytes `ff15f8c04800`. Error 5 writes CRT error 9 and DOS error 5 through unexpanded accessors; error 109 branches to unexpanded tail `0x482126`; other errors go to mapping leaf `0x483125` and take −1 return path. No mapping-leaf or text-conversion semantics are invented. |
| `0x47f037`–`0x47f085` | Descriptor read result 0 sets stream flag `0x10`; −1 sets flag `0x20`. A positive result advances the destination and reduces remaining count, looping as needed. Partial/error result uses completed-byte difference divided by element size. |

The resource helper **does not test the read count** from `0x47ef70` before
calling close-like wrapper `0x47f374` at `0x4520d6`; that wrapper's transitive
Windows calls are UNKNOWN. It clears `[0x5ce090]`, adds **`[R+8]`** to
`[0x5ce08c]`, and returns without checking the close result. Thus worker
completion publication certifies helper return only, not a full successful
read or valid resource. `[0x5ce080]` and `[R+8]` must not be assumed equal.

When `[0x5ce090]==0`, the already-inspected alternative calls
`0x457600([0x5ce07c],[0x5ce084],[R])` at `0x45210f`, clears its pointer/index,
and accounts `[R+8]`. Its archive/resource internals and all transitive OS
seek/read/decompression behavior remain UNKNOWN. No `CreateFile`,
`SetFilePointer` or `CloseHandle` contract is established by an unexpanded
helper or a familiar CRT shape.

## Read-only comparison with emulator and tests

[`$handle_ReadFile`](../../src/09a7d-handlers-shell-file.wat#L959) takes the
same five arguments. With NULL OVERLAPPED it delegates to
`$host_fs_read_file_result`, returns BOOL from its error code, cleans 24 stack
bytes, propagates failure to `$last_error`, and parks an internal 997 retry.
[`$handle_GetLastError`](../../src/09a0-handlers-base.wat#L491) returns that
error with four-byte cleanup. These source facts match the identified call
shape; no runtime behavior was measured here.

[`VirtualFS.readFile`](../../lib/filesystem.js#L794) copies available bytes,
advances by bytes actually read, and returns success/zero at EOF.
[`fs_read_file_result`](../../lib/filesystem.js#L2978) initializes and writes
byte count, checks handle/access, copies through guest mappings, propagates
errors, and retains pending reads for retry rather than reporting them as EOF.
The inspected existing tests cover access-denied/no cursor mutation and closed
handles (`test/test-vfs.js`), eager/lazy byte equivalence and successful EOF
(`test/test-vfs-lazy-entry.js`), and count/data writes on success, park and
failure (`test/test-file-read-invalidation.js`). They were read, **not run**;
no emulator/WASM tests were authorized. This establishes existing coverage
relevance, not fresh test passes. **No concrete coverage gap or defect is
established** in this bounded comparison.

## Finite checks, scope deviation and next observation

`inspect.cjs` retains five connected stream-function windows (last core is
partial): **245** contiguous byte-bound instructions, **22** exact byte/call/
branch claims, two descriptor-bound IAT identities, a wrong-target negative
control and a reversed-selector negative control. All assertions pass.

**Scope deviation:** the first exploratory CLI used four linear 130-instruction
windows and printed adjacent function prefixes, exceeding the requested
five-function limit. A second focused listing printed 183 instructions; the
final decode printed 245: **948 total decoded instructions**, including
repetition. Expansion stopped when the function-scope overrun was recognized;
no new decode was needed for assertion retries (the retained listing is reused).
The five-window final listing does not erase the earlier overrun. Close/archive
prefixes are not promoted to transitive API findings. An initial IAT assertion
mistakenly admitted a later descriptor's slot; bounding each lookup by its
zero terminator fixed the evidence script. Its failure log is retained.

One precise candidate for **separately authorized future runtime observation**:
at worker `0x451f49`, capture R and `[0x5ce090]`; only if the stream branch
reaches **`0x481fce`**, retain its five `ReadFile` arguments and the matching
return BOOL/count, plus `GetLastError` only on FALSE. This answers whether the
conditional request performs a complete synchronous OS read. No hit leaves
branch/execution UNKNOWN; it is not evidence of a hang. No runtime is
authorized by this note.

`RECOVERY.md`, `pins.json`, the relevant Git binary diff and owned-doc patch
retain recovery references. No media or source-tree copy was made. No finite
fixture process remains; the owned board watcher is retired before final
metadata. All box ID/state/expiry/create/stop-receipt fields are null.
