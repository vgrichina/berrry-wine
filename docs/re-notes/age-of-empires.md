# Age of Empires (1997 shareware demo)

`lib/apps.js` id **`aoe1`**, exe `test/binaries/shareware/aoe/aoe_ex/Empires.exe`
(1,607,680 bytes, `imageBase` 0x400000). All VAs below are **original** VAs —
what `tools/disasm_fn.js` prints for the file on disk.

## Status: reaches the main menu

```sh
node test/run.js --app=aoe1 --quiet-api --max-batches=60000 --max-seconds=90 \
  --no-close --png=/tmp/aoe1.png
```

Measured 2026-09-20 on `main`: 60000 batches in 16.5s, 225,722 API calls, and
the capture is the full animated title screen with Single Player / Multiplayer /
Help / Scenario Builder / Exit. Two runs at 30000 batches produced a
byte-identical PNG, so the route is deterministic and usable as an A/B oracle.
`test/test-aoe-menu.js` drives it further, to gameplay and the in-game menu.

## "Could not initialize graphics system" — solved, do not re-investigate

That message box is **not** a DirectDraw problem, and chasing it through the
DirectDraw handlers is a dead end that has now cost two sessions. It was root
caused and fixed in **501e4133** (2026-09-19), pinned by
`test/test-virtual-free-mapped-view.js`.

The cause: AoE memory-maps its `.drs` archives and its allocator hands
**unaligned interior pointers into those views** to a "decommit these bytes"
helper, which calls `VirtualFree(ptr, size, MEM_DECOMMIT)`. On Windows a view is
released with `UnmapViewOfFile` and `VirtualFree` on one fails with
`ERROR_INVALID_ADDRESS` without touching a byte. Here it reached
`$virtual_map_decommit_zero`, which zeroed the interface shapes straight out of
the mapped `Interfac.drs`; the shape count then read 0 and the game blamed the
video card. Measured example from that dig: `0x7de5d197` size `0x183e`, inside
the guest `0x7d1b0000` view.

**The misleading trail.** Every address a trace shows just before the bail sits
in this allocator, and none of them is what it looks like:

| VA | What it actually is |
|---|---|
| `0x0046e810` | file-mapping wrapper — `CreateFileMappingA` at `+0x83` (ret `0x46e893`), `MapViewOfFile` at `+0xbb` (ret `0x46e8cb`) |
| `0x0046e69e`, `0x0046e7a0` | neighbouring allocator helpers. A trace hit here reads as "registry", it is the archive mapper |
| `0x0046ebb0` | arena/view list walk: for each node, `[esi]` vs `ebp` over a `0xc`-byte stride, `0` on miss. Only caller is `0x0046ecdf` |
| `0x0046ef00` | the decommit wrapper: `VirtualFree(ecx, eax, MEM_DECOMMIT)` through `[0x7735c0]`. Two callers, `0x00499ac9` and `0x00499af2` |
| `0x00499820` | the allocator body that owns both those calls — the "guest code at `0x00499a13`" a failing trace reports |

So a report of the form "registry op at `0x46e7f3`, guest code at `0x499a13` and
`0x46ec22`, then `LoadStringA` → `MessageBoxA`" is describing the *fixed* bug,
not a new one. Re-check the emulator build before digging.

