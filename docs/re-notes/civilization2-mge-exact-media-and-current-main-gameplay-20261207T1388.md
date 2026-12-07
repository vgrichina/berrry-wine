# Civilization II MGE: exact media recovered; current-main map and Rome founding

Run `civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388`,
2026-12-07 UTC. The MGE half of the 1228 missing-media blocker is removed.
The registered original runs to the Roman map and visibly founds Rome. This
is a bounded gameplay observation, **not a release promotion**. City detail,
separately observed unit displacement and a later year remain open. No Win16
variant was fetched or run. Ordinary guest inspection and input here are
Windows 98 emulator compatibility engineering.

## Exact original media

The unchanged registered source is Archive.org item
`20240816_20240816_0053`, original member
`Civilization II - Multiplayer Gold Edition (USA).zip`. The complete
631,468,416-byte original stream matches registered SHA-1
`093426898e4fcd5397985079b0cf4b1aa77f6340`; metadata also matches that pin.
The range-read ZIP catalog was parsed with the maintained `lib/zip-mount.js`.
One subsequent full stream hashes every archive byte and inflates only the
ten missing, exact named tracks: **01 and 04–12**. Every recovered member
passes its catalog CRC and manifest byte length, and receives a SHA-256 pin.
Their combined recovered size is 701,930,880 bytes.

No ZIP file, duplicate extraction tree, replacement CUE, repack, placeholder
track, Python or Wine was used. The maintained corpus fetcher's complete
installation/preparation path was inspected but not invoked because it also
writes installation trees and browser manifests. The task-owned streaming
recipe instead leaves existing files untouched. Members stay unverified in
the owned run directory until all checks, including the original archive
hash, pass. `verified-recovery-recipe.json` is fsynced before publication;
each member is then hard-linked to its previously absent exact destination,
and its owned temporary name is removed. No downloaded archive requires
later cleanup or recovery.

`media-adapter-pass.json` and `media-after-pass.json` verify **all 150 prior
present path hashes unchanged**, including Tracks 02/03 and CUE byte pins,
before and after gameplay. The ten new tracks have their exact registered
sizes and recovered SHA-256 values. Both host-only checks use the production
`openParts` → `mediaImport.analyzeCueBundle` boundary, successfully analyzing
all 12 tracks and the real data-track ISO. The extracted `cd/` and
`installed/` trees were not substituted for the mixed-mode image. The source
URL, original hash, catalog, extraction checks, destination hashes and
reproduction scripts are retained in the run.

## Actual tested source and route

Runtime/compiler source pin is published main
`ea360d76b5ad3a19e2792d0934ca2ad63a063c19`. At invocation HEAD was
`ea6cea6e8647ed0d83d5bddf24efc916dc1c36a3`; the recorded comparison proves
all protected runtime/compiler/test/loader/font source identical. The newer
commit changes documentation only. Foreign shared source WIP is excluded,
recorded as a binary diff, and preserved.

