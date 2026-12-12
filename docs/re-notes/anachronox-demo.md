# Anachronox demo (Ion Storm / Eidos 2001)

Current browser attempt: [2026-12-12 opening room before primary SIGTERM](anachronox-browser-first-dialogue-response-20261212.md) — visible “Hi there.”; zero dialogue clicks, no response/fix/retry.

Registry id `anachronox_demo`. Role-playing game on a heavily extended
Quake II engine: `anox.exe` + `gamex86.dll` + `anoxgfx.dll`, renderer
`ref_gl.dll` (OpenGL only -- there is no ref_soft), Miles audio (`mss32.dll`
plus every `.m3d` provider in `ANOXDATA\MILES`), and game logic in
`ANOXDATA\PLUGINS\*.dll` (loaded in `dllorder.txt` order; `ui.dll` is a debug
build). Fixture: `test/binaries/win98-games-a-d/Anachronox-Demo-SW-OpenGL`
(InstallShield 6 cabinets); the unpacked tree is
`Anachronox-Demo-SW-OpenGL-installed/anoxdemo` (the setup's default
`C:\AnoxDemo`, 99 MB).

## Install

InstallShield 6 runs its engine (`ikernel.exe`) as an out-of-process COM
server, which the emulator does not provide ("Setup failed to launch
installation engine"). The cabinets were unpacked instead:
`node tools/is-cab.js <fixture> --extract=OUT` (114 files, every one
MD5-verified). The installer's own support files (`ctor.dll`, `objectps.dll`,
`iuser.dll`, `iscript.dll`, `isrt.dll`, `_IsRes.dll`, `setup.*`,
`value.shl`, `default.pal`, `corecomp.ini`) were left out. The setup would
also write `HKLM\SOFTWARE\Eidos Interactive\Anachronox Demo`; the game runs
without it.

## Running it

