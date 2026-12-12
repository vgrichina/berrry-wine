# ScummVM — Flight of the Amazon Queen (floppy)

Binary: `test/binaries/candidates/scummvm-fotaq/scummvm.exe` (SDL 1.2.9 build, DX5 video
driver) + `SDL.dll`, `queen.tbl`, `games/FOTAQ_Floppy/queen.1`. Registered in
`lib/apps.js` as the local candidate `scummvm_fotaq` (same files and command line as below;
the candidate binaries live only in the main checkout, so a fresh worktree needs them
copied or symlinked into `test/binaries/candidates/scummvm-fotaq/`).

```
node test/run.js --app=scummvm_fotaq \
  --quiet-api --no-close --batch-size=25000 --max-seconds=580 --input=...
# equivalent, without the registry:
node test/run.js --exe=test/binaries/candidates/scummvm-fotaq/scummvm.exe \
  --vfs-include='SDL.dll,queen.tbl,games/**' --args='-pC:\games\FOTAQ_Floppy queen' ...
```

## Module layout

- `SDL.dll` loads at `0x96d000` (origBase `0x10000000`) — use `sdl+0x1000xxxx` in `--count`.
- ScummVM `pollEvent` entry `0x40166e`; its event switch is at `0x4016b9` through the jump
  table at `0x733058` (type 4 MOUSEMOTION -> `0x4018f1`, 5 -> `0x401938`, 6 -> `0x40199b`).
- `SDL_PrivateMouseMotion` = `sdl+0x1001c530`. Windowed mode takes mouse input from
  WM_MOUSEMOVE only; the DirectInput mouse is ignored.
- SDL emulates TrackMouseEvent (GetProcAddress returns 0) with
  `SetTimer(hwnd, 2, 100, sdl+0x100248c0)`.
- `DX5_CheckInput` loops while `MsgWaitForMultipleObjects(2 DI events, 0, QS_ALLEVENTS)`
  reports a message (branch at `sdl+0x1001525d`), and returns 1 each time.

## Fixed (2026-09-29)

- `GetMessageExtraInfo` / `SetMessageExtraInfo` (the crash that started this).
- `clearerr`, `strncat` (a body existed with no api_table row), `fputc`.
- waveOut CALLBACK_FUNCTION completion read a stale literal address instead of the
  region-placed `$WAVE_OUT_SHARED`, so SDL's audio thread never got WOM_DONE and speech
  froze dialogue. Now `region.addr` in WAT and `_regionMap.BASE.WAVE_OUT_SHARED` in JS.
  (Main fixed the same stale literal independently for Civ2's MM_WOM_DONE while this was
  in flight; the port kept main's code and added `test/test-waveout-callback-function-wasm.js`,
  which drives the WAT `fire_wave_out_callback` path end to end.)
