# MDK2 archive input callback: bounded file-read contract — 2026-12-04

**Archive input callback `0x457700` joins the already established conditional
KERNEL32.dll `ReadFile` path.** It forwards a capped byte request to the shared
stream reader and advances its context cursor by that reader's returned count.
Only **one new entry / 26 distinct instructions TOTAL** were decoded, starting
only at `0x457700`. Decoding stopped at the first established API boundary,
reached through retained listings; the authorized caps were four entries and
180 instructions, including exploration. No instruction was decoded twice.

This disassembly is compatibility engineering to learn the original Windows
game's file-read requirements for the emulator. It establishes a finite partial
contract, no runtime branch, hang, archive progress or emulator defect. No build,
WASM execution, emulator, browser, game, Wine, download, media copy, probe,
benchmark, Boat or worker ran. Production, tests, media and prior evidence were
read-only. Evidence: `scratch/runs/20261204-mdk2-archive-input-callback/`.

## Original and reused boundaries

Original: `test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
**761,856 bytes**, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
Addresses are original VAs, image base `0x400000`; every instruction and import
record cited below is checked against raw-backed original bytes.

The [archive read note](mdk2-archive-read-contract-20261204.md) already pins
registration of input callback `0x457700` by `0x457660`. Its context initializer
listing was reused without decoding. Because the stack-prologue helper remains
unexpanded there, this note does not assign the context fields to particular
archive-entry size/compression fields. The [seek leaf](mdk2-archive-seek-leaf-20261204.md)
already establishes `SetFilePointer`; that route was not decoded again.

The [resource read API note](mdk2-resource-read-api-contract-20261204.md) retains
the complete stream wrapper/core listing and the descriptor prefix through
`ReadFile` and its failure selector. Those listings were reused, with **205
existing instruction-byte checks and zero new decodes**. Its disclosed earlier
scope overrun remains historical evidence; this task did not rerun its decoder.
Settled seek, stream, GL and record paths were not decoded again.

## Callback arguments and updates

Let entry ESP be Q. On normal helper return, the callback is a cdecl-shaped
three-argument function: **D=`[Q+4]` destination, P=`[Q+8]` requested-count
pointer, C=`[Q+12]` context**. It returns with plain `ret`, leaving caller
arguments on the stack. These pointers and fields are not Win32 HANDLEs.

| Original instructions | Byte-backed contract |
| --- | --- |
| `0x457700`–`0x457703` | Saves ESI, pushes zero and calls unexpanded `0x4515c0`. Its implementation and side effects remain UNKNOWN; it was not expanded. |
| `0x457708`–`0x45771a` | Loads C from `[esp+0x14]` after the saved register and zero argument. Loads cursor U=`[C+8]`, bound L=`[C+4]`, computes `(L-U)` as a DWORD, and loads requested count M=`[P]` via `[esp+0x10]`. Cleans the leading helper's argument. |
| `0x45771d`–`0x457721` | `cmp eax,ecx; jb ...; mov eax,ecx` selects **N=min_unsigned((L-U) mod 2^32, M)**. There is no guard proving U≤L; if U>L the subtraction wraps. No null/count-pointer validation appears in this callback. |
| `0x457723`–`0x45772e` | Loads S=`[C]`; pushes S, N, 1, D and calls **`0x47ef70(D,1,N,S)`**. At the destination load, `[esp+0x10]` resolves to `[Q+4]`. This is the same stream reader as the prior conditional resource path, now connected by exact call bytes `e83d780200`. |
| `0x457733`–`0x45773f` | Let B be returned EAX. Reloads `[C+8]`, adds B, cleans 16 argument bytes and stores the sum to `[C+8]`, modulo 2^32. Returns **B unchanged in EAX**. It does not compare B with N or write `[P]`, `[C+4]` or `[C]`. No explicit callback error field is written. |

Thus M is the requested maximum, N the capped stream request, and B the
reader's returned element count, with element size **1** making that count
bytes. These are separate values. No full-read assumption is justified.
The listed unchanged fields have no direct callback stores; pointer aliasing
and changes made by unexpanded callees are not excluded.
The cursor update uses the reloaded cursor, not a cursor saved before the
reader call. The destination itself is passed unchanged to the stream reader;
buffer copying, refill and any descriptor text processing occur below it.

## Conditional Windows boundary, by retained listing

The connected route is
`457700 → 47ef70 → 47ef9f → 481eef → 481f54 → [48c124]`.
The latter four entries are cited from the resource-read listing, not newly
expanded functions. The direct descriptor alternative is conditional: existing
buffered data can be consumed instead, and refill `0x481e13` remains UNKNOWN.
No invocation of `ReadFile` by a selected runtime callback is claimed.

The retained stream core reduces remaining count, advances the destination and
buffer pointer as bytes are consumed, and returns N on full completion. Its
partial return is `(original total-remaining)/element size`, here bytes. A
direct descriptor result zero sets stream flag `0x10`; −1 sets flag `0x20`.
The copy leaf `0x482130` and synchronization helpers remain UNKNOWN. The
callback itself receives the stream result rather than the Windows BOOL.

The descriptor prefix may round a direct-read count down to a buffer-unit
multiple. Conditional descriptor preprocessing can also write one byte at D,
advance the API destination by one and reduce its count. At `0x481fce`, exact
bytes **`ff1524c14800`** call **KERNEL32.dll!ReadFile**:
`ReadFile(H,Dprime,Nprime,&localCount,NULL)`. H is the descriptor-table entry's
first DWORD; localCount is `[ebp-0x0c]`. Consequently neither Nprime nor the
Windows output count is automatically identical to callback M, N or B.
Descriptor success/text/zero tails remain unexpanded; the full post-API count
conversion and descriptor-state contract is UNKNOWN here.

The retained failure selector at `0x481fd4` tests BOOL; zero calls
**GetLastError**, IAT `0x48c0f8`, bytes `ff15f8c04800`, while nonzero branches
to unexpanded `0x482011`. Existing error-5 and error-109 alternatives are
documented in the resource-read note. Error mapper `0x483125` is now covered
by the seek note; its accessors and storage identity remain UNKNOWN and were
not decoded again. No output callback, decoder/compression algorithm,
error-accessor tree or synchronization helper was expanded.

Both API names are revalidated from the exact original import descriptor
`0x48db68` (raw 580456), OFT RVA `0x8dc54`, FT RVA `0x8c038`, including
nonzero lookup prefixes, DLL name, hint/name and matching original IAT DWORDs:

| IAT VA / raw offset | Lookup VA | Hint/name VA | Original IAT bytes | Name |
| --- | --- | --- | --- | --- |
| `0x48c124` / 573732 | `0x48dd40` | `0x48e38e` | `8ee30800` | `ReadFile` |
| `0x48c0f8` / 573688 | `0x48dd14` | `0x48e2ee` | `eee20800` | `GetLastError` |

This proves imported identities on a conditional static path, no new
`CreateFile`/`CloseHandle` contract, actual byte count, OS cursor observation,
selected branch, successful archive read or runtime behavior.

## Checks, preservation and limits

`node scratch/runs/20261204-mdk2-archive-input-callback/verify.cjs` passes
exact original identity, 26 new instruction byte/raw-offset checks, 205 reused
instruction checks, **28 explicit byte/call claims**, two import identities,
symbolic stack offsets, five numeric count/cursor examples and three wrong
target/unsigned-branch/import negative controls. Numeric examples check the
stated arithmetic only; no helper algorithm or guest execution is simulated.
Verification never invokes a decoder. `decode-ledger.json` and
`instructions.log` retain the entire new decode; the ledger is closed.
The repository-wide evidence checker reports foreign run errors; its full
output is retained. The owned record receives separate schema, artifact
existence and containment checks; no foreign evidence was repaired.

The task stops at the established API boundary with **1/4 entries and 26/180
instructions**. The leading helper, refill/copy/synchronization leaves,
post-API tails, context field provenance and runtime state remain explicitly
UNKNOWN. No source defect, test gap, hang, rendering or gameplay conclusion
follows. No production tests or build were run for this note-only change.

Recovery retains the inspection Git anchor, relevant Git binary diff, owned
new-note patch, selected prior-evidence pins and exact original path/hash;
media and source trees were not copied. If the original is absent, request
that exact original rather than substituting or downloading it. Final checks
verify read-only preservation, note recovery and strict-SSH publication. Disk
remains above 6 GB. The sole owned board watcher is retired; no fixture,
timer or owned child remains. Box ID/state/expiry/create/stop receipt are all
null. Only this note is committed. `result.json` is written last after
publication and ownership release, then this single-task worker stops.
