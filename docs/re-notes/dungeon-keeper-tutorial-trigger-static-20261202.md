# Dungeon Keeper tutorial trigger: static diagnosis, 2026-12-02

The original demo scripts the first tutorial objective on **`GAME_TURN >= 40`**,
not on Right-arrow input. The maintained test's eight-batch wait after detecting
dungeon pixels has no demonstrated guest-turn/state correspondence. This is a
concrete unsupported test assumption, **not a demonstrated cause or a proposed
threshold change**. The latest empty panel remains unexplained. This analysis
supports Tier B gameplay compatibility in the Windows 98 WebAssembly emulator;
original demo inspection and emulated control analysis concern only the guest.

## Original bytes and intended trigger

Paths below are relative to
`test/binaries/win98-games-a-d/Dungeon Keeper Demo-SWonly/installed/`.
`LEVELS/MAP00001.TXT` is 10,058 bytes, SHA-256
`f0659295f78d8c3a79194f0b464058abd8ca87f1fc68be12e58a01aed8287556`.
Offsets are zero-based original file bytes, including CRLF:

| File offset / line | Original condition and action |
| --- | --- |
| `0x5f3` / 49 | `IF(PLAYER0,GAME_TURN >= 40)`; `QUICK_OBJECTIVE(1,...,PLAYER0)` instructs the player to select Treasure Room with LMB and build a 3×3 room; enables treasure construction and flashes button 6 |
| `0x774` / 56 | `IF(PLAYER0, GAME_TURN >= 100)`; `DISPLAY_INFORMATION(1,PLAYER0)` |
| `0x7c6` / 61 | `GAME_TURN >= 450`; map instruction, M or top-left scroll |
| `0x9e0` / 76 | `TREASURE >= 9`; next objective tells the player to stop building with **right mouse button** and tunnel east |

The initial objective needs neither a built room nor an arrow-key gesture in
its script predicate. Right mouse button in the later objective is distinct
from VK_RIGHT=39. These are intended script semantics, not proof this run
loaded/evaluated these commands or reached turn 40.

`KEEPER95.EXE` is 1,389,056 bytes, SHA-256
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
Selected exact NUL-terminated executable vocabulary corroborates the script
names: `QUICK_OBJECTIVE` file `0xf5ce4` / original VA `0x4f78e4`;
`GAME_TURN` `0xf62dc` / `0x4f7edc`; `DISPLAY_INFORMATION` `0xf5e44` /
`0x4f7a44`; `TUTORIAL_FLASH_BUTTON` `0xf5d9c` / `0x4f799c`.
These are `.data` string locations, **not executed function addresses or
breakpoints**. No interpreter evaluator, live turn counter or text-draw
function was identified in this bounded inspection. Existing re-notes document
activation/cursor paths but supply no tutorial evaluator xref.

## Retained observations and test assumption

Read-only evidence is
`scratch/runs/20261202-dungeon-keeper-tutorial-diagnostic-run/diagnostics/`.
I personally viewed `captures/dungeon-live.png` and `dungeon-tutorial.png`:
heart/minimap/5000 gold in both; an outlined, textless bottom panel in the latter.
The corresponding SHA-256 values are
`d629e1d8b30a0072ad79ab584d33fef19d3751096893e6b596790e2d2992c9de` and
`281836a9b3d30a67434e202fac175969bf09dd68e27111cdc35e6e8b8258429c`.
Animation/cursor differences do not prove camera movement or a tutorial trigger.

`test/test-dungeon-keeper-gameplay.js:255–285` accepts dungeon pixels with
`bottomOrange < 2000`, queues `di-keydown:39`, steps eight batches, captures,
then queues release and steps two. It never observes GAME_TURN or script state.
Ledger requests 158–164 record dungeon at 280, Right-down queued at 280,
capture at 288, Right-up queued at 288 and final step to 290. Capture precedes
release. `bottomOrange=262` fails the unchanged `>3000` assertion; subsequent
changed-pixel/trap assertions were not evaluated.

`stdout.log:415,419` additionally records host injection at 280/288.
`test/run.js:11174–11186` sets renderer asynchronous key state, pokes key-down
state and signals a DirectInput device if available; this branch sends no
WM_KEYDOWN/WM_KEYUP. Queue acknowledgement, host injection and **guest
consumption/action are different observations**. Existing notes say this game
does not use DirectInput; that alone does not exclude asynchronous key polling.
No retained executed guest key-read or camera-state observation resolves it.
Batch clock increments of 100 ms do not establish game simulation turns.
Neither quiet stdout nor the two generic ole32 warnings establish an executed
missing API causing absent text; no trap was observed in the retained streams.

## One next diagnostic

Perform one separately authorized, bounded, read-only **script-to-panel trace
on the unchanged maintained route**, preserving thresholds and capture order.
First map the original evaluator/text path for the exact turn-40 command;
string addresses above must not be used as code probes. Required observations
are: which map script actually loads and whether its parse succeeds; actual
guest GAME_TURN at the 280/288 captures; evaluation/result of `>=40`; dispatch
of objective 1 with its nonempty original text; and whether that text reaches
the panel renderer with nonzero length and valid font selection. Correlate
these with the existing input ledger, without claiming key consumption unless
an executed guest key read is actually observed. This is one diagnostic action,
not authorization for a runtime in this static task or a new gameplay gate.

Turn below 40 would support a premature capture; turn at least 40 without
dispatch would localize script evaluation; successful dispatch with text lost
before drawing would localize the panel/text path. Reaching the renderer would
still require checking its actual output. No such outcome is presently known;
do not increase waits, lower thresholds or patch APIs based on these candidates.

Evidence for this static task is
`scratch/runs/20261202-dungeon-keeper-tutorial-trigger-static/`: tiny original
hex/text excerpts, source/media/retained-log identities, selected ledger/log
lines, relevant Git diff and own-note patch. Recover source from recorded Git
plus diff, and originals from the existing fixture-recovery recipe and hashes;
no media copies or source archives. Validation checks byte offsets, source
identity and retained request order, not gameplay. Only this note is published.
No build, runtime, browser, replay, download, workers, shared source/test/TODOS
edits or rejected-action retries occurred. No box was created: box ID, state,
expiry, create/delete times and stop receipt are all null. `result.json` is last.
