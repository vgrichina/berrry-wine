# Original WinQuake GDI colors, 9200 (2026-12-19)

**UNREADY: colors remain wrong.** Current canonical main reproduces the original
START world, movement, firing (shells **25 → 23**) and normal guest Quit in the
original documented **`-dibonly` GDI mode**. Colored artifacts remain. No runtime
code change is retained, no default-startup repair or performance result is claimed.
The second and final authorized scope ended in a task-local diagnostic error.

Evidence: `scratch/runs/winquake-gdi-colors-9200-20261219/`; `result.json` is written
last. Runtime API, guest pixel and guest input observations serve Windows 98 emulator
compatibility. No restricted executable/companion disassembly, binary patch, Wine
reference, source port, retail content, media download/copy or deployment was used.
Original WQREADME and license restrictions were read and notices preserved. The
[9176 family](quake1-shareware-family-9176-20261219.md) and
[9192 startup](winquake-startup-9192-20261219.md) notes retain package recovery and
the separate unresolved default SciTech initializer READ32 shared-heap failure.
That default failure was not rerun and `-dibonly` does not fix it.

## Source and media identity

Initial strict pull selected canonical main
`54051ac7cd93605787b6fbb5fc2f8e1ee6927e3e`, including incoming UI8bpp fixes.
All **163** compiler input hashes match the root's tested canonical module
`914ddd74137bfd979ad406de214ab170bd9539ecf5be7b4c431bc20a6d52e642`.
`module-proof.json`, `canonical-facts.json` and source-view ledgers bind that closure.
Later documentation-only main advances do not replace the tested identity.
Foreign source, FPU, GDI, source-helper WIP and frozen scopes were excluded, not
adopted. Git remains the source archive; no source-tree archive was made.

`media-verified.json` rechecks the retained original fixture inventory. The common
physical PAK is still `test/binaries/shareware/quake1-original/quake/ID1/PAK0.PAK`,
SHA-256 `35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af`.
The original WinQuake nine-member closure remains as inventoried by 9192. Nothing
in the media tree was edited or duplicated; publisher authentication is not added
by these local hashes.

## What the actual presenting path supplies

API trace and read-only entry/exit observations identify **CreateDIBSection →
SetDIBColorTable → BitBlt**, rather than a guessed StretchDIBits path:

| Field | Observed value |
|---|---|
| Header / format | BITMAPINFOHEADER size40, planes1, BI_RGB, 8bpp |
| Dimensions | width640, height−480: top-down |
| Color use / count | DIB_RGB_COLORS, 256 RGBQUADs |
| Storage | DWORD-aligned stride640, 307200 index bytes |
| Present | SRCCOPY BitBlt, width640, height480 or432 |
| Canonical destination in second scope | indexed 648×488 window, stride648 |

`baseline/pixels.json` retains supplied indices and the full DIB palette.
`candidate/api-observations.json` records logical palettes, returned system
palette bytes, color-table inputs, DC selection and API results. Counts include
one CreateDIBSection, 17 SetDIBColorTable calls and 410 presenting BitBlts.
The first/last ten DIB colors include static Windows colors; that observation
alone does not establish which contract or guest palette decision is wrong.

Two attempted pixel comparisons are **invalid evidence of a decoder failure**.
The first compared a paused DIB with a separately timed derived canvas. The second
read an indexed destination as four-byte truecolor pixels. Neither mismatch count
is an acceptance result. Correct comparison must use the destination's actual
format, its realized palette and its client origin at the same API boundary.

## Independent controls and rejected repair

`colors-control.cjs` authors all indices and RGBQUAD colors independently of game
media. Canonical main passes **4144 literal pixel checks** covering 7/8/13-pixel
widths, DWORD padding, positive/negative heights, every palette index and a reversed
SetDIBColorTable update, using BitBlt into a 32bpp DIB. Source indices and poisoned
padding remain unchanged. This establishes those specific decoder contracts; it
**does not cover an indexed window destination or cross-DC system palette use**.

A separate NUMRESERVED control failed (0 instead of20 on an indexed desktop).
A two-line candidate GetDeviceCaps change passed that control and a fresh locked
Node24 full build. Immutable Git-plus-owned-overlay input hashes and the corrected
bounded-read FD view excluded physical foreign WIP, without weakening render
artifact type, growth or input checks. Candidate module SHA-256:
`5503a04eb3844935ce80d2304bc9aea8e4820d635640c52a929e84316a45aaf1`.

The original trace contains **no GetDeviceCaps index106 query**, and the candidate
attract image still has colored defects. Thus this is not the game's repair.
The hunk and uncommitted tracked test were removed; `numreserved-revert.json`
proves the exact preexisting foreign GDI bytes were restored. The rejected
candidate, RED/GREEN logs and immutable overlay remain only as run evidence.
There is no retained code fix and no final GREEN for the actual color defect.

A full-handler check also rejects the initial stale-table suspicion:
GetSystemPaletteEntries already overrides its fallback with the realized palette
in 8bpp mode. Its historical comment alone is not the implementation.

## Bounded original scopes and cleanup

