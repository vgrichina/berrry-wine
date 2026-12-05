# Solitaire: S495 to one legal 8♣ placement

Run `scratch/runs/solitaire-progress-20261205T0139/` continues qualified [S495, score 30](solitaire-progress-20261205T013014.md). Original guest controls serve Windows 98 emulator compatibility; no patches or cheats.

Initial normal restore matches the predecessor's checkpoint PNG exactly.
An operator mistake attempted red 9♥ onto red 10♦; the game rejected it,
score stayed 30, and no progress is counted. Repainting changes are retained.
Two stock clicks at (70,110), each followed by 20 batches, exposed J♦ then
8♣. DOWN (175,110), five batches, MOVE (315,235), five batches, UP
(315,235), twenty batches legally placed **8♣ onto 9♥** at S595.
I personally reviewed `03c-eight-on-nine.png`: the placement is visible
and score rises **30→35**. Exactly one successful new move is claimed.
Foundations remain empty; no win is claimed.

The personally reviewed Game menu (`03d-game-menu.png`) has Deal,
Undo, Deck, Options and Exit, with no Save or Load entry. No authentic game
save is available through that menu or claimed. Escape dismissed the menu.

New `progress.wasnap` saved without refusal at **S606**: 1575 pages,
one instance, 19 parts, **688707 bytes**, SHA-256
`edfd21ec10c4ac59161b55758f10dd00276bc2245b5c1dd58e1b9c7fcc39a165`.
The original continued five batches to S611. A fresh ordinary runtime loaded
S606 and continued five batches to S611. Checkpoint/restored PNGs match
byte for byte (`caa60c53c1da614412d0976e26781c2d0c12e7ea729ada4a4fffd30958a8db91`),
as do both continued PNGs
(`ac9da6049c378144486ed285e86782008f80cbf4f3259cf3621537971d03c28a`).
Both restored views were personally reviewed: 8♣ remains beneath 9♥,
score 35. Waste/menu-dismiss repaint differences between S606 and S611
also occur in the original continuation. No clean-repaint, full-memory or
import-crossing equivalence claim is made.

Exact runtime argument vectors and input actions are in `driver.log`
and `commands.jsonl`. Reuse the retained module directly:
`scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Input is `scratch/runs/solitaire-progress-20261205T013014/progress.wasnap`.
No module, media or input checkpoint copies. All 243 preflight pins match
postflight. Git identity, relevant binary diff and untracked runtime patches
are retained; derivation of this module from today's dirty source is unclaimed.
All current qualified/open comparison inputs remain untouched; no archival.

Admission scope 1 closed SIGTERM/143 with no leaks before any slot or guest:
its launcher had disconnected stdin. Fresh scope 2 had live TTY input,
finite admission and native deadlines, acquired weighted slot 3, and ran
both guests to exit 0 with both streams closed. No failed restore occurred.
Native scope 2 exited 0, leaked:false; all tracked identities are absent.
The slot and monitors are released. Minimum sampled /home free space:
**10403651584 bytes**. No boxes (ID/state/expiry/stop receipt all null).

Coordinator reservation: 5 MB within the whole proposed 2455 MB fleet above
the actual 6 GB /home floor. The 4.5 MB before-write guard remains enabled
through finalization; retained evidence is below 2 MB. Global checker uses
its API with compact counts (201 historical errors); own references are
checked separately. No WARP/CPU capture, production change or workers.
The rejected `/tmp/solitaire-progress-docs.txt` cleanup was never touched
or retried. `result.json` is written last after publication/resource release.
