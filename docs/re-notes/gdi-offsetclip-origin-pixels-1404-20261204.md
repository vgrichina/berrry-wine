# OffsetClipRgn with nonzero MM_TEXT origins (2026-12-04)

No defect reproduced. The released unfinished fixture was adopted byte-for-byte,
including its independent literal oracle, and now passes a fresh locked build
and focused/adjacent validation. Production remained read-only. The bounded regression is
`test/test-gdi-offsetclip-origin-pixels-1404.js`; it uses the ordinary build module,
public GDI32 exports resolved by GetProcAddress, and real guest x86 calls.

## Existing coverage and contract

Inspected the public DC-origin, complex-clip-box, mapped ExcludeClipRect, and
SelectClipPath/save/restore suites, plus `test-wat-gdi-region.js`. The internal
region suite exercises clip offset bands without public OffsetClipRgn, nonzero
origins, or DIB drawing. The public suites exercise other clip mutations or
origins; none supplies this combined OffsetClipRgn witness. The existing
font-indirect save/restore witness likewise does not offset its clip.

[OffsetClipRgn](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-offsetcliprgn)
takes horizontal and vertical logical distances and returns region complexity.
In MM_TEXT a distance is unchanged by translation: the origin cancels when
converting the two ends of the distance.
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
with -1 restores and discards the latest saved state.
These are documented API expectations, not a native Windows reference run.

`handle_OffsetClipRgn` forwards three public arguments to `gdi_dc_clip_offset`
and removes 16 stack bytes including the return address. The latter computes
mapped offset minus mapped zero, so it already cancels the origin. Save/restore
retains the application region by value through the normal DC state machinery.
No production edit or private state assertion is needed.

## One literal drawing route

An 8x7 top-down 32-bpp BI_RGB DIB starts with every DWORD `0x7b395173`.
Window origin (10,20), viewport origin (2,3), and MM_TEXT translate logical
coordinates by (-8,-17). Logical clip (9,19)-(13,22) is device (1,2)-(5,5).
A WHITENESS PatBlt through that clip checks the baseline, then the fixture
resets DIB bytes and saves the DC. OffsetClipRgn(2,-1) must produce device
(3,1)-(7,4), with logical GetClipBox (11,18)-(15,21).

The next WHITENESS draw covers the full surface through the shifted clip.
Both origins then change; RestoreDC(-1) must preserve drawn pixels and restore
the original origins and clip. BLACKNESS draws through that restored clip
without resetting the surface. The final literal rows are:

```text
........
...WWWW.
.BBBBWW.
.BBBBWW.
.BBBB...
........
........
```

W is white RGB, B is black RGB, and every dot retains its entire initial DWORD.
All 56 pixels are checked at each of four checkpoints (224 pixel checks,
three draws), using independent literal rows. Written pixels check all RGB
bits; BI_RGB's unused high byte is unspecified. GdiFlush precedes reads.
The baseline, shifted, unchanged-after-restore, and final pictures distinguish
ignored offsets, origin incorrectly added to a distance, and failed restoration.

Each of the 49 public calls checks argument count, stdcall ESP, EBX/ESI/EDI/EBP,
caller code bytes, argument bytes, full stack guards outside call scratch, and
released guest spans. GetClipBox and origin outputs check their entire 64-byte
allocation, including all unused bytes. CreateDIBSection's ppvBits checks its
entire 68-byte allocation; BITMAPINFO and guards remain byte-identical.
Finally, the original bitmap is reselected, bitmap/DC deleted, GDI32 unloaded,
all 72 tracked guest allocations freed, and span overflow count checked.

## Validation and limitations

Fresh completion evidence:
`scratch/runs/20261204-refill-1730-gdi-offsetclip-origin/`.
The latest board releases and Git path history contained only the original
note-only publication, not an equivalent published successor. The fixture
matches the original evidence's creation patch byte-for-byte; no route, matrix,
or literal image was added or changed.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The focused test passed on both freshly built canonical and compatibility
modules: 49 public calls, three draws, 224 pixel checks, full output/stack/code
guards, ABI and all 72 guest allocations freed on each run. Fresh adjacent
mapped ExcludeClipRect passed 39 calls; DC-origin pixels passed 36 calls.
All five supervised scopes exited zero with `leaked:false`. No emulator lock
was held while waiting for the build. The minimum free-space sample across
those scopes was 6,363,521,024 bytes, above 6,000,000,000; sampled monitoring
does not establish the floor continuously between samples.

Canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
All 152 compiler-input hashes matched the source after the build and remained
unchanged through validation; relevant initial hashes likewise remained stable.
Git identity, compiler facts, relevant foreign binary diffs and owned patches
are retained in evidence. This validates the shared working-tree build,
which contains foreign WIP; it does not assert a clean-HEAD build. No source,
module or media copies were made. No production edit was needed.

### Historical disk-stopped attempt

Earlier evidence: `scratch/runs/20261204-refill-1404-gdi-offsetclip-origin-pixels/`.
Initial focused test: PASS, 49 calls, all literal images/guards/ABI/cleanup.
Adjacent mapped ExcludeClipRect: PASS, 39 calls. Adjacent DC-origin pixel
suite: PASS, 36 calls. Native supervision bounds each run; emulator slots
are held only for execution, never while waiting for the build lock.

The required `flock /tmp/wine-build.lock bash tools/build.sh` attempt was
terminated by the supervisor at 5,990,842,368 available bytes, below the owner's
6,000,000,000-byte floor. Its terminal receipt records SIGTERM and `leaked:false`.
There is no full-build PASS or post-build test claim. No retry or additional
runtime followed this missing prerequisite. The test stayed uncommitted in that
attempt because code commits require a passing locked build. Only the independent
note was published then, in `6f01a9368`. That attempt is not the fresh
completion's build success.

The initial module is identified by its hash in the log; its original build
source provenance is unknown. The stopped build does not establish a fresh
tested module's provenance. Git base, relevant foreign binary diffs, source
hashes and owned patches are
retained without copying modules, source trees, game binaries or media.

Only MM_TEXT, one explicit rectangular clip, and a memory DIB are covered.
No anisotropic scaling, default clip, complex-region offsets, window visibility,
browser composition, game progress, native Windows98 comparison or performance
claim is made. No Wine, worker, emulator box, or public deployment was used.
Boat box ID/state/expiry/create/stop receipt are all null.

One early read-only disk sample was 5,998,133,248 bytes, below the required
6,000,000,000-byte floor during concurrent work. No task files or runtime had
been created then. A fresh sample recovered to 6,155,091,968 before ownership
and edits. The task did not delete foreign files; runtime/build disk monitors
enforce the floor at sampled intervals, not continuously between samples.
