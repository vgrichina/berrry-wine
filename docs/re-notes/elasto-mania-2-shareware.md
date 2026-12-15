# Elasto Mania II shareware 1.01

The official, redistributable Elasto Mania build: the developer's site
(`https://elastomania.com/`, "You can try the old Shareware version here")
serves `files/elastomania_ii_shareware_v101.exe` (2017, Balazs Rozsa). The
registered Elasto Mania 1.0 in `candidates/elasto-mania/`
([elasto-mania.md](elasto-mania.md)) has no redistribution right; this one
says "You are welcome to distribute this game freely ... as long as you don't
change it in any way" (full terms and hashes: `test/binaries/SOURCES.md`).

App id `elasto_mania_2_sw` (`LOCAL_CANDIDATE_APPS`; not on the desktop, the
owner decides). Fetch: `node tools/fetch-candidate-corpus.js --id=elasto-mania-2-sw`.

## Installer (2026-12-14)

Wise Installation Wizard (Wise32, `WiseMain`), 3,003,925 bytes, same family
as the Elma 1.11a shareware installer. 7z cannot open it;
`tools/wise-extract.js` (elma1-sw, a4eef9b95) unpacks it without running it.
The PE ends at file offset 0x3a00; the overlay's first CRC-checked
raw-deflate stream is at 0x3ab0, and 21 streams follow back to back to end
of file, each trailed by its CRC-32. Stream 0 is the wizard bitmap, 1 the
compiled script, 2-10 and 19-20 the installer's own DLLs/dialog data, 11
`UNWISE.EXE`, 12-18 the game. The names come from the script's install-file
records, which end `... start end dosdate dostime size zero[20] crc32
"%MAINDIR%\name"`; their start/end offsets are relative to stream 5, not
stream 0, so they were matched to streams by CRC-32 + size, then pinned by
index and SHA-256 in the corpus manifest. Payload:
`Elasto_Mania_II_shareware.exe` (528,384), `default.mif` (13,237,685, all
game data), `readme.rtf`, `elma.ico`, three editor PDFs.

## Imports and setup

DDRAW (`DirectDrawCreate`, windowed: `SetCooperativeLevel(hwnd, DDSCL_NORMAL)`,
no `SetDisplayMode`), DINPUT (`DirectInputCreateA` v0x300), DSOUND, WINMM,
SHFOLDER. `tools/unimplemented-imports.js` flags only `mmioSeek`, which is a
false positive (`$handle_mmioSeek` exists in `src/09a3-handlers-audio.wat`).
No `DirectSoundCreate` call in the first 400 batches (title + menu), so sound
was not exercised.

