# Dungeon Keeper connected excavation diagnosis, 2026-12-06

Run: `scratch/runs/dungeon-keeper-connected-dig-route-diagnosis-20261206T010241/`.
Read-only inspection of the original demo and retained snapshot is Windows98
emulator compatibility engineering. No guest execution, state changes or rules
patches were used.

All nine predecessor captures were personally reviewed by reference. The striped
face persists and its public tooltip says Wall. The later imp is on the heart-side
floor; no capture proves its approach to the tag, excavation or Portal claim.
The rotated compass and partially obscured full map do not identify the tagged
slab's world coordinates. Click401,260 was not repeated.

Offline verification checked all23 S1135 snapshot chunks, full512MiB memory,
4411 saved globals in each of three instances,19 host parts and the recorded
module SHA d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801.
This verifies saved data, not a live restore or either live restore boundary.

The new bounded saved-memory scan finds one strong slab-table candidate with
six-byte stride:7215 of7225 kind values equal the installed85×85 SLB. Its ten
differences all become16, matching the known ten Treasure Room tiles: the3×3
area x39..41,y63..65 plus the extra41,62. Two of those cells were initially4;
this is consistent with the earlier excavation, not a new excavation here.
The scan checks byte strides1..64 and all nonzero initial cells. It does not
decode an active table pointer, collision fields or current ownership fields.

This candidate supplies a concrete *numeric floor adjacency* path from41,62
through42..45,62;45..46,63;46..48,64;48,63..60 to49,60, avoiding the heart's
type26 cells. These are type11 cells except the new type16 start. Initial OWN
samples under the3×3-subtile/256-stride interpretation are0 along this path.
At the eastern rim,49,60 is11;50,60 is5 with initial owner0;51,60 is3 with
initial owner5;52..65,60 are2 with initial owner5. The only nine type14 cells
are66..68,59..61, consistent with the eastern Portal hypothesis. Numeric kind
and ownership interpretations remain inferences from the installed/saved data.

The precise unresolved input/game condition is selecting the *first rim cell*
from proven floor, and establishing that the imp can work it. No retained image
maps50,60 (or another rim cell) to a screen pick, proves that401,260 selected
that cell, or establishes current dig permission and ordinary imp access there.
An abstract adjacency path does not prove a selectable, diggable work route.
No concrete screen designation therefore met admission. No fixture, original,
restore, transport, wait, snapshot, source fix or guest write was attempted.
Runtime closure/compiler/MIDI and live input qualification were not performed
because transport was never admitted. The predecessor supervisor's initial
SIGTERM sender remains UNKNOWN; its closed endpoints were untouched.

Free space was close to the1.5GB floor (about20MB headroom during diagnosis),
so this task stayed offline and retained compact JSON and source patches only.
The original media, module, snapshot and all nine captures remain referenced
in place with hashes. `offline-map.cjs` and `offline-map-review.json` reproduce
the numeric analysis. No emulator defect or new visible game progress is
demonstrated. This note is the only commit path; the shared game-index append
preserves its existing prefix and remains uncommitted. No workers or boxes.
