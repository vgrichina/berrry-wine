# WinQuake device-wide palette use, worker9232 (2026-12-19)

**Authored contract repair GREEN; full build and original-game validation NOT RUN.**
The candidate fixes device-wide palette use and passes 1,127 authored checks,
versus 86 failures on the retained canonical baseline. Insufficient disk prevents
the mandatory full build, so the three runtime hunks and two tests remain
**uncommitted WIP**, not published implementation. Only this note and the
[UNREADY performance preparation](../perf/recipes/winquake_shareware/device-palette-9232/README.md)
are published. Whether the repair fixes original WinQuake's documented `-dibonly`
colors remains **unproved**. No new original process was launched.

Evidence is `scratch/runs/winquake-device-palette-9232-20261219/`, with `result.json`
written last. Guest bitmap/API observations implement Windows 98 emulator
compatibility, never real-user capture or security work. No game disassembly,
patch, source port, success stub, settings/clock/audio/quality seed, download,
media copy, Wine reference or deployment was used. The existing original WinQuake
closure and shared PAK were not modified. No license exception is inferred.

## Public contract and candidate

Microsoft describes [SetSystemPaletteUse](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setsystempaletteuse)
as setting the system palette's static colors, returning its previous use or zero
on failure; the device must support palettes. STATIC reserves twenty entries,
NOSTATIC only black and white, and NOSTATIC256 none.
[GetSystemPaletteUse](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getsystempaletteuse)
queries the physical palette's current use, with zero for an invalid DC or a
device without palette support.
[RealizePalette](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-realizepalette)
maps a selected logical palette into the device's physical palette; an invalid DC
returns GDI_ERROR. Microsoft also documents
[restoring static colors](https://learn.microsoft.com/en-us/windows/win32/gdi/system-palette-and-static-colors)
when returning to STATIC. A memory DC's color-table behavior is a separate caveat;
this repair's independent renderer control uses an actual window DC.

The inference tested here is that changing or restoring a DC cannot independently
change the display's physical palette use. Existing code stores use in DC metadata
and RealizePalette reads that local value. The candidate instead stores it in the
unused +8 word of the existing 16-byte process-shared GDI_DISPLAY_STATE region.
Zero means initial STATIC. Get/Set validate the DC and indexed display; the setter
returns the device's previous use. All display DCs realize using that shared use.
Re-entering STATIC or NOSTATIC restores reserved system colors and clears their
old logical owners. NOSTATIC256 permits all 256 slots. Invalid realization rejects
the DC before looking up its selected palette. SaveDC metadata no longer controls
physical palette use; its former word remains inert to avoid changing record layout.

Owned runtime scope is only handle_SetSystemPaletteUse in
`src/09a3-handlers-audio.wat`, handle_GetSystemPaletteUse in
`src/09a4-handlers-gdi.wat`, and the helpers/realization bounds/comment in
`src/10e-gdi-metafile.wat`. Foreign ExtTextOut, FPU and all other WIP remain
untouched. No NUMRESERVED change was revived: the original never queried index106.
Default SciTech shared-heap READ32 remains separate; no guard was relaxed.

## Independent RED and GREEN

The new discoverable unit test `test/test-gdi-device-palette-use.js` authors every
color and index without game assets. A synthetic PE exercises the real public
GetSystemPaletteEntries thunk with bounded synchronous x86 calls and stdcall
cleanup; other calls use existing generated test adapters. It creates three
distinct DCs, including an actual 40x32 indexed window, and checks:

- Device-wide previous/current use, SaveDC independence, invalid values/handles,
  released/new DC lifetimes, and STATIC/NOSTATIC/NOSTATIC256 transitions.
- Realization on B after setting on A, physical table reads through C, all 254
  nonstatic colors or all 256 unrestricted colors, and literal reserved colors.
- Positive/negative-height 17x16 8-bpp DIBs with DWORD stride20 and poisoned padding.
  The actual destination is 8-bpp, stride40; it is never read as 32-bpp storage.
- Source bytes, destination indices, physical palette and renderer RGBA at the
  same synchronous boundary. Client origin (4,6) plus BitBlt destination (1,2)
  correctly selects window backing position (5,8). No asynchronous frame comparison.

Before the production edit, canonical module
`914ddd74137bfd979ad406de214ab170bd9539ecf5be7b4c431bc20a6d52e642`
produces 86 failures among 1,127 checks. The cross-DC result is [2,1,1] rather than
[2,2,2]; realization changes 236 entries rather than254, and literal physical and
renderer RGB fail. Client-offset and padding controls pass. An earlier control
attempt stopped because a generated GetSystemPaletteEntries export did not exist;
that harness error is retained separately, and the public-thunk correction
precedes the actual baseline RED. Neither control scope is an original-game trial.

After the owned edit, the same authored test passes **1127/1127**. Adjacent tests
pass: public-state-format **6/6**, indexed-desktop including retained-pixel palette
animation **PASS**, palette **11/11**. The first public-state-format case was
corrected to distinguish saved per-DC graphics mode from device-wide palette use
and to reject truecolor usage calls. Both edited test scripts pass Node24 syntax
checks and the new `.js` test is discovered in the unit tier.

All controls ran under Node24.18.1, the native supervisor, a finite120s deadline
and two weighted emulator locks. The real baseline returns expected exit1;
candidate and three adjacent controls return exit0, no signal/termination cause
or leaks. Sampled disk minima remain above1.5GB. See each arm's control.log,
close.json and native receipt. Available RAM exceeded2.5GB at admission.

## Source isolation and resource stop

Initial strict pull selected main; tested candidate base is
`875867438d5ad0413be0be6ac9359afb618b467a`. All 163 baseline compiler input hashes
match the retained canonical facts. `owned-overlay.json` seals only the owned
runtime replacements and new authored test; `focused-overlay.json` additionally
seals the corrected existing test. Source-view and direct-FD adapters preserve
all bounded-read/type/fstat-stability/input-hash assertions and compare every
render-artifact receipt input against Git plus that immutable overlay. The old
readFile-only preload is not relied on for direct-FD reads. The foreign GDI
pre-edit/restored SHA agrees exactly (`foreign-gdi-preservation.json`). Git is
the source archive; only owned patches are retained, with no source-tree copy.

Candidate compilation occurs in process memory, without /dev/shm, a combined-WAT
file, or a new on-disk module. The indexed test's additional probe exports give it
a different harness module identity; neither harness is claimed as a full build.
`owned.patch` applies against the pinned index and retains all five owned paths.
`closure-proof.json` binds hashes, control receipts and the build preflight.

At preflight, actual free disk is **1,501,523,968 bytes**, leaving1,523,968 above
the required floor. The unchanged facts publisher alone requires a **3,721,801-byte**
atomic temporary, before module/compat/report writes. The independent9256 optional
combined-output task also stopped uncommitted without a full-build PASS; its WIP
is not adopted. Thus `flock /tmp/wine-build.lock bash tools/build.sh` is **NOT RUN**
for9232, rather than a claimed PASS or a deliberately failing guard run.
No code/test commit is allowed. Existing shared canonical module/map/facts were
not overwritten. No build overlapped a game, no disk floor was waived, and no
protected Resource5216/Rainbow8088/Moto8552/open-tier8840 recovery map or RAW donor
was touched. Headroom worker9240 finished with its target unmet.

No new original process, endpoint, snapshot, WARP, full equivalence or CPU/FPS
measurement exists for this task. Closed19200/19201 remain closed. No screenshot
or Telegram/photo rendering claim was sent. No Boat box was created: box ID,
state, creation/deletion/expiry and stop receipt are null. Owned processes are
closed, file ownership released, and the single worker stops with source WIP
preserved. Runtime publication and original color causality are unfinished work,
not an acceptance result.
