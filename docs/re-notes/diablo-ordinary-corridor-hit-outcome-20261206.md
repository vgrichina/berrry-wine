# Diablo ordinary corridor: lethal hit, sustained encounter incomplete

Run `scratch/runs/diablo-ordinary-sustained-corridor-combat-20261206T074328/`
observed monster45 HP512 → 0 after an ordinary balanced attack. This is
emulator compatibility engineering; controls affect only the original guest
Diablo demo. No emulator defect or maintained code fix is established.

The retained exact S5460 recipe, snapshot2f411f98, D9 module and b992 facts
were used by reference, with explicit Node24.18.1 for runtime children.
Offline checks cover both concrete argument vectors and fingerprints, required
runtime inputs and region layout. One harmless fixture ran before one original.
Actual dynamic CommonJS loads were pinned. Original restoration checks passed
all512MiB,3×4411 saved globals and19 production host-part digests.
The original argument vector was unchanged. H3's priority admission already
held local slots1/2; this run acquired only slot3, then released it.

Fresh hover at(320,192) selected living monster45 at(74,63), HP512,
occupancy46, next to idle player(73,62), HP3840. An extra neutral hover
advance placed mouse-down at S5466 and mouse-up at S5467; both were consumed
and entered DispatchMessage. The player reached melee mode4, frame9 at
S5476/5477, frame16 at S5485, then idle0 at S5486. At S5478 the selected
monster became -1, but the existing adjacent query independently still
identified monster45 at(74,63), occupancy46, HP0. That zero persisted through
S5486. Thus disappearance of selection is accompanied by direct lethal
HP loss, rather than being used alone as proof of a kill. Player HP stayed
3840; no mode6 block or mode7 hit recovery was sampled. Monster43's nearby
reservation remained normal gameplay and does not establish isolation.

The task's sustained multi-attack objective is **incomplete**: only26 advances,
1 choice and1 completed attack occurred. The controller's next-target search
accepted only positive occupancy; at S5486, the living neighboring monster43
had a negative destination reservation and had not yet entered the adjacent
tile. The controller prematurely quit instead of waiting for ordinary enemy
approach and re-grounding the hover. This is a task-local controller limitation,
not an input/rendering or emulator blocker. It must not be reported as a
multi-attack encounter. No second original or closed-endpoint contact followed.
A future authorized controller should wait within its existing neutral-advance
bound for an approaching live monster, then verify fresh hover before clicking.

The fixture acknowledged all planned command shapes and balanced button state,
but its startup mouse-down has no dequeue/DispatchMessage evidence; only the
release is observed. Therefore full fixture mouse delivery was not qualified.
The original's two edges do have direct consumption/dispatch evidence. The
controller should have enforced that stronger fixture prerequisite before launch.
An earlier offline-only assertion omitted the fixture EXE from its expected
fingerprint; it was corrected before any runtime launched, with no fixture retry.

Both runtime scopes quit normally, exit0 with both output pipes EOF. Native
supervision reports no leak or signal; minimum sampled free space was
1,518,710,784 bytes, above the1.5GB floor. No new snapshots, guest writes,
interior hooks, broad dumps, WARP, workers, boxes or module/media copies were
used. CPU time is null: there is no qualified fixed-work replay. Box ID,
state, expiry and stop receipt are null. No maintained code changed; build
and focused code tests are not applicable to this gameplay evidence note.
