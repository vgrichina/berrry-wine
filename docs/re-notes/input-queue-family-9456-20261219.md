# Input queue family completion work, 2026-12-19 (9456)

## Implementation completion and publication (9488)

The four repaired suites and their compatibility wrappers are complete and
published by task 9488. Their code bytes are unchanged from the passing 9456
release after review found no further concrete harness defect. Normal unit
discovery passes all four suites and 329 cases; the original 313 groups and
meaningful helper assertions remain intact. Fresh checks pass all 47 retrieval
groups and six timer suites. Four exact reversions remain RED and thirteen
semantic mutants fail assertions. Unknown globals and unknown or disabled-NC
imports are rejected through the actual dispatchers. Production source and
expected behavioral results are unchanged.

A fresh Node 24.18.1 build ran under `flock /tmp/wine-build.lock bash tools/build.sh`
on `a7387f5e8da02553001988012842d45243b1710f`, using canonical Git source plus
the exact released test scope to exclude unrelated workspace source WIP.
All 53 gates and the unchanged build budget pass. Only the optional combined
WAT text was skipped. Available disk started at 1,589,698,560 bytes; a 64 MiB
whole-operation reserve was admitted, and 100 ms samples stayed at or above
1,584,832,512 bytes throughout the build. No module copies, cleanup, filesystem
changes, native run or Boat box were used. The earlier 9464 resource failure
below remains a historical failure; this new build has its own evidence.

Only the eight passing family files and these two existing notes are included
in this publication. The interval and queued-Quit neighbors remain unpublished
WIP with 18 and nine contract failures respectively; their expected values and
private-producer limitations below are preserved. No public-producer obligation
or Windows 98 equivalence is inferred. Evidence, exact commit/pull/push results,
source-read hashes and closing resource limits are retained in
`scratch/runs/input-harness-finish-9488-20261219/`; `result.json` is written last.

## Historical 9456 handoff


**Tested WIP, not published.** This task adopts the released 9432 test work and
finishes a demonstrated NC readiness harness defect. Shared available disk was
already below the unchanged 1.5 GB floor on entry. MAIN-SYNC 9448 released at 12:59:26 UTC
without completing its protected main sync or build. Its successor 9464
restored capacity and completed the protected sync, releasing at 13:09 UTC
with merged HEAD `60932ef511b1f3125f4b9facaffb5d44d9b1e066`. The normal collector
passes all four suites again on that base. MAIN-SYNC 9464 then ran the required
locked Node 24.18.1 full build: all 53 gates and the budget check pass. This
worker independently verified all 163 canonical input hashes and all ten owned
test hashes against its exact build proof and source audits, permitting reuse
without another build. Production artifact hashes are in the evidence.

That shared build's resource estimate failed: its audit logs exceeded their
allowance and sampled available disk dipped to 1,498,189,824 bytes. This is a
resource failure, despite the passing build. The author restored capacity by
compressing its own closed audit logs. This worker launched no build or native
scope and changed no build artifact. Publication has another concrete gap:
the 3,036,955-byte Git index needs a temporary copy when staging, and the
required explicit-path commit can need two copies, approximately 6.1 MB.
Available headroom was only about 0.76 MB at that preflight. No staging or
commit was attempted below that requirement. The earlier 9432 note records
its historical closure.

The four `test-*.js` entry points pass 329 groups (hardware 236, posted 36,
Peek timer 29, Get timer 28). The normal unit collector actually discovers and
passes all four. Their `.cjs` entries retain compatibility for neighboring
fixtures. All original 313 groups' meaningful bodies, including their expected
values, remain verbatim; line-by-line checks also retain their helper assertions.
Guest input is inside emulated Windows 98; this does not capture real input.

The queued-Quit fixture's `nc_flags_bits_pending` seam asserted that its only
argument was 5. Production queue observation uses mask 5, but the complete
GetMessage/PeekMessage fetch paths also query NC masks 4 and 1. That assertion
rejected legitimate implementation calls on otherwise empty paths. The shared
closure now extracts the real `nc_flags_bits_pending` body and gives its
`PAINT_WORK_COUNTS` an explicit, disjoint, initially empty fixture allocation.
The old mask-5 seams are removed from the two neighbors. No original behavioral
assertion or expected value changes. An independent literal counter matrix
checks masks 1, 4 and 5, including unrelated NC bits and MSG/queue separation.
The former disabled NC import is removed from all four family dispatchers;
it must not silently return zero if it reappears as an import.

The interval neighbor still reports 41 characterization PASS and 16 modern
contract PASS / 18 FAIL. Registration stores the raw UINT interval; its real
due-poll therefore fires too early for 0/1/9 or too late for values above
0x7fffffff. Both the internal helper and actual public SetTimer wrapper show
this. Microsoft's current [SetTimer documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-settimer)
specifies the 10..0x7fffffff clamp. This is a genuine discrepancy against that
modern contract, not an extraction/signature failure. Historical normalization
for this shared Win16/Windows 98 path remains unestablished; no production
change or historical parity claim follows from the modern documentation alone.

The queued-Quit neighbor improves from 60 PASS / 14 FAIL to 65 PASS / 9 FAIL.
The five repaired failures now reach real NC readiness, wrong-thread, late
observation and idle publication assertions. The nine remaining cases expect
a NULL-HWND queued WM_QUIT to be excluded by a non-NULL HWND selector. The real
`shared_post_queue_matches` deliberately admits WM_QUIT before HWND/range
selection. Running every case through the actual public GetMessage/PeekMessage
wrappers preserves exactly these same nine failures. They are not a missing
public wrapper setup. The current [GetMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessagea)
and [PeekMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea)
documentation explicitly describes the message-range exception; it does not
settle this historical queued-Quit HWND expectation. Those assertions remain
unchanged and the failing neighbors stay WIP, outside any completed commit.
A real Windows VM reference would be needed before changing that oracle or
claiming a Windows 98 production obligation. Wine was not used.

Microsoft's [explanation of PostQuitMessage versus PostThreadMessage](https://devblogs.microsoft.com/oldnewthing/20051104-33/?p=33453/)
also distinguishes the generated quit flag, which bypasses filters, from an
ordinary queued message, which lacks that special treatment. This fixture
directly enqueues queue records; it does not call either public producer.
Consequently generated-quit documentation cannot justify rewriting its nine
expected values, nor does the private-producer fixture alone demonstrate a
public API obligation for a production repair. The [WM_QUIT reference](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-quit)
directs applications to PostQuitMessage instead of PostMessage.

Four exact family reversions are RED. Thirteen semantic mutations are
assertion-RED, including the twelve retained metadata/status/timer mutations
and a new lost-NC-counter control. Unknown globals, unknown imports through
all three seam dispatchers, and attempts to return NC readiness to a disabled
import fail closed. Retrieval order and all six focused clock/lock, starvation,
capacity, foreign-thread SetTimer/KillTimer and invalid-window timer checks pass.

Evidence: `scratch/runs/input-queue-family-9456-20261219/`, with the exact Git
base, own-path binary/new-file patches, source-view recipe and compressed logs.
Checks read canonical Git source plus explicitly owned tests, excluding foreign
WIP. No tracked test reads a run folder. One initial preservation checker used
an incorrect indentation assumption; the corrected complete-body and ordered
line checks pass. No browser, game, download, native runtime, performance,
Windows/Wine reference or Boat box was used. Box ID/state/expiry/stop receipt
are all null. `result.json` is written last.
