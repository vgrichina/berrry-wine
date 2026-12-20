# Win16 DC position signed conversion

Task10484, 2026-12-20. Win98 emulator GDI functional correctness only;
self-contained synthetic public NE/PE callers, DC state only. No raster or
pixel tests, game assets, Wine, security research or Windows parity claim.
Explicitly adopted released10476 ALL13 dependent paths before editing:
09e plus Palette/Debug/Rgn/MsgTime/SetRect/PtOffset tests and their notes.
All adopted tests and notes remain unchanged. Other WIP stays unadopted.
Base main: aec78a900e4a098c8d1aff74d17742e124d7c2e9.

## Contract and scope decision

Microsoft [SDK3 volume1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/)
SetBrushOrg takes int X/Y in **device units**, explicitly requiring 0..7.
Its DWORD result contains the previous x/y in low/high WORDs. This differs
from unrestricted signed logical MoveToEx coordinates. Changing SetBrushOrg
for -32768 would not fix a demonstrated documented input. It is unchanged;
no invented brush normalization, invalid-handle return, or negative-origin
Windows oracle. Public NE GetBrushOrg/GetBrushOrgEx consumers are absent;
no missing-ordinal failure is presented as a new conversion defect.

[SDK3 volume2](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16 and POINT as two ints. Microsoft's
[SDK3.1 Getting Started](https://www.bitsavers.org/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28914-0492_Windows_3.1_SDK_Getting_Started_199204.pdf)
page24 lists MoveToEx's previous POINT form. The maintained
[MoveToEx contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-movetoex)
specifies logical x/y, optional previous POINT, and BOOL success.
SDK3 SaveDC/RestoreDC describe state-stack saves, absolute saved indices,
relative -1 restoration, and discarded later entries. The regression checks
the emulator's saved position/brush state through those actual APIs.

## Actual RED before own production edit

Full current-source RAM compilation, both shipped compiler modes, with
adopted09e SHA256 a4d685b18cf5e1102ac78d50708f5b0257d29e14732efe27eae4a5cac33a043c:
normal cb258b8396d56d204ee4c80007534c2fe37e236f4356c9d8821bc17fd810d519;
compat bdf286d375c850573de329e471198fbc64dab186fb5f2186452aecb92f6a0119.
Real public CreateCompatibleDC and ordinary MoveToEx/GetCurrentPositionEx
control pass first. GDI483 MoveToEx(-32768,17) then GDI470 queries [0,17]
instead of [-32768,17]. A separate fresh invocation on the same bytes
with y-first probes queries [19,0] instead of [19,-32768]. Both axes fail
in both modes. These are actual public NE setters/query consumers, with
real import relocations/FAR CALLs, not an old canonical missing API.

The only own production delta is TWO win16_coord -> win16_short call targets
inside win16_MoveToEx. Reversing precisely these two reconstructs the exact
adopted09e SHA above. Final09e SHA256:
af177a5109272a16fe04f941e52921b23d2dd6c81993e5696e96b195cbc8ac56.
Global window helper, SetBrushOrg, backend, ABI, handles and lifetime policy
are byte-identical to adoption.

## GREEN and controls

New discovered unit test test/test-win16-dc-position-signed.js passes BOTH
full-source RAM modes: 121 public calls,52 literal POINT16 queries. Each
axis covers minimum/maximum and ordinary signed values; asymmetric old/new
points, optional NULL old output, nonzero selector with offset0, odd offsets,
last complete POINT16 at 65532, exact65536-byte data descriptor boundary,
wrong-selector decoy, invalid/deleted/wrong-type DCs, live-state isolation,
real wide-HDC handle-map allocation, packed DX:AX vs BOOL, nested absolute
and relative SaveDC/RestoreDC, and failed exhausted restore. Valid 0..7 brush
states on an owned nonstock brush check previous packed origin and restore.
No out-of-contract brush inputs. Every DC call checks full register canaries,
Pascal cleanup/unchanged argument words, caller CS:IP marker, selectors,
nonzero FS/GS, stack guards and exact four-byte output guards. Public USER
CW_USEDEFAULT creation/query still returns [20,20,500,341]. Callback-capable
USER lifecycle uses existing cleared-DX/deeper-frame behavior separately.

Five fresh RAM mutants fail at the intended semantic checks: reverting each
MoveToEx conversion independently gives [0,17]/[19,0]; removing the global
window sentinel fails the literal window rectangle; writing the new rather
than previous x fails exact old POINT16; returning0 fails MoveToEx BOOL.
No setup failure counts as a caught mutation.

Initial GREEN RAM candidates (include preserved foreign WIP):
normal3730fc28c974f2eda962b3fbb6541217b0a91fcccfb34d3348daed2309f2cf53;
compate186bfd45e8a87ecb8cd1602a8e80037542c33242c73850521f31433a8f5782c.
All adopted public NE tests pass on EACH exact candidate: PtOffset138calls,
SetRect68,Rgn43,Palette37,Debug17/sevenlogs,MsgTime42/mixed consumer.
Existing current-position-ex, SetViewportOrgEx and public PE current-position
shared/linear tests pass on BOTH candidates without changing assertions.
Actual public PE SetBrushOrgEx previous-point case0 (462checks) and admission
(10cases/669checks) pass BOTH, with closed resources and unchanged assertions.
These are state-only neighbors; the pixel-based saved-brush suite was read
for its contract but not run. Deleted-DC probes run before any allocation can
reuse their slot, separately from live wrong-type brush handles.
Older self-executing neighbors consumed these exact RAM bytes through only
the canonical wasm-file read seam; no source view or persistent module copy.
No canonical-artifact/fullbuild success is implied by these RAM results.

After the peer popup-help edit, final current-source RAM normal
fbc01ea350bdf0a071e19cbdb1cc0f30a53cd2217c26dc3c2e2482f66e2f47e4 and
compatc82b7f78a46e3c0ff5ab50faad479e4c8aaab774e452347d2b6fdb249c77e3d0
again pass the complete final121-call/52-query DC test and ALL SIX adopted
public NE suites. 09e is unchanged between these candidate pairs. The
position/viewport/PE brush neighbors above used the earlier exact pair.

Manifest/fragments/logicalAND/handlerESP/silent-stub/noPython/scratch-dependency,
syntax/unit discovery/scoped whitespace checks pass. An ordinary incorrect
lint filename failed before execution; corrected maintained lint passed.
An initial public PE brush-neighbor require loaded definitions only because
its main guard was false; that attempt is not a runtime pass.
No automatic review rejection occurred.

## Publication limit and recovery

Known disk floor remains breached. RAM-focused/tiny text only; no capacity
poll, cleanup, game/fullbuild, reservations6531 change, proposal6848 execution,
run allocation, source snapshot or persistent module copy. Required normal
Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh remains UNRUN, so no
commit/pull/push. All15 owned paths are uncommitted WIP. Publication requires
safe headroom, that full build and focused canonical checks, explicit all15
paths, then strict-SSH pull --no-rebase --no-edit origin main and push.
Conditional scratch/runs/win16-dc-position-signed-10484-20261220/result.json
and its run directory are verified ABSENT; no result was fabricated. Exact
owned Git diff/new-file patches and hashes are retained in the session.
No binary diff exists because no module was written. Preserve all foreign
originals, holds, donors, recovery evidence and pending Windows VM requests.
Telegram progress API accepted message6881; read status unknown. Inbox
consumer pending list empty.
Box ID/state/expiry/stop receipt: null; none created. No workers or deployment.