- API ids on main: GetMessageExtraInfo 3751, SetMessageExtraInfo 3752, clearerr 3753,
  strncat 3754, fputc 3755 (rows live in `tools/gen_api_table.js`'s extra list).

With these the intro, cutscenes, autosave, credits and the first gameplay room (hotel room,
Joe, verb panel, inventory) are reached at about batch 8700 with no crash or unimplemented API.

## Fixed: mouse input starved in the room (headless)

pollEvent ran about twice per 200 batches (once in 11,100 batches from boot), so posted
WM_MOUSEMOVE never became an SDL MOUSEMOTION that ScummVM reads. The earlier theory —
that `$host_get_ticks` stepping the headless clock kept a timer always due — was **refuted**.
The real cause was `MsgWaitForMultipleObjects` answering "message waiting" forever: both
its handler and the `$win32_dispatch` fast path tested `$nc_flags_count`, which stays
nonzero while any window holds an erase bit (2) or the persistent default-erase bit (8),
neither of which `PeekMessage` ever returns. SDL 1.2's `DX5_CheckInput` (sdl+0x10015090)
keeps pumping while MsgWait says yes, so `DX5_PumpEvents` never returned. Fixed in
1279f024 (`$msgwait_queue_ready`, counting only NC paint/calcsize bits via
`nc_flags_scan(5)`, the same test `$has_pending_message` uses; covered by
`test/test-nc-flags-message-wake.js`). After it: 1,836 pollEvents in 3,000 batches, the
intro and credits play, the hotel room is up by batch 8,000, hovering the chest shows
"look at chest", and mousedown, gap, mouseup walks Joe to it.

## Browser audio stall on the Worker backend (2026-10-03)

(Recovered from branch archive cbfe9895, Oct 2026.) In the browser Worker
backend, submitted PCM stalled at 44,096 bytes (~0.5 s at 22050 Hz stereo16):
SDL.dll's waveOut CALLBACK_FUNCTION at original VA `0x10012140` releases the
audio semaphore on WOM_DONE, and Worker execution then had no completion-queue
delivery (the cooperative loop pumped it), so both completions sat queued and
the audio thread starved. The required shape is delivery on the owning Worker,
never `fire_wave_out_callback` on the page shadow instance. (Likely fixed since:
`lib/guest-worker.js` now calls `fire_wave_out_callback_bound`.) Also observed:
the registered command line has no `-f`, and Alt+Enter did not toggle
fullscreen in that check (undiagnosed).

## GOG SDL2 build

The GOG ScummVM (SDL2, the one that actually imports GetMessageExtraInfo) dies earlier on
`InitializeSListHead` (in a DllMain) and then `VerSetConditionMask`. Not addressed.

## 2026-10-10: CLI walk and a qualified present counter

The registered SDL1 app at 25,000-block batches, with Escape about every 1000
batches, reaches the hotel room by batch 9027; a held floor click at (420,290)
(down 9037, up 9043) walks Joe from x~178 to x~555, and an `--input` replay
reproduces the frame byte-identically. Evidence:
`scratch/runs/20261010T0640Z-fotaq-control-frames`.

Over batches 9027-9400 all 4,098 slot-6 presents are `IDirectDrawSurface_Blt`
to the primary (`0x080e2010`) from one SDL.dll site (return `0x9851db`,
`sdl+0x100181db`): one per ScummVM `updateScreen`. ScummVM pushes the screen
every engine loop, so only 243 of them (5.9%) change the picture — read the
present count as the engine update rate and the changed count as animation.

## Script loop check (2026-11-24): not interpreter-bound

Queen has no bytecode VM (its logic runs command lists from `queen.1` tables;
the `Logic::script`/`fetchItem` strings in the binary belong to the Sky
engine). Hotel room, `--batch-size=25000`, `--handler-hist` over batches
8200..9000 (run reaches 9000 batches in ~84 s): the top blocks are the
msvcrt `memcpy` import thunk `jmp [0x8694c8]` at `0x6ddd60` (6%) called from
row copies at `0x591156` (320-byte rows) and `0x4035b4`, a sprite blit loop at
`0x591a38`, and a state switch at `0x6bf36d`. No fetch/dispatch loop appears;
use COMI for SCUMM. Evidence: `scratch/runs/20261124-interp-bench/scummvm_fotaq/`.

## 2026-12-12: current browser first walk and released position proved

The registered **ScummVM 0.8.0 + official FOTAQ floppy** route already works
in the browser. No emulator fix was made. Evidence:
`scratch/runs/scummvm-fotaq-browser-first-walk-runtime-fix-20261212T4108/`.
Published source `b56a6b4c30fd7157824230014fc47d36b12be246`, browser-delivered
module SHA-256 `54df14dc42e770c5d24b9c2e24aa9a3871d385c2f8dbe4ca2ce3d520ccdd09e8`;
all 158 compiler inputs matched that Git revision. The local loopback server
served published Git sources, excluding concurrent foreign uncommitted changes.

Recovered missing original files only, checking the exact three package SHA-1s
in the corpus manifest and every archive member; the surviving fixture contained
directories only. GPL COPYING, engine documentation, and the freeware readme
were preserved. `recovery.json` records URLs, outer hashes and member hashes;
all ten extracted/downloaded original files were unchanged afterward. No DLL
substitution, generated configuration, save or browser VFS state was written
into the fixture. The registered `-pC:\games\FOTAQ_Floppy queen` was retained.

The fresh successful scope used headful Chrome 151.0.7922.108, `defaultViewport:null`
(937×773 viewport throughout), default Worker threads, deadline clock, live
22050 Hz audio and the registered SDL1 renderer. No shell/runtime settings
were changed. Two balanced 80 ms Escape presses during the observed intro
and credits used the original ScummVM README's cutscene control. The lobby
and hotel dialogue then advanced naturally, without more keys. The hotel
control panel and Joe's standing position appeared before the floor click.
The original [manual, PDF page 3](https://www.dosdays.co.uk/media/games/amazon/Flight_of_the_Amazon_Queen.pdf)
specifies pointing within the play area and clicking the left button to walk;
its cutaway section also states that some story sequences cannot be skipped.

One trusted browser left click at **viewport (355,430)**, with a planned
120 ms down/up interval, walked Joe from approximately screen x=178 at the
coat rack to x=354 on the floor in front of the chest. The door, curtains
and floorboard reference rectangles were unchanged. Screenshots
`fresh/hotel-floor-ready.png`, `fresh/floor-click-released.png`,
`fresh/walk-position-settled.png` and `fresh/walk-position-persistent.png`
show the starting position, release, completed displacement and persistence.
The latter two observations retained the same play-area pixels. No further
gameplay input was sent; the host was stopped immediately after reviewing
the persistent position. No puzzle, inventory action, room transition or
deeper progress was attempted.

Release evidence is the completed Puppeteer `mouse.up`, one guest
WM_LBUTTONDOWN/WM_LBUTTONUP pair, zero renderer buttons and an empty input
queue. The document capture listener observed the trusted gameplay down but
did not observe its up; `walk-proof.json` preserves that observation limit
rather than claiming a complete DOM pair. The earlier UI Launch click is
recorded separately. No CLI DI/WM double injection was used.

Audio did not reproduce the old Worker stall: by the persistent observation,
the stream had submitted over 22 MB PCM and the original owner Worker had
accepted over 1,000 completion offers (slot 0, endpoint 1), with no callback
error responses. Joe's walk therefore supplies browser input progress beyond
animated intro alone. This is not an audio-quality or performance claim.

An earlier, separate scope remains **UNKNOWN**: its native supervisor received
incoming SIGTERM at 13:18:49 UTC, before its deadline; sender and siginfo were
unavailable. It had advanced intro/audio but never reached a floor click.
It was closed before the fresh ordinary launch; no stale endpoint was reused.
Its browser died by SIGKILL with both pipe EOFs, and guest-memory release was
not acknowledged. The successful scope stopped normally at 13:24:38 UTC,
acknowledged guest-memory release, closed Chrome with code 0/both EOFs, removed
its own temporary profile and closed the server. Native receipts reported no
leaks; recorded PIDs were no longer live and the emulator locks were released.
No Boat box was created (ID/state/expiry/stop receipt all null).

Validation: Node 24 with its bin directory first on PATH, full
`flock /tmp/wine-build.lock bash tools/build.sh` PASS; nine focused checks PASS
(wave callback owner, scheduler, queue, WAT callback function, NC/message wake,
foreground input routing, cooperative deadline clock, service clock rate and
the LoadPE caller gate). No new PE fixture or production code change was
needed. See `full-build.log`, `focused-results.json`, `walk-proof.json`,
`native-closure.json` and the final `result.json` for exact receipts and limits.
