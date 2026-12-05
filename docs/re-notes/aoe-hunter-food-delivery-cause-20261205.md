# AoE Hunter panel correction and useful ordinary gathering, 2026-12-05

Tasks T5c9f3a19/T797f7d86. Evidence:
`scratch/runs/aoe-hunter-food-delivery-cause-20261205T221623/`.
One original ordinary continuation establishes useful gathering: the selected
Hatti Hunter becomes a Woodcutter and carries **9 wood at S6987**, then **10
wood at S6993/S6998**. A quiet snapshot completed at **S6988**. No production
change or emulator defect was required or established. Guest tracing/input
implements the game's emulated Windows APIs, not real-user input collection.

## Correction to the retained Hunter interpretation

The prior corrected-input note's **“Hunter carries1” is incorrect**. Its selected
Hunter panel shows **1 on the weapon-stat row**, with no carried-resource row
below it. This is visible in that run's `capture/06-window-end.png` and
`restore/06-after-END-return.png`, and reproduced in this run's
`ordinary/03-hunter.png` and `08-hunter-before-wood-order.png`.

The distinct resource row is clearly visible in the older
`aoe1-progress-20261205T0326/06-food-progress.png`: weapon1 above carried meat2.
The new Woodcutter panel likewise has weapon3 above carried wood9/10. Thus
unchanged weapon1 did not establish a retained food load or failed delivery.
Selection after loading was cleared; selecting the eastern Hunter does not
establish selection of the earlier western hunting worker. The old technical
FULL replay and exact S6402 restore facts remain intact; their useful-gameplay
exclusion remains intact too. No historical artifacts or recipes were changed.

## Target, route, time and consequence

Ordinary left-click at (320,180) positively selects the **Hatti Town Center,
600/600 HP**, so the proposed drop-off belongs to the same player as the Hatti
Hunter at (386,198). The building is not the Granary. A balanced ordinary right
order to (320,180) moves the Hunter toward the southeast side of that Town
Center, near (351,200). It remains there through S6817; food is255 and the
panel still has no carried-resource row. This is not a loaded-food-delivery
reproducer.

The prior recordings used reduced block budgets over only8.00/8.05 guest
seconds. This continuation uses **200000 blocks/batch and50ms ticks** from
S6412 through S6817, including20 guest seconds after the initial return-order
bracket. Other units move, and later gathering progresses, so this is not a
paused simulation. The in-game speed option was not read; its exact setting
remains unknown. A later short Menu-button attempt did not open a dialog and
is not classified as an input defect.

Clicking (327,250) selects no resource: the white shape previously read as an
animal there is the cursor. A separate positive selection at **(420,59)**
identifies **Tree Forest,10 wood**. The same Hunter is reselected at(351,200),
then receives a balanced right-button order to that confirmed tree at S6832.
The ordinary clock change to **200ms/batch** is journalled explicitly; the
block budget remains200000. After the five-batch input bracket and150 more
batches (31 guest seconds from S6832), S6987 shows that selected worker at
the tree as a **Woodcutter carrying9 wood**. At S6993/S6998 it carries10.
These are new useful ordinary gathering consequences, not selection or
presentation-count acceptance. Global food also rises255 to256, but the
specific depositing worker and moment were not observed; this is not an
attributed Hunter-food-delivery claim.

## Checkpoint, identity and limits

Snapshot-control returned done at actual quiet **6988**, with no refusal.
`ordinary/progress.wasnap` retains19 parts/two instances and the original
module/fingerprint; container validation passes. Its size, SHA-256 and all
saved-global counts are in `verification.json`. A normal restore of this new
checkpoint was not run. The ordinary process made exactly one normal restore,
from the retained corrected-input S6402, without overrides.

The retained module remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All136 original input pins pass before and after; all303 generated region
bases match retained facts, including the288-byte DI_MOUSE_INPUT_STATE. The
corrected export-range argument and original capture arguments are preserved.
This run uses independently pinned current JavaScript with that retained module,
not a claim that today's host matches the earlier capture. Exact Git identity,
source pins, binary diff and untracked-source patch are retained, and loaded
JavaScript was frozen in memory for the scope. Recovery references existing
unique module/media inputs; no game-media or source-tree copy was made.

The actual Node24.18.1 atomic persistent-nonce fixture proves max5 TOTAL
steps/request, consumed balanced arrow keys and both buttons, ordinary quit0,
both EOFs and native0/no leaks. The original also quits normally at6998 with
both EOFs, native0/no leaks, no UNKNOWN and no retry. Native supervision holds
one global flock slot, with180s admission/600s runtime/780s overall bounds.
All owned native/controller PIDs are absent and the slot is released.

No new WARP was attempted: after retaining the19MiB checkpoint, free disk was
about1.57GB, only70MB above the owner floor. The predecessor's8-second log
alone is70MiB, before new strict endpoint evidence, so a representative10-second
capture did not fit safely. Minimum sampled original free space1565822976
bytes remained above1.5GB. The new useful ordinary action does not qualify
any earlier recording as its representative capture. CPU/canonical replay are
null/false; no quiet box, performance claim, code fix, build or code tests.
A local verification-script buffer limit was corrected after an ENOBUFS from
unrestricted `git ls-files`; this was not a guest/runtime failure.
