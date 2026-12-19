# WinQuake device-palette repair, 9288 (2026-12-19)

**Device-palette API repair tested and published; exact original-game colors remain UNREADY.**
This completes the implementation left uncommitted by [9232](winquake-device-palette-9232-20261219.md)
and 9280, including the mandatory full build and one affected-original run.
Fresh authored baseline: **1133 checks / 90 failures**; final candidate: **1133 / 0**.
The real locked Node24 full build passes **53/53 gates and the unchanged budget**.
Original WinQuake reaches START, walks, fires (**shells25→23**) and quits normally.
Three synchronous captures retain **2/10/9 source-color approximations**, all index235;
there is no claim of complete color repair or default-startup repair.

Evidence: `scratch/runs/winquake-device-palette-9288-20261219/`, with
`result.json` written last. This is Windows98 GDI compatibility engineering inside
the emulator. Guest API/input/pixel observation does not capture real-user input.
No executable disassembly, game patch, configuration/quality/audio/clock seed,
heap-guard suppression, Wine reference, media copy, source port or deployment.
The separate default SciTech READ32 shared-heap failure remains unresolved.

## Implementation and source identity

[GetSystemPaletteUse](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getsystempaletteuse)
queries the physical device palette; [SetSystemPaletteUse](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setsystempaletteuse)
changes its static-color reservation and returns its previous use.
The implementation stores use in the existing shared GDI_DISPLAY_STATE +8 word,
with zero meaning initial STATIC. Valid indexed-display DCs share the same state;
SaveDC/RestoreDC and DC replacement cannot restore a private device-palette mode.
Invalid DCs, invalid uses and truecolor usage calls fail without changing it.
RealizePalette reads this device state and rejects an invalid DC first.
STATIC reserves20 colors, NOSTATIC black/white, NOSTATIC256 no entries.
Re-reserving slots restores their system RGB and revokes old logical ownership,
including AnimatePalette ownership. Existing per-DC metadata layout stays intact.

Only five source/test paths are included: palette handlers in09a3/09a4, palette
helpers/realization in10e, new discoverable `test-gdi-device-palette-use.js`, and
only the first palette case in `test-wat-gdi-public-state-format.js`.
Foreign ExtTextOut and all other WIP are preserved and excluded from compilation.
No NUMRESERVED change is included.

Tested source: Git **5fa2df94560d297fe68c9c9659433ac76eb0d7d6** plus the exact immutable owned overlay.
Main advanced to8bfa3a743 with documentation only before the build; the complete
src/lib/tools/test/host.js Git diff between these bases is empty.
All **163 compiler input hashes** match Git plus that overlay.
Original-run module: **d7d3461da283b0218c84b88cf8e2e1e5f99a00580c3a737a1f5cd0c1a67f6392** (2917221 bytes).
Facts SHA256: **d013d2bb2768ca9083f1522a04854c7188f67a91fb0c42f0b87d7f5906ef71a4**.
`candidate-proof.json`, `owned.patch`, `owned-files.json` and the read ledgers
bind the full closure. Git is the source archive; no source-tree snapshot or extra
module/facts output copy is retained. Recover by applying the owned patch to its
base and using the normal locked build; future builds must use published main.

## Causal tests and full build

The authored test uses three real DC lifetimes, a synthetic PE/public thunk for
GetSystemPaletteEntries, SaveDC independence, invalid handles/values, both static
reservation modes, all256 unrestricted colors, and animated-owner revocation.
It checks literal source/physical/renderer colors synchronously on an indexed
window with nonzero client origin, positive/negative DIB height and poisoned padding.
Final candidate **1133/1133**; adjacent public-state **6/6**, palette **11/11**,
indexed-desktop **PASS**. The final observer control checks **544 literal pixels**
across8bpp/32bpp destinations, actual stride40/160, source stride20 and origin(5,8).
The new .js regression is discovered in the unit tier; both edited tests pass syntax.

Two real full builds exposed inherited integration problems, retained as failures:
(1) the new page-watch address used unchecked region-base addition; changed to
`region.addr`. (2) top-of-file helper insertion shifted eleven line-bound union
reviews of unchanged code. New helpers now follow those reviewed sites; four added
validation/bounds lines use existing blank separators in the palette block.
All eleven original reviewed lines remain byte-equal at their original locations.
No gate, review table, ratchet or budget was changed.

Final command runs under the build lock with Node24.18.1 and
`WINE_SKIP_COMBINED_WAT=1`; only optional debug text is omitted. Every real gate
passes. The locked preflight accounts conservatively for module, compatibility
module, atomic facts and reports. Native receipt: exit0, no signal/cause/leaks;
sampled disk minimum **1524449280 bytes**, above the1.5GB floor.
Earlier wrong adjacent filename and a task-local multi-hunk overlay prefix error
both failed before a test/compile; corrected scopes pass and negatives are retained.
All other successful controls have finite120s supervisors and weighted emulator locks.

