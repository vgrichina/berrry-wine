# HyperBall original installer: destination trap not reproduced (9512)

2026-12-19. **Goal incomplete: no compatibility repair proved.** One ordinary
run of the original HyperBall shareware installer advanced beyond the previous
destination-dialog observation into file copying, then exited with guest code
0. No gameplay or complete installed manifest was verified. No production code,
regression test, app registration, or compatibility behavior changed.

## Selection and purpose

Read `AGENTS.md`, `CLAUDE.md`, `TODOS.md`, and the latest HyperBall note,
[`hyperball-installer-first-board-8968-20261219.md`](hyperball-installer-first-board-8968-20261219.md).
HyperBall remained uninstalled/unplayable in that evidence. The existing original
installer gave a concrete destination-dialog failure to investigate without
downloading media. Higher-priority unfinished candidates inspected either needed
a real Windows reference or were parked, held, or already playable. Cave Story,
Drakan, WinQuake, SC3000, Settlers 3, Spelunky and Sam were excluded as instructed.
Guest input and maintained Win16 API tracing here implement Windows 98 emulator
compatibility for this original game; no real-system security work or Wine oracle
was involved. No automatic-review rejection occurred in this task.

## Exact run

Evidence: `scratch/runs/unplayable-game-support-9512-20261219/`.
The original is the existing 2,819,250-byte
`scratch/runs/hyperball-original-8928-20261219/package/hypersw.exe`, SHA-256
`585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555`.
It identifies itself as “HyperBall Shareware Version Installation (C) 1999 Xtreme
Games LLC”. Its installer artwork is not a game board.

Runtime source was read from Git commit
`e55f83a4c47e5b52c6780b0caeff385353e1476a` using the existing canonical-source
reader, excluding foreign WIP. All 163 module source-input hashes were checked
against that commit before launch. The unchanged loaded module was
`build/wine-assembly.wasm` (2,918,360 bytes), SHA-256
`18a12004bc0a055325eaba9ef230e13feb35f9b93592d6d3d32bd09840401a6f`.
`command.json` records the full invocation and facts hash. Node 24.18.1, headless
640×480, frozen CLI stepping, batch size 10,000, maintained `--trace-win16`,
`--max-batches=20000000`, `--max-seconds=600`, emulator slot 2, existing
`tools/native-supervise.cjs` with finite deadline and disk guard were used.
No module or media copies were made.

## Observed route and limits

- Batch 1100: welcome dialog. Enter advanced normally to destination selection.
- Batch 1300: default destination `C:\xtreme\hypersw`. Enter left that dialog
  displayed. A normal click on its OK button at batch 2400 advanced to Installing.
- Batch 3500: retained `after-ok.png` shows copying `Abs64_58.bmp`.
- Batch 8610: `copy-state.json` reports copying `Hbgame.adg`. Later maintained
  trace names `hyper.exe` and further files. These are copy observations, not
  proof of a complete or runnable installation.
- The final 100,000-batch step ended when the guest exited at batch 28212.
  The pending control request reported socket hang-up. No endpoint was contacted
  afterward, and no second original run was started.

The trace contains 88 `_lcreat` and 450 `_lwrite` calls, no all-ones return from
those calls, and no fatal, unreachable, or unimplemented diagnostic. It ends in
DOS terminate-process with `[Exit] code=0`. Native supervision independently
records exit 0, no signal, no leaks, both streams at EOF, and closure at
13:51:39.838 UTC after 173.774 seconds. This does **not** establish that the
installer completed every intended action or that the game is playable.

The previous destination trap was not reproduced, so there is no causal RED
case to repair. No speculative API change was made. No locked full build or
regression suite was run because no code changed; the existing module was
verified rather than rebuilt. A future authorized original run needs bounded
VFS export armed before exit to retain and verify the installed executable,
manifest and supplied README/license before attempting gameplay. This task did
not retain the transient guest installation and makes no installed-media claim.

## Resources and publication

The supervisor sampled minimum available disk of 1,550,098,432 bytes, above the
1,500,000,000-byte floor. No download, host media expansion, cleanup retry,
filesystem setting change, worker, remote box or deployment was used. Remote
box ID, state, expiry and stop receipt are all null. Foreign WIP was excluded
from runtime reads and preserved. Only this dated note is published; run evidence
is ignored, with `result.json` written last after publication and release.
