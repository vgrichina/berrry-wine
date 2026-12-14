# Outwars — trial (`outwars_trial`)

SingleTrac / Microsoft, 1998, Direct3D (DirectX 5), Watcom-compiled (register
calling convention). Candidate `outwars-trial` (archive.org `Outwars_1020`,
`owtrial.zip` → `owtrial.exe`, a WinZip self-extractor that 7z unpacks into
`installed/`: `owtrial.exe`, `owres.dll` (resource strings), `QMIXER.DLL`
(QSound mixer), data folders). Reaches in-mission gameplay with movement.
Evidence: `scratch/runs/20261011T0605Z-outwars-w6`.

## Running it

```sh
DISPLAY=:0 node test/run.js --app=outwars_trial --no-build --quiet-api --quiet-blocks \
  --no-close --stuck-after=0 --headless-gl --max-batches=71000 --input=...
```

`QMIXER.DLL` must load as the real DLL (the registry seeds it; with a bare
`--exe` pass `--dll-seed=.../QMIXER.DLL`), otherwise its exports fall to WAT
stubs and the game dies on `QSWaveMixInitEx`. Default clock (200 ms/batch).

| batch | input | screen |
|---|---|---|
| ~4045 | — | (before dc7e8454d: "Outwars Audio Compression Error: ACM is not installed", Enter dismissed it; gone now) |
| ~4700 | — | "Outwars CD Audio Error: Another program has the CDAUDIO device locked" (MB_RETRYCANCEL) |
| 4800 | **Escape** (Cancel = play without music; Enter = Retry loops) | |
| ~9000 | — | TRIAL VERSION title |
| ~20000 | — | main menu (Solo Campaign / Single Mission / Group Maneuvers / Options / Exit) |
| 20500 | click (113,228) SINGLE MISSION | mission list (ia01, anub02) |
| 27000 | Enter | briefing "Single Mission - Exercise 1" |
| 37000 | click (95,291) CONTINUE | loadout (Weapons … Launch, Briefing) |
| 45000 | click (113,364) LAUNCH | mission loads |
| ~56000 | — | in mission: marine on a platform, HUD |
| hold Up (VK 38) | — | marine moves to the platform edge; radar changes |

## Identified code (owtrial.exe, image base 0x400000)

- 0x4d89ea: top-level init → 0x48b500 (game run) → 0x48d704 → 0x4cdecc (cleanup)
  → window-rect save → shutdown.
- 0x48b55a: `0x4ed84c` graphics init; non-zero → exit path 0x48ba4e.
- 0x4ed84c: DirectDrawEnumerateA(callback 0x4f219c); fails with 0x887600de if
  no driver was accepted (flag 0x136402c).
- 0x4f219c enumeration callback: DirectDrawCreate(guid) → QI IID_IDirectDraw2 →
  `IDirectDraw::Release`, and **continues only if that Release returns 0**
  (0x4f2219); then GetCaps on IDirectDraw2. Needed per-interface DirectDraw
  reference counts (36dfe2bb3); before that the game silently exited after
  creating its window.
- 0x5017xx: generic error reporter; message text from owres.dll string table,
  table of {caption, text, flags} at 0x52e0b0.

## Audio

QMIXER loads `msacm32` and resolves acmFormatSuggest/acmStream*. Since
dc7e8454d the ACM has the MS-ADPCM and IMA ADPCM codecs of a stock Win98
(decode to 16-bit PCM in WAT), so `acmFormatSuggest(ADPCM → PCM)` and
`acmStreamOpen` succeed and the "ACM is not installed" box is gone. Measured
2026-10-11 (boat, main 8373af6cd, route to the main menu): 2 streams, 18
`acmStreamConvert`, 3 `IDirectSoundBuffer_Play` and ~20k `Lock` (QMixer
streams into DirectSound; `--audio-out` records waveOut only, so it stays
empty). The first converted block (512-byte mono MS-ADPCM -> 2024 bytes) is
real signal: min -32172, max 32356, RMS 21388. Evidence
`scratch/runs/20261011T0740Z-outwars-acm-adpcm-w4`. The CD-audio box comes from
`mciSendCommandA(MCI_OPEN, type cdaudio)` failing; Cancel continues.

## Original browser first mission, 2026-12-12

Fresh published main `56d20eaed92e756aa4fbb3cf202cee8399d59c9f`
(including scheduler cancellation `fb68d0cdf`, queue status `34a1d5270`
and the FPU/uop changes) reached the original first mission without a runtime
fix. The fresh module was SHA-256
`f7b6c006aa74b60e3d61e312848056b8029d731e2c3811664c870044eb00e265`;
all 157 compiler inputs and served source/media hashes were pinned separately.
Later foreign PostQuitMessage WIP was excluded from this runtime identity.
Evidence: `scratch/runs/outwars-browser-first-mission-runtime-fix-20261212T3932/`.

