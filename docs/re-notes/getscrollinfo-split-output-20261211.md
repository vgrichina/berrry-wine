# GetScrollInfo split guest output (2026-12-11)

Run: `getscrollinfo-split-output-fix-20261211T3240`.
This is original-game Win98 USER/scrollbar compatibility engineering. No real
input capture, security research, game route, Wine reference or benchmark.

`handle_GetScrollInfo` previously used guest-aware accesses only for
HEAP_SHARED. Other pointers were translated once, followed by linear fMask
reads and output stores. Guest-adjacent mappings can have disjoint physical
backing, so this read the wrong mask and overwrote an unrelated allocation.
The scoped repair uses existing `gl32`/`gs32` for fMask and each selected field.
There is no allocator, global helper, axis-selection or return-policy change.

The [Microsoft GetScrollInfo contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getscrollinfo)
specifies copying selected parameters into their corresponding members. The
[SCROLLINFO layout](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-scrollinfo)
defines seven four-byte fields. The new
`test/test-getscrollinfo-split-output.js` supplies cbSize=28, uses public
LoadLibrary/GetProcAddress and authored x86 calls against the production
module, registers a real window class, and creates a window with both standard
bars plus real horizontal and vertical SCROLLBAR controls.

Public SetScrollInfo mask 7 authors distinct literal states: horizontal
`[-17,123,13,39]`, vertical `[-29,456,31,84]`. Fresh bars have no tracking
activity; selected nTrackPos is zero. The test does not use the emulator's
non-Windows setter SIF_TRACKPOS behavior to invent a tracking value.

Two public VirtualAlloc mappings, each 64 KiB, are guest-adjacent. A third,
unrelated mapping is allocated between their physical backing. The fixture
asserts that layout before exercising all 27 split positions of a valid
28-byte SCROLLINFO, including cbSize, fMask itself (splits 5..7), and every
output DWORD. Linear and real HeapCreate(HEAP_SHARED)/HeapAlloc destinations
are positive controls. Masks 1,2,4,16,3,5,6,23 select fields independently and
in combination, twice, for each of the four window/bar targets: 1,856 queries.
Every query checks headers, unselected bytes, outer guards, entire physical
backings (including all 64 KiB of the spacer), inactive output, setter input,
unrelated shared allocation, caller stack/ESP, EBX/ESI/EDI/EBP, authored code,
bounded continuation and closed guest spans. Cleanup destroys all windows,
unregisters the class, frees mappings and heap objects, closes the heap and
DLL, frees guest allocations and stops the harness audio host.

The original module fails 1,408 queries, each with selected-buffer mismatch,
physical spacer corruption and missing second-backing writes. All 1,856
queries pass after the repair. Baseline SHA-256:
`875683d271efcef61f5accb0153b2013e4a53b3cd1950195407bf8555d1bb611`.
Candidate SHA-256:
`19deaeb4f82ee7126eba16bb7de993513e6903216abc7c33975758796d6a043d`.

The inherited untracked `test/test-scroll-info-shared-output.js` still
expects BOOL zero for fMask=0, whereas this handler returns one for a valid
window. The Microsoft return contract supports that expectation. The split
fixture excludes mask zero to isolate translation; neither the inherited
fixture nor this unrelated policy is changed or silently accepted. Existing
tracked shared-client/control-axis tests explicitly preserve emulator mask-zero
and setter-tracking compatibility, which is not Windows parity.

Win16 USER.476 has a generated ordinal name, but no implemented dispatch or
bridge to `handle_GetScrollInfo` in `src/09e-win16-api.wat`. Thus no actual
Win16 GetScrollInfo bridge is claimed. Existing Win16 scroll-control and USER
scratch regressions cover the nearby implemented paths.

Initial harness failure: its expected-backing builder attempted guest_to_wasm
on a real shared pointer. The builder was restricted to the split mappings;
the failed scope and subsequent full public FAIL-before are retained. The
first disabled-module byte comparison omitted the production region-layout
custom section; its failed comparison is retained and the comparison includes
the normal stamp. No runtime was launched from that failed comparison.

Final focused results, disabled-fix negative, Node 24 locked build, exact source
inputs/diffs, supervision receipts, publication and cleanup are recorded in the
run's `result.json`, written last. No Boat box: ID/state/expiry/stop receipt null.

The freshly compiled disabled-fix module exactly matches the original module
and reproduces the same 1,408 failures. Seven focused tests pass: scrollrange
shared output, scrollinfo page clamp and control axis, Win16 scroll control
and USER scratch, main-window destruction/recreation, and host terminal stop.
The initial focused-suite shared-client run exceeded its 65-second per-test
deadline; that failed process scope is retained. A fresh full shared-client
run passed all 9,904 queries (29,755 public calls including cleanup) within
the ordinary 180-second supervised deadline. The inherited mask-zero
contract fixture independently fails before and after, as disclosed above.