`SHGetFolderPathA(CSIDL_COMMON_APPDATA / CSIDL_COMMON_DOCUMENTS)`: on first run
the game writes its tutorial levels to
`C:\WINDOWS\All Users\Documents\ElastoMania\elma_ii_shareware_101\lev\*.lev`
and progress to
`C:\WINDOWS\All Users\Application Data\ElastoMania\elma_ii_shareware_101\wrt\state.dat`
(the app's `persistFiles`).

The main window is `CreateWindowEx` 1032x796 at (20,20): a 640x480 or
1024x768 desktop crops it, so the app sets `minDesktop` 1280x1024 and the CLI
runs below use `--screen=1280x1024`.

## How far it runs headless (2026-12-14)

Evidence: `scratch/runs/20261214-elma2-sw/` (`result.json`). Clock
`--batch-size=200000 --tick-ms-per-batch=16`, no crash, no unimplemented API.

- batch ~300: title screen "Elasto Mania II / shareware version 1.01" (`s400.png`).
- Enter (batch 450, held 15 batches): main menu Play / Play External File /
  Replay / Options / Player management / Stats / Editor (`e570.png`).
  Further Enter presses do nothing here: menus are driven by the underlined
  accelerator letters (or the mouse).
- `P` (batch 600): PACK A / PACK B (`p700.png`). `A` (680): Pack A level grid,
  level 1 open, others locked (`l760.png`).
- `1` (780): the game loads level 1 for ~1,500 batches (~300 M guest blocks)
  without presenting, reading `default.mif` in 4 KB pieces and decoding
  pictures; the frame stays frozen meanwhile (`m860.png`...). It is progress,
  not a hang (file position advances every batch; `run7.log`). Then "Default
  Controls" (`g2400.png`). Snapshot here: `controls.wasnap` (batch 2400).
- Enter (2420): level 1 riding view with timers and minimap (`r2520.png`).
  Holding Up 2550-2780 drives the bike along the terrain and the scene
  scrolls, with the bike in a wheelie and the run timer advancing
  (`r2650.png`, `r2750.png`, `r2850.png`); by 3000 the ride has ended in a
  fall: "Player1, you failed to finish" with Play again / Replay / Save
  replay (`r3000.png`).

So: title, menus, level start and riding with crash/result all work
headless. Open: the level-1 load costs ~300 M guest blocks of decompression
(~10 s wall headless on a loaded laptop); browser fps and sound are
unmeasured (the browser was held by another agent).

## Branch-clock gameplay performance input (2026-12-15, Elma2Perf6572)

Fresh main `6fe245335` now has a reusable level-1 riding checkpoint and complete
active gameplay WARP. The original eight local media paths were verified in
place (17,039,666 bytes); no download, media copy or renderer default changed.
This work implements and measures the Win98 emulator's compatibility with the
original game; input is sent only to its emulated Windows API.

Current route was re-earned with frozen control and observed cues, rather than
reusing the laptop's fixed ticks: title300, Enter300–310, P360–370, A400–410,
level1 re-observed and selected1450–1490, Default Controls1790,
Enter2290–2330, riding2350, save2351. Service branch-clock is 20M blocks/s,
batch200000, seed42, screen1280×1024. The first brief level-key press missed;
that observation and every actual command are retained. Complete WAT/compiler/
emitter provenance matched all162 Git inputs; no compile was needed.

Unchanged snapshot-verify saves S2353 with finite slide20 and k20: full512MiB,
all5150 original mutable globals, all21 host/backing parts, crossings4484,
PNG and 25-chunk roundtrip PASS. From that save the balanced drive/brake/
release/rotation route records2353–2800:447 runs,4470 guest milliseconds,
100 authentic presentations, ending in the ordinary crash animation. The later
result menu is excluded. This meets maintained active-100-presentations-v1,
not the older eight-second minimum. Full original/recorded PNGs remain in the
corpus, with the original later result retained separately.

Heavy full-scan WARP has complete END; FULL1541953012/3439822157 and
GHASH2518819516/4216151235 pass strict replay, with all512MiB and all5151
wrapped globals native-equal. All130173 export crossings,91503 imports,
1052 memory records/11964381 bytes and original host state remain retained.
No range shortcut, fingerprint migration, counter reset or guest write was
used. A borrowed named twin was correctly rejected before replay; the actual
unnamed twin was derived by the unchanged snapshot transform. The first
8d/5M capture's36 presentations and desktop-vs-surface PNG comparison failure,
and the first20M route's earlier fall, are excluded raw negatives.

Recipe and recovery: [riding-6572](../perf/recipes/elasto_mania_2_sw/riding-6572/README.md).
Evidence: `scratch/runs/elma2-perf-20261215T6572/`; immutable corpus:
`scratch/perf-suite/elasto_mania_2_sw/riding-6572-20261215/`.

Quiet baseline on owned AMD EPYC/four-core `bx_y6nuppnt`: five original samples
per V8/SpiderMonkey, median whole-engine user CPU3897.445/3147.561ms, or
38.97445/31.47561ms per actual presentation. Startup/compile/restore/tier-up/
verification are included. All ten ElmaII samples passed FULL, every memory/
global endpoint, native identity/custody and wait4, and all five original record
pairs pass the maintained suite aggregate for this required app. These numbers
do not estimate browser throughput or shared-host headless fps.

The later Claw sample failed a last-MARK versus native-END memory comparison;
the original whole-batch failure remains retained. No ElmaII sample failed,
was replaced or was discarded. Evidence was retrieved before verified archive
at10:48:48.886Z (`stop_b304ed9078630f41`, expiry13:37:40.280Z).

Elma2Perf6572 final quiet PMU (2026-12-15): five original `node --predictable`
repeats on `bx_jaf3v532`, Node24.22.1/V8 13.6.233.17-node.58, passed complete
END/FULL/GHASH and native START/END all512MiB/all5151globals. Real
`instructions:u` median **46,281,830,042** (447 calls, 89,400,000 retired guest
blocks, 100 original presentations). Exact sudo perf6.8 path, actual PID/start
identity, five-byte FIFO ACK `61636b0a00`, equal enabled/running times and
closed process groups are retained. The enabled replay interval excludes
startup/compile/restore/verification; whole-engine user CPU above includes them.
No optimization or browser throughput claim. Initial PMU box `bx_r333ppt5`
failed before replay when sudo stripped plan environment; zero accepted samples,
raw failure retained, fresh explicit-argv scope independently calibrated.
All three owned boxes are verified archived after SHA backcopy:
`bx_y6nuppnt` / `stop_b304ed9078630f41`, `bx_r333ppt5` /
`stop_67d6a78457a9def0`, `bx_jaf3v532` / `stop_037941ede064ce97`.
Corpus final metadata is `qualified-recovery.json`, tracked as recipe
`recovery.json`; original capture pins remain unchanged. Complete162-input
closure matches main70761e3b3 (docs-only delta from capture6fe245335).