- Working directory must be `c:\anoxdemo`: the engine opens
  `anoxdata\*.dat` relative to it (with `C:\` every pack fails to open).
- `anoxgfx.dll`, `gamex86.dll` and `MSVCRT.DLL` load as real PEs (the
  entry's `dlls:`); without them `_PH_Get_Argc_Argv@12` falls to a stub.
- Args are `anox_640gl.bat`'s (fullscreen 640x480 GL). The windowed
  `anox_window.bat` args give a 646x507 framed window that a 640x480 capture
  crops.
- **Headless needs `--gl-renderer=software`.** Without a GL context
  (`--headless-gl` with no native deps) `wglCreateContext` fails and the game
  says "Couldn't load renderer!".
- GL entry points it needed beyond the measured set: `glColor3ub` (GL op
  111, HUD/font colours).
- Mouse is a pointer-lock/`GetCursorPos`+`SetCursorPos` centring loop (no
  DirectInput): drive menus with `relmousemove:DX:DY` (1:1 pixels; the cursor
  starts at about (10,0)); `mousedown:X:Y`/`mouseup` at the cursor's position
  clicks. Esc skips the title logo.

Route (CLI, default tick): "One Moment" -> 3D title logo -> Esc at ~205k
batches -> main menu; New Universe at (265,140) -> "Democratus: Town of
Whitendon" loading screen for ~150k batches -> the opening scene in Fatima's
room with her dialogue "Hi there." (~437k). Batches cost ~0.75 s each in the
world (software GL at 640x480 plus the debug-build UI), against ~1 ms in the
menu.

Evidence: `scratch/runs/20261006T1720Z-anachronox_demo-menu-to-world`.

## Dialogue: click with the game's cursor over the box (solved 2026-10-06)

The opening dialogue was never stuck; the harness clicked in a way the game
cannot see. Measured on boat bx_yg8qxb66 with `--count` slots armed live from
`ctl.js eval` (`exports.set_count` on the main and every thread instance):

- While a dialogue window is open the game context stack is `64,1`
  (gamex86 `GAME_GetContext`, stack at `[0x10029724]`; ui.dll pushes 0x40 when
  it opens a window at `0x10006d43` and pops it in `0x10006377`).
  `selectforward` (ui `0x100045b1`, Space) only acts in context 1, so Space and
  Enter are inert during dialogue by design.
- A line advances through the click handler `0x1000553f` (100 ms debounce on
  `ATime_GetTotalMsec`, then `0x1000535d`), but only while a dialogue window
  has focus: `[0x100e8eb8]` (window id) and `[0x100e8eb4]` (index) are set by
  the picker `0x10005e90`, which hit-tests the game's **virtual cursor**
  (`[0x100f2104]+0x140`, `[0x100f2100]+0xf0`) against the window rectangle.
- The mouse is a recentring loop, so `run.js mousedown:X:Y` at any point but
  the centre reads as a jump: after the first click the cursor sat at (0,0) or
  (162,0), outside the box, focus dropped to -1 and later clicks were ignored.

**Route through it:** one `relmousemove` to put the cursor inside the box
(e.g. `relmousemove:200:60` from the top-left), then for every line
`mousedown:320:240`, ~40 batches, `mouseup:320:240`, ~500 batches. Clicking at
the recentre point adds no motion (the cursor drifts 1-2 px per click). That
walks Fatima's intro to "Cue the snow."; the context then becomes 256 for the
snow/mansion cinematic, which plays by itself in ~70k batches; John's lines in
town take ~9 more clicks; then the context returns to 1 and Boots is under
player control: holding Up (`+forward`) walks him up the street, while 1500
idle batches leave him beside John.
Evidence: `scratch/runs/20261006T1940Z-anachronox_demo-gameplay-w6`.

## Earlier investigation: the opening dialogue "never advances" (parked 2026-10-06)

Kept for the measurements; the cause is the cursor, above.

The opening scene in Fatima's room shows her line "Hi there." and stays on it.
Measured on two runs (one ctl session to 434k, one scripted to 440k):

- Batches in the scene are fast (~300 per few seconds); the ~0.75 s/batch
  seen on the first visit did not recur.
- The in-world cursor follows `relmousemove` (input reaches the game).
- Nothing advances the line: Space (bound to `selectforward` in
  `ANOXDATA\CONFIGS\default.cfg`), left clicks on the box and on Fatima, Enter,
  F1 (`fatstat goals`) -- over ~10k batches.

Ruled out, with how:

- **RSX 3D provider timer.** Its 11 ms `timeSetEvent` callback
  (`mssrsx+0x22d0cda0`) fires once because RSX itself calls
  `timeKillEvent(1)`: Miles opens each 3D provider, probes it and closes it.
  The callback returned normally (`--count` on its unlock landing).
- **A wedged Miles mixer.** The DirectSound mixer timer
  (mss32 `0x211136e0`, 10 ms, timer table at runtime `0x021325cc`) runs: a
  `--watch-log` on its `lock inc`/`lock dec` re-entrancy counter
  (`[0x2114f8cc]`, runtime `0x1e338cc`) shows ~23k clean 0->1->0 passes on
  thread T1 in 30k batches. Single memory dumps catch it at 1 because they land
  mid-pass -- do not read a dump of that counter as "stuck".

- **Silent audio.** Sound mixes: thread T1 makes ~314k
  `IDirectSoundBuffer_GetCurrentPosition` and ~119k `Lock` calls per 60k
  batches. An earlier "zero DirectSound calls in the scene" was a tracing hole,
  not a finding: a guest thread's COM calls were logged as `<ord>` (and dropped
  entirely under `--quiet-api`), so no `--trace-api=NAMES` filter matched them.
  Fixed in the same commit as this note; a trace run before it says nothing
  about guest threads.

Next lead: read how `ui.dll`'s dialogue code decides a line is finished
(`UI_StartTalk`, `ui_skipscene`, `A3SV_Playback_Skip`; scripted playback is
`A3SV_Playback_*` in `planet.dll`). `anoxsnd.dll` polls `AIL_sample_status` /
`AIL_sample_ms_position`, so a voice sample that plays but never reports done
is still possible.

## Named addresses

- `ui.dll` (base 0x10000000) `0x1000de20`: sweeps the 8192-entry widget table
  at `0x100e8f60` (then `0x10055de0`) freeing every entry owned by its
  argument; the hottest code on the Whitendon loading screen.

## 2026-12-10: Miles import from the plugin DLL

`_AIL_set_redist_directory@4` "unimplemented" at batch 11231 was a loader bug,
not a missing API. `ANOXDATA\PLUGINS\anoxsnd.dll` imports `mss32.dll`, which
lives in the game directory; the dependency walk only looked beside the
importer, so the imports fell to WAT stubs. ba75c9afb adds the standard-search
fallback (`dependencyLookups` in lib/process-boot.js). Now anoxsnd.dll and
mp3dec.asi bind the real mss32.dll and a 60 s run is on "One Moment......"
loading the game DLLs. Evidence `scratch/runs/20261210T0630Z-corpus-fixes/`.

## Current-main startup blocker (2026-12-11, Anox3620)

Evidence: `scratch/runs/anachronox-opening-dialogue-runtime-fix-20261211T3620/`.
The initially empty installed fixture was recovered from the original documented
`win-98-games-a-d.-7z/Win98_Games-A-D.7z` source. The complete 7,169,873,753-byte
archive matched recorded MD5 `7610b389f075be9f4ea8b521157e87d2` and SHA-1
`c53417bcc617790d9671ec385c49ee6f018846c9`. Only the Anachronox original media
was extracted; all 114 nonempty cabinet descriptors passed MD5 checks, and
97 original game files were restored (installer support excluded). The generated
96-companion manifest passes its check; fetch-fixture now reports local-complete
(presence/recorded sizes), with independent hashes retained in this run.
The large outer archive was removed after verified recovery; original cabinet
media and a pinned recovery recipe remain. **This is cabinet recovery, not proof
that the native InstallShield installer works. The installer was not executed.**

Original default startup on main `755feb902e4cd250a2f718b3cad3ba8e6b55c134`
(module SHA-256 `c4269e9e3d347a18f3b4b1946e0939535d5f27749beb50d0d6f1aae51842d753`,
all 157 compiler inputs independently matched to that commit) stalls before the
main menu. The CLI uses maintained software GL, registered service clock at
5,000 blocks/s, ordinary cooperative threads, and genuine unchanged Miles and
plugin DLLs. Escape at batch 202000 leaves the black One Moment waiting screen,
which remains visible through batch 315170. No New Universe or dialogue advance is established.

The main thread drains PeekMessage(PM_NOREMOVE), GetMessage, TranslateMessage
and DispatchMessage before reaching frame work at anox.exe `0x458e59`.
Its NULL-HWND USER timer ID 4097 has period 50 ms and original Miles TIMERPROC
`0x21113680`. Built-in hit counters over the final 100 batches record 67
callback entries, 67 returns, zero frame-work visits, 408,009 paid main-thread
blocks and 92,747 guest ms (including sibling work). No multimedia timer
registration is active then. The callbacks return; sample completion and
dialogue scheduling are not demonstrated faults.

A run-local authored x86 public SetTimer/PeekMessage/GetMessage/DispatchMessage
probe, with a 6,000-block callback and the same 50 ms period, reproduces 100
consecutive callbacks and no empty queue at the registered 5,000 blocks/s.
Each callback returns exactly once; KillTimer empties the queue, clock reads
are stable, and every interpreted block is charged. Its desired empty-queue
assertion is RED, but this is **a capacity regression, not proof of an API
contract violation**. Existing timer phase/coalescing contracts deliberately
permit starvation when a callback costs more than its period (also documented
in gta3.md). No timer change or CPU/clock override was made in that run. It
stopped awaiting clarification about a registered capacity correction; there
is no accepted fix or GREEN/original-after claim in that historical run.

The first scope closed after an investigator diagnostic used Object.fromEntries
on the plain-object module map; this was a harness mistake, not a guest fault.
A fresh second scope supplied the observations above and closed with quit ACK,
game/controller/native exit zero, both output EOFs and no leaked processes.
The enclosing exec subsequently returned 143 for an **unknown reason**, so
the historical outer scope must not be reported as exit zero. All 97 original
game files match their restored hashes after both runs.

## Registered startup capacity (2026-12-11, Anox3640)

Evidence: `scratch/runs/anachronox-registered-capacity-startup-fix-20261211T3640/`.
The owner explicitly authorized an evidence-based registered CPU correction.
Fresh Node 24 full builds on main `42495fe30` reproduce the earlier overload:
at the original registered 5,000 blocks/s, startup still shows One Moment at
batch 315170. The next 100 batches have 68 original Miles callback entries,
68 returns, zero frame-work visits, 407,499 paid main blocks and 463,225 paid
aggregate blocks over 92,645 guest ms, with no added idle ms. This bounded
window averages about 6,812 aggregate blocks per callback, implying roughly
136,243 blocks/s just for the recurring 50 ms demand. It is an average including
sibling work and partial callback boundaries, not a worst-case callback bound.

`cliCpuBlocksPerSecond: 500000` gives the unchanged callback and foreground work
headroom. This is the existing CLI service-capacity registration, not a timer
fix or an x86 MHz estimate. Every interpreted block remains charged; timer
periods, deadlines, coalescing, cancellation, callback code and default audio
are unchanged. There are no command-line clock/rate overrides, startup mappings,
audio bypasses, guest patches, optimizer flags or loaded snapshots.

The original default software-GL/cooperative run reaches the main menu at
batch 206140 after ordinary Escape input. New Universe accepts the recentred
cursor click and opens the Whitendon loading screen. In the actual original
run, batches 205537..205539 retire another 8,275 aggregate blocks while guest
time goes from 1958285 to 1958302, still before the unchanged next timer deadline
1958310. Callback entries/returns remain balanced at 546/546 and frame work has
advanced to 434. Thus the original guest, as well as an authored probe, has
useful paid work in a not-yet-due interval.

`test/test-anachronox-registered-capacity.js` loads an authored PE through the
checked loader and uses public x86 USER thunks with real thread ID 1. Its
6,000-block callback at the former default returns 100 times without an empty
queue (RED); with the registered capacity it costs 12 guest ms and the queue
empties (GREEN). Another 907 paid blocks finish at ms 63 before deadline 100;
that next deadline still fires, and cancellation and stable reads pass. The
same final test file is RED against the Git-pinned original registry and GREEN
against the candidate registry. Thirteen maintained clock/thread/timer/boot/
LoadPE tests and the locked Node 24 full build pass. The optional legacy
`test-user-timer-interval.cjs` diagnostic WIP fails its extraction dependency;
it is retained as a failed diagnostic, not counted as a production regression.
Its source already declares intentionally unresolved interval assertions.

New Universe reaches Fatima's **“Hi there.”** at batch 427280. Moving the
virtual cursor upward with `relmousemove:0:-75`, then one centred button
down/up gesture advances it to **“Welcome to the playable demo of Anachronox.”**
at batch 428520. The existing click-handler and line-advance counters each
record exactly one hit. Quit is the next command: no second dialogue response,
movement or deeper progression. All 97 installed original-file and 10 original
media pins remain unchanged; the 96-companion manifest passes. Native installer
execution/validation remains unestablished; cabinet recovery is not installation
acceptance.

The original-after scope has quit ACK, game/controller/native exit zero, both
output EOFs and no tracked leak. Its enclosing exec returns 143 for an unknown
reason, as does one focused-test outer scope whose five tests and native root
all exit zero. These outer results are preserved explicitly; neither they nor
the historical Anox3620 outer143 are relabelled as zero. The preliminary
missing-module harness failure and one slot-admission timeout are also retained.
