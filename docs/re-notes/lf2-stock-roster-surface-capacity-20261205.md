# LF2 DirectDraw capacity boundary, 2026-12-05

Evidence: `scratch/runs/lf2-stock-roster-surface-capacity-20261205T212841/`.
The current allocator's exact measured boundary is **66,060,288 bytes / 16,128
4-KiB pages (63 MiB)**. No emulator fix is justified by this investigation.
The exact stock-index failure ordinal remains unproved: the original index was
not recovered, and no stock menu, arena, combat or restored checkpoint was seen.

## Bounds and lifetime

The compiler's current `region-layout` places DIB backing between the guest page
table and THREAD_RPC, with the complete region map ending at 512 MiB. The DIB
region, guest translation capacity and page count agree. `dib_reserve_locked`
uses first-fit contiguous pages; `dib_free_locked` releases the recorded run.
Every allocation is page rounded and zeroed. Surface detach transfers ownership
and billing to a surviving alias, and the final detach frees the allocation.
SYSTEMMEMORY storage uses the normal heap; client pointers remain caller-owned.
Only eligible textures currently fall back from the DIB arena to the heap.
Increasing launch memory alone does not enlarge this fixed DIB region.

`capacity-test.cjs` uses production CreateSurface, surface Release and DIB
allocation/free functions compiled from the full source closure. It simulates
page ownership independently before every allocation and checks exact HRESULT,
output pointer, stdcall cleanup, dimensions, pitch, ownership, zeroing and both
region-boundary guards. Failed allocations do not change ownership. All final
surface releases restore the original empty bitmap. One allocation can then
fill all 63 MiB, the next one-byte request fails, and freeing/reallocating the
whole arena clears both endpoints and preserves neighboring guards. All pass.

## Installed media demand, explicitly not stock load order

The read-only `.dat` census decodes the documented LF2 format and resolves its
sheet references against BMP headers, preserving all media. Across all installed
object definitions it finds 140 sheet declarations / 139 distinct paths. At
16 bpp their current `align4(width*2)*height + 64` allocation requests consume
18,483 rounded pages (75,706,368 bytes), excluding primary/back buffers, portraits,
backgrounds and other GDI allocations. This set is **not** the unrecovered stock
index, so it does not replace the historical 134-live-surface observation.

Allocating that declaration set in directory order first refuses declaration
119 (`sorcerer_0.bmp`, 800x560, 219 pages). Continuing allows smaller requests:
122 surfaces succeed, 18 fail, and 16,125 pages are occupied. These are synthetic
capacity-test results, not LF2's stock failure position or a roster limit by count.
No capacity leak or bounds corruption was observed in this test.

## Original scope failures and preservation

Node 24.18.1 zstd capability and driver syntax pass. The actual persistent CLI
fixture consumes balanced key/button edges with nonce ACKs and at most five
steps/request, then quits normally with both EOFs. A corrected fixture also
checks `snapshot` and VFS eval. Two original scopes are counted conservatively:

1. Installer: my unsupported `action:status` command fails after batch 5; the
   scope closes native 0/both EOF. No stock index is exported.
2. Intended fixture: my mode equality check instead selects LF2. Its PE loads,
   then the missing isolated `stock-data.txt` VFS mount fails before the first
   guest batch; native 1/both EOF. No further original is launched.

Both author errors and the failed compressed-stream extraction scan are retained.
No UNKNOWN command is resent or stale endpoint contacted. No WARP starts, so
there is no new END/replay/FULL claim. The installed reduced profile remains
unchanged; all 518 prior media pins match, and the pinned installer matches.
Published `0ed643c1e` reduced-roster S1202–1252 strict FULL V8/SM proof, S1254
normal restore, historical S2495 and all earlier rejected/UNKNOWN scopes remain
untouched. No identity/metadata gates or FULL checks change.

The locked full build passes. Existing DIB translation, DirectDraw clipping,
SYSTEMMEMORY public COM blits and duplicate-surface tests all pass, alongside
the new run-local capacity regression. No maintained code is changed. The new
note is published separately; the append to `little-fighter-2.md` stays in the
shared tree because that file already contains foreign uncommitted additions.
No CPU measurement, workers, remote boxes, Wine or deployment. Box ID/state,
expiry and stop receipt are null. Owned scopes close and slots release before
`result.json` is written last.
