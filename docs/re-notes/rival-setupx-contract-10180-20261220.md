# Rival original W95INF16 SETUPX contract investigation, December 20

No SETUPX implementation or original installer advance is established by this
task. The retained original helper imports eleven SETUPX ordinals; admission
still correctly fails on the missing module. Implementing its VCP callback and
installation effects needs original Microsoft definitions or a real Windows
95/98 reference. No production source, original bytes, OS selection, dependency
handling or relay was changed. This is Win98 emulator compatibility inspection.

Evidence: `scratch/runs/rival-setupx-contract-10180-20261220/`. The retained inputs
remain in `scratch/runs/rival-shfolder-flow-10172-20261219/`; recovery is from
that task's actual child VFS capture, not a substituted system DLL. W95INF16 is
2272 bytes, SHA-256
`337d2fb5252fc532b7bf67476b5979d158ca2ac589e49c6810e2e1afebe296af`.
W95INF32 is 4608 bytes, SHA-256
`6c6fd79c7f2e248bce830f08937625d4d16466fd7a3e72163f0528d058b31de5`.
ADVPACK is 89360 bytes, SHA-256
`ca8f77ddc6d85c7d306c3f07d5824850419275280f7149438ba2571038448999`.

The earlier published f72eaad3b result remains the runtime evidence: original
ShFolder `/Q` fails in W95INF32 DllMain at EIP `012d217e`, yield 18 / halt 3,
with Missing NE image SETUPX before entering an unconnected relay. There was
no new original run here. The prior opcode 6f was data fallthrough, not an ISA
gap. This investigation never treats absence of a transitive dependency as a
successful absent companion.

## Exact original imports and calls

All eleven imports are **ordinal imports, with no imported SETUPX names**.
`extract-contract.cjs` verifies the original hash and walks every relocation
chain into `imports.json`. Ordinal 213 has separate selector and offset
relocations because the helper takes its address. The table's API names are
candidate identifications from a DDK-derived preprocessed header and matching
call shapes, not a claim that the original imports carry names or that primary
Microsoft ordinal definitions have been obtained.

Offsets below are segment 1 CALL instruction offsets. Pushes are listed in
execution order, not reversed stack order. WORD is two bytes, far pointer and
DWORD four. At far callee entry, SP+0 is return IP, SP+2 return CS, and SP+4
starts the last pushed argument. Following an ordinary PUSH BP / MOV BP,SP,
arguments start at BP+6. Return cleanup widths below are observed argument
byte counts; SETUPX's actual RETF instructions are unavailable.

| Ordinal | Candidate API | CALL offsets | Original pushes / result use | Argument bytes |
| --- | --- | --- | --- | --- |
| 2 | IpOpen | 00b2 | filename far; SS:&local HINF WORD; AX zero continues, nonzero returns | 8 |
| 4 | IpClose | 00f9,028f,0364 | HINF WORD; returned AX ignored | 2 |
| 38 | CtlGetLddPath | 01ba | WORD 1; SS:saved-path buffer far; AX zero and nonempty string enable restoration | 6 |
| 61 | suErrorToIds | 02ae | error WORD; WORD 1; AX used as string resource ID | 4 |
| 101 | GenInstall | 0236,026a | HINF WORD; section far; WORD 0041 then WORD 003e; AX zero/nonzero branches | 8 |
| 103 | GenFormStrWithoutPlaceHolders | 035c | destination far; source far; HINF WORD; return ignored | 10 |
| 200 | VcpOpen | 0222 | SETUPX.213 far address; SS:&18-byte local record far; AX nonzero exits to cleanup | 8 |
| 201 | VcpClose | 0243,0256 | WORD 001a on first phase success, otherwise WORD 0; null far pointer; AX nonzero exits | 6 |
| 210 | IpGetProfileString | 00d7 | HINF WORD; DS:"version" far; DS:"signature" far; SS:buffer far; WORD 0100 capacity | 16 |
| 213 | vcpUICallbackProc | no direct CALL | its address is passed to ordinal 200; no original callback invocation was observed | unknown from caller alone |
| 508 | CtlSetLddPath | 01dd,027f,0328 | WORD 1; source-directory far, then saved-directory far on cleanup; short wrapper forwards six bytes | 6 |

The short wrapper at 0318 receives a far pointer at BP+6 and a WORD at BP+0a.
It pushes DWORD [BP+8] then WORD [BP+6]. That overlapping read copies the
incoming six bytes intact: its DWORD contains the pointer selector and WORD
argument. It does not establish a conflicting API argument order.

## Control flow and ownership actually present in the helper

The validation helper at 009c takes filename and output-HINF far pointers,
clears the caller's output WORD, calls ordinal 2 with a stack-local HINF, then
queries `version/signature` into 256 bytes. It compares with `$CHICAGO$`
case-insensitively. A mismatch closes the HINF and returns 006a. A match
transfers the HINF WORD to the caller and returns zero. An ordinal-2 failure
returns directly; an ordinal-210 failure also returns directly without calling
ordinal 4. Do not silently repair that guest cleanup behavior in a builtin.

The main install helper at 0176 has 16 bytes of arguments: BP+6 DWORD flags,
BP+0a far source directory, BP+0e far section, BP+12 far filename. It returns
with RETF 0010. It first opens/validates the INF, saves path ID 1 into a
261-byte local buffer when available, and sets path ID 1 to the supplied source
directory. The setter result is ignored at this point.

The 18-byte SS-local callback record is zeroed. Its WORD at +0 becomes 1 when
the incoming DWORD flags equals zero, otherwise 0. WORDs +2,+4,+6 are zero;
DWORDs +8,+12 are zero; WORD +16 remains zero. The DDK-derived declaration
resembles VCPUIINFO (flags, parent/progress HWNDs, gauge ID, status callback,
user data, current LDID), but those field meanings and valid lifetime rules
still need primary confirmation. The pointer remains stack-owned throughout
the VcpOpen/GenInstall/VcpClose sequence; it must not escape that call.