The original archive matched SHA-1
`210573eb1acc875cad970573c788f446a93c4b5d`. The installed directories had
zero surviving files; all 390 original files were recovered by temporary
static extraction, missing-only copies and per-file hashing. The browser
manifest was run-local, served at the registered URL. No installer ran, no
candidate configuration was written, and VFS/registry changes were temporary.
The registered real `QMIXER.DLL` loaded, the AudioContext ran, and no ACM error
appeared. Existing ADPCM decoding was preserved; audio quality was not measured.

Default browser Worker, audio, deadline clock and renderer settings were used,
with no clock or renderer override. The old 200 ms/batch route above is CLI
history, not a browser setting. The actual startup dialog was **Outwars CD
Audio Error**: “Another program has the CDAUDIO device locked.” Its remaining
text offered Retry or Cancel to play without music. One ordinary Escape
cancelled it. No agreement appeared or was accepted.

The visually confirmed route was Single Mission → selected `ia01` → Play Game
→ **Single Mission - Exercise 1** briefing → Continue → original loadout →
Launch → marine on the platform with HUD. Enter did not immediately advance
the mission list; clicking Play Game did. Delayed transitions and additional
clicks at Continue's old position opened the loadout's Help Topics window;
ordinary title-bar X closed it. Escape while Help was open changed the
underlying game view. These observations are retained, without inventing a
compatibility fix from this incidental UI detour.

Exactly one normal trusted browser ArrowUp down/up lasted 603 ms. Read-only
physical key observation bracketed `0 → 32768 → 0`; the released queue drained
to zero. Compared with the immediate neutral PNG, the marine's walking pose
and platform/terrain translation showed forward response. Two released
captures retained the changed view (the final sample was 749 ms after keyup),
then the run stopped. No second movement pulse, firing or deeper mission play
was attempted. DirectDraw presentation was visible; no separate D3D render
Worker endpoint identity was observed. This establishes first control only.

The locked Node 24 full build and focused DirectInput, terminal-stop,
forced-retirement and LoadPE caller checks passed. Browser exit was zero with
both output EOFs; native supervision exited zero with `leaked:false`. Guest
memory released without a pin; the local server/profile closed. The admission
record's slot is null because an old environment label remained in the
observer, but actual nonblocking `flock /tmp/wine-emu-slot-1.lock` and its
native PID receipt prove admission. Publication and bounded exact-CI status
are recorded in the evidence; queued CI is not a pass. No Boat box was created.

## CLI first-shot assignment 5764, 2026-12-14 — UNKNOWN

Evidence: `scratch/runs/outwars-first-shot-20261214T5764/`. All 390 installed
files matched a fresh static extraction of the original archive (SHA-1
`210573eb1acc875cad970573c788f446a93c4b5d`, SHA-256
`380ab4c815d8c806b51c60ac282ba11ca016e8c8ade07f9bc786f8d481ae6198`).
There were no extra installed files; no installer or candidate writes occurred.
The included `OUTWARS.HLP`, topic 37, explicitly identifies Left Ctrl,
Right Ctrl and mouse button 1 as **Fire Selected Weapon**. Left Ctrl was
selected for one planned balanced pulse. The README and help copyright topic
were read; no disassembly or agreement acceptance occurred.

The physical-tree Node 24 locked full build passed. A separate fresh canonical
compile used committed **LOCAL/unpublished** main
`400d0794226ae0c3cd10ddf1a5589f26ce187cec`, with all 160 source inputs matching
Git bytes through an in-memory read view. Foreign WIP was excluded without
changing the shared files. The candidate module SHA-256 was
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`;
the physical build has a separate identity. These are preparation identities,
not proof that the original guest consumed the candidate module or host code.

One finite CLI scope was admitted with one slot, a 600-second primary deadline
and 30-second cleanup. Before spawning, all payload and candidate-module hashes
were checked again. The authored outer recorder and controller both tried to
create `original.stdout.log`/`original.stderr.log` exclusively. The controller
hit `EEXIST` immediately after spawning the CLI, and the scope closed.
Native supervision exited 1 with `leaked:false`; the outer process was actually
waited and both output EOFs arrived. The recorded CLI PID/start identity was
subsequently absent, but its own actual wait, consumed-runtime hashes and
normal Stop receipt were not retained. The supervisor's sampled process census
does not fill that gap.

No menu/HUD capture, input delivery, first shot or ammo change was established.
This is an authored harness failure with unproven guest start, not a diagnosed
game failure. Missing Stop custody closed the assignment: no second launch,
replay, shot or emulator change followed. CLI process exit is the memory
lifetime limit; browser memory/audio ACKs were not available. The earlier
healthy browser movement evidence remains separate. No browser/GPU/audio/perf,
CI or Windows-parity acceptance is claimed; no Boat box was created.
