# Game Maker 5–7 benchmark attempts (2026-11-24)

Three archive.org Game Maker games were tried as interpreter benchmarks. Metrojd GM7 now
plays and is registered (local-only `metrojd_gm7`). The other two remain blocked, and their
downloads were removed; each item can be refetched by its identifier.

| Game | archive.org item / file (SHA-1) | Runner | Blocker |
|---|---|---|---|
| Garden Gnome Carnage (Remar, 2007) | `Garden_Gnome_Carnage` / `ggc.exe` (27b763d719c06c06a3a5dacc8b8e9878f630307e) | GM6/7, D3D8, packed | The packer stub at `0x5f16ec` walks down from its return address in 64 KB steps looking for `MZ` (kernel32 base hunt). No PE header is found below the thunk zone, the scan wraps to `0x80ff0000` and faults with `ESHAREDHEAP_ACCESS` at batch 72. Needs the entry return address inside a mapped kernel32 image. |
| Metrojd (Remar) | `Metrojd` / `Metrojd.zip` | `metrojd.exe` GM5 (DirectDraw) and `metrojd_gm7.exe` GM7 | GM5: the runner reads the whole exe (`ReadFile` 0x2bc763 bytes), extracts WAVs to `C:\WINDOWS\TEMP\gm_ttt_*`, then raises Delphi `EReadError` "Stream read error" and shows "Unexpected error occured when running the game." at batch ~38000. GM7: was `UNIMPLEMENTED API: DirectMusic segment from RIFF WAVE` at batch 48210; **fixed, plays — see "Metrojd GM7 plays" below**. |
| Seven Minutes (Tuukka Virtanen, 2008) | `7_Minutes_game` / `SevenMinutes.zip` | GM7 | Loading bar at ~30% after 100000 default batches; with any batch size it reaches runtime-generated code at `0x0c3f0e..`, ESP goes odd (`0x074ff725`) and `$th_pop_run` hits `unreachable` (batch 1137 at 100k blocks, 10926 at 10k, 36297 at 3k). GM7's code-protection layer; not a trivial fix. |

GM6–8 normal sounds load through DirectMusic as RIFF WAVE segments. Until 2026-11-24 every
GM6–8 game with sound effects stopped there; Spelunky Classic avoided it only because its audio
goes through `supersound.dll`.

## Metrojd GM7 plays (2026-11-24)

DirectMusic WAVE segments landed in `src/09a7m-directmusic.wat`, together with the
audiopath's `IDirectSoundBuffer8` (`GetObjectInPath`, DX type 66, `IDirectMusicPathBuffer8_*`
rows), so `metrojd_gm7.exe` is now registered as the local-only app `metrojd_gm7`
(files: `test/binaries/candidates/metrojd/`, hashes in `test/binaries/SOURCES.md`).
The GM5 build `metrojd.exe` is still blocked as in the table above.

