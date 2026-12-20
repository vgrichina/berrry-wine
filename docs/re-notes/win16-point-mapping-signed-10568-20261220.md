# Win16 signed POINT mapping

Task10568, 2026-12-20. Guest emulator API correctness only; no real input,
security work, game run or Wine/reference Windows run. Explicit ADOPT ALL32
from RECTEDGE10560 FINAL10:05:25 preceded production edits. Its 31 inherited
nonproduction files remain unchanged, including RECT getter, nested DDA's
44-byte frame/review and distinct MDI/DDE slot. Bermuda10564/apps and all other
foreign WIP are unadopted; no existing test assertions are weakened.

## Contract and actual before-edit RED

Microsoft's [Windows3 SDK vol2 POINT/data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines POINT as two signed16 ints. The [vol1 ClientToScreen](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#clienttoscreen)
and [ScreenToClient](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#screentoclient)
contracts replace the supplied POINT with coordinates relative to the display
or client origin. Both SDK3 functions return void. Existing emulator AX=1
is retained as emulator policy, not asserted as Windows3 return parity.
Microsoft's [MapWindowPoints contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-mapwindowpoints)
defines an in-place array and packed signed horizontal/vertical translations.
That current reference supports the shared backend/return contract; it is not
presented as a newly recovered historical Windows3 MapWindowPoints page.
No overflow, native wrap, unsigned-WORD distinction or RTL policy is inferred.

BEFORE own production edit, BOTH full current-source RAM modes passed ordinary
public NE USER28/29/258 controls. Hidden 12x14 popup windows were publicly
created, positioned and queried: origins(+10,+10),(-10,-10), child(+13,+14).
The first attempt found existing negative-creation clamping at(0,0), a setup
failure receiving no semantic credit. Public USER232 SetWindowPos then
established(-10,-10); USER32 GetWindowRect independently verified the geometry.
Zero-point ClientToScreen controls additionally check client origins.

Each of ClientToScreen(positive window), ScreenToClient(negative window) and
MapWindowPoints(positive window -> screen) separately failed each axis:

| POINT input | Literal expected bytes | Actual bytes |
| --- | --- | --- |
| [-32768,7] | 0a801100 = [-32758,17] | 0a001100 |
| [7,-32768] | 11000a80 = [17,-32758] | 11000a00 |

Every mathematical input/output is representable; +10 maps -32768 to -32758.
These are actual relocated public far Pascal calls, not raw-helper oracles.
Baseline normal9e35f763e4acfec67adef6bc18fe57371ee467e42e1e3de71fc9773c86d91701;
compatccf435cd7082560cfa6297f70c232d0e4d936afb7baba67a53d57a5aabb7e611.

## Change and regression

Exactly FOUR production conversion call targets change from win16_coord to
win16_short: shared win16_map_point x/y and MapWindowPoints array x/y. The
inaccurate shared-point comment now explicitly distinguishes -32768 from the
creation default sentinel. Reversing those four targets and that comment
recovers exact adopted09e SHA256
faa0ef7030e1333172248f18b7ed87ca47cf08b993d57f373972a1ed5d94636c.
Candidate09e SHA256
63397e05a4350ceb45e7da0f81941077f90751dd47f2a4fa783112c8933d0e7b.
Global creation conversion, geometry backend, count bounds, scratch policy,
handle lifetimes, hit testing, returns and existing two-POINT RTL policy are
unchanged. No general coordinate sweep is included.

New discovered unit test test/test-win16-point-mapping-signed.js executes
62 public calls/47 mappings in EACH mode. Independent literal POINT bytes
and arrays, representability proof, both minimum axes, positive/negative
translations, reverse composition, stable old outputs, zero orientation,
child/parent mapping and counts0/1/2/3 are checked. Count0 preserves the
existing packed translation(+10,+10) while writing no POINT bytes. A first
invented zero-return expectation failed normally and was corrected to this
observed existing contract; no native parity claim is made for count0.
Public far POINTs cover offset0, odd1, last full65532, a three-POINT array
ending exactly at65536 and a real allocated selector with caller-DS decoys.
Perimeter/array guards, independent old arrays, all full nonresult registers,
six selectors, Pascal arguments/ESP and caller return are checked. Full upper
register preservation is emulator ABI policy, not historical native evidence.
The existing public default-creation control still returns[20,20,500,341].

Final RAM modules normal
70eb41f95caf4a0a339ac2f9f78d18bdce99f1667416cbd7611e6b3a356d645b;
compat388abe778c8b53d52aabdff98a5f4de8680e678f7d158b7bcdcc055ab92bf4f2.
Each of the four individual converter reversions in EACH mode fails its
intended public mapped X/Y bytes after ordinary controls pass (8 mutants).
Unsigned WORD aliases alone would not prove this defect and are not claimed.

ALL15 adopted NE suites and mixed public Win32/Win16 message-time checks pass
BOTH modes without assertion changes. Some inherited JSON flags reflect the
orchestrator argv; explicit mode headers and module hashes identify mode.
Six ordinary linear/shared RECT neighbors pass BOTH modes: Offset504, Inflate504,
SetRect/Empty128, PtInRect203, Intersect168, Union1152 queries. Corrected
orchestration is used: an initial extra --whole argument was invalid for
SetRect's mode selector and receives no semantic credit. Existing
MapWindowPoints shared-output45calls/4queries, Win32 scroll201 cases and
read-only Win16 scroll48/48 pass BOTH. Count0/+10 translation and all ordinary
controls also pass in freshly reconstructed exact adopted baseline modules
before the expected first minimum-coordinate RED in EACH mode.

Actual main-entry whole-API ClientToScreen/ScreenToClient, MapWindowPoints and
GDI current-position fixtures pass BOTH supplied source modules, with explicit
WASM-read hash proof, normal exit and cleanup. An earlier require-only attempt
emitted no results because of require.main guards and receives NO execution or
candidate credit. The fresh actual entrypoint run resolves that gap; some
verbose output was truncated, so no additional case-count claim is made here.
Actual current-module PE/NE/process/thread-slot retirement/reuse passes BOTH.
Actual far/nested/busy Win16 defer and Win32 atomic HDWP tests pass BOTH
current-source instrumented modes, unchanged assertions. Explicit exported
GDI70 execution passes all four cases at actual TIDs1 and16 in BOTH modes.
No GDI330 or TIDs2..15 qualification is claimed.

Existing test-client-screen-point-sparse FAILS before execution because its
extracted tiny closure lacks global $miss_note_left. This unadopted test/helper
is unmodified; no runtime or candidate credit and no claim it passes.
Prior10552 SubtractRect timeout remains UNKNOWN; no unchanged retry occurred.

Source manifest162/fragments/logicalAND/handlerESP/stubs, callback census497
with producer mutation/review-chain and14 rejection controls, noPython,
scratchdeps, syntax and scoped whitespace checks pass. Tier/timeout manifest
3854 passes and the new test is actually discovered as unit.
Pure JS loader-retirement18/18 and thread-exit22/22 pass with NO_NATIVE_RESULT.

## Evidence and publication limits

Known below1.5GB floor: RAM-focused/tiny text only; no capacity poll, full
build, game/media, run allocation, cleanup, source view, persistent module or
reservation6531-6848 changes. Required Node24 WINE_SKIP_COMBINED_WAT=1 locked
tools/build.sh is UNRUN. Focused runtime checks use installed Node20.20.2
with experimental return_call; no Node24 full-build result is fabricated.
ALL34 owned/adopted files remain UNCOMMITTED WIP. Commit/pull/push UNRUN.
Safe headroom, required build and focused checks must precede explicit-path
commit and strictSSH pull --no-rebase --no-edit origin main then push.
Conditional scratch/runs/win16-point-mapping-signed-10568-20261220/result.json
is not allocated or fabricated. Exact owned source Git binary diff and both
new-file patches/hashes are retained in the session; unchanged31 inherited
files use the10560/10552/10532/10520/10516/10504 session recovery chain. Git base:
aec78a900e4a098c8d1aff74d17742e124d7c2e9. No persistent module/binary diff exists.
Originals/holds/donors/recovery/UT proofs and pending Windows/CHIPEDIT requests
are preserved; no repeat oracle request. No Python/Wine/workers/boxes/CPU
levers/deployment/DESKTOP_APPS. Box ID/state/expiry/stop receipt:null.
No automatic review rejection occurred. All focused processes have exited;
locks/emulator leases are released. No own watcher, endpoint, temporary file
or box remains. Initial Telegram inbox was empty. Conditional run/result were
verified absent. Final Telegram receipt and release are recorded below.

Telegram completion sendMessage API accepted message6907; owner read status
UNKNOWN. All34 files are released on the append-only board and this single
task stops within25min. Final strengthened test has62calls/47mappings EACH;
all31 inherited nonproduction hashes were compared with adoption and match.
Exact final session delta retains current09e Git binary diff, both new-file
patches and all34 hashes, decoded/readback verified; it does not claim a
complete foreign-module recovery archive. No result.json is fabricated.
