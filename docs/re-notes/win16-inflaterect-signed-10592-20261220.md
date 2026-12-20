# Win16 USER78 InflateRect signed deflation: bounded unresolved

Task10592, 2026-12-20. Guest emulator API correctness only. Explicit ADOPT
ALL36 released DELTA10580 FINAL10:29:12 preceded any possible production edit.
No production edit was made. Adopted09e SHA256 remains
`aa6f19e9deb7e24e397a504af558545f2d5497f3f983eeb3b80ab3cbbcf9931c`.
TIMERFIX10588 lifetime.cjs/retirement.js+note is disjoint and unadopted;
allapps20, Help, offline, CAPS, native cleanup and other repairs are unadopted.

## Primary SDK contract and admission decision

Microsoft [Windows 3.0 SDK reference volume1, InflateRect](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#inflaterect)
defines a void operation with signed int X/Y amounts: positive expands both
ends of an axis, negative shrinks them. Its comments require representable
coordinates and warn that the amounts must prevent invalid rectangles.
[Volume1 section1.18.2](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#1182-rectangle-coordinates)
requires positive dimensions (including zero), gives their range as0..32767,
then calls separations greater than32768 invalid. The boundary wording is
inconsistent. [Volume2 RECT](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/#rect)
states width must not exceed32768. Its RECT fields are signed int coordinates.
These sources were read before classifying the minimum case.

For the proposed input[-16384,10,16384,20], X=-32768, literal mathematical
edge updates give[16384,10,-16384,20]. All coordinates fit signed16; this is
an inverted output with signed width-32768, not a valid nonempty rectangle.
The width32768 input lies at the SDK's conflicting boundary. Even granting
the looser32768 bound, every ordered input width W<=32768 yields output width
W-65536<0 for X=-32768. The Y analogue and both-axis operation have the same
negative-dimension problem. This does not depend on overflow or wrapping.

[Volume1 IsRectEmpty](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#isrectempty)
defines emptiness by zero width and/or height. It does not specify the raw
InflateRect bytes after inversion, normalization, or historical negative-width
emptiness behavior. A modern API rule cannot silently supply that historical
contract. No primary guarantee was found that admits this inverted operation
and mandates the proposed raw result. A real Windows reference would be needed
to establish that extension; none was requested or run here. Pending Windows
CHIP/EDIT reference requests were not repeated.

Therefore this task establishes a bounded negative/unresolved finding, not a
valid-domain minimum-deflation defect. No public MIN RED, candidate fix,
per-axis reversion proof, unsigned-delegation difference, valid nonempty MIN
output, or normalization policy is claimed. The two USER78 win16_coord amount
conversions remain unchanged. Global helper, creation, RECT getter, POINT
mapping, ScrollWindow, DDA44 frame/review, MDI slot, lifetime and other APIs
remain unchanged. Existing SDK void return gets no invented BOOL contract.

## Added controls and verification

`test/test-win16-inflaterect-signed.js` uses an actual relocated NE USER78
import with no added exports or patched production. Independent literal eight
bytes cover positive/negative, separate axes, zero, signed endpoint coordinates,
ordered zero-width/height/both collapse, zero on empty, expansion from empty,
and composition consuming actual public outputs. Inputs and outputs are
ordered, each dimension<=32767, and every mathematical coordinate fits signed16.
Public USER75 IsRectEmpty and USER244 EqualRect independently check results,
inequality, and query preservation. There are21 InflateRect operations and89
public calls per mode. Full nonresult register guards, six selector checks,
unchanged Pascal argument words, exact ESP/caller far return, guarded stack,
RECT perimeter, independent RECT and selector decoys are checked. Far RECTs
use offset0, odd1, final complete span65528, and a real separately allocated
selector released by KERNEL17. Public CW_USEDEFAULT creation still queries
[20,20,500,341]. No pointer fuzzing, raster, games, real input or security work.

Fresh canonical source modules compiled in RAM using Node24.18.1:
normal `cc9916c46a20abe6425979267d21bd7737491fb548f9f1687cc4c11443b04a5b`;
compat `ab81abacaa01b456a79676bf2ebd26f9717347bb5c7cec0ac3b77dcc4a0a82bd`.
The new control suite passes BOTH. Remaining focused checks and final receipts
are recorded below after completion.

## Resource and publication limits

Known below1.5GB floor: RAM-focused/tiny text only; no capacity poll, run
allocation, full build, persistent module, source view, game/media, cleanup,
reservation6531-6848 edit, Wine, Python, workers, boxes, CPU levers, deployment
or DESKTOP_APPS. Fullbuild-publication UNRUN. No commit/pull/push: required
Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh cannot be claimed safe
under the assigned floor constraint. All38 owned/adopted files stay uncommitted.
Conditional `scratch/runs/win16-inflaterect-signed-10592-20261220/result.json`
remains unallocated; no result is fabricated. Session retains checks, hashes,
Git base and exact new-file patches; inherited36 recovery remains10580's chain.
Originals, holds, donors, recovery and UT proofs are preserved.
Box ID/state/expiry/stop receipt:null. No automatic review rejection occurred.
Prior SubtractRect timeout remains UNKNOWN and was not retried. The old timer
fixture compilation failure reported by10580 is not retested or claimed fixed;
10588 owns that repair. No legacy assertions were weakened.

Final focused checks: ALL17 adopted public NE suites, mixed Win32/Win16
message-time, new USER78 controls, six shared RECT suites (504/504/128/203/168/1152
queries), shared MapWindowPoints45calls/4queries and actual candidate
PE/NE/process/thread-slot callback retirement/reuse PASS BOTH exact RAM modules.
All36 adopted hashes were compared before/after and are unchanged. Some inherited
JSON argv flags describe the wrapper; actual module hashes identify each mode.
The extra GetScrollRange suites also passed BOTH (Win16 31/Win32 1891 assertions);
these are distinct from the requested legacy SetScrollRange48/201 checks.
No actual MIN input was executed or assigned a success/failure oracle.

Manifest162/fragments/logicalAND/handlerESP/stubs, census497 plus producer
mutations/review-chain refusal controls, noPython, scratchdeps, syntax, scoped
whitespace, tier manifest3856 and timeout manifest3856 PASS. The new test is
actually discovered in unit. No test assertions were weakened.

Requested legacy SetScrollRange Win16 48/48 and Win32 201/201 PASS BOTH exact
current modules. Two initial nonblocking emulator-slot acquisition attempts
exited before Node/runtime startup; a later free-slot1 run completed. These
were resource-lock misses, not failed runtime scopes or review rejections.
All focused subprocesses exited; no own watcher, endpoint, temporary file,
module or box remains. Conditional run/result paths are verified absent.

Telegram sendMessage API accepted completion message6912; read status UNKNOWN.
Final pending inbox is empty. Exact final session recovery pack includes
HEAD-relative binary Git diff for adopted09e, both new-file patches and all38
hashes; all36 inherited files unchanged. Ownership release is on the append-only
board. Worker stops within25minutes.