Route (headless, needs `--headless-gl`; without it `IDirect3D8_CreateDevice` is
`D3DERR_NOTAVAILABLE` because no D3D executor exists, and the runner shows "Failed to
initialize drawing surfaces"):

```
node test/run.js --app=metrojd_gm7 --headless-gl --stuck-after=0 --quiet-api \
  --max-batches=70000 --no-close --png=out.png \
  --input=62000:keydown:39,64000:keyup:39,68500:keydown:38,69500:keyup:38
```

The first room is up by batch ~60000 (~25 s wall). Arrows move, up jumps (readme:
left/right run, hold up to jump, Esc quits). Running and jumping trigger `PlaySegmentEx`
SECONDARY on the sound's own audiopath (three plays in that route). Each play reaches the host as
`voice_open(22050, 1, 16)`, then volume, pan and `voice_play_ring`, and ends with
`voice_stop`/`voice_close` at the guest-clock deadline.

### GM7 sound unit (metrojd_gm7.exe)

- Globals: performance `[0x5878ac]`, loader `[0x5878b0]`. Sound table at `[0x58bea0]`,
  20 bytes per sound: +0 used, +4 kind (0 normal, 1 background, 2 3D, 3 multimedia),
  +8 segment, +0xc audiopath, +0x10 name.
- Load: one `CreateStandardAudioPath(DMUS_APATH_DYNAMIC_STEREO, or DYNAMIC_3D for kind 2,
  64, TRUE)` per sound. Then Loader `GetObject` (desc 0x402 CLASS|MEMORY, dwSize 0x350) or
  `LoadObjectFromFile` (+0x38, after `SetSearchDirectory` +0x14), `SetParam(GUID at
  [0x589a80])`, then `Download(perf)`.
- Play: `SetRepeats(loop ? -1 : 0)` and `PlaySegmentEx(seg, 0, 0, 0x4000` (background)
  or `0x80` (secondary)`, 0, 0, &state, 0, path)`; the state is released at once.
  Stop is `StopEx(seg, 0, 0, 0)`, the playing check `IsPlaying(seg, 0)`, volume
  AudioPath `SetVolume` (+0x14). Master volume and tempo go through `SetGlobalParam`.
- Pan, `0x48a26b`: `GetObjectInPath(DMUS_PCHANNEL_ALL, DMUS_PATH_BUFFER, 0,
  GUID_All_Objects, 0, IID_IDirectSoundBuffer8 @0x48a318)`, then `SetPan` (+0x40) and
  `Release`. Every sound runs it once at load with pan 0.
- Not reached yet (all fail-fast):
  - `0x48a32c` calls `SetFX` (+0x54);
  - the 3D functions use the IDirectSound3DBuffer `SetPosition` +0x4c, `SetVelocity` +0x50,
    `SetMinDistance` +0x44 and `SetMaxDistance` +0x40;
  - `GetObjectInPath` for any interface other than IDirectSoundBuffer/8.

### Is it interpreter-bound? Not by a dispatch loop

Measured with `--handler-hist --handler-hist-thread=0 --handler-hist-start=62000
--handler-hist-stop=70000`, with arrow/jump input in the room. The window holds 3.59M
block entries and 11.8M ops (3.28 ops per block). The JSON keeps the top 400 blocks, which
cover 97.1% of entries, and **every one of them is in the exe** (the Delphi runner); no DLL
block made the list.

`tools/hot-loop-census.js` regions:

| Region | Share | What it is |
|---|---|---|
| `0x405988..0x405dd1` | 15.4% | Delphi RTL record finalize/copy. `0x405a58` walks a type-info field table, calling `0x405aa4` per field (GML value records). |
| `0x4aec28..0x4aec61` | 13.4% | Bounds-checked list getters. `0x4aec50` is "instance by index" (`[eax+edx*4+0x20]`, 0..7 guard at `0x4aec28`). |
| `0x54076e..0x5409b4` | 6.7% | Per-instance step prologue: copies x/y to xprevious/yprevious (+0x58..0x64 → +0x78..0x84) for every instance. |
| `0x4d7d94..0x4d7dcc` | 6.4% | Collision scan over all instances (solid flag +0xd1, test `0x4ae7c4`). |
| `0x4c07a7..0x4c0869` | 5.1% | Per-instance event code (x87 math, `0x4b198c` event-exists test). |
| `0x52b3d4..0x52b864` | 5.0% | SEH-framed GML value/expression helper (type tag 8 check at `0x52b403`). |

GM7 has no bytecode dispatch loop: GML runs as a tree walk spread over many Delphi
functions. Its time goes to per-instance engine loops and RTL value-record management,
not to one hot `jmp [table+reg*4]`. It is a benchmark for call/return-heavy Delphi
code (the uop icall/ret path), not for an interpreter fold. Evidence:
`scratch/runs/20261124-dmusic-wave/` (`hist-62000-70000.json`, `hot-loop-census.txt`,
`disasm-hot.txt`, `run6.log`).

### Room size and Present (448x448 room, 640x480 window)

`metrojd_gm7.exe` creates its D3D8 device windowed (`0x4a3a7b`): back buffer = the
desktop mode (640x480), SwapEffect COPY, `hDeviceWindow` 0 (focus window, the 640x480
`TRunnerForm` 0x10019). The room is 448x448: `0x4a3f80` stores the view size in
`[0x587a68]`/`[0x587a6c]` and sets a 448x448 viewport. Each frame `0x4a42d4` presents
source `(0,0,[0x587a68],[0x587a6c])` onto a destination from `0x49d47c`, which
aspect-fits the room into the client when the scale double `[0x587a04]` is negative
(-0.01 here): `(80,0,560,480)`. Read with `--break=0x4a437a` (the instruction after the
Present call): the rects sit at ESP+0x10 and ESP+0x20.

The live window was already right: the ring stretches the source onto the
destination (`$d9g_present`). Only the CLI `--png` was wrong. It showed the room in the
top-left 448x448 and the rest black. `d3d9_gps_sync_front` read the back buffer back and
re-presented it whole at 0,0, and the capture then picked that raw back-buffer DIB.
Fixed 2026-11-24: `$d9g_present` records whether a Present was *placed* (source
sub-rect, destination offset or stretch; `d9g_mem+2956`, export
`d3d9_gps_present_placed`). A placed capture leaves the ring frame on the window
(stat 70), and `test/run.js` then captures the screen instead of a DX slot. Test:
case 5 of `test/test-d3d9-gps-present-stretch.js`. Evidence:
`scratch/runs/20261124-metrojd-width/` (`before.png` raw DIB, `before-canvas.png`
raw buffer laid over the left 80 px, `before-mid.png` the live window, `after.png`).

## More GM5/GM7 runners for the Delphi arm D corpus (2026-11-25)

Every Game Maker 5.3A and 7 runner links the Delphi 6-7 System unit, so all five
fold-bench arm D helpers (`_LStrClr`, `_LStrAsg`, `_FinalizeRecord`,
`_FinalizeArray`, `_CopyRecord`) match their signatures exactly
(`node tools/delphi-detect.js PATH`). The added samples, with provenance in
`test/binaries/SOURCES.md` under "Delphi corpus": Remar's Castle of Elite,
Herocore, Hero and Retrobattle, each in GM5 and GM7; Seiklus 1.7; and Robo-Logan
Quick Draw (GM7, CC0). Run them with every file in the game directory mounted
(`--vfs-include=*`, or `--app=` for the registered GM5 ids), because the runners
load fmod/jbfmod or Audiere with LoadLibrary.

- GM5 (`castle_gm5`, `herocore_gm5`, `hero_gm5`, `retrobattle_gm5`, `seiklus`)
  reaches its window and loading screen. The runner then shows "Unexpected error
  occured when running the game", which is open.
- GM7 Remar games crash between batch 26K and 73K. Herocore's crash is a
  `jmp [0x5fa3f4]` (the `GlobalFree` IAT slot) that lands in heap data. Not
  investigated.
- Robo-Logan stops on `UNIMPLEMENTED API: <ord>` at batch 22049 (EIP 0x489865, a
  COM vtable call).
- With `--branch-clock` at 20000 batches, arm D on and off produce identical API
  counts and end frames for all nine GM samples. Arm D's native-call count ranges
  from 6.8K to 20.6K. `_CopyRecord` is 0 native in every one of these runs,
  against 286 in Spelunky (GM8). The cause is not investigated. Evidence:
  `scratch/runs/20261125-delphi-corpus/`.

## GM7 crash root cause and fixes (2026-11-25, run 20261125-delphi-corpus-fixes)

- **The GM7 Remar crash was VirtualAlloc, not GM7.** Delphi's memory manager
  reserves 1MB regions and grows one by calling `VirtualAlloc(end, 1MB,
  MEM_RESERVE)` at the address just past it, merging on success. Our handler
  accepted a fixed MEM_RESERVE even when that address was already allocated.
  `MakeObjectInstance` had committed its 4KB window-procedure thunk page
  exactly there (`0x0c3f0000` in Herocore/Castle), so the allocator handed the
  thunk page out, sprite data was copied over it (writer EIP `0x41d223`), and
  the next message sent to a form (from SetWindowPos) jumped to
  `0x0c3f0eaa` and executed pixels. It reproduces deterministically with
  `--no-delphi-fold` (batch 33785 in Herocore); with the fold on, only the
  timing changes. A fixed MEM_RESERVE now fails with ERROR_INVALID_ADDRESS when
  any page of the range is owned (`$virtual_reserve_at`, 10-helpers.wat). Seven
  Minutes' "runtime-generated code at 0x0c3f0e.." row above has the same
  signature; it has not been re-run yet.
- After the fix: Castle GM7 reaches its title screen ("Press F1 for help /
  Enter to start", ~408K batches with `--no-uop`). Herocore GM7 stays on the
  Remar splash for 1.78M batches without crashing. Its loader is
  `_LStrCmp`-heavy, at `0x4053b4`. Hero GM7 shows its title art.
- Hero GM7 loads XeAudiere.dll, which loads Audiere.dll; both are UPX-packed.
  Audiere's stub resolves RPCRT4 `UuidFromStringA` and fails
  DLL_PROCESS_ATTACH when GetProcAddress returns 0. That API is now
  implemented. The "Error Messages" window in the log is GM's hidden error
  form (style `0x86C80000`, no WS_VISIBLE), created at every start.
- With the uop tier on, GM7 loading is about 4x slower than `--no-uop`. Castle
  is still on LOADING after 183K batches. This is reported to the uop-opt
  owner. **Diagnosed 2026-11-26** (run 20261126-delphi-corpus-fixes-2
  `gm7uop/`; counts only, no uop source touched). All arms use
  `--branch-clock` and reach identical API counts (5,367,414 at 200K
  batches), so they are comparable. The "4x" came from runs on the
  historical clock.

  | Castle GM7, batches | `--no-uop` | uop (default) | uop `--uop-reguard-span=4096` |
  |---|---|---|---|
  | 0-60K | 6.0s | 5.4s | |
  | 0-150K | 12.1s | 10.2s | |
  | 0-200K | 18.6s | 28.7s | **12.6s** |

  The loss is all in 150K-200K: 18.5s with uop against 6.5s without. The
  cause is the widened re-guard (`$uop_reguard_wide`, 64KB default). Counts at
  200K:
  - 10.7M enters, 12.0 blocks per enter.
  - 13.5M re-guards proved 183M pages, 13.6 pages each.
  - With the one-page span, 18.2M re-guards prove 18.2M pages: 10x fewer
    page proofs for 35% more re-guards.

  `--uop-win-census`:
  - 92% of re-guards are sparse (Delphi MM's VirtualAlloc heap; 44 map
    records, 92% of reservations one affine run).
  - Only 19.6% follow on into the next page. Most are first touches after
    the per-enter window reset.

  The hot programs are short Delphi RTL heads that run 4-7 blocks per enter,
  each ~70K enters by 200K: `_LStrCmp` `0x4053b4`, `0x4023a4`, `0x402200`,
  `0x40520c`, `0x4050a8`. So a 16-page proof is paid on almost every enter and
  discarded a few blocks later.

  Other counts are not the cause:
  - Compile churn is 238 repeat compiles of 1065 (22%; 51 from verdict-map
    aliasing) with 9 flushes.
  - No code-write kills (0 retiring guest writes in both arms).
  - The Delphi fold counts are identical between arms.

  Proposed fix, for the uop owner (07d):
  - Widen lazily. Prove one page on the first re-guard of a window after an
    enter's reset, and widen only on the second miss of the same slot within
    the enter. The 19.6% next-page streams still get the 64KB window.
  - Or prove the sparse 64KB block with the single bulk `$g2w_affine_span`
    (100% ok here) plus the 16-bit code-page bitmap load, rather than per
    page.

  Either should be A/B'd on Diablo and Moorhuhn 3, where widening was
  measured as a win.
- `_CopyRecord` native=0: the routine *is* called (Herocore GM7: 0 native,
  185180 fallback before the fix; 0/288 after it). It falls back on every call
  because `tools/delphi-detect.js` reports `move=0`: these runners' System.Move
  is not the FILD/FISTP form `$d_move_form` checks. A record whose string field
  is not at offset 0 needs that Move for its leading bytes. This is signature
  variance in Move, not in `_CopyRecord`; the fold is unchanged.
- **GM5 "Unexpected error" was GetObjectA.** The runner builds each sprite as
  a TBitmap over a DIB section (`CreateDIBSection` 24bpp), saves it to a
  TMemoryStream, and loads it back. Delphi's `TBitmap` takes the
  BITMAPINFOHEADER it saves from `GetObject(h, sizeof(DIBSECTION))`'s
  `dsBmih`. We answered 24 (BITMAP only), so the saved stream was "BM", a
  bfSize, and a zero info header. `ReadDIB` (castle gm5 `0x427319`,
  `cmp word [ebx+0xc],1`, biPlanes) raised through `0x422530` / `0x422518`,
  and the runner turned that into the generic box. GetObjectA now fills the
  84-byte DIBSECTION for a DIB section (`$gdi_bitmap_write_object`). Castle
  GM5 then reaches its game window ("Castle of Elite - F4 for fullscreen")
  with no exception in 496K batches. The client area was black in that
  capture; see the next item.
- **GM5 black client area was the DirectDraw DC's default clip** (2026-11-26,
  run 20261126-delphi-corpus-fixes-2 `castle5/`). The play loop is plain
  DDraw at 32bpp: tiles BltFast onto a 480x480 back surface, one Blt to the
  primary. Every source surface was a single colour (plain ones all zero).
  Each sprite reaches its surface at batch ~374795 through: 24bpp DIB
  section -> `StretchBlt` into a screen-compatible DDB (after `PatBlt`
  WHITENESS) -> `IDirectDrawSurface::GetDC` -> TCanvas selects font/pen/brush
  and calls `IntersectClipRect(dc, 0, 0, w, h)` -> `StretchBlt` SRCCOPY ->
  `ReleaseDC`. `$gdi_dc_target_size` had no case for the `0x200000+slot`
  surface DCs, so their default clip was 0x0. IntersectClipRect returned
  NULLREGION (1, which reads like TRUE in an API trace), and every later blit
  returned 1 without writing a pixel. The surface DC now reports the surface's
  w/h (`test/test-directdraw-gdi-clip.js`). A colour-keyed surface kept its
  single `Blt` colour fill, which is why those looked "filled".

## Castle of Elite GM5 benchmark gameplay route (branch clock, 2026-11-30)

Route-finder rtd (`scratch/runs/20261130-bench-more-apps/routes/rtd.json`).
The old 320000-batch route at the default `--batch-size=1000` ends during
loading. At `--batch-size=100000 --branch-clock` the game window appears at
~3800, the title ("Enter to start, Esc to quit") at ~4000; Enter (4100) opens
Select level; a click on Easy 1 at screen 160,122 (mousemove 4400, mousedown
4402, mouseup 4406) enters "1-1: The basics" by 4450. Route: 5300 batches,
window 4600:5300, cycles every 120 batches from 4500 to 5400 (so input runs
to the end) of Right 40 (Up at +10), Left 40 (Up at +60), left click at 250,230
(+95, places a brick while a brick symbol is held) and right click there
(+107, destroys it).

Frames: 4605 a freshly placed red brick, player at the left door, two brick
symbols on the floor; 4950 player at the left wall, symbols taken; 5230
player a step right of the door; end player mid-jump right of the door. Exact
across D x2, `--uop-opt=0x6ffdb7 --no-fpu-direct`, `--uop-opt=0xffdb7`: Stats
`10337917 API calls, 5300 batches`, window blocks 274819973, end sha256
`322cf607eeb48a4a...`. Box (loaded) user: window 23.6-26.0 s, run wall
67-74 s (loading is ~40 s of it).

## castle_gm5 as the second GM interpreter sample (2026-12-08)

Run `20261208-interp-eval`, `docs/uop-tier-design.md` §31.

- Route: `--app=castle_gm5 --batch-size=100000`, window 4600–5300.
- The GM5 runner's GML eval (`0x4b6b18`) is the same code as GM8's
  (Spelunky `0x52786c`), and the Delphi RTL record helpers sit at
  `0x405e4c`/`0x405be8`.
- In that window, 44.9% of insns are threaded, which is 49.7% of self CPU.
- FinalizeArray fold fallback is 14%.
- The hottest AST page is rewritten 17.5k times in 700 batches with no byte
  change, so page write stamps cannot guard data-specialized traces here.

## GM corpus growth: Locomalito + Iji (2026-12-14)

Eleven more Game Maker games, all local-only apps in `lib/apps.js` (after
`seiklus`); downloads, hashes and terms in `test/binaries/SOURCES.md`, "Game
Maker corpus 2026-12-14". Runner versions come from `tools/gm-version.js`
(data magic / data.win GEN8) and `tools/delphi-detect.js` (Delphi RTL
generation: GM 6-7 link Delphi 6-7, GM8.0 Delphi 2005-2007, GM8.1 Delphi
2009+ Unicode). Run each with:

```
node test/run.js --app=ID --headless-gl --quiet-api --stuck-after=0 \
  --batch-size=100000 --max-batches=100000 --max-seconds=50 --no-close --png=out.png
```

(`--max-batches` matters: without it run.js stops at 200 batches.) Evidence:
`scratch/runs/20261214-gm-hunt/` (one log and PNG per app; `*.r2.log` are the
reruns after the two manifest fixes below).

| App id | Game | Author | Runner | Licence | Size (zip) | Result (50 s headless) |
|---|---|---|---|---|---|---|
| `eightbit_killer_gm7` | 8bit Killer 1.2 (2008) | Locomalito | GM7.0 | CC BY-NC-ND 4.0 | 16.3 MB | intro: story text ("This is the story of their final mission") |
| `iji_gm7` | Iji 1.7.2 (2008/2022) | Daniel Remar | GM7.0 | freeware, no bundling/sale | 46.8 MB | loading screen at 8.8K batches, no error; needs `bigMemory`. Loading really ends at ~56.5K batches (about 5 min on a box) and needs `--headless-gl` for its D3D8 device: see "Unblocking Hydorah, Verminest, Iji" |
| `viriax_gm8` | Viriax (2011) | Locomalito | GM8.0 | CC BY-NC-ND 4.0 | 2.7 MB | title screen |
| `efmb_gm81` | Endless Forms Most Beautiful (2012) | Locomalito (remake of Dave Hughes) | GM8.1 | CC BY-NC-ND 4.0 | 24.2 MB | title attract ("Press Enter", bonus-item page) |
| `hydorah` | Hydorah 1.1 (2010) | Locomalito | GM8.1 | CC BY-NC-ND 4.0 | 86.3 MB | was blocked at batch ~10045 (`DLL initializer did not return`); fixed 2026-12-15, plays: see "Unblocking Hydorah, Verminest, Iji" below |
| `verminest_gm81` | They Came from Verminest (2012) | Locomalito | GM8.1 | CC BY-NC-ND 4.0 | 21.2 MB | was blocked at batch 5608 on `<ord>`, really `IDirectSoundBuffer8::SetFX`; fixed 2026-12-15, plays: see below |
| `verminian_trap_gms1` | Verminian Trap (2013) | Locomalito | GMS 1.x (bc 13) | CC BY-NC-ND 4.0 | 4.0 MB | title screen |
| `gaurodan` | Gaurodan (2013 build, 2014) | Locomalito | GMS 1.x (bc 14) | CC BY-NC-ND 4.0 | 31.3 MB | intro cutscene (news report) |
| `maldita_castilla` | Maldita Castilla (2015 cabinet build) | Locomalito | GMS 1.x (bc 14) | CC BY-NC-ND 4.0 | 48.5 MB | intro story (Moura panel) |
| `abbaye_des_morts_gms1` | L'Abbaye des Morts 1.2 (2010/2015) | Locomalito | GMS 1.x (bc 14) | CC BY 4.0 | 3.6 MB | title screen ("[Space] start game") |
| `curse_of_issyos` | The Curse of Issyos (2015) | Locomalito | GMS 1.x (bc 15) | CC BY-NC-ND 4.0 | 53.4 MB | title screen ("Press fire") |

Two manifest fixes found on the way:

- **GMS1 needs the real `D3DX9_43.dll`.** With the DLL only mounted as a file,
  the import resolves to our WAT stub and every GMS1 runner stops at batch
  3-6 on `UNIMPLEMENTED API: D3DXCreateTextureFromFileInMemoryEx`. Loading
  the shipped DLL through `dlls:` (as `spelunky_classic_hd` does) fixes all
  five.
- **Iji needs `bigMemory`.** At 512 MB the runner's 1 MB heap grow during
  loading fails (`[heap] OOM: 1048576 bytes ... sparse arena: reserved range
  could not be committed`, eip 0x4077b4) and it shows "Failed to load the game
  data. File seems corrupted." (Remar's FAQ blames the Print Spooler for the
  same message on real Windows: address-space pressure.)