The message text itself lives in the UTF-16 string table at `0x00785666`
(length word `0x6f`, text from `0x00785668`)
("Could not initialize graphics system. Make sure that your video card and
driver are compatible with DirectDraw."), next to the sound and communications
variants — `tools/parse-rsrc.js` truncates its dump, `tools/dump_va.js
<exe> 0x00785560 640` shows the block.

## Startup API profile (`--trace-api`, current build)

Roughly, by API call index:

- **#79–#96** — four `CreateFileMappingA`/`MapViewOfFile` pairs: the `.drs`
  archives (Interfac, Graphics, Border, Terrain). All succeed.
- **#253–#259** — `DirectDrawCreate`, `SetCooperativeLevel(0x11)`,
  `SetDisplayMode(800, 600, 8)`.
- **#333** — the first `IDirectDrawSurface_Blt`. This is where the old abort
  landed ("roughly 334 API calls in"); a healthy run walks straight past it into
  `HeapFree` traffic and then font `LoadStringA`s (ids 101–130, Copperplate
  Gothic Light / Comic Sans MS / Arial — the TTFs `lib/apps.js` mounts).
- **#479 onward** — `IDirectSound_SetCooperativeLevel`, then the menu's
  `SetEntries`/`Blt`/`timeGetTime` loop.

No DirectDraw call fails anywhere in this sequence.

## Invisible in-game cursor: wrong DDERR_NOCLIPPERATTACHED (fixed 2026-10-06)

On the menus AoE uses the system arrow (`SetCursor(IDC_ARROW)`). In
gameplay it switches to a software cursor: `SetCursor(NULL)`, a NULL class
cursor, and a 64x48 colour-keyed sprite surface. Each frame it saves the
render surface under the pointer (`Blt save <- render`, at `0x44def8`), then
calls `IDirectDrawSurface::GetClipper` (`0x44df71`) and treats exactly
`DDERR_NOCLIPPERATTACHED` (0x88760238) as "no clipper". Any other failure
stores the HRESULT and returns **without drawing the cursor**. Our
`GetClipper` (and `SetClipper(NULL)` with no clipper) answered 0x887600FF,
which is DDERR_NOTFOUND (255), so the pointer never reached the render
surface. Only the WM_MOUSEMOVE path's direct `BltFast` onto the primary
showed it, and the next present erased that. The fix is the constant;
`test/test-directdraw-surface-clipper.js` now pins 0x88760238.

How it was found: `--trace-dx` over a gameplay window shows the per-frame
`save -> present -> restore` with nothing drawn between, and the code after
the save `Blt` names the HRESULT it accepts. `--dx-slot=4 --png=` captures the
primary; the default `--png` of this app is not the surface the cursor lands
on.

## LAN multiplayer over the virtual LAN (works 2026-10-06)

`test/test-aoe1-vlan-gameplay.js` (heavy, run on a boat): seat 10.0.0.1 creates
a TCP/IP game, seat 10.0.0.2 shows games, joins, and both Multiplayer Game
lobbies list Host and Guest. Evidence `scratch/runs/20261006T1525Z-aoe1-w4-vlan`.

- **Route.** Escape skips each intro video; title buttons are Single Player
  (320,198) and Multiplayer (320,248). Multiplayer Connection: name field
  (320,108), the provider list's first row "Internet TCP/IP Connection For
  DirectPlay" (320,199), OK (190,455). Multiplayer Games: Show Games (320,384),
  first game row (320,120, reads "Game (Host) (1/8)"), Join (110,455), Create
  (320,455) → Create Game dialog, Game Name (320,244), OK (240,304).
- **Hover, not position.** AoE acts on its own hover state: a click with no
  `mousemove` onto the button first lands on whatever button was last
  highlighted. A queued click that arrives during the intro is replayed on the
  title as "Single Player" — which is why the old menu scripts open the Single
  Player menu whatever coordinate they click.
- **DirectPlay surface.** `DirectPlayCreate` + QI to IDirectPlay3A (no lobby
  launch): `Open(CREATE|JOIN)`, `CreatePlayer`, `GetPlayerCaps`, `GetCaps`
  (two calls), `GetSessionDesc` (size probe then fill), `GetPlayerName`,
  `EnumSessions` (synchronous, timed), `Send`/`Receive` (12-byte lobby
  messages) and `SetPlayerData(DPSET_GUARANTEED)` of a 0x2e4-byte lobby record
  on every lobby change. **That record is the lobby**: until the provider
  carried it (dpl/1 `PLAYER_DATA`, 2026-10-06) the guest joined at the
  DirectPlay level, exchanged three messages and gave up with "Unable to join
  game."
- **Headless clock.** Both seats need `--real-ticks` (the join waits in guest
  time), and on the wall clock the intro videos run their real length — so the
  test waits for each screen in a capture rather than a batch count.

## Fast gameplay route, control response, frame counter (2026-10-10)

At `--batch-size=200000 --tick-ms-per-batch=50` the single-player campaign
reaches gameplay by batch 1520. That is 25x fewer batches than
`test-aoe-menu.js`'s 10000-block / 2000 ms route.

```
600:click:320:200   Single Player      700:click:320:190   Campaign
800:  type AOE (keydown/keypress/keyup per letter), 820: Enter
920:click:190:455   Campaign OK (Armies at War / Bronze Age Art of War)
1120:click:560:465  briefing OK        -> gameplay by 1520
1520:click:293:160  select the priest  1540:rclick:460:260  move it
```

Clicking the priest selects it (white diamond, health bar, command panel:
Egyptian Priest 25/25). A right-click on open ground walks it there. Two
`--input` runs are byte-identical. An interactive `--control --frozen` session
along the same route lands a few pixels differently, because control-mode
input is a different execution, as usual.

**Frame counter.** One rendered frame is one `IDirectDrawSurface_Blt` onto
surface `0x08011020`, returning to `0x0043bccc`. The cursor's save / present /
restore Blts (`0x44defb`, `0x44e05a`, `0x44e159`) come once per frame too. Over
batches 1540-2140 (29.85 guest-s) there are 84 of each. `--present-distinct`
says 235, because each of the 149 `IDirectDrawPalette_SetEntries` palette-cycle
updates also presents. Only 78 presents change the picture, all within the 84
frames: a palette present leaves the 8bpp bytes alone. **For AoE, do not quote
present counts as frames.**

**The headless frame rate is not the game's.** AoE busy-polls between frames:
over the run it makes 3.3M `timeGetTime`, 1.9M `GetForegroundWindow`, 1.3M
`GetCursorPos` and 1.3M `GetAsyncKeyState` calls, and 91% of batches spend
their whole budget. Raising the budget per 50 ms batch gives *fewer* frames:
84 at 200k blocks, 76 at 400k, 52 at 800k. So the 2.8 frames per guest-second
here is a property of these settings, unlike Diablo's fixed 20 Hz. A real FPS
needs a real-clock (browser) count of the `0x43bccc` Blt.
Evidence: `scratch/runs/20261010T0430Z-aoe1-control-frames`.

## Saved games and the player file (2026-11-15)

Measured with `--trace-fs` on the control route above
(`scratch/runs/20261115-aoe-saves`). The working directory is `C:\` (the exe
dir); every path below is relative to it.

- **Save** (F10 -> Save, type a name, OK): `CreateFile("savegame\NAME.gam",
  GENERIC_WRITE, CREATE_ALWAYS)` then three `WriteFile`s. An early Homelands
  save is 139,057 bytes. The Save dialog first probes `FindFirstFile
  ("savegame\*.gam")`. Nothing else is written: no registry value, no INI.
- **Load** (F10 -> Load, or Single Player -> Saved Game): the same
  `FindFirstFile("savegame\*.gam")` lists names, then the chosen `.gam` is
  read back. Loading in the same session, and in a second run started with
  `--import-saves`, both restore the saved frame byte-identically.
- **Player list / campaign progress**: `game%d.nfo` (`game0.nfo`). Read at
  startup (`FindFirstFile` + `CreateFile`), **written only on Exit** from the
  main menu (`CREATE_ALWAYS`, 12 bytes with no players), along with a rewrite of
  the shipped `scenario\scenario.inf`. A player typed into Select Player lives
  in memory until then.
- Also written, all scratch: `c:\aoedoppl.txt` and `c:\aoewvlog.txt` (debug
  logs), `C:\WINDOWS\TEMP\temp*.tmp` / `temp_airules0.tmp` /
  `temp_buildlist0.tmp` (AI scratch). `Aoe.ply` at the root is a shipped AI
  play file, not a player profile. The only registry key is
  `HKCU\Software\Microsoft\Games\AOE Trial\1.00` (`Rollover Text`).

`lib/apps.js` therefore persists `c:\savegame\*.gam` and `c:\game*.nfo`
through IndexedDB; `test/test-aoe1-save-persistence.js` pins it.

**Crash on the way back to the menu (fixed 2026-11-16).** Campaign game ->
F10 -> Quit Game -> Yes -> Close (Achievements) -> Cancel (Campaign) ->
Cancel (Select Player) trapped with opcode `0x6c` at `0x083f1140`:
`0x004571f6 call [eax+0x24]` dispatched through `[edi+0x40]`, an object whose
vtable word is a heap address. The trigger is the New Name dialog closed with
Enter earlier in the session (every reported route typed a name that way).

- The panel system is the object at `0x5f5110`; `0x4079d0` returns its
  current panel `[0x5f511c]`, and WM_PAINT (`0x41b4f5`) draws it through
  vtable `+0x54` = `0x457180`, which calls `[this+0x40]->vfunc+0x24` (the
  parent) when `parent+0x7c` is set.
- With no player on file, Campaign pops the **New Name Dialog** (ctor
  `0x48cb50`, vtable `0x53c298`, 500x230 at 150,185, parent = the Single
  Player Menu panel). Its EDIT is a native control the game subclasses; the
  subclass handles Enter itself: it reads the name, builds Select Player, and
  fades the palette (`IDirectDrawPalette_SetEntries` + `timeGetTime` loop at
  `0x41d551..0x41d6e3`), then deletes the dialog.
- The renderer sent that WM_KEYDOWN straight into the subclass with
  `send_message`, a bounded nested run; the fade outlived its 64 rounds
  (`[sync] ABANDONED wndproc hwnd=0x10003 msg=0x100 wParam=0xd at
  0x0041d551`), so the dialog was never deleted. Starting the game freed the
  Single Player Menu (`0x00519417` writes the free-list link into its
  vtable word), and Cancel on Select Player made the orphaned dialog current
  again; its first paint called through the freed parent.
- Fix: `lib/renderer-input.js` queues keys for an EDIT whose wndproc slot
  holds an x86 subclass, so the game dispatches Enter from its own
  GetMessage loop as on Windows (Threads mode already did).
  `test/test-edit-subclass-key-queue.js`; route and captures in
  `scratch/runs/20261116-aoe-fixes`.

## Soundtrack stopped after one track: MM_MCINOTIFY (fixed 2026-11-18)

- Music is MCI `sequencer` playing `C:\sound\open.mid` (menu), then
  `music1.mid`, `music2.mid`, ... in game; every `MCI_PLAY` carries
  `MCI_NOTIFY` with dwCallback `0x10001` (main window).
- The game counts outstanding notifies in `[obj+0x24c]`: `+1` after each
  successful notify play (`0x45410e`, `0x4541c1`, `0x4543be`). Its
  `MM_MCINOTIFY` case (`cmp eax,0x3b9` at `0x454704` → `0x454739`)
  decrements on **any** status and calls the next-track function `0x454790`
  only when the count reaches 0 (`0x454762`).
- Starting a scenario `MCI_STOP`s `open.mid` mid-play. We dropped that
  notify and only cdaudio ever posted any, so the count stuck at 1 and
  music1's end did nothing. Windows posts ABORTED on stop/close and
  SUPERSEDED on a replacing notify play; `lib/host-audio.js` does too now,
  plus SUCCESSFUL at end of play (c43232518,
  `test/test-mci-sequencer-notify.js`, run `20261118-aoe-mci-notify`).
- At 16 ms ticks music1 lasts ~11k steps; `ctl cmd tick-ms:50` after the
  scenario starts reaches music2 in ~3.5k.

## Ruled out

- **VFS / `MapViewOfFile`.** Every `.drs` opens (`CreateFileA` → `h:0x700000xx`)
  and both mapping calls succeed. Any note saying "AoE VFS-blocked" or "stuck in
  MapViewOfFile" is stale (retired 2026-09-16).
- **A failing DirectDraw handler.** `CreateSurface`, `GetSurfaceDesc`, `Blt`,
  `SetClipper`, `GetCaps` and the palette calls all return success.
- **A guest acceptability check on a value we return.** The 2026-09-20 session
  looked for one on the theory that the abort was still live; it is not. The
  guest never reaches the bail on the current build.

## Related

- `docs/re-notes/aoe2-trial.md` — the sequel's trial, a separate binary.
- `test/test-aoe-menu.js`, `test/test-aoe2-span-prefix.js`,
  `test/test-virtual-free-mapped-view.js`.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route `aoe1` in `scratch/runs/20261130-bench-more-apps/routes/rtb.json` (all inputs are there). Args: `--app=aoe1 --batch-size=200000 --tick-ms-per-batch=50` plus `--branch-clock --quiet-api --stuck-after=0 --no-close --max-batches=2000`, window 1400:2000.
Inputs: menu clicks at 600/700, type "AOE" + Enter at 800-822, campaign OK 920 (190,455), briefing OK 1120 (560,465), drag-select 90,110 to 270,300 at 1300-1315, right-click moves at 1340 (560,200), 1600 (150,250), 1800 (450,150).
Frames: 1405 selected Egyptian cavalry/infantry moving right on grass; 1700 marching left; 1940/end moving up-right; HUD visible throughout.
Box CPU (i9-13900): window 32.2 s user, run ~49 s. Exact D vs D2 (2026110 API calls). **Not exact** under `--uop-opt=0xffdb7` or `0x6ffdb7 --no-fpu-direct`: they diverge during the campaign load/briefing between batches 1000 and 1050 (different within-batch stop point, different `timeGetTime` values). Avoid long keyboard scrolls into fog (168 s for 3000 batches).

Follow-up (2026-11-30 sweep): the route is **not deterministic even at the defaults**.
Over 4 rounds on the box, plain D ended with 1179415 API calls three times and
2026110 once, and `--no-fpu-direct` once gave 8216990. Under `--branch-clock`,
`--no-uop` and mask 0 already stop batch 1 at different instructions
(0x0041d551 vs 0x0043c124), and single `--uop-opt` bits 0x2, 0x20, 0x800,
0x8000, 0x20000 and 0x40000 each move a batch stop by batch 1100 (0x2 first, at
batch 476 vs 482: the GetMessage loop at 0x418727/0x418732). The API trace
through batch 490 is identical; only the stop point moves. So on AoE the branch
clock is not tier-exact, and this route is unusable for A/B timing. Logs:
box `~/wa-bench/more/aoe1div/`.

Root cause of the batch-1 split (fixed 2026-11-30, branch fix/merge-aoe1): the
span-builder prologue at exe+0x49dd20 (called once per span row via
0x43d0ac) is matched by H438 `$th_aoe_span_prefix`, which executes the whole
0x6b-byte clip prefix -- seven interior Jccs plus the final `jnz` -- and used to
charge the branch clock for none of the interior ones. The uop tier compiles
the same entry from x86 and charges every Jcc, so the guest clock depended on
which tier owned the head. Pinned at `--batch-size=1`: before the fix
`--no-uop` ran 0x49dd20 -> 0x49dd8b in one batch (handler hist: one H438),
mask 0 stopped at 0x49dd33, 0x49dd3c, 0x49dd56, 0x49dd61, 0x49dd6c, 0x49dd74,
0x49dd7e, 0x49dd8b; `--no-aoe-span` reproduces mask 0. Now `$aoe_span_bc_jcc`
charges each interior Jcc under `--branch-clock` and stops at its successor
with that point's x86 state (pre-swap x0/x1, CMP flags) when the budget is
gone; `test/test-aoe2-span-prefix.js` checks folded == ordinary for every
budget 1..8 on AoE I and II. After it, `--no-uop` and mask 0 agree for 60000
batches at `--batch-size=1` and for the route's first 481 batches.
Evidence: `scratch/runs/20261130-merge-stack/aoe1/`.

Still open: the route's next split is batch 482 (485 with the pinned file
times below), mask 0 stopping at 0x418732
(the `call [GetMessageA]` after four pushes, not a branch) where `--no-uop`
does not -- a uop program exit at a non-branch point, the same place the 0x2
bit moved before.

Run-to-run nondeterminism (plain runs 1179415 vs 2026110 API calls; at
`--uop-opt=0x6ffdb7` about one run in three stopping batch 11 at 0x0049a55b or
0x0051b351 instead of 0x0049a4ff) was a host wall-clock leak through **file
times**. `lib/filesystem.js` stamped every VFS entry that had no times with
`Date.now()` when it was mounted, first enumerated or written. AoE's startup
FindFirstFile/FindNextFile walk reaches `arial.ttf` in batch 1, and the
WIN32_FIND_DATA written for it carried a FILETIME of whenever that run got
there (two runs: 0x01dd80ff7de68ca0 vs 0x01dd80ff89bdb530, 19.9 s apart).
`--trace-host` and `--crossing-census` could not see it: the import's
arguments and return value (1) are identical, only the bytes it writes differ.
Found with `tools/wasm-replay.js` recordings: the SNAP at batch 1 is
byte-identical between a normal and a deviant run, a replay of the deviant log
reproduces the deviant registers every time (4/4), and the first differing
event between a normal and a deviant log is that `fs_find_next_file` MEM write
(`scratch/runs/20261130-merge-stack/aoe1/scripts/warp-diff.js`, `snap-diff.js`).
Fix: the VFS stamps from `vfs.fileClock`, which `createFilesystemImports`
binds to the process's guest calendar (`ctx.calendarClock`: pinned origin plus
guest time in the CLI, `Date.now()` plus any SetSystemTime offset in the
browser); `test/test-vfs-file-clock.js`. The engine was never nondeterministic.
The earlier note here (deviants with identical host returns, internal counters
moving at batch 6) was this same leak. After the fix, 2000-batch route runs on
the laptop: defaults 4/4 identical (1158163 API calls, eip-hash b8f59d460506),
`--uop-opt=0x6ffdb7` 4/4 identical (1327267, 2cd1c58128ee); before it the
0x6ffdb7 arm gave two eip-hashes in four runs and 2 of 6 short runs deviated.