1. **Canonical baseline:** 08:19:08.985–08:22:01.955 UTC, absolute600s native
   deadline/620s cleanup allowance. Attract3000; menu5100; START12300;
   forward14200; fired16100; quit prompt22400; actual ExitProcess(0) at22409.
   Screenshots `baseline/world.png`, `moved.png`, `fired.png` were reviewed:
   position changes, shells25→23, colors remain visibly incorrect. Numeric
   key down/up pairs are in `baseline/controls.jsonl`. Ordinary control EOF
   follows actual ExitProcess; native exit0, no signal/termination cause/leaks.
2. **Final diagnostic candidate:** 08:29:46.222–08:31:27.917 UTC, fresh600s
   deadline/620s cleanup and endpoint. A corrected synchronous observer first
   passed91 authored pixels (8bpp DIB →32bpp window). At original batch3000,
   `frame-indexed.cjs` incorrectly used `RegionMap.regions` instead of `REGIONS`.
   The control returned an error; the driver sent SIGTERM to its owned group and
   retired the scope. The runner's signal handler exited0, so native receipt
   exit0/signalnull **is not normal guest Quit**; there is no ExitProcess receipt.
   No leak, later endpoint contact, restart or third original scope occurred.

The second scope used the expressly allowed demonstrated observation-harness
correction, not an asserted causal repair. It did not complete movement/firing/
Quit. Both scopes held an emulator slot and used the maintained native supervisor.
Sampled free-disk minima were1513357312 and1517936640 bytes respectively, above
1.5GB; available RAM exceeded2.5GB at admission. Only explicit `-dibonly` changed
registered settings; no quality/audio/clock/config seed or heap-guard suppression.
No Boat box was created: box ID/state/create/delete/expiry/stop receipt are null.

After the documentation publication, a final canonical restoration build hit the
disk guard at **1495482368 bytes**, below the required floor. It terminated with
SIGTERM/no leaks; this final full build is **not PASS**, and was not retried.
Only the reproducible combined-WAT intermediate created by that attempt was
retired under the build lock, with exact SHA/size and Git recovery recipe retained;
free space recovered above1.5GB. Compilation had already produced canonical
module914ddd74… and facts: locked verification proves the module and **entire
facts (including region/function map) byte-equal** the earlier canonical artifacts.
Thus the shared module/map/facts are coherent; the rejected candidate is no longer
the shared module. See `final-build-close.json`, `own-intermediate-retirement.json`
and `canonical-build-restoration.json`. The floor breach remains a resource failure.

## Concrete remaining lead and complete future plan

The new authored `cross-dc-control.cjs` is **RED** on canonical main: two fresh DCs
start `[SYSPAL_STATIC, SYSPAL_STATIC]`; setting SYSPAL_NOSTATIC on the first gives
`[2,1]`, rather than the expected device-wide `[2,2]`. Current handlers store use in
DC metadata, and palette realization reads that DC-local value. The original trace
sets use2 on one DC and later realizes its logical palette through another.
Microsoft describes [SetSystemPaletteUse](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setsystempaletteuse)
as setting static colors in the system palette, and
[GetSystemPaletteUse](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getsystempaletteuse)
as retrieving that physical palette's current state. This is a testable general
contract lead, **not yet proof that it explains WinQuake's image**.

A future separately authorized implementation scope should first extend authored
controls to an indexed window: set usage on DC-A, realize explicit literal colors
on DC-B, read the physical table on DC-C, and compare the DIB, destination indices,
realized colors and renderer pixels synchronously, with correct client offsets.
Cover static/nonstatic reserved slots, return values, invalid handles, multiple
DC lifetimes and restoration to static. Establish literal expected colors and a
baseline RED before editing. Announce only the required clean hunks, preserve
foreign WIP, implement the display-wide contract only if supported, then prove
focused GREEN and a Node24 locked full build. Do not retain an app-specific patch.

Only after that, bind a fresh finite original `-dibonly` route before launch:
3000 attract; Escape down100/up +2000; Enter100/up +2000; Enter100/up +5000;
world capture; Up400/up +1500; Control400/up +1500; Escape, Up, Enter each100/up
+2000; quit prompt then Y down/up and wait for actual ExitProcess, EOF and finite
native/no-leak receipt. Keep default settings and record actual boundaries.
Default SciTech failure remains separate. Correct the read-only region lookup and
prove both indexed and truecolor observers on authored controls before launching.
Retain synchronous source indices/header/palette and destination indices/palette
plus renderer RGB; prove color mapping rather than infer an intended screenshot.

The [new perf preparation](../perf/recipes/winquake_shareware/gdi-colors-9200/README.md)
binds the complete future snapshot/WARP route and storage/equivalence conditions.
Current disk headroom could not admit guaranteed complete512MB memory plus globals,
host state and WARP above the floor; no partial-state capture was substituted.
Snapshot/WARP/equivalence/CPU/FPS are UNREADY. Neither this note nor the retained
commands authorize reopening either closed endpoint.

Closed large evidence uses verified gzip; `closed-storage.json` pins compressed
and full decoded SHA-256/size. `zcat -f` reads either form. To recover a raw-only
consumer input, first admit its complete decoded size above the disk floor, then
restore that one named file and verify its decoded hash against the manifest.