Throughput note, not a measurement: the Delphi runners ran 43-193 batches/s
at `--batch-size=100000`, the GMS1 runners 12-25, during loading/title.
Not checked yet: input into gameplay for most of these. Hydorah's DLL and
KERNEL32#18 are answered in the next section.

## Unblocking Hydorah, Verminest, Iji (2026-12-15, run 20261215-gm-unblock)

Evidence: `scratch/runs/20261215-gm-unblock/` (logs, PNGs, `result.json`).
Headless throughput figures below are laptop smoke numbers, not
measurements.

**Verminest: "KERNEL32#18" was a COM method.** Win98 KERNEL32 ordinal 18 is
`GetProcessDword`; Verminest imports it but never calls it. The crash
message listed every unresolved ordinal import because COM methods dispatch
through the same `<ord>` name. The call at 0x512772, `call [eax+0x54]`, is
`IDirectSoundBuffer8::SetFX` on a DirectMusic audiopath buffer. GM8.1's
`sound_effect_set` (exe 0x5124e8) calls it for every sound at load, with
mask bits 1 chorus, 2 echo, 4 flanger, 8 gargle, 0x10 Waves reverb,
0x20 compressor, 0x40 ParamEq. Fixes:

- `crash_unimplemented` on `<ord>` now prints `dispatched as: NAME (api #id)`
  (new export `get_ord_api_id`), so COM methods are named.
