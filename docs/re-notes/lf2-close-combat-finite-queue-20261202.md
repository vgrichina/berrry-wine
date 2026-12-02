# LF2: close combat reaches an explicit match result, 2026-12-02

Evidence: `scratch/runs/20261202-lf2-close-combat-finite-queue/`.
**An actual final result appeared: Com won alive with two kills; P2 and P3
lost dead with zero kills. P2 damaged Com but did not knock it out.**
This is original Windows 98 game compatibility testing in Wine Assembly,
using ordinary emulated guest controls, not real user input capture.

The original installed readme and `data/control.txt` were read. P2 uses
W/X/A/D to move and S to attack. The prior before/after captures were
personally viewed: their 123 → 92 → 84 red-pixel sequence proved damage,
with eventual separation between fighters, not a KO or victory.

## Fresh fight and consequence

One original boot used the maintained VS menu route, 800×600 viewport,
100000-block batches and the unchanged explicit 200 ms batch clock. At
1131 blue Com overlaps P2; P3 is falling nearby. Six released S presses
through 1155 reproduced Com's red-bar reduction from 123 to 92 pixels and
floor knockdown. These are displayed pixels on original row 64, x81–204
with R>180/G<80/B<80, not numeric guest HP.

The controller then used recovery pauses, short released movement bursts and
further attack groups. Each next approach followed a personally inspected
current capture. Com moved left toward P3, P2 suffered knockback, and the
fighters repeatedly separated. Right, left, vertical and diagonal approaches
therefore replaced stationary attacks. Com's bar recovered through
94, 97, 100, 103 and 106 pixels; a diagonal approach and attacks reduced it
again to 92 at 1418. This proves renewed damage, not successful hits from
every press. Literal commands, ACKs and the position-based decisions remain
in the run directory.

P3's HUD emptied first. P2 remained active at 1468, with little red health,
while Com stood farther right on the same lane. During the next 14-batch
rightward approach Com struck P2: at 1482 P2 is airborne and both human HUDs
are empty. Further attacks stopped at 54 total released S presses. After
60 released observation batches, the actual Summary at 1542 reports:

| Player | Kill | Attack | HP Lost | MP Usage | Picking | Status |
|---|---:|---:|---:|---:|---:|---|
| Com | 2 | 1245 | 200 | 925 | 4 | Win (Alive) |
| P2 | 0 | 200 | 670 | 0 | 0 | Lose (Dead) |
| P3 | 0 | 0 | 575 | 0 | 0 | Lose (Dead) |

The game displays 01:03 in its result panel; this is not a performance
measurement. The summary distinguishes terminal human knockouts and CPU
victory from the earlier recoverable knockdowns. **The requested P2-caused
opponent knockout remains unproved.** No emulator defect is demonstrated.

Three retained small PNG contact sheets were personally viewed: opening
contact, P2's zero-health hit, and the final summary with Com standing and P2
prone. Crop coordinates are recorded; padding is outside selected rectangles.
Lossless re-encoding was checked against every retained decoded pixel.
Intermediate observation images were overwritten rather than retained as a
frame series. Only the final retained evidence size is bounded to 250000 bytes.

## Admission, build and closure

The one supervised `flock -w 2400` request started at 19:55:41 UTC and was
admitted at 20:02:51.697 UTC, without retry or yielding its queue place.
Actual free space was 1575378944 bytes against required 1512110992: the
1500000000 floor, measured workspace 11860992 and evidence allowance 250000.
There was no artificial READY threshold. The full build passed under the
same build lock held through the game; any-slot selection acquired slot 1.

Source HEAD was `69bc75a80aa0d36a40c7b89d64b147cb2354bade`, with compressed
relevant binary diff and new-source patch retained. Maintained provenance
verified all 152 compiler inputs and the same module before and after:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Facts SHA-256 was
`7d4c8d5db1a31e9f1e80a4c0c7b3f084cce3b4ab5ac6bd245d0f18fb5cbd6b23`.
Recovery uses Git plus those patches and compressed run-local scripts; no
source-tree, module, facts or media copy was made.

The single native game scope closed zero in 198.442 seconds, below its
300-second bound. All 316 requests have matching ACKs, menu and gameplay
keys are balanced, and explicit quit was acknowledged at 1542. Stdin ended;
the CLI closed zero after both output EOFs. All three native receipts report
no leaks; tracked processes, queue supervisor and waiter are independently
nonrunning. Build lock and emulator slot are released. Actual 1.5 GB disk
guards sampled every 100 ms; minima were 1574035456 during build and
1568063488 during gameplay, without trigger or failure.

All 519 referenced media identities, reserved tools and canonical `lf2`
performance recipe matched after execution. Production input-hook and
control-session focused checks passed before and after gameplay. The existing
reduced three-fighter profile remains the scope, not the full stock roster.
No second original, snapshot/WARP, timing, download, guest-state edit,
emulator patch, worker, automatic-review rejection or deployment occurred.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are
all null. Only this note is committed and immediately strictly pulled/pushed;
validation and publication receipts precede `result.json`, written last.
