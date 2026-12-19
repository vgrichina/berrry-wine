# SimCity 2000 Win95 Demo (`simdemo.exe`)

Current browser first road: [2026-12-12 verification](simcity2000-browser-first-road-placement-20261212.md).

Fresh browser residential check: [5404 closed Read Me through its visible Close button, launched once and placed one Dense Residential tile for $10](simcity2000-browser-first-residential-zone-20261213.md#fresh-read-me-close-scope-5404-one-residential-tile). The released green tile remains after pointer withdrawal; funds $967,006 → $966,996. Host Stop released memory; browser/native/outer/lock waits returned 0. No growth, services or save persistence claim. Earlier prelaunch failures 5384/5392 remain separately recorded.

Registry id `simcity2000_demo`, local-only (`test/binaries/candidates/simcity-2000-demo/installed/`).
Maxis/MFC, MDI frame + one MDI child. Loads at the usual `0x400000`, so a
runtime EIP is the original VA unchanged.

Reaching the city headlessly (updated 2026-10-10; `test/test-simcity2000-gameplay.js`):

```
node test/run.js --no-build --app=simcity2000_demo --batch-size=20000 \
  --tick-ms-per-batch=16 --max-batches=3200 --max-seconds=240 --stuck-after=0 \
  --no-close --quiet-api \
  --input=25:dlg-cmd:1,700:mousedown:315:148,720:mouseup:315:148 --png=/tmp/sc2k.png
```

`25:dlg-cmd:1` answers the startup "Video Warning" box; "Load Demo City" is
now at (315,148) on the launcher (the old (215,93) misses since the 8-bit
desktop change). Use these batch settings: at run.js's default 200 ms per
batch the game is starved (about 0.1 palette ticks per guest-second) and the
demo notices ("I will now demonstrate some of the Disasters", then "still only
a demo ... return to the main menu") arrive before anything can be done. At
20000-block / 16 ms batches the map is live from ~batch 1500, the date runs
May 1982 -> Aug at batch 3000, and the January 1983 Budget window (pauses the
sim) is up by batch 5000.

The map animates by palette cycling, so an RGB screenshot diff cannot tell input
from animation: 16.8% of the map region (180,70 440x360) changes colour in 3
batches with no input, while two captures 90 batches apart can be identical
(the same phase of the cycle -- an earlier version of the test took that as a
0% null band). The main window's surface is 8-bit and 23% of its pixels
(71,458) use the animated indices 0xab..0xdb, so the animation is on screen.
Read the indices instead: `test_gdi_window_surface_record(hwnd)` gives bits
(+16), stride (+20), bpp (+24) in WASM memory.

Control response: the floating toolbar's rotate-left button (110,262) turns the
whole view -- 37.4% of the map region's palette indices change, against 0%
between two animation frames (whose colours differ by 16.8%).

Animation counter: SC2K has no frame loop and redraws the full map
(`BitBlt` 612x390 from its offscreen DC, return `0x466d83`) only ~4 times in 16
guest-seconds. Its animation clock is palette cycling: `AnimatePalette` on
palette `0x410014` from one site (return `0x4489ac`), entries 0xab+49 every tick
and 0xe0+16 on a slower cadence; the PALETTEENTRY array at `0x4b17d8` rotates
(`PC_RESERVED` grey/dark-blue/black). The test reads a `--count=0x4489ac` hit
counter through `exports.get_count(0)` at both ends of batches 2100-3100: 90
calls = 5.63 per guest-second (81 of them the 0xab range), identical across
runs. Do not count it with `--trace-api`: that re-enables the per-call API log
and writes ~130 MB per run.

Test-harness trap found here: piping run.js stdout (`execFileSync`) loses the
tail of the log, because run.js ends with `process.exit` while pipe writes are
still queued -- it looked like a nondeterministic route. Give run.js a file
descriptor (`stdio: ['ignore', fd, fd]`) instead.

## Functions identified

| VA | What it is |
|---|---|
| `0x00478c77` | startup display check — `GetDeviceCaps` RASTERCAPS/BITSPIXEL/PLANES, then the Video Warning |
| `0x004a87af` | registry-backed settings read (`RegQueryValueEx` through `[0x4d7760]`) |
| `0x0049b7ab` | matching settings write |
| `0x004a4977` | MFC MRU scan: walk an HMENU for a command id in `0xE130..0xE13F` |

## 256-color warning: original cause and indexed-desktop fix (2026-10-09)

`0x00478c77` reads `GetDeviceCaps(hdc, 12)` BITSPIXEL into EDI, `(hdc, 14)`
PLANES into EBX and `(hdc, 38)` RASTERCAPS masked with `RC_PALETTE` (0x100).
The original desktop reported 32 / 1 / 15033, matching its true-color backing,
so the `cmp edi, 8` at `0x478cde` failed and the warning
path runs. It is not a failure path: the code at `0x478cff` reads
`HKCU\Software\Maxis\SimCity 2000 Win95 Demo\Windows\Last Color Depth`, warns
only when the stored depth differs from the current one, and writes the
current depth back. So the box appears once per fresh registry and never
again, exactly as it would on real hardware after a resolution change.
The warning describes a real limitation: palette animation cannot recolor
already-converted 32-bit pixels.

The app registry now requests `desktopColorDepth: 8`. Both browser and CLI
configure process-shared display state before guest execution. Window surfaces
and compatible bitmaps retain 8-bit pixels, while the host converts through a
stable RGBQUAD system palette for presentation. `GetDeviceCaps`, current-mode
enumeration A/W and `GetSystemPaletteEntries` expose that same state.
`RealizePalette` assigns physical slots; `AnimatePalette` changes only the
requested reserved entries and uploads existing window pixels without rewriting
them. Deleting a logical palette releases its physical-slot ownership.

Two additional rendering gaps mattered: native shape drawing previously rejected
8-bit surfaces (black/missing controls), and ordinary `BitBlt` converted indexed
pixels through RGB even when the palettes matched. That collapses separately
animated entries of the same initial color. Matching indexed copies now retain
indices; transient `DIB_PAL_COLORS` transfers carry their logical-to-physical
mapping instead of quantizing those colors again.

`test/test-wat-gdi-indexed-desktop.js` checks real backing depth/stride, A/W mode
queries, retained-pixel animation, offscreen bitmap copies, independently animated
duplicate colors, animation-range isolation, nearest unrealized colors,
`PC_EXPLICIT`, control backgrounds, and restoration to truecolor. Existing palette
and window-surface tests cover the default mode as well.

This adds an initial indexed desktop; it is not a complete implementation of
foreground/background palette arbitration or depth-only `ChangeDisplaySettings`.
DirectDraw exclusive overlays retain their existing truecolor composition.

## "Load Demo City" used to hang: detached HMENU (fixed)

`0x004a4977` is MFC's scan for the MRU id block:

```
esi = GetMenuItemCount(hMenu) - 1
if (!count) return
loop: edi = GetSubMenu(hMenu, esi)
      if (edi) for (ebp = 0; ebp < GetMenuItemCount(edi); ebp++)
                   if (0xE130 <= GetMenuItemID(edi, ebp) <= 0xE13F) return found
      eax = esi; esi--; if (eax) goto loop
```

`hMenu` is `0x00BE0003` — MFC's `CMultiDocTemplate::m_hMenuShared`, loaded by
`LoadMenuA(0x400000, 3)` and *never attached to a window*. Our menu model kept
every blob in `MENU_DATA_TABLE[slot]` and resolved a handle by finding the
window that owns it, so `GetMenuItemCount` answered -1 for this one. `-1 - 1`
is -2, `test eax, eax` is nonzero, and the loop counts down through four
billion iterations.

Measured before the fix (`--handler-hist --handler-hist-thread=0 --handler-hist-start=2060`):
the three blocks `0x004a4993` / `0x004a499e` / `0x004a49ce` take **21,333,15x
entries each, 31.17% apiece — 93% of all work in the run**, with 23M Win32
calls against ~5 per batch before the click. `[sync] ABANDONED wndproc
hwnd=0x1003c msg=0x222 ... after 64 rounds` in the same log is the same event
seen from the other side: `$wnd_send_message` gave the MDI child's
WM_MDIACTIVATE 64 × 1,000,000 steps and gave up.

Fixed in `src/09c5-menu.wat` by materializing an unattached `LoadMenu` handle
as an ordinary dynamic (MNUD) menu built from its RT_MENU template, cached by
resource id (`$menu_detached_handle`). Afterwards: 711k API calls and 60,000
batches in 14.8s where the same route was 23M calls and 134k batches in 71s,
and the map draws. Covered by `test/test-detached-menu-handle.js`.

## City simulation: where the CPU goes (measured 2026-09-21)

Window: batches 8000-20000 of the recipe above (game date Mar -> Jul 1982),
`--handler-hist --handler-hist-thread=0 --handler-hist-start=8000
--hot-block-dump=` plus `--quiet-blocks` (without it the per-batch register
line is 45% of the process). Counts, not timings:

* 47.2M ops, 12.09M block entries: **3.9 ops per block**, ~11-12M ops per
  game month. Terminators: Jcc 75%, fall 7.2%, jmp 7.1%, ret 4.4%, call 4.1%.
* The simulation is 128x128 tile passes written with 16-bit frame locals and
  the same `0 <= x,y < 128` test repeated 2-3 times per tile, each compare its
  own two-instruction block (`cmp word [ebp-x],imm / jl`). No loop matcher
  sees any of it: loop-class-share says `none` 60%, `declined:call` 14%,
  DIAMOND ~16%, SELF 0.4%.

| region (share of block entries) | what it is |
|---|---|
| `0x45ad35` fn, loop `0x45b021` (18.2%) | per-tile score: two 4-compare bounds ladders, tile-bit tests via row tables `0x4b50f0`/`0x4b3710`, one if/else join `jmp` |
| `0x448e20` (12.6%) | neighbour walk: `call 0x40171c` per neighbour, then a tile-type range ladder (`cmp ax,lo / jb / cmp ax,hi / jb`) |
| `0x454f3e` (10.8%) | 128x128 pass clearing flag bits 0x10/0x08, four bounds checks per tile per bit |
| `0x458117` (8.3%) | 128x128 bit-mask pass then tile-type tests |

`0x40171c` is `jmp 0x423a11`: the exe is incrementally linked, 1624 `e9`
thunks at `0x401000..0x402fb8`, and thunk blocks are 1.95% of all block
entries in the window.

Two decoder costs this code shape exposes (counts from the same window):

* `$th_compute_ea_sib` (H149) is 2.76M ops, **5.8% of all ops** — a separate
  dispatch computing an address because the 16/8-bit memory handlers
  (`inc/dec word [ebp-x]`, movzx byte, `mov m16`) have no fused base+disp form.
* The fused `test r,r + Jcc` (H404, 844k) always leaves through
  `$branch_end`, so its not-taken edge never gets the free adjacent
  fall-through a plain Jcc gets.

Wasm self-time split (30000-batch run, `tools/dispatch-attribution.js`):
`$branch_end_at` 9.4% (the desk, including its successor dispatch), the
specialised Jcc handlers 10.9%, `$get_of` 2.1%, GDI/controls ~17% (font face
string compares on every text out, `$gdi_bitmap_font_face_equal` 2.0%, and
`$ctrl_get_wh_packed` 1.8%).

### What those three leads are worth (judged 2026-09-21)

App win = per-event saving × the event's share. Worked out for each lead before
spending the quiet box on it:

* **ILT thunk elision: built, correct, parked.** A direct `call`/`jmp` whose
  target is an `E9` thunk in the code section gets emitted at the thunk's
  destination. New handlers 470/471 bill the skipped block, so a batch still
  buys the same guest work. The result was pixel- and API-count-identical to
  baseline on SimCity, Caesar III, Marbles, Diablo and Heroes II, and it has a
  unit test with a negative control on the write guard. `bench-loops` `ilt_call`
  measured it at ~19ns saved per thunk (+18%). But thunks are 1.95% of block
  entries here and 1.01% on Caesar III, which comes to ~0.1-0.2% of app CPU,
  well inside the 1-3% null band. Not committed. Two traps if it is ever picked
  up again:
  1. **Follow one hop only.** This exe chains thunk to thunk (`0x401ae6` →
     `0x40d94a` → `0x490f93`), and the handler bills exactly one skipped block.
     Billing two as one shifted batch boundaries: +4% API calls, and a
     different PNG.
  2. **Land on the thunk when the transfer into it would have stopped**
     (budget ≤ 0, yield, `$dbg_chain_guard`, a bp on the thunk). Billing it
     anyway moves a batch boundary by one block, and PeekMessage then sees
     input one call early (first divergence at batch 106).

  Because `$dbg_chain_guard` includes the handler histogram, `--handler-hist`
  never shows an elided thunk. Use the plain-run PNG/API oracle and
  `bench-loops` instead.
* **H149 SIB fusion: not built.** Its consumers are spread over 7+ handlers
  (`test_m8_i8`, `movzx8`, `unary_m16`, `alu_m8_i8`, `movzx_r16_m8`, `mov_m16_r16`,
  `mov_r16_m16`, 184k-520k each). Broad fused SIB handlers were already
  measured as a loss in `docs/aoe-performance-optimization.md`. Upper bound
  ~0.5-0.9%.
* **H404 free fall-through: not built.** It is 1.8% of ops and saves at most
  one transfer on an adjacent not-taken edge, so ≤0.3%.

What is left is the 16-bit ALU / compare-ladder code itself: `alu_r16_i16` →
Jcc is the top pair at 3.7% of ops. A fold for that shape is the only lead here
that could clear the null band.

## "Zones never develop" was the city, not the emulator (2026-09-21)

A hand-built test city sat for a year of game time with every zone empty.
Hit counters on the monthly zone pass (the function holding call site
`0x42a465`) showed why, and each rejection was the game's own rule:

* `0x42a423 call 0x402450` → `0x448d3d`: is any road tile (XBLD `0x1d..0x2b`,
  plus a few crossing ids) within the 24 offsets at `0x4b1ec0` (a runtime-filled
  BSS table: the four axes out to 3 tiles, plus the ring at distance 2). 41 of 42
  zone tiles failed it.
* `0x42a465 call 0x401af5` → `0x42b083`: does the tile, or any of its
  neighbours, have XBIT (`0x4b3710`) bit `0x40` (powered)? Empty zone tiles
  never get `0x80`/`0x40` themselves. Only lines, plants and *developed*
  buildings carry power, so an empty block develops only from the edge that
  touches a powered tile, then spreads as buildings appear.

A second city laid out to those rules (zones ≤3 tiles from a road, a power
line touching every block) developed within four sim months and kept
growing. The budget, too, behaves: taxes accrue and are paid in January, so
funds are flat for eleven months of the year. Useful layers besides XBIT:
XBLD `0x4b50f0` (building id; `0x1d..0x2b` roads, `0x0e..0x1c` lines, `0xcf`
coal plant), XZON `0x4b2df0` (low nibble zone type, `0x10..0x80` building
corner bits), XTER `0x4b2b58` (low nibble slope; 0 = flat). All are 128-entry
row-pointer tables indexed `[table + y*4] + x`.

Driving it headlessly, three traps:

* **The demo's 30-minute limit is guest time.** The title-bar countdown
  runs on the headless clock, 200 ms per batch by default, and at zero the
  demo plays a disaster reel (Fire Storm, Volcano) over the city. "No
  Disasters" (WM_COMMAND 32782 to the frame) does not stop it. Pass
  `--tick-ms-per-batch=10`: the sim itself is interpreter-bound (one month is
  ~4000 batches either way), so this buys ~20x the game time.
* **Invisible modals eat input.** "Select Bridge", "connect to your
  neighbor for $1000?" and the January newspaper all block every later click
  without a word. Check a PNG after each batch of actions.
* **Placement is silent.** A building overlapping a road or water is simply
  not placed. A 3x3 building anchors at the clicked tile's top corner, and a
  4x4 one at clicked tile −1.

### Third city (2050 start, 2026-09-21): more UI gaps and workarounds

* **The map view had no scrollbars. Fixed.** The view (class
  `AfxFrameOrView`, WS_BORDER|WS_EX_CLIENTEDGE) creates two `SCROLLBAR`
  children and a `STATIC` size box. Two gaps broke them:
  1. HCBT_CREATEWND fired only for toolbar/combobox/edit native controls, so
     MFC never attached the CScrollBar wrappers. `m_hWnd` (`[obj+0x1c]`)
     stayed 0, and `MoveWindow(0, …)` at `0x40ca01`/`0x40cb59`/`0x40cc24`
     went nowhere.
  2. AdjustWindowRectEx gave the view a 4px border where nccalcsize gives it
     1px, so MFC placed it at (-4,-4) instead of (-1,-1). Its children then
     painted into the MDI child's frame.
  Test: `test/test-child-cbt-native-scrollbar.js`. The brown area after
  maximize is off-map background, not a missing redraw. The view keeps its
  top-left origin, and the map edge (the grey earth wall) is already on
  screen before the maximize.
* **Budget spinners are dead.** The Budget window's up/down arrows are
  ScrollBar controls (WAT control class 7). They are not drawn and ignore
  clicks, and typing into the percent fields does nothing. Posting the
  scroll message works:
  `exports.post_message_q(0x10088, 0x115 /*WM_VSCROLL*/, SB, hwndScroll)`.
  `SB_LINEDOWN` (1) lowers a service by 3% or the tax by 1, `SB_LINEUP` (0)
  raises it, and `SB_PAGEDOWN` does nothing. The post queue drops messages
  sent back to back, so step 30–40 batches between posts. Hwnds are per
  dialog instance: read them from the `[CreateDialog] ctrl` lines.
* **Select Power Plant sets up for ~1,900 batches.** Its WM_INITDIALOG
  moves the box to (0,0), builds eight plant pictures (7 CreateDIBSection)
  and only then centres it at (358,169): guest CPU (88% of batches spend the
  whole budget), not a paint bug. It looked like "a blank grey box whose
  buttons draw only when clicked" because DialogBoxParamA used to show the
  dialog *before* WM_INITDIALOG; since that was fixed it stays hidden until
  init returns and first appears complete and centred. Its buttons are 97x128
  cells in a 3x3 grid (coal, hydro, oil / gas, nuclear, wind / solar,
  microwave, fusion), with the client origin at (3,22). One click on a cell
  picks that plant and closes the picker. `dlg-cmd:<id>` does not.
* **Picker captions (Fixed 2026-09-22).** Each cell's "200 Mw $4,000 /
  Coal Power" is drawn with `CreateFontA(8, ..., "MS Sans Serif")`,
  `SetTextAlign(TA_UPDATECP)` and `MoveToEx` positions computed from
  `GetTextExtentPointA`. A positive 8 is an 8px *cell*. MS Sans Serif's
  smallest strike is 13px, and a raster strike cannot shrink, so Win98 returns
  the 13px cell. `$gdi_bitmap_font_height` used to squeeze the strike to 8px,
  which made the captions unreadable 5px smudges. "Mw" and the price now
  nearly touch on the long rows; that is the game's own x positions.
* **Coal picture (Fixed 2026-09-22).** All eight pictures come from one
  builder (CreateDIBSection returns to `0x4656a0`). It writes a 1064-byte
  BITMAPINFO into a fresh heap block and leaves biXPels/biYPelsPerMeter
  uninitialized (stale title text is seen there). The block for coal, the
  first item, landed at `0x7ee3aff8`, so biHeight was the first dword of the
  next sparse page. That page's backing was not adjacent in WASM memory, and
  CreateDIBSection read the whole struct through one `g2w` pointer. The call
  returned NULL, the cell stayed empty, and the blit helper `0x466cae` bailed
  on the null handle. With a different trace-flag mix the block shifted to
  `0x7ee3af80`, where only the color table crossed, and the coal plant drew
  pink. `$gdi_bitmap_info_wa` now gathers a BITMAPINFO that is not affine
  into a scratch copy. The constructor `0x464ee8` defaults the orientation
  field `+0x18` to -1 (top-down), which is what coal uses.
* **Palette fly-outs never opened (Fixed 2026-09-22).** A press on a group
  button (Recreation, Power, ...) calls MFC's CMenu::TrackPopupMenu
  (`0x48ca94`, called back to `0x48cae4`) with `TPM_RETURNCMD` (0x100),
  owner = the palette `0x10008`, anchored at the press point. The game
  arms whatever id comes back, or re-arms the group's last subtool on 0.
  We returned 0 at once for `TPM_RETURNCMD` and drew nothing. That looked
  like "the button remembers its subtool and overrides a posted
  WM_COMMAND". The call now parks on its thunk (yield 8) while the popup is
  open and returns the picked id (0 when dismissed), without posting it.
  The fly-out opens on the *press*. Click an item to pick it. After a pick
  the game redraws the whole map, ~1,000-3,000 batches of CPU at the
  default budget, and does not read input until it finishes; a press in
  that window is queued, not lost. Power > "Power Plant..." opens the
  Select Power Plant picker `0x10054` the same as posting 32839.
* **The underground (pipes) view leaves the map blank.** After a Pipes or
  Pump action the map, and for a while the status bar, stay grey. The next
  tool change then shows the underground view one tool late. A few thousand
  batches of sim restore it.
  Re-measured 2026-09-22 on a maximized 2050 city: the underground view
  renders correctly. The switch takes ~1,000 batches because every batch
  spends its full 1,000-block budget re-rendering the map (`--batch-stats`),
  under ~2s of wall clock. That is CPU, not a paint bug.
* **The status bar overprinted. Fixed.** Its text kept stale fragments of the
  previous string ("Pipes $3mp $100", "Small Park $20 0010"). The bar is an
  MFC CDialogBar, which means CreateDialogParamA with a NULL DlgProc on a
  classless template. There were three causes:
  1. We gave it the app's main wndproc. MFC's CBT subclass then saw
     AfxWndProc as the old proc and kept no super proc, so WM_ERASEBKGND went
     to DefWindowProc against the NULL-brush class.
  2. DefDlgProc returned at once when there was no DLGPROC.
  3. Its erase ignored wParam's clipped DC and wiped the panel frames.
  Now the bar gets DefDlgProc, which does its default erase through wParam.
  Test: `test/test-dialog-null-dlgproc-erase.js`. Each WM_PAINT is
  BeginPaint (the erase), three `FrameRect(BLACK_BRUSH)`, then
  `ExtTextOutA(ETO_CLIPPED)`.
* **Placement rules seen this run:** "Marinas must be placed across
  shorelines" (the 3x3 must include a water tile). The 4x4 solar plant and
  4x4 zoo take the clicked tile −1 as their top corner, like the coal plant.

## Fourth city (1900 start, 2026-09-22): an 18-year timelapse

Played from 1900 to the demo's end (Apr 1919) in the frozen control VM
(`run.js --control=PORT --frozen`, driven by `tools/ctl.js`) with
`record on`. Three emulator bugs turned up and were fixed:

* **Budget dialog fonts (0be89573).** A DS_SETFONT template's own font and
  base units now size the dialog. Before, it was laid out in the system font.
* **"New City?" in the budget header (db830507).** The header is a read-only
  ES_MULTILINE|ES_AUTOHSCROLL edit holding CRLF text. The unwrapped paint
  path drew each line's CR as a glyph. EM_LINELENGTH, End and Up/Down also
  counted it. Test: `test/test-edit-crlf-lines.js`.
* **The screen froze in the 7th January (866f4550).** Native controls paint
  through their internal DC hwnd+0x40000, which nobody ReleaseDCs. The
  DC-state table (512 slots) adopted a record on first paint and kept it
  after DestroyWindow. The budget dialog opens every January with ~70
  controls. After seven of them GetDC returned NULL and MFC threw
  CResourceException on every repaint, so the map stayed grey while the sim
  ran on. `$wnd_table_remove` now releases both internal DCs. Test:
  `test/test-window-dc-release.js`.
  The same leak is why the **Query box looked like it greyed the map** in
  this session (driving note below). The VM was started on a pre-fix build.
  Near the 512 limit, the extra DCs the open dialog took pushed the view's
  paint over it. The view, scrollbars, status bar and even the dialog's
  frame stayed grey until OK freed them. Re-checked 2026-09-22 on the fixed
  build at 640x480 and 1024x768, maximized, zoomed in and out, in the CLI
  and in the browser: the map stays drawn behind the box. Opening it does
  one view WM_PAINT, a BitBlt from the offscreen map. The DC table stays at
  6-8/512 after open and close. The same route on a build with 866f4550
  reverted reaches 485/512 after seven budget dialogs, and the map is flat
  grey.
  The palette's greyed buttons are the game's own paint. Before the modal
  it calls `InvalidateRect(palette)` and `UpdateWindow` (`0x41d503`) and
  blits the disabled art, and only then calls EnableWindow(FALSE) on the
  frame, the palette and the other tool windows. EnableWindow repaints
  nothing, as on Win98.

What looked like a sim bug and was not: by 1909 about 60% of zoned tiles
were XBLD `0x8a`/`0x8b`. The building names are string-table entries starting
at 612 for id `0x70`, so `0x88`/`0x89` are "Construction" and `0x8a`/`0x8b`
are "Abandoned building". The causes were the game's own rules:

* **No water.** The building's Query dialog said "Watered: No". XBIT bits:
  `0x80` powerable, `0x40` powered, `0x20` piped (reached by the pipe
  network), `0x10` watered (actually supplied). A piped-but-dry tile is
  `0xe0`, a supplied one `0xf0`. Supply is the limit: each pump makes
  ~32,400 gal/month, and adding two connected pumps took watered tiles from
  33 to 111.
* **Unpowered pumps and zones.** A pump next to *empty* zone tiles gets no
  power (see the power rule above), so it reads `0xa0` and pumps nothing. A
  whole industrial block zoned beside a road but not a line never developed,
  which starved residential demand.

Layers added to the list above: XUND `0x4b3dd0` (pipes `0x10..0x1e`; a pump
tile reads `0x1e`, a surface pipe crossing `0x11`), altitude `0x4b3a10`
(u16 per tile, 256-byte rows, low 5 bits = height).

Driving notes:

* **Query is on the right-click menu**, not the palette. The palette's "?"
  goes through MFC `CWinApp::WinHelp` (call at `0x48cde2`), which issues
  `WinHelpA(0x10004, "...sc2usa.hlp", HELP_FINDER=0xB, 0)`. There is no
  .cnt, so Help Topics opens on its Index tab (150 keywords) with no
  Contents tab, as Win98 does. It used to show an empty Contents tab (fixed
  2026-09-22). Right-click a tile, then pick "Query Tile" (32939). The map
  stays drawn behind the query box on a build with 866f4550 (see above).
* **"Dropped" first clicks and one-tile line drags were the harness, not
  the game.** After a tool pick the game redraws for ~1-3k batches before it
  reads input, and a drag sent as one mousemove only reaches the tiles the
  pointer visits. Wait for each `[check_input] msg=0x201/0x200/0x202` line
  before the next event, and send one mousemove per tile. With that, line,
  pipe, zone and bulldoze drags all place every tile. Still verify against
  XBLD/XUND, not the screen.
* **The underground view shifts clicks by (-1,-1) tiles** from the surface
  mapping (it draws the grid at a different altitude). Aim at (x+1, y+1).
* **Clock:** `{"action":"tick","ms":0.5}` before `record on` (tick changes
  are refused while recording) gives ~12k batches per sim month. A ctl
  `step` of more than ~4,000 batches outlives the client timeout.
* **The timelapse:** record at 10 fps, every 200 steps. Then run
  `mpdecimate`, drop frames with full-frame `signalstats` SATAVG < 10 (the
  grey map of the frozen stretch and the Query boxes), and play at 2x. The
  result is 68s for 1901-1919.

## Fifth city (1950 start, 2026-09-22): a 32px-zoom timelapse

A 7x2 road grid (blocks of 6x6), coal plant west, pumps on the river bank,
recorded at the default 32px zoom instead of the whole-map view.

* **Pause is one-way over WM_COMMAND.** Posting `32768` (Pause) to the
  frame `0x10004` pauses, but posting it again does not resume. Posting
  a speed (`32771` Cheetah) resumes.
* **Tick `0.2` ms/batch** gives about one sim month per ~25k batches and
  ~0.8s of the demo's 25-minute clock per 4k-batch chunk (Jun 1960 to May
  1964 in 1.2M batches and 238 demo-seconds).
* **The RCI gauge decides what to zone.** By 1952 about a third of the
  residential and commercial tiles were abandoned, with water mostly fixed.
  The gauge showed R and C negative and I strongly positive: the city had
  two industrial blocks against eleven residential ones. After two more
  industrial strips (and more pumps), built residential tiles went from 106
  (Apr 1952) to 237 (May 1964).
* **Buildings carry water.** Developed tiles next to a watered tile become
  watered, so a pipe every ~4 rows reaches a whole block. Supply is still
  the limit.
* **Screen-to-tile at 32px:** `sx = AX + (y-x)*16`, `sy = AY + ((x+y)*4+2)*2`
  for altitude-4 ground. One click on a scroll arrow moves the view about
  16 tiles, but a right-then-left pair does not come back to the same pixel.
  Recalibrate after every scroll with one cheap placement (a $10 road on
  empty ground), and read where it landed from XBLD.
* **Hills cover the tiles behind them.** A click aimed at an altitude-4
  tile two rows above an altitude-6 hill hits the hill tile, whatever the
  offset. Reach such a tile from another side (bulldoze a neighbour and
  build through it) rather than tuning the aim.
* **Roads and power lines that reach water raise "Select Bridge"**, a modal
  that eats every later click. Cancel it (its Cancel button is top left)
  and stop the drag one tile short of the shore.

## Indexed desktop verification (2026-10-09)

Before run: scratch/runs/20261009T0010Z-simcity-truecolor-before. Final run: scratch/runs/20261009T0048Z-simcity-indexed-desktop. Original fixture, fresh Chrome151 on isolated bx_jhtwtuhf, ordinary Load Demo City and centering click; no guest memory writes. Warning absent, simulation advances and viewport responds. Over34.55seconds,31 physical palette entries changed and4116/20000 water-crop pixels changed. All seven live windows use8-bit backing. Reviewed launcher, city and budget-dialog screenshots are in the run.

Canonical build and indexed-desktop, palette and window-surface regressions pass. Tested module SHA256: 7c0734dbc1670ea141e8e90f0fc5422be061848cd434c84f03d281b609a26b9e. Source pins and original fixture are preserved with the captures. Browser exited cleanly and boat stopped. FPS/audio were not measured; foreground/background palette arbitration and depth-only ChangeDisplaySettings remain outside this change.

## Load menu mouse capture (2026-11-30)

Ordinary Load Demo City presses were blocked by stale capture on the disabled
main window (`0x10001`), before renderer hit testing could reach the menu.
Mouse-move and mouse-up still arrived at the owner, while Enter loaded the city.
This was USER behavior, not CLI scheduling: EnableWindow(FALSE) omitted
WM_CANCELMODE, and DefWindowProc omitted that message's capture release. Both
are now implemented; sending the notification alone left the failure intact.

Evidence: `scratch/runs/20261130-simcity-mouse-load/`. The strengthened original
`test/test-simcity2000-gameplay.js` fails against the pre-fix USER code with
capture still on the main window. On the fix it observes the native Load Demo
City button pressed by DOWN and released by UP, loads DEMOCITY, and rotates
37.4% of the map's palette indices (animation alone changes no indices).
`test/test-enable-window.js` covers synchronous cancellation before WM_ENABLE,
repeated disable, and default capture release without releasing another window.

## Ordinary mouse road placement (2026-11-30)

Verified with the retained exact module from the mouse-load fix, in a fresh
finite native scope: `scratch/runs/20261130-simcity-city-building/`. No further
emulator defect or source change was needed. Load DEMOCITY with the ordinary
button at (315,148), then press/release the Road palette button at (98,146).
After 150 batches the status bar says `Road $10`. Press/release at (230,187)
on the empty peninsula east of the palette: XBLD tile (66,106) changes from
0 to 0x1d (road), and the title funds decrease from $967,006 to $966,996.
The new grey road tile is visible in `04-road-built.png`.

Moving the pointer away, rotating left at (110,262), rotating right at
(145,262), and waiting through September preserves both the tile value 0x1d
and $966,996 funds. `05-road-persists-after-redraw.png` shows it after the
full view redraws. Palette animation alone cannot explain this stored tile
change. The running city also changes unrelated developed tiles at month
boundaries; those are recorded separately from the one new road tile.

## Ordinary residential zoning, power and development (2026-11-30)

Fresh scoped evidence: `scratch/runs/20261130-simcity-zone-finish/`, using the
same retained mouse-load module. No additional emulator change was needed.
After loading DEMOCITY, center with (25,135), then (35,110), and select Dense
Residential at (98,176). Zoning needs a drag, not a stationary click. With
this view, drag (256,166) to (258,167): tile (68,73) changes XZON 0 -> 2.
The immediately adjacent September captures (`17-connected-before.png` and
`18-connected-zoned.png`) show funds $966,956 -> $966,946, exactly $10.
Earlier calibration rezoned existing residential tiles and placed another
tile; those costs are separate and are not attributed to this action.

Before placement the target has XBLD/XZON/XBIT/XTER all zero. Road (69,73)
has XBLD 0x2b, and developed building (68,72) has XBLD 0x9c, XBIT 0xf0.
Read-only layer analysis finds a continuous four-neighbor path of 27 powered
tiles from that building to plant tile (72,90); the exact route is retained
in `power-route-before.json`. No guest memory was written.

After pointer withdrawal, rotate left at (110,262), wait 500 batches, rotate
right at (145,262), and wait another 500. By December the new zone has
developed: (68,73) has XBLD 0x74, XZON 0xf2 (residential low nibble retained),
and XBIT 0xf0 (including powered 0x40). Funds remain $966,946, and
`19-connected-persists.png` shows the resulting city. This proves in-session
zoning persistence and development, not save/reload persistence. The earlier
zone-power predecessor ended under SIGTERM; its scope was closed before this
fresh run, with a no-leak receipt and no endpoint reuse.

## Ordinary pipe placement and working water service (2026-11-30)

Successful gameplay is retained in `scratch/runs/20261130-simcity-water-service/`;
completion analysis and cleanup are in `scratch/runs/20261130-simcity-water-complete/`.
This uses the mouse-load module SHA-256
`cc9708a297a590cb418ce1fd0b56516f5ad22106f5435b29dfee1369458211ee`,
Node v24.18.1, and the original demo. No additional production change or
gameplay replay was needed. Requests contain ordinary mouse events and
read-only layer inspection; no guest memory was written.

Load and center DEMOCITY as above. Hold the water palette button at (125,116)
to open its tools, release, then select Pipes at (161,130). The underground
view shows `Pipes $3`. A calibration click at (288,158) places a separate
pipe at (66,74), costing $3 ($967,006 -> $967,003). Next drag from (320,126)
through (304,134), (288,142), (272,150), (256,158) to (240,166), stepping
between events. This connects existing pipe (63,73) through (64..68,73),
costing $18 ($967,003 -> $966,985), including the starting tile. Read-only
XUND differences record the five new tiles and junction changes.

Click (224,158) to extend into existing residential tile (68,72): XUND
changes 0 -> 0x11 and funds $966,985 -> $966,982, exactly $3.
`08-residential-pipe.png` and replies 6/7 retain this isolated placement.
The adjacent pipe at (68,73) becomes junction 0x19. Select Dense Residential
at (98,176) to return to the surface, then drag (256,166) to (258,167).
Tile (68,73) changes XZON 0 -> 2 for $10 ($966,982 -> $966,972).

Withdraw the pointer, rotate left at (110,262), wait 500 batches, rotate
right at (145,262), and wait 500 more. In December, reply 10 records unchanged
XUND for the whole map, including this route; (68,73) has developed to
XBLD 0x89, XZON 0xf2, XBIT 0xf0. Funds remain $966,972.
Right-click (256,166), then choose Query Tile at (301,198).
`13-watered-query.png`, inspected directly, shows Residential high-density
Construction with **Powered: Yes** and **Watered: Yes**, December 1982 and
$966,972. This proves working water service and persistence through rotation,
redraw and simulation development within the session; save/reload was not tested.

The successful water-service runtime exited 0 with `leaked: false`. Its agent
was later terminated, and the water-finish successor was also interrupted.
Completion closed the successor's exact inherited supervisor identity with
SIGTERM: its receipt reports `leaked: false`, and the supervisor, watchdog,
drive, tracked runtime child and board watcher are absent. No stale endpoint
was contacted and no box was created. Original captures, requests, replies,
module and provenance remain in their original run directories.

## Demo save restriction and ordinary road demolition (2026-11-30)

Fresh finite native evidence: `scratch/runs/20261130-simcity-save-load/`.
The original demo intentionally disables saving. Opening File with ordinary
mouse input shows only Exit (`02-file-menu.png`). Ordinary Ctrl+S displays
the game's own dialog: "Loading and Saving have been disabled."
`03-save-shortcut.png` was inspected directly; the same text is present in
the original executable. No Save/Save As filename dialog was available, no
save file was created, and save/reload persistence is **not established**.
An optional Ctrl+L attempt produced no modal and supplies no additional proof.

The authorized fallback proved a new complete gameplay action without an
emulator change. Load original DEMOCITY using the ordinary launcher button,
dismiss the save restriction with its OK button, select Road at (98,146),
and click (230,187). Tile (66,106) changes XBLD 0 -> 0x1d; funds decrease
exactly $10, from $967,006 to $966,996 (`05-road-built.png`). Select
Demolish/Clear at (98,86), whose status bar shows $1. Clicking the road once
changes XBLD 0x1d -> 4 (visible rubble) for exactly $1, leaving $966,995
(`07-road-bulldozed.png`). Clicking it again clears the rubble, XBLD 4 -> 0,
for another $1, leaving $966,994.

Withdraw the pointer and rotate left, wait 500 batches, rotate right, and
wait 500 more. `09-terrain-after-redraw.png` shows empty terrain in October
1982 with $966,994. Read-only XBLD/XZON/XBIT/XUND/XTER values at (66,106)
are all zero, identical to the original tile; the entire XTER and XUND
layers also match. Unrelated developed tiles change during simulation.
The retained initial extra whole-map XZON equality audit fails on those
unrelated changes; it remains unchanged beside the passing focused target,
cost, redraw, and terrain checks. No guest memory or save data was written.

This uses the retained mouse-load module SHA-256
`cc9708a297a590cb418ce1fd0b56516f5ad22106f5435b29dfee1369458211ee`
and Node v24.18.1. The native runtime and supervisor exited 0 with
`leaked: false`. The outer launcher returned SIGTERM/143 after the runtime
completed, before writing its helper-wait callback receipt; the actual wait
and this limitation are recorded. Independent process inspection confirms
the supervisor, runtime, driver, watchdog, and board watcher are absent.
All temporary defaults were disk-backed, and no browser or box was created.
## Benchmark gameplay route (branch clock, 2026-11-30)

`--app=simcity2000_demo --batch-size=20000 --tick-ms-per-batch=16
--branch-clock --quiet-api --stuck-after=0 --no-close --max-batches=7000
--cpu-window=2800:7000`.

**The documented launcher click no longer worked on the CLI** when this
route was recorded (block clock too): `700:mousedown:315:148` arrived at the
frame hwnd `0x10001`, and later clicks on the map (Centering Tool) did
nothing either. That was the stale capture fixed in "Load menu mouse
capture" above; the route keeps the keyboard path so its numbers stay
comparable. Keyboard works:

| batch | input | effect |
|---|---|---|
| 25 | `dlg-cmd:1` | Video Warning |
| 1600/1605 | keydown/keyup 13 | Load Demo City (default button); city live by ~2500 |
| 3000 + 400k | arrow held 100 batches (L,U,L,D,R,U,L,D,R,U) | scrolls the map |
| 3000 + 400k + 160 / +280 | Enter tap | dismisses the January budget window (pauses the sim) |

Frames: b2805 May 1982 coast and water; b4900 Nov 1982 scrolled to land
with a lake and a power plant; b6580 May 1983 (budget window already
dismissed); end Jun 1983, another scrolled view. Box: window 33.0 s user,
run 48.8 s; `Stats: 43902163 API calls, 7000 batches` (PeekMessage-bound);
end sha `b88cb76e...`, identical over two plain runs and both uop-opt arms.

## Ordinary School construction (2026-11-30)

Proved in one fresh finite native run:
`scratch/runs/20261130-simcity-school-construction/`. The explicitly selected
accepted baseline module is SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
retained from `20261130-directdraw-caps-output/baseline.wasm`, with published
`6a22dc4d449` provenance. **This module differs from current uncommitted
source.** The rejected GetCaps source WIP remained frozen: no compilation,
source fix, or execution of that WIP occurred. No guest writes, seeded save,
cheat, Wine reference, or media copy was used.

Load DEMOCITY at (315,148), center with (25,135), then (35,110), and click
the horizontal left scroll arrow (15,442) twice. Full screenshots confirm the
same road/rail landmarks as the earlier calibrated fire run. Right-click
(358,386), then choose Query Tile at (400,417): the normal dialog reports
Clear terrain, 50 feet. Read-only inspection of its original call frame
confirms tile (87,81), origin (432,-949), and the calibrated flat-ground model
`sx=454+16*(y-x), sy=-958+8*(x+y)`. Before construction, all nine tiles at
x86..88/y80..82 have XBLD/XZON/XBIT/XUND/XTER=0 and altitude4.

After closing the query, hold the education palette's graduation cap
(98,206) while advancing the guest. The full fly-out lists School, College,
Library, Museum; choose its first row at (145,221). The status bar explicitly
shows **School $250**, with funds $967,006. The initial brief holds did not
show the fly-out; screenshot07 still showed Centering Tool, while08/09 showed
School $250. Request8's longer hold exposed the actual menu, not a guessed
service offset. Screenshot10 and `school-menu.json` retain its labels/IDs.

The first short drag (358,386)->(360,387) produced only a blue preview and no
debit; this failed action is retained. Request11 holds within that same tile,
alternating those two points twenty times, with an independent physical UP
after 2800ms. It constructs exactly one 3x3 School: nine tiles become XBLD
0xd6, and the total School tile count increases by nine. Funds change from
$967,006 to $966,756, exactly the displayed **$250**, before January's budget.
Full screenshots14/15 show the completed building while held and released.

January's budget interrupts the first attempted rotation (screenshots16/17);
those captures do not prove rotation. Dismiss Done at (461,59), withdraw the
pointer to (550,60), then rotate left at (110,262) and advance500 batches.
Screenshot19 shows the School at the right edge; its nine stored tiles have
rotated under `(x,y)->(127-y,x)`. Rotate right at (145,262), advance500, and
withdraw the pointer again. Screenshot20 and read-only layers confirm the
original footprint. Ordinary right-click (358,386), Query Tile (400,417),
opens the normal building dialog named **School** (screenshot22), with the
original query frame identifying the same tile. Close OK (415,330); the
School remains visible through June1983 in screenshot23. Later funds
$967,029 include the annual budget and are not the construction debit.
This establishes in-session durability; saving remains disabled by the demo.

All intended diagnostic expressions were checked against the exact production
evaluator before launch, including renderer.canvas and schema fixtures. The
actual atomic writer/reader passed eight slow requests, unique claims and
duplicate rejection; independent finite UP releases passed with a stalled
parent and key input. Every live step is at most32 batches. Native runtime,
release helper, driver and actual supervisor wait all returned0; both runtime
streams reached EOF, supervisor reported no leak, all recorded PIDs are absent,
and the short disk-backed TMP was removed. No box was created. Exact source
diffs, helper/media hashes, requests, selected full screenshots, recovery recipe,
gameplay validation and closure receipts are retained in the run.

## Ordinary Hospital construction and service budget (2026-11-30)

Successful placement, persistence, ordinary query and budget inspection are
retained in `scratch/runs/20261130-simcity-hospital-service/`. One fresh original
DEMOCITY run used only accepted module SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
from `20261130-directdraw-caps-output/baseline.wasm`, published `6a22dc4d449`
provenance. **The module differs from current uncommitted source.** Rejected
GetCaps WIP stayed frozen; no source changes, compilation or execution of that
WIP occurred.

The original city visibly reports **Hospitals Demanded** (full screenshot02).
Center and scroll as above, reviewing the current full screenshots first.
Ordinary right-click (358,386), Query Tile (400,417), reports Clear terrain,
50 feet. Its original call frame independently identifies tile (87,81), origin
(432,-949), giving `sx=454+16*(y-x), sy=-958+8*(x+y)`. All nine tiles at
x86..88/y80..82 initially have XBLD/XZON/XBIT/XUND/XTER=0 and altitude4;
`footprint-prerequisite.json` retains the complete footprint.

Close the query at (315,325). Hold the service badge (126,206), advancing
the guest with twenty same-position moves under an independent 2800ms UP.
The visible fly-out lists Police, Fire Station, **Hospital**, Prison
(screenshot07, `service-menu.json`). Select Hospital, command32877, at
(171,261). Screenshot08 explicitly shows **Hospital $500**, funds $967,006,
and Hospitals Demanded. This is actual selection, not an inferred tool offset.

The first extended hold at the footprint still produces only a blue preview
(screenshots09/10), with unchanged funds and no Hospital tiles added. Retain
this failed action; unrelated city development continues. Repeating the
ordinary same-tile hold, alternating (358,386)/(360,387) twenty times, builds
exactly one Hospital (screenshots11/12). Nine tiles become XBLD0xd1; total
Hospital tiles increase from0 to9. Funds fall **$967,006 -> $966,506**, exactly
the displayed **$500**, by December1982, before the annual budget. Withdraw
the pointer to (550,60); screenshot13 retains the completed building.

Ordinary right-click/Query Tile on the same tile opens the normal editable
name **Hospital** (screenshot15, original frame tile87,81). The dialog exposes
no health statistics. Close OK (415,330); January1983's annual Budget opens.
The visible **Health & Welfare** row shows **100%**, **-4** under
`1983 Year End Expense`, and **-50** under `1984 Estimate` (screenshot16).
Open its book at (442,284): the ledger lists January-November0 hospitals and
December1 hospital, funding100%, cost-4, total-4 (screenshot17). Funding was
inspected without adjustment. No population-health improvement, coverage,
capacity, or causal demand change is established by placement or this ledger.

The budget forecasts end-of-year funds **$966,767**, but closing its detail
OK (315,370) and Done (461,59) leaves actual funds **$966,771**. This **$4
discrepancy is unresolved**; preserve both observations, without claiming
annual budget reconciliation or attributing a source defect. Later funds
must not be used to calculate the construction debit.

After the budget, withdraw the pointer and rotate left (110,262), advance500
batches, then withdraw again. Screenshot20 shows the Hospital at the right
edge; all nine tiles follow `(x,y)->(127-y,x)`. Rotate right (145,262),
advance500 and withdraw: screenshot21 restores the original footprint.
Ordinary Query Tile again identifies **Hospital** at87,81 (screenshot23).
After closing it the Hospital persists into June1983 (screenshot24).
This proves in-session durability; no save/reload was attempted.

Before launch, the exact production evaluator and every intended diagnostic
passed offline schema/binding checks, including renderer.canvas. Eight slow
atomic requests passed sequential exactly-once claims and duplicate rejection;
independent finite physical UP passed with a stalled parent and key input.
Every live step was at most32 batches. The one finite native-supervise run
closed normally: runtime0, both streams EOF, release0, driver0, actual
supervisor wait0, no leak, all seven launch/runtime PIDs absent and owned disk
TMP removed. Full screenshots were personally inspected. Exact inputs, source
diffs, loaded-helper/media hashes, selected captures, validation, recovery and
closure receipts remain in the run. No guest writes, cheats, seeded saves,
Wine reference, worker, box, deployment, media copies or source archives.

## Connected railway construction; incomplete final checks (2026-11-30)

`scratch/runs/20261130-simcity-railway-preflight-ready/` proves ordinary
connected track construction, released input, an exact pre-budget debit, and
persistence through one actual left rotation. The scope was interrupted before
restoration, a post-build Query, or the planned train observation. Those checks
remain **unproved**; this is not full railway-task completion.

One fresh original used only accepted module SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
from `20261130-directdraw-caps-output/baseline.wasm`, published `6a22dc4d449`
provenance. **The module differs from current uncommitted source.** The rejected
GetCaps WIP remained frozen, without compilation, testing or execution of it.
The earlier railway-connection run failed on the worker's malformed
`{action:"mousemove:550:60"}` envelope. Its command-sequence successor passed
offline but was terminated before construction. Both earlier scopes were
closed; neither was adopted or contacted by this task.

Load and center DEMOCITY as above, scroll left twice, select the actual Rail
fly-out item32858 at (161,161), then center the map through the right-click
menu at (610,305)/(615,316). Full screenshot08 displays **Rail $25**.
Right-click (310,248), Query Tile (355,280): screenshot12 says **Railway**,
50 feet, and the original call frame identifies endpoint (74,84), origin
(128,-1007). The calibrated flat-ground mapping is
`sx=150+16*(y-x), sy=-1016+8*(x+y)`. Existing track runs along y84 from
x74 to84, including crossing IDs71 at x75 and78. Query (326,256)/(367,288)
reports Clear terrain at (74,85). Read-only layers establish all three target
tiles (74,85..87) have XBLD/XZON/XTER0, altitude4; XBIT48 and XUND0/0/16
are retained explicitly rather than calling every layer empty.

Close Query and reselect Rail. The first held drag from (310,248) through
(326,256), (342,264), to (358,272) produces only a blue preview: screenshot17
and layers retain $967,006 and no new track. Repeat the ordinary drag with
twenty visited/repeated positions and independent 2800ms UP; exact events are
in claimed13. Three new tiles become XBLD45 (`0x2d`), and the starting
endpoint changes44 ->51 (`0x33`), forming the connecting corner. Funds fall
**$967,006 -> $966,906**, exactly **$100** for the four-tile drag, including
the existing starting tile. This is September1982, outside the annual budget.
The complete pre/post layers retain unrelated city development separately.

Use the validated `{cmd:"mousemove:550:60"}` envelope, then advance60.
Screenshots19/20 show completed track with the pointer withdrawn; physical
mouse mask0 and no held keys are recorded. Rotate left at (110,262), advance500:
screenshot21 shows the changed view in November1982 with funds still$966,906.
The stored track transforms under `(x,y)->(127-y,x)`: new tiles become
(42,74), (41,74), (40,74), each ID44, and the corner becomes (43,74), ID50.
Orientation-dependent IDs change with the view; this is actual stored track,
not the earlier cursor preview. No train using the extension was established.

Before launch the exact production parser/evaluator, renderer.canvas binding
and diagnostic schemas passed offline, as did eight atomic slow requests with
exactly-once claims, duplicate rejection and independent physical UP while the
parent stalled. The entire29-request/473-command plan passed. The first left
rotation succeeded before January, so the anticipated budget-dismiss/second-left
branch was unnecessary; its revised27-request/443-command sequence also passed
offline, but no further live request was made before termination was observed.

The launcher stayed in tool session62223, which yielded and was polled with
write_stdin. It received SIGTERM at23:55:32.621Z, approximately120.1seconds
after launch, with sender **UNKNOWN**; the actual outer tool wait returned1.
No emulator fault is established, and the unknown sender was not investigated.
Runtime exited0 with both streams at EOF; release helper receivedSIGTERM,
driver and actual supervisor wait returned1. The supervisor reports no leak;
all seven recorded PIDs are absent and owned disk TMP was removed. No endpoint
was contacted after terminal closure, and no second original was launched.
All115 loaded helper pins and48 media files match; all21 complete screenshots
were personally inspected. Exact inputs, module reference, source diffs,
helper hashes, gameplay checks and closure receipts remain in the run.
No guest writes, cheats, seeded saves, Wine, worker, box or deployment was used.

## Ordinary Police station construction and service budget (2026-12-01)

Completed in one fresh original DEMOCITY run:
`scratch/runs/20261201-simcity-police-visible-construction/`. Only accepted
module SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
from `20261130-directdraw-caps-output/baseline.wasm` was executed, with
published `6a22dc4d449` provenance. **This module differs from current
uncommitted source.** Rejected GetCaps WIP remained frozen, without source
fixes, compilation, tests or execution of that WIP. The earlier bound-snapshot
run reached the Police flyout but closed before construction; it was neither
adopted nor contacted. Its corrected `windows` eval route was reused; the
unbound snapshot branch was not tested.

Load DEMOCITY, center and scroll as in the School/Hospital routes above.
Fresh full captures and ordinary right-click (358,386), Query Tile (400,417),
show Clear terrain, 50 feet. The original query frame identifies (87,81),
origin (432,-949), independently confirming
`sx=454+16*(y-x), sy=-958+8*(x+y)`. All nine footprint tiles at
x86..88/y80..82 initially have XBLD/XZON/XBIT/XUND/XTER0 and altitude4.

Close Query (315,325), hold the service badge (126,206) with twenty
same-position moves and independent 2800ms physical UP. Screenshot07 shows
the actual Police/Fire Station/Hospital/Prison flyout, IDs32875..32878.
Select Police at (171,221): screenshot08 displays **Police $500** and
funds$967,006. The first held same-tile drag yields only a blue preview,
unchanged funds and an empty footprint (screenshots09/10); this failed action
is retained. Repeat the ordinary hold, alternating (358,386)/(360,387)
twenty times with independent 2800ms UP. Exactly one Police station is built:
the nine footprint tiles become **XBLD0xd2**, total Police tiles rise27 ->36,
and funds fall **$967,006 -> $966,506**, exactly the displayed **$500**.
Screenshots11/12 show construction in November and the released building in
December1982, before the annual budget transition.

Withdraw to (550,60), advance40: screenshot13 and stored layers retain the
completed station. Physical mouse mask0 and no held keys are recorded.
Ordinary right-click/Query Tile identifies **Police Station** at87,81
(screenshot15). The dialog exposes an editable name, without staffing or crime
statistics; its name was not changed.

Close Query (415,330); January1983's Budget shows Police funding **70%**,
year-end expense **-215**, next estimate **-280** (screenshots16/17).
The saved plan's Police-book coordinate (442,206) is above the actual book;
the corrected (442,219) branch passed the complete actual controller/parser/
evaluator offline before live use. Screenshot18's Police ledger lists
**3 stations January-November, 4 in December**, funding70% throughout,
December cost-23 and total-215. Funding was inspected without adjustment.
No staffing, service coverage or crime reduction is established.

The budget predicts funds$966,765, but closing detail OK (315,370) and Done
(461,59) leaves actual$966,770. This **$5 discrepancy is unresolved**;
neither later funds nor that forecast is used for the construction debit.
Rotate left (110,262), advance500 and withdraw: screenshot21 shows the
station at the right edge in March1983; all nine tiles follow
`(x,y)->(127-y,x)`. Rotate right (145,262), advance500 and withdraw:
screenshot22 restores the original footprint in May. A second ordinary Query
again says Police Station (screenshot24). Close it and advance200:
screenshot25 retains the completed building in June1983. This establishes
in-session durability only, without save/reload.

All25 named full captures were personally inspected. Fresh eight-request
atomic exactly-once/duplicate tests, independent UP with a stalled parent and
key input, evaluator/schema checks, the complete19-request/467-command plan,
the corrected budget branch, and exception/timeout closure passed offline.
The absolute Node and absolute launcher identity were checked before spawn;
a shell `node` argv0 mismatch was rejected before spawning, then the correct
absolute invocation and setup-fault cleanup passed. Live:20 claims including
quit,19 replies,23 independent UP acknowledgments,303 steps, maximum32.
All115 loaded helper pins,6117 input pins and48 media files match.
Native runtime, release helper, driver, actual supervisor wait and outer tool
wait returned0; both runtime streams reached EOF, no leak was reported,
all seven recorded PIDs are absent and owned disk TMP was removed.
Exact hashes, source diff, helpers, requests, validation and recovery records
remain in the run. No guest/resource/time/population writes, seeded save,
Wine, worker, box, deployment, media copies or source archives were used.

## Ordinary Prison construction through a queued menu command (2026-12-01)

Completed selection, construction, exact debit, released durability, Query and
budget inspection in `scratch/runs/20261201-simcity-prison-command-selection/`.
One fresh original DEMOCITY used only accepted already-built baseline SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
from `20261130-directdraw-caps-output/baseline.wasm`, published `6a22dc4d449`
provenance. **This module differs from current uncommitted source.** Rejected
GetCaps WIP remained frozen, without source fixes, compilation, tests or
execution of that WIP. Earlier closed Prison scopes were never contacted.

The changed selection route avoids holding a service flyout across tool latency.
Inspect the retained actual Police-run service menu first: Prison is command
**32878**. Production `post-cmd` selects the visible top-level window with a
menu bar, then queues `WM_COMMAND` through `post_message_q`. Its exact parser
and dispatch branch passed a harmless fixture, including target selection,
fallback and full-queue rejection, before this original. After loading, centering,
scrolling and closing the fresh terrain Query, read-only inspection independently
identified the actual game frame **hwnd65537** as that target. Deliver ordinary
`post-cmd:32878` and advance200. Full screenshot08 explicitly shows
**Prison $3,000**, funds$967,006, before any placement input.

Fresh Query at (358,386), Query Tile at (400,417), reports Clear terrain,
50 feet; its original frame identifies tile(87,81), origin(432,-949).
The mapping remains `sx=454+16*(y-x), sy=-958+8*(x+y)`. A fresh read-only
49-tile audit retains the nearby road/rail rather than calling the whole area
empty. All sixteen eventual footprint tiles **x86..89/y80..83** initially have
XBLD/XZON/XBIT/XUND/XTER0 and altitude4.

The first same-tile hold is preview-only: screenshots09/10, unchanged funds
and no stored Prison tiles are retained. Repeat the ordinary hold, alternating
(358,386)/(360,387) twenty times with an independent finite2800ms physical UP.
Exactly one **4x4 Prison** is built: all sixteen tiles become **XBLD0xd8**,
and the whole-map Prison tile count rises0 ->16. Funds fall
**$967,006 -> $964,006**, exactly the displayed **$3,000**. Screenshot11 shows
the building in November; released screenshot12 is December1982, before the
annual budget. Withdraw to (550,60), advance40: screenshot13 and stored layers
retain the completed building. Physical mouse mask0 and no held keys are recorded.

Ordinary Query names it **Prison** in December (screenshot15); its editable
name is left unchanged. This dialog exposes no prisoner or crime statistics.
January's budget has no separate Prison row. Inspect its actual Police book
at (442,219): the ledger shows **3 stations every month**, funding**70%**,
December cost**-18**, total**-210**; the summary's Police estimate is**-210**.
Screenshot18's inherited filename `18-prison-budget-detail.png` contains this
**Police** ledger, not a Prison-specific expense table. Funding was not changed.
No Prison staffing, capacity, prisoner count, crime reduction or other service
effect was measured. Annual forecasts are excluded from the construction debit;
forecast reconciliation is outside this investigation.

Close the ledger and budget, withdraw, rotate left at (110,262), advance500
and withdraw again. Screenshot21 shows the Prison at the right edge in
March1983; all sixteen stored tiles follow `(x,y)->(127-y,x)`. Rotate right
at (145,262), advance500 and withdraw: screenshot22 restores the footprint
in May. A second ordinary Query again says Prison (screenshot24), at87,81.
After closing it, screenshot25 shows June1983. The final extra request applies
the pointer withdrawal, advances40 and captures screenshot26 with all scheduled
input consumed, mouse mask0 and no held keys. All sixteen tiles persist.
This establishes in-session durability; saving remains disabled by the demo.

All26 full captures were personally inspected. Exact production evaluator,
renderer.canvas/schema, complete19-request sequence, atomic8 exactly-once and
duplicate rejection, independent finite UP under a stalled parent and key input,
exception/timeout cleanup, absolute Node/absolute launcher identity, harmless0,
and fault-after-first-spawn cleanup passed offline. The final withdrawal request
also passed the actual parser/evaluator fixture before live delivery. Managed
launch/runtime/release callbacks were installed before spawning; identities were
persisted before assertions. Live:20 claims and20 replies,21 independent UP
acknowledgments,281 steps, maximum32. All115 loaded helper pins,6122 input pins
and48 media files matched; no pinned input drift was found.

The original scope received **SIGTERM at01:00:56.033Z**, sender **UNKNOWN**,
after242.559seconds and after the final gameplay reply. The driver records
`scope closed` at01:00:56.116Z. The later quit attempt was rejected by the
terminal guard before publication; no closed endpoint was contacted. No sender
hunt, emulator-fault attribution, restart, adoption, extension or second original
followed. Runtime returned0 with both streams EOF; release receivedSIGTERM,
driver1, actual supervisor wait1 and actual outer tool wait1. The supervisor
reports no leak; all seven original PIDs are absent and owned disk TMP was
removed. This interrupted normal quit, after the gameplay checks were complete.
All fixture children were awaited and absent. Hashes, requests/replies, source
diffs, helper patches, recovery recipe and closure receipts remain in the run.
No guest/resource/time/population writes, cheats, seeded save, Python, Wine,
SHM, worker, box, deployment, media copies or source archives were used.

## Stadium construction and Query; second Query interrupted (2026-12-01)

`scratch/runs/20261201-simcity-stadium-construction/` establishes ordinary
Stadium construction, exact debit, actual Query, rotation/restoration and
in-session persistence through May1983. A second Query after rotation and
normal quit were interrupted and remain **unproved**.

One fresh original DEMOCITY used only accepted already-built baseline
SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
from `20261130-directdraw-caps-output/baseline.wasm`, published `6a22dc4d449`
provenance. **The module differs from current uncommitted source.** Rejected
GetCaps WIP remained frozen, without fixes, compilation, tests or execution.

Parse the retained `installed/simdemo.exe` resources with `tools/parse-rsrc.js`:
RT_MENU136, REC lists Small Park32879, Big Park32880, Zoo32881,
**Stadium32882**, Marina32883. `resource-mapping.json` records this mapping
and executable/parser hashes. The proven production `post-cmd` parser and
queued WM_COMMAND dispatch passed target/fallback/full-queue fixtures with
this actual command before launch. Fresh read-only target inspection identifies
frame65537; no hwnd was supplied to selection. `post-cmd:32882`, advance200,
produces full screenshot08: **Stadium $5,000**, funds **$967,006**.

The accepted load/center/scroll sequence passed actual setup checks and full
capture hashes. Fresh ordinary terrain Query at (358,386)/(400,417) reports
Clear terrain, 50 feet, tile(87,81), origin(432,-949), independently confirming
`sx=454+16*(y-x), sy=-958+8*(x+y)`. A fresh289-tile read-only neighborhood
audit and all map layers are retained. The footprint was derived from new
stored tiles after construction, rather than inherited from Prison.

The first same-tile hold is preview-only (screenshots09/10), with unchanged
funds and no new Stadium tiles. Repeat the ordinary alternating
(358,386)/(360,387) hold, twenty moves with independent finite2800ms UP.
Sixteen new tiles become **XBLD0xd7**, x86..89/y80..83: a **4x4 Stadium**.
All sixteen initially have five layers zero and altitude4. Whole-map Stadium
tiles rise **16 ->32**, since DEMOCITY already contains another Stadium.
Funds fall **$967,006 -> $962,006**, exactly **$5,000**, in November1982,
outside the annual budget transition. A first offline analysis assertion
mistakenly expected only16 whole-map tiles; the retained correction accounts
for the existing16 and independently checks the new16.

Construction opens **Pick a Team and Name It**. Screenshots11..15 retain this
modal, not a finished rendered building or successful Query. The inherited
context/Query inputs had no effect behind it. Pressing Done (321,294) with
blank sport opens the actual error: select a valid sport even without a team
name (screenshot27). Close OK (317,277), open sport (410,232), choose visible
**Football** (310,254), then Done (321,294). Leave the team name blank.
Each revised request passed the actual parser/evaluator fixture before use.
Withdraw to (550,60), advance40: screenshot30 shows the finished Stadium in
December1982, with scheduled queue0, physical mouse mask0 and no held keys.

Ordinary right-click/Query Tile then opens the editable name **Stadium**
(screenshot32), original frame tile87,81. No attendance, team performance or
recreation statistics are exposed; Rename was not used. Close OK (415,330),
advance500: January1983's actual Budget (screenshot33) has no separate Stadium
or Recreation row. Funding was not adjusted; no popularity, service coverage,
capacity, revenue or causal effects are established. Annual forecast amounts
are excluded from the construction debit.

Close Budget (461,59), rotate left (110,262), advance500, withdraw and advance40:
screenshot34 shows March1983; all sixteen stored tiles transform by
`(x,y)->(127-y,x)`. Rotate right (145,262), advance500, withdraw and advance40:
screenshot35 shows the restored Stadium in May1983. Both rotations have
independent physical UP acknowledgments. The acknowledged layer evaluations
survive in `live.ndjson` and `request17-partial-layer-acks.json`; request17
did not finish, so there is no invented complete reply. No save/reload occurred.

The launcher received **SIGTERM at01:12:19.859Z**, sender **UNKNOWN**, after
about188seconds, just after the restored capture/layers and before the next
Query. The requester stopped on UNKNOWN identity; no further endpoint contact,
sender hunt, restart, adoption, extension or second original followed. Runtime0,
both streams EOF; releaseSIGTERM, driver1, actual supervisor wait1 and actual
outer tool wait1. No leak; all seven original PIDs absent; owned disk TMP removed.

All24 full captures were personally inspected. Production evaluator/canvas/schema,
complete19-request fixture sequence, eight atomic exactly-once/duplicate checks,
independent finite UP under parent stall and key input, harmless/fault-first-spawn,
exception/timeout and awaited setup/mismatch cleanup passed offline, with fixture
children awaited and absent. Live17claims/16complete replies,23UP,280steps,max32.
All115loaded helpers,6123input pins and48media match; no input drift. One limitation:
offline preparation used Node24.18.1, while the absolute original invocation used
`/usr/bin/node`20.20.2. Absolute launch/runtime identities were persisted, but this
was not same-engine preflight; the actual Node hash was recorded after closure.
Exact hashes, source diffs, owned helper patches, recovery and closure receipts
remain in the run. No guest/resource/time/population writes, cheats, seeded save,
Python, Wine, SHM, workers, boxes, deployment, media copies or source archives.

## Fresh current-main first road and CPU capacity (2026-12-11)

Evidence: `scratch/runs/simcity2000-current-first-interaction-runtime-fix-20261211T3680/`.
This is the ordinary original demo, `simcity2000_demo`, without network peers.
Both launches started from the shipped menu and **Load Demo City**, preserving
the original manifest, city, options, music, indexed desktop, cooperative
threads, software rendering, default block budget and service clock. No old
save, snapshot, module or guest state was continued.

The first blocker was insufficient registered CLI CPU capacity. At the old
5000 blocks/s default, the map stayed grey. By batch6200 the original had
charged **10,739,316 blocks**, and the service clock reported **2,158,724ms**;
its native notice said “I will now demonstrate some of the Disasters.” The
shipped 25-minute demonstration threshold expired before first map paint.
Elapsed time includes ordinary idle charges: blocks alone cost2,147,863ms.
Matched batch2200 captures show a grey January view before the change and a
drawn February city afterward.

Only this app now registers **100000 blocks/s**. Every block remains charged;
clock implementation, deadlines, callbacks, guest code and options are unchanged.
`test/test-simcity2000-demo-cpu-capacity.js` loads an authored real PE and
executes the complete measured workload with a1500000ms USER timer. Old5000
and insufficient7000 rates expire before it finishes; the registered rate
finishes in107393ms. Further charged work still reaches the deadline,
dispatches the actual x86 TIMERPROC once, and supports normal cancellation.
Time reads remain non-advancing. The regression is RED with the old app
registration and GREEN with the correction; it reads no retained run inputs.

Both originals used current-main `79f6967c4` WAT, verified against all157
compiler inputs; module SHA-256
`d702096c7c5341bb532acad0eb1091acde58bdf3f484263adf34e1ea2e8b7a70`.
Loaded tracked JavaScript matched that commit except the recorded app-registry
patch in the corrected run: this correction plus the concurrently owned
Fallout capacity setting, which cannot affect this app. No uncommitted
SetWindowPos module or host change was used for either original launch.

Ordinary mouse inputs: menu down1100/up1200 at(315,148); Road button
down6300/up6400 at(98,146); placement down6650/up6750 at(230,187).
At6550 target(66,106) was empty, with all five inspected layers0 and
funds$967,006. At6900 it was **XBLD29 (`0x1d`)**, funds**$966,996**.
The complete XBLD comparison contains exactly that one changed tile. After
pointer withdrawal to(550,60), batch7000 retains the tile, funds and fully
released physical input. Captures05/06 visibly show the road. The initial
4000-batch observation wait overshot first paint into July; the final short
persistence check crossed into August. No monthly, population, infrastructure,
rotation or save progression was pursued. The scope stopped immediately after
this one persistent road response.

The baseline outer command ended143 without supervisor/driver terminal
receipts; its recorded processes were absent. This is a **failed closure**,
not a clean baseline exit. Its endpoints were never reused. The corrected
launch used a fresh detached, finitely supervised scope: quit acknowledged,
game/controller/driver/supervisor0, both streams EOF, `leaked:false`.

All46 installed payloads and the manifest were hashed before/after. The
45-member generated manifest passes its check; `fetch-fixture --plan` says
local-complete, explicitly presence/sizes only. No original installer archive
is retained here, so source-package hash verification and native installer
acceptance remain unproved; historical installation notes are not new acceptance.
No download, media duplication, guest write, arbitrary CLI clock override,
optimizer disabling, historical-state continuation or external box was used.

## Bounded residential growth scope 5456 (2026-12-14)

[Fresh native City Map/service check](simcity2000-first-residential-growth-5456-20261214.md):
**UNKNOWN**, no new plot or occupied building. The ordinary 5404 launch route
reached DEMOCITY; City Map controls were blank and the single centering/power
selection attempts did not establish a serviced empty site. Stopped before
construction, funds unchanged at $967,006, no growth wait. Native/browser/
actual outer/lock waits 0, Stop released memory, 51 recorded PIDs absent.
Earlier zoning/road debits remain separate; no emulator fault or fix claimed.

<!-- SimCityMap5468: scoped compatibility diagnosis; earlier achievements remain distinct. -->

City Map follow-up: [5468 image-only native tab / centering diagnosis](simcity2000-city-map-control-cause-5468-20261214.md)
reproduces missing image-list support and ninth-item rejection on actual
guest TIDs 1–16. One fresh original routes the overview click to the tab's
page area, where it is ignored. No production repair or usable native map
selection/centering earned; bounded **UNKNOWN**, scope closed.

Native City Map repair: [5480 retained image lists and growable native tab items](native-tab-image-list-5480-20261214.md).
The authored regression covers actual image indices, visible bitmap pixels and
selection beyond eight items. Map-page centering remains UNKNOWN and outside scope.

Fresh local growth scope: [5528 native Power legend and one clear-terrain Query](simcity2000-local-residential-growth-5528-20261214.md). **UNKNOWN**, no placement or occupied building: candidate road/power connection remained uncertain after three bounded scrollbar gestures. Exact UNPUBLISHED/LOCAL bae098422 source/module pins retained. Outer tool wait 143 lacks Stop/native/lock/Chrome closure receipts; pinned Chrome is parked, no endpoint reuse or second original.

## Window glitches on a 256-color desktop (2026-12-18)

Seen on the iPad app and partly on the web; each was a USER/GDI gap, not the game's:

- **Welcome newspaper cut off.** Its dialog grows to 640x400 in
  `WM_INITDIALOG`; the first show only kept the update rect of the template
  size. `$dlg_show_now` now invalidates the whole client area
  (`test/test-dialogbox-show-after-init.js`).
- **No X on close buttons.** Native thin lines refused 8 bpp surfaces
  (`$gdi_line_descriptor_supported`; `test/test-wat-gdi-indexed-desktop.js`).
- **City title over the "File / Help" row.** The maximized MDI child's caption
  lies above the MDICLIENT, and `$dc_apply_nc_clip` did not clip a child's
  frame to its parent (`test/test-mdi-maximized-child-chrome.js`).

Still open: `SetWindowPos` growth of an already visible window invalidates
nothing new, and the start menu / New City dialogs show no border (style not
checked).