- SetFX is implemented (`src/09a7m-directmusic.wat`). It handles the nine
  standard DSFX GUIDs and stores the chain on the audiopath. The host
  (`voice_set_fx`, `lib/host-audio.js`) splices one Web Audio stage per
  effect, at DSFX default parameters, between the voice gain and its panner.
  Snapshots keep the chain. Tests: `test/test-directmusic-wave-segments.js`,
  `test/test-dsfx-voice-chain.js`.

Result: title, then "START" stage, then the ship moves and fires (left + Z),
at about 17.5K batches.

**Hydorah: `saudio.dll` carries its relocation table twice.** The GM8.1
extension loader writes `saudio.dll` (MinGW, preferred base 0x6a380000,
19 exports) to `C:\windows\temp\gm_ttt_*\temp434\` and loads it. Its
`.reloc` holds the same four blocks twice (0x2c0 bytes, 157 unique fixups,
each listed twice). Windows maps the DLL at its free preferred base and never
applies the table. We always rebase, so the delta was added twice. The
constructor list at +0x3180 then pointed into nothing, and
`DllMainCRTStartup` returned to EIP 0 with the wrong ESP.

Fix: `$process_relocations` applies a byte-identical repeated block once
(`$reloc_block_repeats`; test in `test/test-pe-section-bounds.js`).

The next stop was a DirectMusic WAVE segment in MS-ADPCM (tag 2, 44.1 kHz
mono, nBlockAlign 1024). `$dm_wave_record` now decodes MS-ADPCM and IMA ADPCM
to 16-bit PCM through the ACM codecs' block decoders (`$dm_wave_adpcm`).
Other compressed tags still crash.

Result: loading bar, then the title "PRESS ENTER" at about 20K batches, then
the menu, the Gate 08 launch cutscene, and gameplay ("OUTER WALL", the ship
steered down). A title snapshot saved at batch 19800 makes reruns quick.

**Iji: slow, not stuck.** The run was measured on a Boat box, alone (two
2.4 GB iji runs on the 8 GB box get one OOM-killed), with `--batch-size=100000`.
Loading ends at batch ~56.5K, about 5.3 min at 177-181 batches/s. Every
batch before that spends its full block budget, and VirtualAlloc commits keep
growing, so the game is working, not waiting.

Most of the load time is GML compile-time identifier classification:
0x51e18c, called once per identifier, asks several "find resource by name"
functions in turn (0x4b1324 objects, 0x4a83a8, 0x4a9424, 0x48b7xx, 0x52cf5x,
...). Each one walks every slot of its table with a `LStrCmp` (0x4053b4) and
does not stop at the first match. That makes loading O(identifiers × resources).
The Delphi memory manager (0x401cxx, 0x402xxx) is the other hot spot. The
Delphi fold covers neither `LStrCmp` nor these loops. A fold for this
"find by name" idiom is the obvious speed-up, but it is not done here.

At the 50 s cap the game was only part-way through that load. Once loading
finished, a run without `--headless-gl` ended on "Failed to initialize
drawing surfaces". The cause is `IDirect3D8::CreateDevice` (0x4a3aea and
0x4a3b1b, `call [eax+0x3c]` on the IDirect3D8 at [0x587a60]): it fails when
no GL executor is open (`[d3d9-gps] opens=1 dead=1`). That is the CLI
environment, not a bug. With `--headless-gl` the device comes up, and the
"Press Enter to run Iji in fullscreen mode / Escape for windowed" screen
appears at batch ~57.5K (`iji/ijg-60000.png`).

Route to gameplay, from a snapshot saved at batch 58000 on that screen
(`--snapshot-save=58000+4000:iji-choice.wasnap`; 903 MB, so it stays on the
box). Escape (windowed) at 58200 gives the main menu (`ijk-59000`). Enter at
60010 gives Select Difficulty (`ijk-60500`), and Enter at 61010 picks Normal
and starts the intro dialogue. Enter every 250 batches from 62010 to 76000
plays the dialogue through to the first sector (`ijn-77000`, HUD, shotgun).
Right held 77000-78200 walks Iji to the next room, where the "Press Z to
kick" tutorial text shows (`ijn-78000`). Left held 78300-79000 walks her back
(`ijn-79000`). Box throughput from the snapshot was 346-422 batches/s
(smoke, not a measurement).


## Seven-game GM desktop sweep (2026-12-14, run 20261214T2255Z-gm-sweep)

Run on origin/main 8aa551388. The worktree had main's untracked
`test/binaries/dlls` linked in. Without them, jbfmod.dll's DllMain returns
FALSE, GM shows an Error box, and the guest exits at batch ~4170. That may
be the same artifact as the earlier perf-suite "guest exited at batch 4123".

**Load time ("GM stuck loading" on :8080): slow but progressing, not a
hang.** Delphi's memory manager wraps each GetMem/FreeMem in
Enter/LeaveCriticalSection (callers exe+0x4021b4/0x4022df).

- Before 9386c2258, every `cs_released` was a sync broker RPC. Measured on
  6f13283c5, castle_gm5: 1.01M of 1.13M sync RPCs were `cs_released`. The
  main Worker waited in RPC for 73% of its slice, and the run reached 81M
  blocks in 40 s.
- After 9386c2258, sync RPCs are about 24K. Castle shows its title in about
  37 s, at about 4.5x the earlier block rate.
- The remaining load time is guest CPU. In headless, batches 100-3700:
  - Delphi SysGetMem/FreeMem plus CS: 23.5%
  - LStrClr/LStrAsg (0x405138..): 15.8%
  - IAT jmp thunk 0x4013d4: 11.4%
  - _LStrCmp 0x405544: 11.0%
  - SEH finally: 4.1%
  - Move: 3.6%
- Browser time to the playable route, in seconds: castle 36, herocore 91,
  hero 21, retrobattle 19, seiklus 28, metrojd 11, spelunky_hd 16.
  Herocore needs about 1.4G blocks before its first window, all of it
  guest CPU.
- A :8080 page that still looks stuck is serving a build without 9386c2258
  or a cached page.

**Room speed.** I read it with `scripts/gm-rooms.js`, from the .gmd room
records and from the data.win ROOM chunk:

- castle, hero and herocore: 40
- retrobattle: 30
- Spelunky HD: 30, in all 33 rooms
- seiklus and metrojd have no source to read. Both hold a 30 fps cap at low
  guest load.

**Measurements.** Headful Chromium, Threads mode, `?debug&perf`, quiet laptop
(load1 7-14), 45-50 s of scripted play. "Guest ms/s" is the main Worker's
slice time.

| game | runner | reaches (headless png) | fps med/p10 | room | speed | guest ms/s | licence | verdict |
|---|---|---|---|---|---|---|---|---|
| castle_gm5 | GM5 DDraw | 1-1 | 39.1/37.4 | 40 | 98% | 614 | Remar: free, no redistribution grant; sources CC-like, no ads/sale | borderline |
| herocore_gm5 | GM5 DDraw | game (91 s load) | 38.2/36.8 | 40 | 95% | 660 | Remar, as castle | borderline (load time) |
| hero_gm5 | GM5 DDraw | room 1 | 39.5/39.1 | 40 | 99% | 394 | Remar, as castle | desktop-ready |
| retrobattle_gm5 | GM5 DDraw | stage 01 | 29.1/25.7 | 30 | 97% | 785 | Remar, as castle | borderline (p10, crop) |
| seiklus | GM5 DDraw | meadow | 30.0/29.5 | 30? | 100% | 124 | free copy, no modify/sell; no licence on archive.org | desktop-ready |
| metrojd_gm7 | GM7 D3D8 (GL) | room "10" | 30.0/29.5 | 30? | 100% | 377 | none stated; local only | desktop-ready |
| spelunky_classic_hd | GMS1.4 D3D9 | 1-1 (browser), tutorial (headless) | 22.9/18.9 | 30 | 76% | 928 (saturated) | Spelunky User License 1.1b, non-commercial OK | blocked by speed |

**Blockers and quirks.**

- **retrobattle_gm5.** Its 800x600 window is cropped by the browser desktop
  in windowed mode. This is for win-fit. Enter selects 800x600 fullscreen,
  which works.
- **castle_gm5.** Its 480x480 client area plus caption is cropped at the
  bottom by the 640x480 headless desktop. The browser desktop fits it.
- **seiklus.** It switches to 1024x768 fullscreen with a letterboxed
  640x480 view.
- **spelunky_classic_hd.**
  - Rate: the guest thread is saturated at 40.5 ms per present. On a
    loaded laptop (load 37-47) it falls to 9.1/7.3 fps.
  - Getting into 1-1: Up is ignored when the player stands at the right
    edge of the START door. Walk left, nudge Left 250 ms, then hold Up.
    This is the first browser run that reached 1-1
    (`spelunky_classic_hd/quiet2/q-play-end.png`).
- **GM fold counters.** The GM8 folds line-scan, point-scan, event-pass and
  object-filter are all 0 on GM5 and GM7. Only varscan, inst and
  record-arrays fire.
- No crash and no unimplemented API appeared in any of the seven games.

**Comparison with earlier notes.** No browser fps was recorded before for
these games. GM5 was failing with "Unexpected error" on 11-25 and was fixed
on 11-26. The 12-08 castle profile was 44.9% threaded. Spelunky Classic
(GM8) runs at 59.5 presents/s for 30 steps in the 12-14 fps-sweep, while
the GMS1.4 HD port is the slow one.

**Evidence** is in `scratch/runs/20261214T2255Z-gm-sweep/`:

- `<app>/h-*.png` for headless runs
- `<app>/quiet/` for the browser fps samples and pngs
- `castle_gm5/load-hist*` and `load-hotloops.txt` for the load profile
- `castle_gm5/webc` for the RPC census before 9386c2258

## Retrobattle (retrobattle_gm5) frame cost (2026-12-14, run 20261215T0112Z-gm-perf)

- Room speed is 30 in all 44 rooms (`retrobattle.gmd`).
- Frame loop (gm5.exe): the time read at 0x4cb190 uses QPC (0x407688) through
  fild/fdiv/fmul, with a GetTickCount fallback. It waits in
  WaitForSingleObject on an event for the rest of the frame (ret 0x4cb28f),
  then spins on QPC to the deadline. Per frame: one Blt back->primary, one
  colour-fill Blt, ~148 BltFast.
- Headless box (branch clock, snapshot at 5500, window 5600..8600): ~1029 frames,
  ~289k blocks and ~6.7 ms CPU per frame. It is guest-CPU bound:
  `$uop_fast` 47%, `$uop_run` 17%, BltFast host 0.5%. The generic µop levers
  are the castle_gm5 census (uop-tier §57).
- Box headless Chrome (software): Threads 23.7-29.6 presents/s, coop
  27.9 presents/s with the main thread ~28% busy. 30 is not reached even with
  idle CPU; that points at the event-wait-then-spin pacing (open).
- Threads mode sync RPCs per gameplay second: reg_open_key 602/s (54 ms/s)
  and get_thread_locale 903/s (46 ms/s). Delphi's GetLocaleInfo/GetThreadLocale
  wrappers, called per number conversion, cause both.
  - get_thread_locale is now answered in the guest Worker from a per-tid cache.
    A thread's locale changes only by its own SetThreadLocale, which drops the
    entry (lib/guest-rpc.js). Box Chrome: 16048 -> 1 sync calls in 30 s,
    rpcWait 4.8 -> 3.8 s.
  - reg_open_key of the missing HKCU\Control Panel\International from
    `$locale_read_override` (src/09a0-handlers-base.wat) on every
    LOCALE_SDECIMAL/STHOUSAND query is now answered in the Worker while the
    page's registry/INI store write generation (SLOT.REG_GEN, bumped by every
    store write from any thread, process or tab) has not moved. Box Chrome
    gameplay: 242.8 -> 0 calls/s, main Worker rpcWait 121 -> 32 ms/s
    ([worker-sync-rpc-census-20261215.md](worker-sync-rpc-census-20261215.md)).
- The owner's "low fps" report came while the laptop was at load 50-120. On
  the box the game keeps ~28-30 fps.
- Quiet-laptop browser check (2026-12-14, run 20261215-browser-pass,
  M1 Chrome headful, Threads, gm-sweep `quiet-run.js` route, 2 holds, load
  3.8-6): 29.5 / 29.05 fps (median / p10) in both holds, which is full
  speed for room speed 30. The guest main Worker used 590-612 ms/s, so it
  has headroom. rpcWait was still 30 ms/s (the reg_open_key above). The low
  fps was the loaded laptop, not the game.

## Popular freeware/demo batch (2026-12-29, run 20261229-gm-popular)

Twelve popular Game Maker titles, registered `localOnly` in `lib/apps.js`;
sources and terms are in `test/binaries/SOURCES.md`. All runs are
headless on a cloud box (`--d3d9-gps=software`), not a browser, and say nothing
about fps. "Moves" means held direction keys moved the player between frames.

| App | Reached | Route |
|---|---|---|
| `undertale_demo_gm8` | Moves in the first room | Z / arrows through name entry |
| `untitled_story_gm7` | Moves, leaves the nest | Enter: mode, slot; type a name (WM_CHAR); Enter |
| `jumper_gm`, `jumper_two_gm5` | Moves | title, then arrows |
| `jumper_three_gm7` | Moves in Sector 1 | name needs `keypress`; several S presses pass the level card |
| `karoshi_gm7`, `karoshi2_gm7` | Moves | title, then arrows |
| `garden_gnome_carnage_gm7` | Moves | title, then arrows |
| `princess_remedy` | Moves | dialogue advances with Z/Space, not Enter; extra presses restart it |
| `hyper_princess_pitch` | First room and controls shown | Enter x4 through the intro |
| `karoshi_factory_gm7` | Moves in level 1 | N starts a new game; Z jumps |
| `flail_gm7` | Stage 1-1 loads | 4-letter name by `keypress`, Enter, RIGHT LEFT UP DOWN JUMP FLY CANCEL keys, Enter x4; play icon is 5 right, zone 1 is Down |

Emulator fixes that came out of it:

- **INI flush.** GM's `ini_close` ends with
  `WritePrivateProfileStringA(NULL, NULL, NULL, file)`. We created an empty
  file, and An Untitled Story then reported "Record File Corrupt". An all-NULL
  call now returns 0 and touches nothing.
- **Negative client area.** A GM7 window is born 0x0 and clamped to the
  112x27 minimum, one pixel shorter than our 28px frame. The client height came
  out as -1, read back as 65535, and the game centred itself off screen.
  `$defwndproc_do_nccalcsize` now never goes below an empty client.
- **Present to another window.** GM7 passes its form's current HWND as
  `hDestWindowOverride` on every `Present`. Delphi destroys and recreates that
  window when the form goes borderless, and we kept drawing to the destroyed
  one: the game ran, the screen was black. `$d9g_present` now honours it.
- **FLaiL audio.** The WAT BASS has no compressed streams. The row loads the
  game's own `bass.dll` through `dlls:`.
- Also DirectMusic GSM segments, `waveInMessage` and D3D8 `CopyRects`
  read-back.
- **Karoshi, "Failed to initialize drawing surfaces" (browser only).** The game
  holds about 60 MB of GDI bitmaps when it creates its D3D8 device. The 63 MB
  DIB arena had 242 contiguous pages left and a 640x480x4 back buffer needs
  300, so `CreateDevice` returned out of video memory.
  `$d3d9_create_surface` now retries from the heap, as GDI bitmaps and
  DirectDraw surfaces already did (`test-d3d8-device-full-dib-arena.js`).
- **An Untitled Story drew outside its window.** WebGL frames now show only the
  part the game presents.

Open:

- GM's own "Error Messages" window comes up black although its paint calls run.
- FLaiL crashes on exit after such an error (a call through a freed object).
- On a 640x480 desktop An Untitled Story puts its own caption at y=-24: it
  centres a 508px window on 480 lines. That is the game's arithmetic.
- An end-of-run `--png` reads the D3D back buffer, not the screen, so it hid
  the black-window bug above. Check `--input=B:png:F` or `--png-canvas`.
- `test-d3d9-gps-caps` and `test-d3d9-state-guard` fail on unmodified main
  6e0940260 as well.

### Browser fps and CPU (2026-12-30, run 20261229-gm-popular-fps)

Headful Chrome on an M1 laptop with its real GPU, one game at a time, 20 s of
held movement keys, each checked by screenshot to be in play. "Thread" is the
CPU use of the renderer thread that runs the guest. "Own cap" is presents per
guest second with surplus CPU, headless; a "~" marks a cap only inferred from a
flat reading. Load average was 2-6 except where noted.

| App | Median fps | p10 | Own cap | Thread | Verdict |
|---|---|---|---|---|---|
| `karoshi_gm7` | 60 | 59 | ~60 | 66% | at cap |
| `karoshi2_gm7` | 60 | 59 | 60 | 75% | at cap |
| `karoshi_factory_gm7` (load 15-18) | 60 | 58 | 60 | 72% | at cap |
| `undertale_demo_gm8` | 60 | 59 | ~60 | 23% | at cap |
| `jumper_three_gm7` | 54 | 53 | 60 | 99% | CPU |
| `flail_gm7` | 53 | 50 | not measured | 99% | CPU |
| `hyper_princess_pitch` | 38 | 34 | not measured | 75% | not CPU; may be a 40 fps cap |
| `jumper_gm` | 30 | 30 | ~30 | 67% | at cap |
| `jumper_two_gm5` | 30 | 30 | ~30 | 53% | at cap |
| `princess_remedy` | 30 | 30 | ~30 | 32% | at cap |
| `garden_gnome_carnage_gm7` | 30 | 30 | 30 | 80% | at cap |
| `untitled_story_gm7` (load 44-62) | 30 | 30 | ~30 | 27% | at cap |

Readings taken the day before under load 20-150 put Karoshi 2.0, Garden Gnome
Carnage, Jumper Three and Hyper Princess Pitch 12-60% lower, with the thread at
94-99%, so all four looked CPU bound. Only Jumper Three still does.
Do not judge a cap from a loaded machine. The key routes are in the run's
`scripts/gm-fps.js`. Run it under `caffeinate`: idle sleep spoils a reading.

### Where the CPU-bound two spend their time (2026-12-30, run 20261230-gm-cpu-profile)

15 s Chrome CPU profiles in play, functions named from a `--names` build
(`func-index` misnames them: the compiler does not number functions in source
order). Before any change:

| | Jumper Three | FLaiL |
|---|---|---|
| x86 engine (`$uop_fast` alone 19-22%) | 42% | 48% |
| GPU stream drain, WebGL calls included | 20.5% | 13.4% |
| D3D front end in wasm | 7.5% | 4.6% |

GM issues one small indexed `DrawPrimitiveUP`-style quad per sprite or tile.
Three per-draw costs were waste and are gone: the six-entry index list was
uploaded on every draw, all 32 pixel constants were rechecked on every draw,
and every final `LeaveCriticalSection` paid for the host-write wrapper. The
drain fell to 16.3% and 10.9%. Median fps went 54.8 -> 57.6 and 46.2 -> 50.0,
one run each at load 3-13, so read the shares and not the fps.

Left: the vertex upload and the draw call itself. Merging consecutive quads
that share all state would remove most of the remaining drain.

## Locomalito games in play, Chrome (2026-12-30, run 20261230-gm-loco-play)

The table in "GM corpus growth" stopped at titles and intros. All of them reach
gameplay and answer the controls. One 23 s sample each on an M1 laptop GPU, one
Chrome run at a time, load 1.5-13. Busy = busiest renderer thread, % of a core.

| App id | Median / p10 fps | Busy | Seen in play | Keys |
|---|---|---|---|---|
| `maldita_castilla` | 58 / 52 | 84% | walks, jumps, takes damage, loses lives | Z (about 11 screens), arrows, X |
| `gaurodan` | 60 / 59 | 81% | egg rolls, score counts | Z, arrows, X |
| `curse_of_issyos` | 59 / 59 | 82% | walks, turns, jumps | Z, arrows |
| `viriax_gm8` | 59 / 57 | 99% | level 1, moves and jumps (clearest headless) | |
| `efmb_gm81` | 59 / 59 | 72% | round starts, timer runs, lives drop; moves and teleports headless | Enter, arrows |
| `hydorah` | 59 / 59 | 70% | stage 1, enemies | Z, arrows |
| `verminian_trap_gms1` | 58 / 15 | 91% | plays to game over; the p10 dip was under load 12, not repeated | |
| `abbaye_des_morts_gms1` | 41 / 40 | 99% | walks, jumps, loses hearts. **CPU bound** | Space, arrows |
| `verminest_gm81` | 31 / 29, now 44 / 40 | 100% | wave 1. **CPU bound**, own limit 60 (see below) | Z, arrows |
| `eightbit_killer_gm7` | 28 / 25 | 92% | level 1-1: walks, turns, shoots. Under its own 60 (`room_speed`, read 2026-12-31; "30" here was a wrong inference) | Space x3, click through the dialog, WASD/QE, mouse |

8bit Killer reads 59 fps on its title and controls screens, so only an in-level
sample counts. Enter toggles its screen mode; use Space to start.

**GM8.1 needs COMCTL32 calls the browser build lacked.** The GM8.1 runner is
Delphi 2009+ VCL and imports the flat scroll bar family statically, so the
`GetProcAddress` refusal that sends older runners to USER32 never applies.
Headless runs hid this: `test/run.js` loads the real `comctl32.dll` from the
gitignored `test/binaries/dlls`, while the browser deliberately has only the
builtin one. EFMB trapped on `InitializeFlatSB`, then `ImageList_SetImageCount`
(VCL re-sets the count to itself as a workaround). Both are builtin now:
`InitializeFlatSB` reports failure and `FlatSB_*` are their USER32 twins. To
reproduce browser behaviour headless, move `comctl32.dll` out of `dlls/`.
Still absent from the builtin and imported by GM8.1: `ImageList_Copy`,
`_Replace`, `_Write` and the drag family; none was called in these runs.

## Locomalito play-through: sound and saving (2027-01-01, run 20270101-loco-playthrough)

One 60 s scripted Chrome play-through each, M1 laptop, load 3-27, sound measured
before the mute, then quit from inside the game, reload the page and compare.
No crash or unimplemented API in any run.

| App id | Median / p10 fps | Sound audible | Restored after reload |
|---|---|---|---|
| `gaurodan` | 60 / 57 | 120/120 samples | `config.ini`, `hiscore.ini` |
| `maldita_castilla` | 51.5 / 40 (58 / 46.5 on a quieter repeat) | 117/123 | `config.ini` |
| `curse_of_issyos` | 55.5 / 52.5 | 107/120 | `config.ini` |
| `hydorah` | 59.5 / 56.7 | 111/124 | `key_config.ini` |

Not reached: finishing a stage in any of them, Hydorah's `LOAD GAME`, a
Maldita high score.

**They write on exit, not on change.** Settings and scores reach disk only from
the game's own Quit. Closing the tab first loses them. Quit from the pause menu:
Gaurodan is item 7, Maldita and Issyos item 8, and no menu wraps. Hydorah's
`[Q]` only returns to the title; its Key Config creates the file at once but
fills it after six letters **and two digits** (joystick buttons).

**Three emulator bugs kept Studio games from saving at all.**
- `GetCurrentDirectory`/`GetTempPath` must return the size *with* the NUL, and
  write nothing, when the buffer is short. The runner sizes its buffer that way.
- `GetCurrentDirectory` gave `c:\...` and `GetFullPathName` `C:\...`. The runner
  finds its save folder by a case-sensitive prefix match of one on the other.
- `WritePrivateProfileString` refused a folder known only through its mounted
  files (`vfs.dirs` lacks it until something enumerates it).

Also, the runner drops "<current folder>\\" by length, so from `C:\` it eats a
letter (`onfig.ini`). `gmStudioApp` in `lib/apps.js` runs these from
`C:\games\<name>` and persists their Local AppData folder. That name is the
project's, not the title: Verminian Trap uses `verminian_trap_1_1`.

**Phone buttons and the public page (2027-01-01, run 20270101-loco-release).**
At 667x375 with touch emulation, the on-screen pad, Z, X and Esc buttons start
and play all four games and open the pause menu. Hydorah's pause offers only
`[Q]` and `[R]` keys, which have no button; Menu resumes. Hydorah needs about
40 s to load locally (it unpacks its data), the others 15-20 s. Not tried on a
real phone. Ids lost their runner suffix (`gaurodan_gms1` is `gaurodan`, and so
on) because they become public page addresses.

## Verminest and 8bit Killer profiled (2026-12-31, run 20261231-gm-loco-profile)

**Verminest: the GM8.1 runner links different Delphi helpers.** Its RTL is
Delphi 2009+ (UnicodeString), so none of the record and string helpers matched
the signatures in `10-helpers-delphi-fold.wat`; only `Move` did. With the uop
tier off, 67% of all blocks per frame were record initialise/finalise/copy over
16-Value GML argument arrays, and 9% `_LStrClr`/`_LStrAsg`.
`src/10-helpers-delphi2009-fold.wat` adds the seven bodies (ids 31-37) and runs
them through the existing native forms with op bit 12. The same bytes are in
EFMB and Hydorah, and should be in any GM8.1 game.

| Fixed work, batches 5000-5600, null GPU, Boat | Old | New |
|---|---|---|
| user CPU, two runs each, load 5-8 | 9.73, 10.66 s | 5.51, 5.77 s |

Blocks retired, draws, presents and two software-rendered frames are identical.
Chrome on the M1 laptop, one run each: 25.2 -> 43.6 fps (load 5-7). Hydorah and
EFMB still read 60. Native code (V8 and SpiderMonkey, x86-64 only, Boat; arm64
was not captured): the handler grows 2% in V8 and 9% in Ion, with a few more
calls and spills on its colder paths. The gain is guest work not run, not
better code. Test: `test/test-delphi2009-fold.js`.

**8bit Killer misses its slot by a little and then waits.** (Corrected
2026-12-31: its limit is 60, not the 30 first written here.) It sampled 20-28 fps with 22% idle. In the Chrome profile a frame is
about 37 ms busy, then about 12 ms idle, 50 ms in all (`scripts/gaps.js` in the
run folder). That fits a wait for the next 60 Hz refresh (inferred, the wait
itself was not traced): over 33.3 ms of work costs a whole extra refresh, so
trimming roughly 10-15% should give a steady 30. The record helpers already run
natively here. What is left is the collision scan: `0x4b04f0` (instance N of
object M) is 21% of all blocks, called from the loops at `0x4d7674` and
`0x4d73b6`, which test every instance of an object in turn; `0x4d7xxx` is
another 27%. A native form of those two loops is the candidate.

### GM7 collision scan: measured, not folded (run 20261231-gm7-collision)

17 corpus games carry the same GM7 collision loops (`scripts/corpus.js` in the
profile run); 8bit Killer, FLaiL and Jumper Three have them at identical
addresses. Shared code is not shared cost, though. Guest blocks over 6 s of play
in Chrome, uop tier off for the count, one run each:

| Part | Jumper Three | FLaiL | 8bit Killer |
|---|---|---|---|
| Collision scan (`0x4d6e00-0x4d7800`, `0x4b04c4`, `0x4b04f0`, `0x4adea0`) | 0.3% | 0.6% | 23.7% |
| Delphi SysGetMem/SysFreeMem (`0x401c58`-`0x402794`) | 18.3% | 26.2% | 0.3% |

So a collision fold would serve one measured game and was not built. This also
lowers the 48% read from the tier-on histogram above (21% + 27%): with the
tier on, compiled blocks are missing from the total. The allocator is the shared
cost of the two CPU-bound games. FLaiL's exact allocator bytes are in the same
17 programs and no others of 4,060; other Delphi versions may carry a variant
that would need its own signature (not checked). Shares are blocks, not time.

## What still limits the CPU-bound GM games (2026-12-31, run 20261231-gm-remaining-perf)

Chrome on the laptop, 8 s profile in play, one run each, before the change below.
Shares are of the main thread.

| Game | fps | x86 engine | Drawing (JS + WebGL) | Idle | Main cost |
|---|---|---|---|---|---|
| L'Abbaye des Morts | 35.5 | 74% | <1% | 1% | one list search, 70% of blocks |
| Viriax | 58 | 70% | 5% | <1% | at its rate |
| Verminest | 40 | 61% | 5% | 1% | spread over the runner |
| 8bit Killer | 17 | 59% | 3.5% | 9.5% | collision scan (section above) |
| FLaiL | 35.5 | 50% | 9.5% | <1% | Delphi allocator; lock releases in JS |
| Jumper Three | 46 | 46% | 14.6% | 1% | allocator; one draw per sprite |

**L'Abbaye: 35.5 and 37.5 -> 44.4 and 44.6 fps.** Its "add to list if absent"
loop (`0x407a30`) now skips to the match in the uop tier (uop-tier-design
§59). The main thread is 15% idle afterwards. The rest is flat: outside that
loop the hottest 256-byte page holds 14% of blocks, and SSE handlers that run
threaded are about 8% of time.

8bit Killer read 17 fps here against 20-28 earlier; see the next section. FLaiL spends about 3% in `criticalSectionReleased`, which walks the
threads in JS on every lock release.

## 8bit Killer: late frames waited for the next refresh (2026-12-31, run 20261231-8bit-killer)

The runner calls `IDirectDraw::WaitForVerticalBlank` (`0x49e458`, called at
`0x4a4406`) before every Present. Its work per frame is steady (about 0.77M
blocks in every run), but each frame was then held to the next 60 Hz refresh
even when it was already late. So fps moved in steps of 30, 20 and 15: the "drop
to 17" was the same work on a busier laptop landing one step lower, not a
regression. At load 2 the old build already read 28-30.

`$vblank_caller_late` now returns at once when 17-249 ms have passed since the
last wait ended, on display-driven hosts only. Six seconds of play, Chrome, one
run each:

| | Waits / frames, old | Waits / frames, new | fps old -> new |
|---|---|---|---|
| **Laptop, load 5-6** | not probed | not probed | **21.9 -> 29.1** |
| Laptop, load 60-70 | 75 / 75, 9-12 ms each | 0 / 77 | 12.3 -> 12.8 |
| Boat, no GPU, load 5-10 | 31 / 30, 12-55 ms each | 6 / 45 | 5 -> 6.5 |

At load 5-6 the new build held 27-30 fps in every 2 s sample (p10 28.6) and the
old one 20-23, with the same blocks per frame. An earlier pair at load 10-19 read
20 (old) and 17.7 (new), with load rising during the new run.

(Corrected later the same day: the game's own rate is 60, so 30 fps is half
speed; the scans were then folded, see the next section.) The collision scan
was not folded here: only this game would gain. A slower device, or heavier levels
than the opening one, could still need it.

## Collision scans and _LStrArrayClr, all GM versions (2026-12-31, run 20261231-gm7-headroom)

**8bit Killer's own rate is 60, not 30.** `room_speed` is
`[[[0x589d70]]+8]` in this GM7 runner build (getter `0x5236c0`); it read 60
during play in 8bit Killer, FLaiL and Jumper Three. The earlier 30 was inferred
from fps steps. GM 7 logic runs once per frame, so 30 fps here is half speed.
Read the variable before calling a rate "the game's limit".

Two folds, on by default (`src/10-helpers-gm-scan-fold.wat`, `--gm-fold`
bits 10 and 11):

- **Every box/point collision scan** of the runner (fifteen loops), found by one
  structural parser, not by address. Present in 18 GM7, 4 GM8 and 5 GM8.1
  programs of the corpus. GM5's (9 programs) is built differently: not taken.
- **`_LStrArrayClr`**, Delphi's release of a string array, old and 2009+ unit.
  In all 37 GM7/8/8.1 programs checked, and hot in every one profiled.

Same work on Boat (branch clock, null GPU, equal blocks/presents/draws; user CPU
of the play window, two pairs run side by side):

| | Old | New | |
|---|---|---|---|
| 8bit Killer, 100 frames | 4.04 / 4.52 s | 2.90 / 3.45 s | -28% / -24% |
| Verminest, 180 frames | 3.62 / 4.06 s | 3.52 / 3.94 s | -3% / -3% |
| Viriax, menu only (0 presents) | 0.51 / 0.60 s | 0.52 / 0.56 s | noise |

8bit Killer pictures are identical old to new. Chrome on the laptop, one run each:
29.5 (old, load 7) -> 36 fps (new, load 10), and 21.4 -> 28.1 at load 27-32.
Jumper Three, new build only: 55 fps.

Verminest's window ran no scans: its gain is the string arrays alone. The scans
are hot only in 8bit Killer so far. What is left of its frame is the GML
interpreter (`0x52b7xx`, `0x52b4xx`, `0x52aecc`), spread thin; 60 fps would need
that evaluator run natively (bit 7 does it for GM8 only, off by default).

Native code of the new functions (x64): `$g7_scan` 5.3 KB Ion / 11.6 KB V8, no
indirect calls, 37 / 39 direct ones (page translation, budget, exits);
`$g7_aclr` 0.9 KB / 7.6 KB. Test: `test/test-gm-scan-fold.js` (three runners, all
45 loops, every batch budget).

## Native GML evaluator, GM 8 and GM 7 (2027-01-01): not worth turning on

Question: does evaluating GML expression trees natively (`--gm-fold` bit 7,
`src/10-helpers-gml-eval.wat`, off by default) pay, and should it cover GM 7?
Same wasm, mask 0xC7F (off) vs 0xCFF (on), `--branch-clock`, equal blocks,
presents and draws in every pair. User CPU, runs of a pair side by side on Boat.

| game | window | off (s) | on (s) | change | calls native |
|---|---|---|---|---|---|
| Viriax (GM 8, level 1) | 4000..6000, 250 presents | 15.90 / 13.37 / 12.55 | 15.35 / 13.10 / 12.34 | -3.5 / -2.0 / -1.7% | 89% |
| 8bit Killer (GM 7, prototype) | 7000..7500, 100 presents | 3.02 / 2.77 | 3.20 / 3.01 | **+6 / +9%** | 85% |

An off/off null pair of 8bit Killer differed by 1-3%, so Viriax's gain is
barely outside noise. Spelunky was not rerun: it measured as noise before
(spelunky-classic.md), as did Mines 3.

- **GM 7 port.** The GM 7 runner's evaluator (0x52b710) is the GM 8 source at
  other addresses, and the same bytes in every GM 7 game hashed (five; 18 exe
  files have the entry bytes there). Differences: instance fields (+0x10c
  variable list, +0x58/+0x60 x/y, +0xd1 visible), the binary node's frame, and
  comparisons test a-b against 0 exactly where GM 8 has +-1e-13. The prototype
  evaluated 3.67M of 4.30M calls with no value, register, flag or clock
  mismatch. Not landed; patch: `scratch/runs/20270101-gml-eval/gm7-evaluator.patch`.
- **Why it loses.** Profiled, on vs off: the compiled-tier side falls by about
  0.2 s of 3.06 s, and guest reads (`$gl32`, `$g2w_slow`, page lookups),
  leaving the tier and refused plans add more than that. A free evaluator would
  gain about 6%. Calls average 1.5 nodes: too little work per entry.
- **Open bug if anyone enables it:** `--gml-diff` finds rare x87 status-word
  mismatches (Viriax 10 of 320,359; 8bit Killer 1,347 of 3,669,399). Cause not
  investigated.
- What is left in 8bit Killer's frame is flat: `$uop_fast` 29%, nothing else
  above about 5%.

## Release preparation of five games (2027-01-01)

Chrome on the laptop (WebGL, dev server `--isolate`), load average 18-47 from
other jobs, so the rates are pessimistic. Evidence:
`scratch/runs/20270101-five-games/`.

| App | First picture | Rate | Sound | Saving |
|---|---|---|---|---|
| `spelunky_classic` | 63-76 s | 27-30 steps/s at the title, 13-24 in level 1 | yes | registry (`Game Maker\Scores`), stored by the browser |
| `princess_remedy` | 25-33 s | 28.6-30 | yes | `remedy?.sav`, `options.sav` |
| `hyper_princess_pitch` | 104 s | 16.7 while recording (38 in December) | yes | no file seen on pause, Quit |
| `seiklus` | 31-40 s | 28.6-30 | yes | `seiklus?.sav`; save, reload, load checked |
| `herocore_gm5` | 115 s | 0: stops in the story intro once `music/*.xm` is mounted | - | - |

- **Hero Core** therefore stays a local candidate, without its music files.
  The stop with music mounted is not investigated.
- **The long first picture** of Pitch and Hero Core is shared by both GM 5
  builds from Remar Games; not profiled.
- **Princess Remedy, Fullscreen ON** leaves a small stale copy of the old
  window at the top left of the page. Not investigated.
- **Recording:** Chrome's H.264 path in `lib/recorder.js` kept 21 video frames
  of 14 s for Spelunky and 68 of 16 s for Seiklus on this loaded laptop.

### Later checks, 2027-01-01 evening (Chrome, one run each)

- **Spelunky Classic:** the Tutorial door unlocked by a first start is still there after a page reload. High scores were not checked. First picture after 40 s on a quieter laptop.
- **Princess Remedy:** saved, reloaded, and Load game returned to the same spot. The castle's front door stays shut; the way out is the gap further left. The first town and its first healing fight play; losing it returns to town.
- **Hyper Princess Pitch:** walk right at the height you start at to enter the gate. The first enemy room plays at 31 fps (p10 27) with sound, and its doors open once cleared. First picture after 68-72 s. The phone view shows the whole window, health bar included.
- **Seiklus:** the top-right touch buttons no longer sit under the close button.
