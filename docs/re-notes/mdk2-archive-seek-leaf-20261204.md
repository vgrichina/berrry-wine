# MDK2 archive seek leaf: finite file API contract — 2026-12-04

**The original archive seek path reaches KERNEL32.dll `SetFilePointer` at
IAT `0x48c140`, followed conditionally by `GetLastError` at `0x48c0f8`.**
The call is `SetFilePointer(H, offset, NULL, origin)`, with H resolved from
the descriptor table. This establishes an original guest API contract;
no emulator defect or runtime branch is established.

This is guest compatibility engineering to identify Windows file behavior
the emulator must implement. Production, tests, media and prior evidence were
read-only. No build, WASM execution, emulator, browser, game, Wine, download,
media copy, probes, benchmark, Boat or workers ran. Evidence:
`scratch/runs/20261204-mdk2-archive-seek-leaf/`.

## Identity, reused caller and bounds

Original: `test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
**761,856 bytes**, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
All addresses are original VAs, PE image base `0x400000`. Instruction bytes,
mapping data and import records were checked in raw-backed original sections.
No image relocation or runtime memory was used.

The [archive read contract](mdk2-archive-read-contract-20261204.md) already
establishes `0x457600 → 0x47f574 → 0x47f5a0 → 0x483366`.
Its retained listing was reused without decoding: `0x48339e` calls
`0x4833cb(d, offset, origin)` with descriptor d=`[S+0x10]`; the archive
caller supplies offset=`[E+4]`, origin=0, E the selected 20-byte entry.
The descriptor wrapper validates the bound/open bit and surrounds this call
with unexpanded helpers `0x4890c8`/`0x489127`, preserving its result.
Those helpers' semantics remain UNKNOWN.

The [resource read API note](mdk2-resource-read-api-contract-20261204.md)
documents a separate conditional stream `ReadFile` path. Its settled stream,
GL and record listings were not decoded again. Neither stream I/O identity
nor historical callback/decoder semantics are transferred to this seek leaf.

Decoding started **only at `0x4833cb`** and stopped at the **three-entry
limit**, with **97 distinct instructions TOTAL**, including exploratory
decoding and disjoint return tails: `0x4833cb` 41, `0x489086` 19,
`0x483125` 37. The instruction cap was 160; no instruction was decoded twice.
No broad xref or binary scan ran. No further leaf was expanded.

## Descriptor and Windows call arguments

| Boundary | Byte-backed behavior |
| --- | --- |
| `0x4833cb` entry | cdecl arguments at entry ESP+4/+8/+12 are descriptor d, offset DWORD, origin DWORD. Saves ESI/EDI, calls `0x489086(d)` at `0x4833d2`, then pops that argument. |
| `0x489086` | Rejects unsigned d≥`[0x5f2800]`. Otherwise selects T=`[0x5f2700+(d>>5)*4]`, F=`T+36*(d&31)` and tests byte `[F+4]&1`. An open entry returns `[F]`, now established as the handle passed to the Windows call. Rejection writes 9 via `0x483198`, clears a cell via `0x4831a1`, returns −1. Accessor implementations remain UNKNOWN. |
| `0x4833d7`–`0x4833e8` | If the resolved handle equals `0xffffffff`, writes 9 via `0x483198`, returns −1 without calling the seek IAT. No extra second-cell clear occurs in this outer rejection; the resolver clears it only on its own rejection path. |
| `0x4833ea`–`0x4833f5` | Pushes origin, zero, offset, H in that order. After the two saved registers, `[esp+0x14]` supplies origin; after two more pushes, `[esp+0x18]` supplies offset. Thus the four Windows arguments are **H, offset, NULL high-part pointer, origin**. Offset bits are forwarded unchanged; there is no 64-bit high-part storage. |
| `0x4833f5` | Exact bytes `ff1540c14800`: call `[0x48c140]`, **KERNEL32.dll!SetFilePointer**. The leaf itself does not validate origin; the prior stream core admits only 0/1/2, and the archive caller supplies 0. No selected runtime origin or offset is observed. |

Import resolution uses the original PE import directory and the containing
descriptor, including its zero-terminated lookup prefix, name/hint record and
matching original IAT DWORD. Both calls belong to descriptor VA `0x48db68`
(raw offset 580456), with OriginalFirstThunk RVA `0x8dc54` and FirstThunk
RVA `0x8c038`. The exact selected records are:

| IAT VA / raw offset | Lookup VA | Hint/name VA | Original IAT bytes | Name |
| --- | --- | --- | --- | --- |
| `0x48c140` / 573760 | `0x48dd5c` | `0x48e40a` | `0ae40800` | `SetFilePointer` |
| `0x48c0f8` / 573688 | `0x48dd14` | `0x48e2ee` | `eee20800` | `GetLastError` |

`static-checks.json` retains the descriptor and full hint/name bytes, raw
offsets and lookup identities. These are import-table identities, not guesses
from a CRT-like function shape.

## Return and error contract

The leaf saves the seek result in EDI. A result other than `0xffffffff`
sets the local error register to zero without reading `GetLastError`.
A result of `0xffffffff` calls `[0x48c0f8]` at `0x483402`
(bytes `ff15f8c04800`). Nonzero error calls `0x483125(error)` and returns −1.
Zero error takes the success tail even when the saved result is `0xffffffff`.
There is no preceding `SetLastError(0)` in the newly expanded seek leaf;
behavior of unexpanded preceding helpers is UNKNOWN.

The success tail at `0x48341c` selects the same descriptor entry, clears
**bit `0x02`** of `[F+4]` with mask `0xfd` at `0x483430`, and returns the
saved low-position DWORD. The meaning of that flag bit is not inferred.
Failure paths do not execute that clear. No byte count or buffer is returned.

Thus a sentinel result with zero error is locally successful but returns the
same DWORD −1 as failure. The previously established `0x47f5a0` maps any −1
to −1 and every other descriptor result to 0; `0x457600` does not test the
seek result before continuing. These facts establish no observed resource
success/failure and no emulator defect.

The third expanded entry, `0x483125`, stores the supplied OS error through
the pointer returned by unexpanded `0x4831a1`. It searches **45 raw-backed
pairs** at `0x4b55e8..0x4b574f` in order, writing the first matched value
through unexpanded `0x483198`. Examples: 5→13, 6→9, 87→22. Error 6 appears
again later with value 22; the first match, 9, wins. On no table match,
unsigned ranges 19..36 map to 13, 188..202 map to 8, everything else to 22.
The full numeric table is preserved in `static-checks.json`. The accessors'
OS/TLS/storage identity and their possible side effects remain UNKNOWN;
numeric error-cell stores do not prove their implementation.

## Focused checks, preservation and explicit limits

`node scratch/runs/20261204-mdk2-archive-seek-leaf/verify.cjs` passes exact
original identity, all 97 instruction bytes/raw offsets, **33 byte/call claims**,
two descriptor-bound import identities, stack-offset arithmetic, ten numeric
error-table controls and three wrong-target/branch/import negative controls.
It reuses the ledger and never invokes the decoder. `decode.cjs` wraps the
existing `lib/pe.js` and `tools/disasm.js` with persistent caps and repeat
rejection. `instructions.log` is the complete new listing.

One initial verification assertion used a mistaken prior-caller byte offset
and failed. Reading the retained prior listing corrected it from `0x483397`
to `0x483395`; no extra decoding or media change occurred. That setup failure
is retained in `validation-history.json`. The final checks pass.

The three-entry cap closes expansion here. Accessors `0x483198`/`0x4831a1`,
prior synchronization/buffering helpers, archive read callbacks, native decoder
and remaining archive I/O leaves remain **UNKNOWN**. No new `CreateFile`,
`ReadFile` or `CloseHandle` path is established by this continuation. No
compression, live worker state, hang, runtime branch, rendering or gameplay
claim follows. No production comparison or runtime test was performed, and
no source defect or test-coverage gap is asserted.

Read-only pins, relevant Git binary diff, inspection Git anchor, owned note
patch and recovery checks are retained in the run. The media is referenced
by path/size/hash, never copied. If it is absent, request that exact original;
do not replace its identity. Only this note is committed. No code change means
no build is required or claimed. Final verification rechecks preservation,
note recovery and publication before release. Disk stays above 6 GB; the sole
owned board watcher is retired. Box ID/state/expiry/create/stop receipt are
all null. `result.json` is written last after ownership release; this
single-task worker then stops.
