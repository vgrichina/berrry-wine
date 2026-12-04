# MDK2 archive resource read: bounded partial contract — 2026-12-04

**The archive alternative reaches descriptor wrapper `0x483366`, whose direct
callee `0x4833cb` remains UNKNOWN. No imported OS I/O call is established on
this path.** Expansion stopped at the authorized five-function limit: **185
distinct instructions total**, including exploration, with no repeated decode.
This is a finite partial contract, not a file API defect or runtime diagnosis.

This static disassembly identifies Windows/file behavior the emulator must
implement for the original game. No game, emulator, WASM, browser, native-game
execution, Wine reference, download, benchmark, Boat or worker ran. Production,
media and prior evidence remained read-only. Static reachability establishes
no selected request/branch, live worker state, hang, archive progress, rendering
or gameplay. Evidence: `scratch/runs/20261204-mdk2-archive-read-contract/`.

## Original and prior evidence

The original is
`test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
**761,856 bytes**, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
All addresses are original VAs, image base `0x400000`. Every newly decoded
instruction and explicit claim is checked against raw-backed original bytes.
No media or decoded archive was copied.

The [resource read note](mdk2-resource-read-api-contract-20261204.md) already
establishes the separate stream `ReadFile` path and retains the caller listing.
That listing was reused without decoding it again: when `[0x5ce090]==0`,
`0x45210f` calls `0x457600([0x5ce07c],[0x5ce084],[R])`. After return it clears
the object global, sets the index global to −1, and accounts `[R+8]` without
testing the helper result. The settled stream/GL/record scans were not repeated.

The older [Lua construction analysis](mdk2-lua-construction-cause-20261104.md)
describes input/output callbacks `0x457700`/`0x457740`, and the
[historical completion note](mdk2-input-free-lua-completion-20261104.md) names
retained `owner-disassembly.txt`. Those November run directories, including
the [construction contract](mdk2-construction-resource-contract-20261104.md)
run, are absent locally. Their committed notes were read; missing listings
were not claimed as inspected or recovered. They do not establish this
unresolved transitive OS call path.

## Connected direct-call contract

Let A be argument 1, i argument 2, D argument 3, T=`[A+4]`,
E=`T+20*i`, and S=`[A]`. These are guest pointers/fields, not established
Win32 HANDLEs. Field names below describe their use, not a recovered format.

| Expanded entry | Byte-backed behavior; prerequisites and limits |
| --- | --- |
| `0x457600` | Returns 0 for null A, null T, signed i<0 or i≥`[A+8]`. Otherwise selects the 20-byte entry E. Calls `0x47f574(S,[E+4],0)` at `0x457630`, then **without testing its result** calls `0x457660(S,[E+8],[E+0x0c],[E+0x10],D)` at `0x457649`. The destination is `[R]`, not R itself. Both calls' eight argument DWORDs are cleaned together with `add esp,0x20`; the latter helper's EAX is returned. |
| `0x457660` | Calls unexpanded prologue leaf `0x47f730` after loading EAX=`0x8df0`. Later pushes a local context pointer, local work pointer, output callback `0x457740`, input callback `0x457700`, then calls `0x45c5f0`. Neither decoder nor callbacks are expanded here. Zero return continues to `0x457790` with three arguments; nonzero return, or zero from that latter leaf, returns 0. Otherwise returns 1. Stack-slot interpretation across the unexpanded prologue and the leaves' actual semantics remain unproved; no size/compression/checksum or success-of-I/O claim follows. |
| `0x47f574` | Wraps `0x47f5a0(S,offset,origin)` with unexpanded calls `0x4802b2(S)` and `0x480304(S)`, preserving the core result around the latter. Their synchronization/side effects are UNKNOWN. |
| `0x47f5a0` | Requires stream-field `[S+0x0c] & 0x83` nonzero and origin 0,1,2. Origin 1 calls unexpanded `0x47f413` and adjusts the offset, then uses origin 0; the archive caller supplies 0. Clears flag `0x10`, calls unexpanded `0x48279b(S)`, makes conditional stream flag/buffer-field changes, then calls `0x483366([S+0x10],offset,origin)` at `0x47f607`. Maps return −1 to −1 and every other result to 0. Invalid stream flags/origin writes 22 through unexpanded accessor `0x483198`, returns −1. No OS seek behavior is inferred from this CRT-like shape. |
| `0x483366` | Requires unsigned descriptor d < `[0x5f2800]` and open bit 1 at entry+4 in the table selected by `[0x5f2700+(d>>5)*4]`, stride 36, index d&31. On that alternative calls unexpanded `0x4890c8(d)`, **`0x4833cb(d,offset,origin)`**, and `0x489127(d)`, preserving the middle result. Invalid descriptor writes 9 via `0x483198`, clears a cell via `0x4831a1`, returns −1. These leaves and their transitive API calls remain UNKNOWN. |

The selected expansion is therefore
`457600 → 47f574 → 47f5a0 → 483366 → UNKNOWN 4833cb`.
All named unexpanded targets are raw-backed executable addresses. No indirect
call or imported OS call appears in the expanded instructions. **Neither
`SetFilePointer` nor archive `ReadFile`/`CreateFile`/`CloseHandle` is established.**
The stream branch's imported `ReadFile` identity cannot be transferred to this
archive branch. Preceding unknown calls may also have file side effects.

## Bounds, validation and recovery

`decode.cjs` uses the existing `lib/pe.js` and `tools/disasm.js` decoder behind
a persistent entry/instruction ledger. It rejects a sixth entry, instruction
251, repeated addresses and non-raw-backed ranges. The five entries above
contain respectively **37, 42, 17, 55, 34** instructions: **185 total**.
The two disjoint return tails are included. No `xrefs.js` scan, broad binary
scan or parser/refactor/testing matrix ran. Prior caller-listing reuse is not
new decoding or another expanded entry.

`node scratch/runs/20261204-mdk2-archive-read-contract/verify.cjs` passes
**36** byte/relative-call claims, all 185 instruction byte checks, exact original
identity, raw-backed leaf checks and two in-memory wrong-target/branch controls.
It reuses the ledger without invoking a decoder. `static-checks.json`,
`instructions.log`, `decode-ledger.json`, `check.log` and `pins.json` retain the
evidence. Import identity is explicitly null because no import was reached.
No build is required or claimed for this note-only commit.

The next unresolved static leaf on the chosen route is **`0x4833cb`**; following
it would require a separately authorized task with a fresh explicit bound.
Archive input, decoder, callbacks and checking leaf also remain unresolved here.
No runtime action is authorized by this result.

Recovery retains the inspection Git anchor, relevant Git binary diff and owned
note patch; the original is referenced by path/size/hash, never archived here.
If absent, stop and request that exact original path; no fetch or identity bypass.
Final verification rechecks media and read-only pins, publication and note
recovery. Disk remained above 6 GB; the sole owned board watcher is retired.
Box ID/state/expiry/create/stop receipt are all null. Run metadata is written
last after publication and ownership release; this single-task worker stops.
