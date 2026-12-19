# Enigma 1.01: original Windows first puzzle, 2026-12-19 (9096)

This is Windows 98 guest compatibility, input and rendering work. The original
packed Windows executable reaches Main Menu, Start Game, the Tutorial level
chooser and **Oxyd Stones 1** after two missing Winsock exports are implemented.
Mouse input moves the black marble and opens an Oxyd stone. No diagnostic
unpacked module, rebuilt game, altered option, asset, audio or clock is used.
The October same-batch click hypothesis remains unproven: ordinary separately
scheduled down/up events work on this route, without a mouse implementation fix.

Evidence is in `scratch/runs/enigma-first-puzzle-9096-20261219/`. These are
functional observations, not performance measurements. No benchmark box exists.

## Media and source

The official upstream-linked download was fetched with normal redirects from
`https://sourceforge.net/projects/enigma-game/files/Release%201.01/Enigma-w32-1.01-w7.zip`.
It is 12,132,834 bytes, SHA-256
`a738a8b1508675bfaf12db07b7bdb42356f013f4c2d5c2a494516d78d25070a1`.
Before extraction, the JavaScript `recover.cjs` checked the archive identity,
central/local directory agreement, member paths, types, sizes and duplicates;
`unzip -t` passed. There are 2,521 entries, 2,460 files and 17,591,277 expanded
bytes. The complete tree, including zero-byte `data/enigma_conf.lua`, README,
licenses and all assets, lives at
`test/binaries/candidates/enigma-101-original-9096/Enigma-1.01/`.
The archive inventory and per-file pre-run hashes are retained. The official
distribution evidence alone is not a runtime result.

The tested source is main `94b63f5921ac490f7d399b9f5b1cab72825930c1`
plus the owned repair patch. The existing Git-pinned source-view recipe excludes
foreign shared-tree WIP without changing it. The canonical baseline module is
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`;
the repaired module is
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`.
`fixed-map.js` belongs to that module. Build facts, source read manifests,
baseline and intermediate modules are retained, some as byte-verified gzip.
Recover gzip files with Node `zlib.gunzipSync` or standard `gzip -dc`.
After the final pull, main was
`0741dbfc37e332fdcc80d378ee65f4e0efd38866` (only Pocket Tanks documentation
changed). A fresh Node 24 locked full build against that main plus the owned
repair passes and produces identical module, compiler facts and region map.

## Causal repair and regression

The shipped packed executable on the baseline exits before any game window at
batch 650: API 963 `GetProcAddress(WS2_32, "gethostbyaddr")` returns NULL,
then API 964 is `ExitProcess(0)`. With that export repaired, the same original
route gets past API 963 but API 965 requests missing `htonl`, followed by exit.
The final repaired route passes both lookups and enters SDL and the game.
Retained fresh startup traces show each step; no game bytes were changed.

`gethostbyaddr` now exports by name and ordinal 51 for both Winsock DLL names.
It returns the known virtual machine record, with network-order address,
terminated name and nonnull empty alias vector. It validates startup, address
family, length and readable guest span; unknown virtual reverse records report
`WSAHOST_NOT_FOUND`. It uses the existing resolver result storage and does not
query host DNS. This does not add per-thread resolver storage or reverse records
for arbitrary addresses. `htonl` exposes the existing `ntohl` byte-swap handler
under its missing public name. The ordinal 8 implementation already existed.
The string pool grows by 16 bytes to accommodate the added lookup strings.

`test/test-winsock-gethostbyaddr.js` uses a synthetic PE and actual public
name/ordinal thunks. It checks stdcall stack cleanup, preserved registers,
forward/reverse hostent layout, byte order, startup/cleanup, invalid family,
length, null/wrapped pointers, unknown address and a protected page crossing.
It also checks public `htonl` by name and ordinal. The retained baseline fails
on the absent reverse export; the intermediate module fails on absent `htonl`;
the final module passes. The new test is discovered in the unit tier.
Node 24.18.1 full locked builds and the focused results are retained.
Neighbors pass for asynchronous hostname resolution, invalid-socket select,
hostname round trip, the virtual Winsock core and system DLL/DirectSound
ordinals. The core test initially
failed to compile because its test-only pool expansion matched an obsolete
literal capacity; matching the declaration instead restores its intended
0x2800 test pool without enlarging the shipped module for test strings.

