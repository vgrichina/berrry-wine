# Dungeon Keeper: connected Lair expansion, 2026-12-06

Run `scratch/runs/dungeon-keeper-connected-lair-creature-use-20261206T0936/`
constructed four connected Lair tiles with ordinary guest mouse input. This
is Windows 98 WebAssembly emulator input/rendering compatibility engineering.
No maintained emulator defect or code fix was established.

The single original strictly restored original S3795, not the predecessor's
unsaved one-tile state. All 217 runtime and 210 input pins, retained D9c8673a
module and b992 facts were checked in place. Exact recipes and source recovery
patches remain referenced from the prior compact runs; no assets or modules
were copied. The fixture omitted the memory flag and proved balanced 201/202
dequeue AND dispatch before the original launched. Strict restoration verified
512 MiB, 4411 globals per instance (fixture one, original three), and 19 host
parts. The adapted controller and query syntax passed offline checks.

A fresh hover at raw guest (55,300) read the actual Lair tooltip. Video mode
13, scale 1, offset flag 0 and slot 25's hit rectangle (38,242,32,36) confirmed
the raw-Y-minus-40 mapping. One balanced click selected room 14, palette 14,
tooltip 625 at S3850. Gold remained 4500.

The old pan duration settled differently at this earlier batch. At S3877,
the old pointer sequence actually picked slab (63,60), so its expected-(62,60)
assertion stopped the route script before any construction click. This was a
known synchronous assertion, not an UNKNOWN request or process failure. A
fresh movement and live pick then grounded (62,60), kind 11, owner 0,
eligible 1 at S3882. `fresh-owned-floor.png` was personally reviewed and shows
the green room placement outline on the claimed corridor floor.

Each construction required a fresh live pick of distinct kind-11 owned floor
with eligibility 1, then a balanced press/release at the current renderer host
point. Each completed change was checked in guest state:

| Slab | After batch | Kind | Owner | Gold before → after |
| --- | --- | --- | --- | --- |
| 62,60 | 3902 | 11 → 38 | 0 → 0 | 4500 → 4400 |
| 63,60 | 3927 | 11 → 38 | 0 → 0 | 4400 → 4300 |
| 64,60 | 3952 | 11 → 38 | 0 → 0 | 4300 → 4200 |
| 61,60 | 3977 | 11 → 38 | 0 → 0 | 4200 → 4100 |

These four edge-adjoining cells form a 4×1 Lair. Queried side cells at
(62,59)/(62,61) were kind 7 and (63,59)/(63,61) were kind 4, not eligible
claimed floor. They were never clicked. No usable 3×3 area was established.

After moving the pointer away and 60 further settle advances, S4042 retained
all four kind-38/owner-0 cells and gold 4100. The personally reviewed
`final-connected-lair.png` shows the constructed corridor room and the same
instruction to build a 3×3 Lair. No creature arrival, sleep/use or tutorial
progression was observed. This bounded observation does not establish that
creatures cannot arrive later. Room expansion is verified; the broader goal
remains incomplete.

The one readiness queue admitted immediately after current Heroes III had
already acquired its priority slots. Only actual slot 2 was held here. There
were 247 original advances and five balanced mouse choices (one selection,
four construction), each request at most five total steps and 55-second ACK.
The retained recipe's max-batches 4046 was preserved, imposing a tighter bound
than the task's 450 advances. Two small captures, lazy command records and
direct gzip logs were retained. Fixture and original accepted Quit, exited
native 0, reached both output EOFs, and completed gzip output. Owned children
were absent and slot 2 was released. Native minimum free disk exceeded 3.13 GB.
No second original, resend, stale endpoint, WARP, new snapshot, CPU benchmark,
box, worker, storage work or protected DK074237/UT060935 action occurred.
Box ID/state/expiry/stop receipt are null. No maintained code changed; build
and code regression tests are inapplicable. Run metadata is published last.