The published scoped Git loader authenticates 6,165 source entries, reads one
blob at a time, and refuses unpublished or out-of-scope protected files.
Native tests cover the loader, protected descriptor reads, Worker startup
with empty environment/execArgv, every source blob, control envelopes and
the strict restore observer's negative case. Compiler closure inputs and
hashes are retained. The compiled base module is SHA-256
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`;
the actual snapshot-enabled module compiled by all three guest processes is
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
The exact snapshot twin is retained and independently matched to the actual
compile observations. No eager source archive, mutable source fallback or
source-tree copy was used.

The original is the registered PE `installed/civ2.exe`, 1,970,688 bytes,
SHA-256 `f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`.
Actual runtime is `/opt/actions-runner/externals/node24/bin/node`,
**v24.22.1**. One original uses `--app=civ2_mge --batch-size=100000
--clock=batch --tick-ms-per-batch=20 --snapshot-control`, 640×480, frozen
stdin control, the pinned module, and a 2,400-second deadline. Full commands,
ACKs and actual batch boundaries are retained. It advances **3,491 batches**
and exits normally in about seven minutes. Exactly ten PNGs were reviewed.

The first prompt at 700 offers Heralds off, already selected; an ordinary
click accepts it. The intro decodes at 1200. Enter skips it to the main menu
at 1300. Default setup choices are accepted only after inspecting each actual
dialog title: world size, difficulty, competition, barbarian activity, rules,
gender, tribe, Caesar's name, and city style. Building World is visible at
2400; the normal stack-aware peek detector completes generation, reaching
`In the Beginning . . .` by 3100. Enter opens the **Roman map at 3150**, with
Settlers, 10,000 people, 50 gold and **4000 B.C.** visible.

Numpad-6 edges are balanced at 3150/3155. At 3200 their two events are still
queued and the screenshot is byte-identical to 3150, so that image proves no
displacement. A normal `keypress:98` requests city founding; by 3250 the
queue has drained and the actual `What Shall We Name This City?` edit holds
Rome. Enter accepts it. At **3350 Rome, its population-1 marker and the
`Your First City` tutorial are visibly rendered**. This is the concrete
gameplay consequence; input scheduling alone is not used as its proof.

## Precise remaining gates

After dismissing `Your First City`, PNG 10 at 3441 shows a **black tutorial
body with its OK button drawn**. Read-only host inspection finds the city
window and its controls created. A reviewed click on the visible OK button
is dequeued/dispatched, and the final queue is empty at 3491. No further PNG
is taken. Consequently the city detail canvas is **not visually qualified**;
the black frame alone does not establish a persistent city-rendering defect.
The earlier naming frame also caught an incomplete black tutorial paint,
whereas the subsequent First City tutorial rendered text correctly.

The next game investigation should resume the retained founded-city BEST
under its exact source/module/arguments, first perform the strict restore
comparison, then inspect the settled city/tutorial boundary and establish
an ordinary city-production or later-year consequence. Obtain a distinct,
settled before/after unit view if claiming displacement. No later year,
production completion, browser, touch or audible output is established here.
No causal generic emulator defect was isolated, so no speculative production
fix was made. No production code was committed; the compile/focused checks
are not described as a new locked full-build result.

## Snapshots and custody

FIRST saves at the first quiet batch **1**, with an original continuation to
41. BEST saves the visibly founded-city state at **3351**, then advances the
original exactly 40 to **3391** before further input. Separate fresh restore
scopes compare all **536,870,912 memory bytes**, including zero pages, after
all host serializers: FIRST has 128,231 zero pages and one instance; BEST has
120,154 zero pages and two instances. Every instance's **4,415 globals** and
all **19 complete canonical JSON/blob host parts** match before any STEP.
Both restores then advance exactly 40 to 41/3391 and quit normally. The
negative observer test rejects changed run-loop JSON even with all 19
digests equal. These are restore proofs, not performance or WARP results.

Finite 900-second admission takes weighted slot 2 only after checking the
latest live Heroes priority; no preemption occurs. Slot 2 is released after
both restores. Original input comprises 16 balanced key pairs, two balanced
mouse pairs and one WM_CHAR command. All are released, with queue zero at
normal QUIT. Raw traces distinguish 41 dequeues from 24 DispatchMessage
records; these counts do not claim one-to-one correlation. Original and both
restores exit 0 with null signal. Native scopes are nonleaking; root, keeper,
independent finite watchdog and board watcher join. Logs reach EOF, gzip
completion/CRC and fsync. The minimum admission-lifetime sampled home free
space is 2,862,010,368 bytes, above the 1.5 GB floor; recovery is independently
disk-guarded. Unique media and module hashes, own input/note patches,
publication receipts and artifact seals precede `result.json`, written last.

Foreign WIP and automatic-review rejected actions **and parts** remain
untouched. No worker was spawned, and no heavy capture, local WARP, timed
benchmark, public deployment or temporary box was used. CPU/FPS are null;
box ID/state/expiry/create/delete/stop receipt are all null. The unique per-app
entry is `scratch/perf-suite/civ2_mge/exact-media-and-current-main-gameplay-20261207T1388.json`.