## Original route and reviewed images

Mount the candidate parent tree once, use `C:\Enigma-1.01` as CWD, and explicitly
load providers in this order: existing `test/binaries/dlls/msvcrt.dll`, followed
by packaged `zlib1`, `libpng12-0`, `SDL`, `SDL_image`, `SDL_mixer`,
`libfreetype-6`, `SDL_ttf`. Packaged conditional DLLs remain available in the
complete tree. The retained `route5-args.json` gives exact arguments.

Runs use the maintained frozen control session and input/screenshot client,
`--branch-clock`, ordinary service clock, batch size 20,000 and steps no larger
than 256. The 640×480 host viewport clips the decorated window's right/bottom
edges; screen-to-client offset is (23,43). No settings were changed to compensate.

- At 5120, Main Menu shows Start Game. Move to (343,212), down at 5124,
  up at 5132. The title changes to Level Menu, which paints after more work.
- At 5772, select the first tutorial preview at (105,145), down at 5776,
  up at 5784. The puzzle is fully visible at 6552 (`route5-puzzle.png`).
- The black marble starts near screen (135,252). A relative upward input at
  6552 moves it near (135,231), as shown in `marble-document.png` from route 4.
  Additional ordinary mouse inputs, followed by pause/resume, yield a marble
  near (255,126) and the upper-left Oxyd stone at (327,155) changing from blue
  to its question-mark face (`route5-open-stone.png`, batch 7656). This is an
  actual puzzle consequence; no document text or puzzle completion is claimed.

Route 4 was stopped by its conservative 1.6 GB disk guard during Abort Level,
with SIGTERM and no leaks; it did **not** quit normally. Route 5 is a fresh
process with unique control acknowledgments and the earned sequence repeated.
Earlier baseline exits and one scratch-controller acknowledgment-directory
collision are retained as failures, not relabeled successful gameplay. Closed
process endpoints were never reused.

Route 5 then uses Escape at 8240/8272 to return to Main Menu, followed by Quit
at (343,392), down at 8536 and up at 8568. The guest exits normally at batch
8630 with `[Exit] code=0`. The pending final step has no reply because the
guest closed; the scratch controller consequently exits 1. Its native receipt
records exit 1, no signal, no supervisor termination and no leaks. That wrapper
status is separate from the observed normal guest Quit.

## Fixed work and recovery

The [perf preparation entry](../perf/recipes/enigma/first-puzzle-9096/README.md)
declares batches **6552..7656**, branch clock and the complete earned input
plan. The identical full plan must be used for snapshot creation, maintained
snapshot verification and any WARP capture, including earlier menu inputs and
the future pause/resume events and menu exit.

A fresh scheduled-input route saves `puzzle.wasnap` exactly at 6552:
13,041,044 bytes, SHA-256
`35c8a8923bc45b2a7abebe2686dc3cd60035bce8ed6c8a36e8814f967e942807`.
Its start image matches the independently earned puzzle image byte for byte.
Maintained `snapshot-verify.js` with that same complete plan passes 6552..7656:
25 chunks, complete memory, all 5,154 mutable globals in each of two instances,
all 21 host parts, round trip and 237,767 crossings. A/C end PNGs exactly match
the independently reviewed `route5-open-stone.png`. The verifier uses the
maintained bounded reference-storage mode; keep `puzzle.wasnap` and
`verify-gameplay/A-end.wasnap` as the raw bases for its tiny referenced outputs.
All three verifier processes and their native supervisor exit 0 without leaks.

Two preliminary snapshot commands closed as harness errors: the first retained
the CLI default 200-batch limit, and the second put verifier output in the
supervisor's already populated directory. Their logs remain. Fresh corrected
commands use an explicit 9000-batch ceiling and a separate empty verifier
directory. They do not reuse retired endpoints or alter the game configuration.

WARP and CPU receipts remain unavailable; the entry is UNREADY. After retaining
the unique snapshot and verifier bases, free space was about 1.568 GB, only
about 18 MB above the conservative live-run guard. No unbounded WARP capture was
launched under that shared disk pressure, and no WARP size or timing is inferred.