## One fresh original and the remaining color limitation

Reverified the retained original archive, all nine WinQuake members, all29 fixture
hashes and the unchanged shared PAK:
`35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af`.
Recovery/licenses remain in the [9176 family note](quake1-shareware-family-9176-20261219.md).
Registered defaults plus documented `-dibonly` only; no default SciTech retry.
The one fresh scope ran **10:11:08–10:13:45 UTC**, absolute600s/620s cleanup,
all three emulator locks plus the build lock. Normal ExitProcess(0) at batch22707
is followed by expected control EOF, native exit0, no signal/cause/leaks, retired
port19288 and sampled free-disk minimum **1521815552 bytes**. No second original.

Ordinary route: attract3000; Escape→menu5100; Enter→single-player7200;
Enter→START12300; capture; Up400/release/settle1500; capture; Control400/release/
settle1500; capture; Escape/Up/Enter to Quit; queue balanced Y down/up; normal exit.
Actual commands/batches are retained in `original/controls.jsonl`.
Reviewed named world/moved/fired screenshots establish the changed position and
shells25→23; Quit-prompt screenshot and guest/native logs establish orderly closure.

Each next presenting BitBlt captures **276480 pixels** at one synchronous boundary:
source8bpp top-down640×480/stride640, actual destination8bpp648×488/stride648,
actual client origin, full source/physical palettes, source/destination hashes,
and joint source-index/destination-index/expected/physical/renderer-color counts.
Renderer RGB and alpha255 agree with actual indexed backing for **all829440 pixels**.
The physical palette lacks source235 RGB(219,127,59); its2/10/9 occurrences use
RGB(207,143,43), independently verified as a nearest available palette color.
Why that source color is absent is **unresolved**, not silently accepted as a
complete WinQuake color fix. `original/color-proof.json` separates actual display
agreement from source-palette exactness. No additional original or photo success
claim is justified by this residual.

## Incoming main and final publication checks

The publication pull fetched **526404ca356039de704c37549d9bc227a5ecfc37**: unrelated D3D8/D3D9
adapter-monitor handlers, their test and corresponding silent-stub ratchet.
A strict source-delta assertion stopped publication before staging or a source swap.
A new immutable current overlay rebases only the same five owned blobs, all
byte-identical to those used by the completed original run. Fresh current-Git
baseline1133/90 and candidate1133/0; public6/6, palette11/11, indexedPASS and
544-pixel observerPASS. The fourth full build passes53/53 plus the unchanged
budget, native exit0/no signal/cause/leaks, sampled disk minimum1513943040 bytes.

Final publication module: **d03daa3de54a27fd06faaf67ee8773b16ed41adba81c43d7db95a7d39c61f9f6** (2917240 bytes).
Final facts SHA256: **ad7081a7e2caadf43d1b94938d180f8806ed9f93a7d59cee2b7d131909bf329b**.
All163 inputs match current Git plus current-overlay.json; current-owned.patch,
current-owned-files.json, current-candidate-proof.json and build-proof-current.json
bind it. The original ran moduled7d3461da283b0218c84b88cf8e2e1e5f99a00580c3a737a1f5cd0c1a67f6392; it was **not rerun** for this
unrelated incoming change. No whole-module original validation is claimed for the
new D3D-containing module. No third-party source hunk was added to this commit.

A second publication pull fetched owner commit **9484ee74a481f697e5fc96bf9ffc1bc225ffff16**, adding
opt-in null-GPU benchmarking and host command-hash reporting. No WAT/compiler or
GDI host path changed; --null-gpu was never enabled here. The strict assertion
again stopped before any staging/commit. Fresh latest-host palette1133/0 and
544-pixel observerPASS precede a **fifth real full build:53/53 plus unchanged
budgetPASS**, exit0/no signal/cause/leaks, sampled disk minimum1507663872 bytes.
Both modules and the **entire facts file** are byte-identical to the fourth build.
Publication-overlay.json/publication-owned.patch/publication-owned-files.json and
publication-module-proof.json bind latest Git to those artifacts. The original
was not repeated; its old exact identity and residual colors remain explicit.

## Performance and closure

The [perf-suite preparation](../perf/recipes/winquake_shareware/device-palette-9288/README.md)
is **UNREADY**, with zero runnable measurements: no exact full-state snapshot,
WARP, replay equivalence, CPU or FPS result. Remaining disk headroom cannot admit
complete512MiB state plus globals/host parts/WARP; no partial-state substitute.
All heavy work is closed and9296 was notified. No Boat box was created: box ID,
state, creation/deletion/expiry and stop receipt are all null. Telegram reports
concrete results only; no photos are sent. Ownership is released after publication.
