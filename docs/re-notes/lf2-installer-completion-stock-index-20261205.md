# LF2 authentic index recovered; stock allocation refusal, 2026-12-05

Evidence: `scratch/runs/lf2-installer-completion-stock-index-20261205T214825/`.
The original stock index is recovered. The one admitted stock-game run stops
at an actual DirectDraw allocation failure, before the stock menu or arena.
No emulator defect or allocator change is established.

## Installer completion and recovery

The unchanged pinned installer completes at the sampled batch 124005, after
about 67 seconds of supervised execution. The End window and its native text
report successful installation. Yield-7 samples advance through different
files and percentages; the preceding attempt's 8500-poll cap was premature.

The run-local driver uses the maintained stage-one title-aware Welcome →
Directory → Confirmation clicks and the same End-title completion condition.
It uses `wait-title` for End rather than `wait-title-dump-stop` so it can read
the fresh executable's identity and original index before ordinary quit.
All control step requests spend at most five total batches. The finite End
wait is 100000000 batches, with a 540-second completion deadline, 580-second
CLI guard and 600-second native supervision. The deadline path queues a quiet
installation snapshot; it was not needed or exercised. No reduced-index
transformation or debug-web preparation runs.

Only `c:\\data\\data.txt` is exported with `--save-vfs-suffix`; no media tree
is copied. The recovered 3445-byte file's SHA-256 is
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
It is retained as `stock-data.txt` and checked byte-identical to the narrow
CLI export. Fresh guest `lf2.exe` is 3829760 bytes and hashes to the required
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The installer pin remains
`1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819`.

The harmless actual polling fixture first verifies exact mode selection,
Node 24.18.1 zstd round trip, supported snapshot/eval, nonce acknowledgements,
balanced consumed key/button input, isolated VFS mount and narrow export,
then ordinary quit/native zero/both EOFs. The stock run checks the recovered
file's existence/hash before spawn and its exact `c:\\data\\data.txt` guest
mount before the first guest batch. Existing installed media supplies all
other files; the installed profile is never overwritten.

## Actual stock failure

The ordinary title hover/click starts stock loading. The selected API trace
records 75 successful CreateSurface calls. Call 76 (API ordinal 4795, caller
`0x439a00`) requests an 800x560 OFFSCREENPLAIN surface with descriptor flags
`0x7`, then returns `0x8876017c` (DDERR_OUTOFVIDEOMEMORY). LF2's next MessageBox
says “Couldn't create art surface.” and names `sprite\sys\sorcerer_0b.bmp`.
The personally inspected capture shows this dialog while loading
`data\sorcerer.dat`. The frozen observation is batch 1234; the API failure
occurs earlier in the final five-batch interval.

This run uses the CLI's actual 32-bit display storage, not the earlier
synthetic 16-bit sheet census. The preceding same-size live surface has
32 bpp, pitch 3200 and internal flags 260 (0x104). At the refusal, 75 surfaces
are live, 15819 arena pages are occupied, 309 pages remain free in total and
the largest free run is 274 pages. At the observed format, an 800x560 surface
requires 1792064 bytes including the 64-byte header, rounded to 438 pages.
Even all remaining pages cannot satisfy that request. The 63 MiB / 16128-page
arena remains correctly bounded.

`stock/allocation-analysis.json` retains exact traced allocation order,
descriptors and HRESULTs, plus five-batch surface census changes with pitch,
dimensions, storage, flags and page occupancy. No selected named surface
Release is traced and no sampled surface disappears; 75 successful creations
agree with 75 live surfaces. Census observation boundaries are not exact
allocation/lifetime timestamps and do not trace every GDI allocation.
This is the failure for this authentic index and actual 32-bit run, not the
historical 134-surface observation or synthetic 18483-page demand. There is
no stock menu, arena or playability claim, and no reason here to expand the
arena, drop assets, or return false allocation success.

## Preservation and closure

Installer and stock CLI scopes quit ordinarily with native zero and both
EOFs. Global three-slot flock admission is bounded to 180 seconds, runtime
to 600 seconds and the launcher to 780 seconds; 512 MiB uses one slot. Disk
guards enforce more than 1.5 GiB free on `/home`. All 518 prior media pins,
the reduced index, foreign `little-fighter-2.md` WIP, canonical `0ed643c1e`,
S1254 and S2495 are preserved. The exact tested module remains
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`,
with its prior source/build recovery references in `identity.json`.

No maintained code changes or new build claim. No WARP, CPU measurement,
Wine, workers or remote boxes. Box ID/state/expiry/stop receipt are null.
Owned processes and board watcher close and slots release before the compact
`result.json` is written last.
