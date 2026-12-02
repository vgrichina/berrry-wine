# Dungeon Keeper tutorial diagnostic run, 2026-12-02

One fresh execution of the maintained gameplay test **failed the original
tutorial assertion**, with `bottomOrange=262` against `>3000`. The complete
statistics were `colors=192, nonBlack=237751, bright=808, red=26335,
orange=4009`. Evidence: `scratch/runs/20261202-dungeon-keeper-tutorial-diagnostic-run/`.
This is original guest compatibility testing in the Windows 98 emulator;
scripted controls address only the emulated game.

I personally inspected `diagnostics/captures/dungeon-live.png` and
`dungeon-tutorial.png`. Both show the dungeon heart, minimap and 5000-gold HUD.
The tutorial capture adds a bottom panel outline, but its interior has no
tutorial text. Heart/flame animation and cursor differences do not establish
an input-caused camera movement. The later changed-pixel, trap and exit
assertions were not evaluated because the tutorial assertion failed first.
No route was extended or repeated after failure.

The new diagnostics supply the historical attempt's missing observations:

| Observation | Actual returned batch |
| --- | ---: |
| Menu first satisfies the maintained detector | 110 |
| Hover capture and pointer eval (`x=190,y=60`) | 136 (eval itself supplies no batch) |
| Start mouse-down queued | 136 |
| Start mouse-up queued | 139 |
| Dungeon first satisfies detector / Right-down queued | 280 |
| After eight steps: tutorial capture / Right-up queued | 288 |
| After two release steps / cleanup requested | 290 |

`diagnostics/ledger.jsonl` retains all 164 command requests and replies, 25
capture-stat records and quit request/completion. Queue replies and CLI
`[input]` lines identify queue/injection batches, not guest consumption.
The menu probes are 30..110 by tens; dungeon probes are 150..280 by tens.
Repeated probe filenames retain only their final images, as in the maintained
test; every probe's statistics and returned batch remain in the ledger.

`diagnostics/stdout.log` and `stderr.log` preserve the complete separate child
streams through EOF. Neither stream contains `RuntimeError`, `unreachable`
or `FATAL:`. Stderr contains two warnings that `ole32.dll` is unavailable
on disk and its imports fall to WAT stubs. The warning is emitted by the
generic real-PE resolution loop in `test/run.js`; it does not identify a
missing call executed during the tutorial. The log shows the three registered
game DLLs loaded and their DllMain calls returning successfully. Quiet API
logging is unchanged, so there is no complete API-call trace. These observations
establish no concrete missing API or trap causing the panel failure. The
observed batch bracket alone cannot separate a route timing assumption from
an emulator or guest-state defect. The cause remains unknown; the historical
missing logs remain missing.

The exact command/environment are in `command.json` and `route.cjs`:
`node test/test-dungeon-keeper-gameplay.js`, with explicit
`WINE_ASSEMBLY_WASM=<run>/current.wasm` and
`DUNGEON_KEEPER_DIAGNOSTICS_DIR=<run>/diagnostics`. The legacy capture variable
was absent. The diagnostics destination was new. The CLI retained its
240-second guard; native supervision had a 285-second termination deadline,
300-second total cleanup deadline, and three-second grace. No launch arguments,
menu/cursor steps, thresholds or test code changed.

Exactly one current ordinary full `bash tools/build.sh` passed under
`/tmp/wine-build.lock` (a build wall-budget warning was nonfatal). The
[documented full-lock fallback](../route-build-pin.md) was used because no
explicit coordinated source read agreement existed. The lock remained held
through the route, joined children and postflight. Hash comparisons supplement
that fallback; they are not a read lease. Strict provenance verified all 152
compiler inputs, compiler/build fingerprints and the retained module/facts pair
before launch and after closure. The normal runner map check remained enabled.

The tested Git base is `a11dccd0e565428811af17c69f1dee10256e91d2`.
`current.wasm` SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
`source.diff.gz`, `new-source.patch.gz`, `pins-before.json`, compiler facts and
`provenance.json` retain the relevant shared WIP and recovery identities without
source-tree copies. Postflight found no source inventory drift. The DirectX
input matched the prior admitted `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
the rejected GetCaps patch was absent and untouched.

All 166 originals (19,754,866 bytes), the browser manifest and `KDDATA.EXE`
matched the [fixture receipt](dungeon-keeper-fixture-recovery-20261202.md)
before and after execution. No media was downloaded, patched or copied. The
upstream A-D archive was not reverified here; existing installed-byte and
installer pins are the local provenance authority, not a new archive claim.

The single route used slot 1, 22:48:30Z–22:48:57Z. The guest PID 2578872
exited and closed with code 0, signal null; both stdout/stderr ended and no
stream/child error or cleanup error was recorded. The test exited 1 for the
assertion. Native supervision recorded PIDs 2578865/2578872, no termination,
no poll error and `leaked:false`. The supervisor, route/slot flock, outer
build-lock flock and board watcher all closed; postflight found both tracked
PIDs absent. Receipts are `diagnostics/closure.json`, `native/receipt.json`,
`supervisor-close.json`, `slot-release.json`, `launch-close.json` and
`watcher-close.json`. Slot release followed supervisor closure, and build-lock
release followed postflight.

The disk monitor's minimum free space was 8,575,971,328 bytes, above 6 GB;
new evidence is below 100 MB. Only this note is published. Full streams,
ledger, selected named captures, closure, own-note patch and publication
receipts stay ignored; `result.json` is written last. There is no matching
Dungeon Keeper corpus candidate, so the result is not attached to an unrelated
dashboard card. No implementation/test/TODOS/media edits, browser, snapshot,
WARP/replay, performance measurement, workers, rejected-action retries or
deployment occurred. No box was created: box ID/state/expiry/create/delete
times and stop receipt are all null.