On successful ordinal 200, ordinal 101 runs with 0041. If its AX is zero,
ordinal 201 runs with 001a and null backup pointer; otherwise ordinal 201 runs
with zero and null backup pointer. Either close failure exits. A successful
close on either branch proceeds to ordinal 101 with 003e. There is no proof
here that the failure close is a no-op, that 001a means unconditional success,
or that the two install phases may be collapsed.

Cleanup restores the saved source path only if its earlier query succeeded
and returned a nonempty string. The restoring setter's AX **overwrites** SI,
including a prior error. A nonzero saved HINF is closed. AX=SI is returned.
This overwrite is original guest behavior, not a reason to fabricate success
from an earlier file/registry failure.

The string substitution helper at 0332 takes filename at BP+6, source at
BP+0a, destination at BP+0e. After validation it calls ordinal 103, closes the
HINF and returns AX=1 regardless of ordinal 103's result. Validation failure
returns AX=0; RETF removes 12 argument bytes. The error-text helper at 029e
uses ordinal 61's AX as an ID for LoadString, with its own fallback format.
It does not prove ordinal 61 may return zero for every error.

## Actual PE parameter forms

W95INF32's GenInstall32@20 export at RVA 1125 copies only its first four DWORD
arguments to internal wrapper RVA 1072, then removes all five on return. The
fifth DWORD is not read. The internal wrapper maps its first three pointers
with SMapLS_IP_EBP_8/12/16 and pushes the fourth DWORD unchanged, selecting
LS table index 1. Its NE target is 0176. The pointer conversions and the
16-byte NE frame must be preserved; @20 is not five NE DWORDs.

The retained ADVPACK resolves the exact decorated names at preferred addresses
65006986..650069c8. Its GenInstall32 call at 65007407 pushes, in execution
order, global HWND [65013524], zero-extended WORD [65013512], an OEM-converted
source-directory local, its section argument [BP+0c], and an OEM-converted
filename local. Therefore PE argument order is filename, section, source
directory, widened global WORD, HWND. The last is discarded by this original
W95INF32 export. These are static original caller forms; actual runtime string
contents, section and flag value have **not** been observed beyond DllMain.
The `/Q` command line alone does not establish those values.

## Regression and missing reference prerequisite

The run retains a public authored two-segment NE draft,
`test-win16-setupx-contract.js`. It generates all eleven ordinal relocations
without any proprietary bytes. Its first call pushes DS:filename and an
SS-local HINF address, matching the original pointer classes. Running it from
the repo root fails with exit 1 / Missing NE image SETUPX: `admission-red.log`.
`--expect-missing` passes and also proves an unrelated ABSENT dependency still
fails: `missing-negative.log`. This is an admission RED prerequisite only;
it is not a successful/failed-operation or callback ABI regression. It stays
in the ignored run rather than adding a deliberately failing test to main.
No behavior GREEN, normal/compat execution, required build or code publication
of a new SetupX implementation is claimed. The existing public missing-leaf
LS32 regression passes separately on both current normal and compat modules.
The NE service, LS32 source fixture, FT source fixture, invoke driver, source
closure and image tests also pass (eight executions total). These preserve
existing behavior; the LS32/FT source fixture checks do not claim new compiled
relay qualification. Each module-backed check used native-supervise and two
emulator slot locks; all six supervised scopes exited zero without leaks.

Read-only integrity verification confirms the unchanged source-8800 installer
SHA-256 `451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`,
all 98 original private file bytes/sizes/inodes/link guards, and all 68
protected artifact hashes/inodes/links/mtimes against 10172's preparation.
No restoration or baseline import was performed. Current restored generations
were preserved. Current normal/compat modules match WINTREK10176's published
module hashes. No shared source or module was edited or rebuilt for this
documentation-only result. Free disk remained above 1.5 GB. No box was created;
box ID, state, expiry and stop receipt are null.

Primary Microsoft SetupX semantics were not recovered. Modern SetupAPI docs
do not establish the Win16 error domain or VCP contracts. The text-only
[DDK-derived header mirror](https://github.com/Midageproject/w9x-ddk-preprocessed)
warns its preprocessing is probably inaccurate and strips relevant macros;
its declarations cannot ground flag values or callback behavior. No Wine run
or implementation was used as reference, no system DLL was downloaded, and
no retail media was sought.

The owner was asked for original Win95/98 DDK `inc16/SETUPX.H`, matching
SETUPX import-library/export definitions, and API documentation; or a real
Windows 95/98 VM reference. A useful VM probe must record AX/DX, SP cleanup,
far-pointer writes and guard bytes, handle ownership after success/failure,
path-ID save/set/restore behavior, and callback order/arguments/results and
record lifetime. Test existing and missing INF files, signature match/mismatch,
missing section/key, short buffers, invalid/closed HINF, repeated open/close,
0041/003e install phases, 001a/zero close paths, and callback cancellation.
Use a private INF containing one file copy and one registry write, with
before/after file bytes and registry values, including a deliberate file-copy
failure. Capture source-path and version/overwrite behavior too. Required
error constants and flag definitions must be retained with provenance.

Until those contracts are grounded, registering SETUPX as a builtin would
hide a real missing dependency without demonstrating installation effects.
The next worker should first obtain that reference, extend the public NE
draft to meaningful success/failure and far-ABI assertions, then coordinate a
minimal source/dispatcher handoff, implement, run required normal/compat
regressions and full build, publish, and only then use a fresh original route.
