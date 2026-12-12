# Commandos: Behind Enemy Lines (demo)

2026-12-12: [Fresh default browser through briefing and camera tour](commandos-browser-first-movement-20261212.md) reached the rendered first mission, then actual primary SIGTERM closed the sole scope before selection or movement; no emulator defect, fix or retry is claimed.

Pyro Studios / Eidos, 1998. Playable demo with two missions (Baptism of
Fire, Reverse Engineering). Registered as `commandos_demo`.

## Fixture

- Source: `test/binaries/win98-games-a-d/commandos-demo-SWonly.exe`, a WinZip
  self-extractor whose payload is the installed game (it carries
  InstallShield's `DeIsL1.isu`), so it is unzipped as is:
  `unzip -q commandos-demo-SWonly.exe -d 'Commandos demo-SWonly/installed'`
  (32 files, 41 MB), then `node tools/gen-win98-games-a-d-manifests.js`.
- `Comandos.exe` (Spanish spelling) imports KERNEL32, USER32, GDI32, ADVAPI32,
  SHELL32, ole32, DDRAW, WINMM, mss32 (Miles, shipped as `MSS32.DLL`) and
  WSOCK32. Data: `wargame.dir`, `DATOS\`, `OUTPUT\*.CFG`, `VIDEO\*.avi`.
- Software DirectDraw, 640x480x16 (dx slot 5 in `--png` captures).

## Route (headless, worked first time with no emulator change, 2026-10-06)

Batch numbers at the default `--batch-size`, `--quiet-api`:

| batch | input | screen |
|---|---|---|
| ~0-300K | - | "Welcome to the playable demo" |
| 300K | keydown/keyup VK_RETURN | main menu |
| 460K | mousedown/up 315,162 | New Game submenu |
| 570K | mousedown/up 275,200 | Mission 1 "Baptism of Fire" briefing (voice-over) |
| 700K | keydown/keyup VK_ESCAPE | in mission: intro camera pan, then the map |
| 880K+ | mousedown/up 30,20 (first portrait) | Green Beret selected, camera centres on him, inventory panel |
|  | mousedown/up 250,400 (ground) | he walks there, footprints in the snow, patrols move |

Escape inside the mission opens the in-game menu (do not press it twice).
A ground click at 320,330 right under the tree canopy did nothing visible;
pick open snow. Use `run.js --control --frozen` + `tools/ctl.js` beyond the
briefing: one 880K-batch scripted run takes ~80 s of wall clock.

Evidence: `scratch/runs/20261006-commandos-demo-move`.

## Fresh current-main first movement (2026-12-11)

Run `scratch/runs/commandos-current-first-movement-runtime-fix-20261211T3668/`
started from the installed original media and a fresh full Node 24.18.1 build
of main `bbfed4f3d5edf105bf1947a74a4a3e0f5366e25e`. All 157 compiler inputs
matched that commit; actual loaded tracked JavaScript was also hash checked.
Module SHA-256: `14cb59b661c574a00f87c2fd0ac541ac333412e0a64e3431c2f095430c900346`.
No historical module, save, snapshot or state was loaded. The renderer was
loaded from that same launch commit through an in-memory require hook to
exclude concurrent foreign edits; other agents' source changes were preserved.

Normal registered defaults were retained: service clock at 5000 blocks/s,
default block budget, cooperative threads, software DirectDraw, audio and
unchanged media/settings. The fresh route reached welcome at batch 160100,
main menu 260200, New Game 275400, and the Mission 1 briefing at 335700.
An Escape press during loading was ineffective; the briefing's ordinary
Escape at 365700 entered the first map by 375800. The scripted camera tour
must finish before portrait selection: the press at 385900 had no visible
selection. After the tour, one successful first-portrait press at 516100
selected the Green Beret and centred the camera by 526200.

Exactly one ground order followed: hover `(450,320)` for 100 batches, left
button down at 526300, release at 526400. At 529400 the selected commando had
walked from beneath the trees (roughly `(420,275)`) onto open snow (roughly
`(445,300)`). With the pointer withdrawn, his new position near `(450,310)`
persisted at 532400; the input observation reported `physicalUp:true`.
Then the run stopped: no second order, combat, stance changes or objective
play. Guest, controller and native supervisor all closed with status 0,
both output EOFs, quit ACK and `leaked:false`. One auxiliary step requester
had status 143 of unknown origin; its completed 365700 ACK was retained,
and the supervised runtime itself did not fail. No generic emulator blocker
was demonstrated, so there is no repair or invented RED/GREEN claim.

Fixture checks covered all 31 manifest member sizes and actual SHA-256 of
all 33 installed files, unchanged after the run. Executable SHA-256:
`9eecc4e856bf95fe626c7651f42d89c6799b1a2e9244c904f8b7dc2e87a1b155`;
manifest SHA-256:
`cd05192a64fd66dcdf2049ea41fab8e98a924cb2000b87cc5f2384f02427a1c9`.
The documented original wrapper was absent locally, so its package hash
could not be rechecked. Historical extracted-payload recovery is distinct
from native installer acceptance, which this task did not validate. No
download, extraction, substitute or settings edit was made. Browser output,
audible playback and deeper gameplay remain outside this bounded result.

Validation: full Node 24 locked build, batch clock, cooperative deadlines,
CLI input timing (source-only), control-input command lifetime, host terminal
shutdown and `check-load-pe-callers` passed. This is a documentation-only
first-response result; the retained logs and selected menu/briefing/selection/
movement images establish the stated scope.

## Audio (CLI, data level)

Two DirectSound users, and the first one is a trap when measuring:

- MSS32 (Miles) opens DirectSound in write-primary mode: `CreateSoundBuffer`
  with `DSBCAPS_PRIMARYBUFFER` (flags 0x1), 22050 Hz stereo 16-bit, Play
  looping. Its ring stays all zeros through menu and briefing; dumping it
  says nothing about whether the game has sound. Its service thread
  (`mss32+0x12b0`) is a `WaitForSingleObject(event, 5)` loop that services
  timers on each WAIT_TIMEOUT; it runs (~73K passes in 300K batches).
- The game itself (`exe+0x44a332` Lock, `exe+0x449e00` Play) streams
  `DATOS\BRIEFING\WAVE\MUS_BR01.wav` (11025 Hz mono 8-bit) into a 32 KB
  looping secondary buffer (flags 0x180e0), refilled from guest thread tid 3
  (`ReadFile` 4 KB chunks). Two more 11025 Hz voices carry the voice-over.

A guest thread's API calls only reach the log with `--trace-api=NAMES`
(`[API T1]` lines); `--trace-api` without names prints none of them, so a
census from the default log undercounts every streaming mixer.

Measured 2026-10-06: `--trace-host=voice_play_ring` shows the music voice
refreshed 75,849 times by batch 760K; a dump of its ring at 750K has peak
1.0 and 91% non-silent samples. Real browser output, FPS and the browser
route are not yet checked.

2026-12-04: [Snow hiding and restored emergence](commandos-mission-interaction-20261204.md) advances the ordinary walking route to a contextual stealth interaction, with current hidden/emerged checkpoints. The new representative recording was stopped by the 6 GB disk guard before END; its nested entry is preparation only. The existing strict walking capsule and active collector recipe remain unchanged.

2026-12-05: [Objective continuation storage blocker](commandos-objective-20261205.md) verifies emerged40369 and exact module/media pins offline. Storage admission prevented any new guest run; useful objective progress, current normal restore and a new strict capsule remain unverified. Nested entry is preparation only.

2026-12-05: [Ordinary objective attempt after storage recovery](commandos-objective-action-20261205T001430.md) normally restores emerged40369 and reviews ordinary controls, including visible pause/selection changes. SIGTERM closes the fresh scope before the final move ACK; useful mission-objective progress and a new durable save remain unverified. No WARP or production change; preparation only.

2026-12-05: [Reserved-batch objective preparation](commandos-objective-20261205T003731.md) verifies retained S40369/module/media hashes. The single 60-second weighted-slot wait expires before guest startup; no new mission action, save or restore. Current qualified inputs remain intact; no supervisor change.

2026-12-05: [Current mission continuation](commandos-current-mission-consequence-20261205.md) proves the finite CLI fixture, normally restores original S40369, and visibly moves the Green Beret through the snow toward the road. An incoming SIGTERM of unknown origin closes the sole original scope at S43009 before a mission-objective consequence, new checkpoint or gameplay WARP. No production defect or canonical capsule is claimed.
