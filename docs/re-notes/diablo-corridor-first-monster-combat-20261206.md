# Diablo corridor: grounded Carver attack and measured HP decrease

Run `scratch/runs/diablo-corridor-first-monster-combat-20261206T032126/`
verified ordinary combat in the Windows 98 emulator. Native inspection only
explained this emulated guest's input/action behavior. No emulator fix,
guest write, forced method, cheat or movement input was used.

The single normal **S5504** restore used the ordinary-door predecessor's
`resume-exact.json` argv unchanged, including its execution fingerprint.
Snapshot SHA-256 remained
`ee0d2910a5944cba94c4234b20487b722c01b7e6bf89b3f2f3e2d1d41f55b80a`;
module remained
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Strict live checks compared every byte of 512 MiB and all 4,411 saved globals
in each of three instances; the loader verified 19 host parts. Player/camera
were (73,62), door89 open/passable, panels closed and scroll zero.

Fresh read-only grounding resolved the previous occupancy values:

| Identity | Tile | Reciprocal occupancy | Active-list position | Type index / byte | Initial raw HP |
| --- | --- | --- | --- | --- | --- |
| 43 | (73,63) | 44 | 43 | 1 / 5 | 640 |
| 44 | (74,63) | 45 | 44 | 1 / 5 | 384 |

For each, the existing native stride196 evidence was applied to current
coordinates, deletion0, positive HP under `~63`, exact type-table pointer
`0x4ee3b8 + 696*typeIndex`, and definition-pointer binding. Only these two
records and any current selection were read; active-list membership checking
did not recensus the dungeon. Hover **(288,176)** selected index43, cursor
(73,63), no object; the reviewed image visibly labels **CARVER**.

Three balanced ordinary left clicks attacked this freshly validated target.
The first held20/settled40 batches; the second held20/settled20 with selected
animation brackets at +1/+3/+8/+20; the third held60/settled20. Player and
camera stayed (73,62). Selected retained captures show the warrior's shield
and sword changing pose, including an extended sword swing. All three mouse
down/up pairs were consumed and entered DispatchMessage. Dispatch entry is
not claimed as proof of completed WndProc execution by itself.

The decisive combat observation is **index43 raw HP640 → 568 at S5671**,
then **616 at S5691** after release. The corresponding whole-HP masks were
640, 512 and 576. Type bindings, reciprocal occupancy and active membership
still matched at each observation. Index44 remained raw HP384. This proves
an ordinary attack with actual enemy HP decrease; it does not prove a kill,
lasting net damage, the reason HP later rose, or player health change.
No numeric player-health observation was made. Position staying at the
doorway is compatible with melee combat and is not diagnosed as collision
failure. Safe onward passage remains untested.

A bounded native read of `0x445782..0x44579a` shows selected-monster clicks
queue command9 through `0x4928a3`. That routine writes the target parameter
at `0x60b800` and the command byte into the path/action queue at `0x60b7e4`.
The old `mode` label at `0x60b800` was not used as player-mode evidence.
The S5570 snapshot's selected offline fields show the queue and parameter
already zero; this does not establish a missing input or failed attack.
No speculative compatibility change follows.

One useful normal checkpoint completed **before the measured damage**, at
**S5570**, after the first unresolved attack:
`game2/corridor-encounter-unresolved.wasnap`, 22,815,227 bytes, SHA-256
`2ce2f46e1cfeb907128120d669e47f5e26bfb9d41eaa3591e15944cea424153d`.
DONE was observed while the process was live. Offline verification checked
all 23 chunks/trailer, decoded all 19 host parts, and confirmed 512 MiB,
three instances and 4,411 globals each. This is **not a post-damage save**.
The run's `resume-exact.json` records its exact recovery recipe, unchanged
fingerprint, original media references and module/compiler/runtime identities.
No second live restore was performed.

At **03:28:59.443 UTC**, native supervision received incoming SIGTERM;
the initial sender is UNKNOWN because Node signal callbacks expose no
siginfo. Neither the 600-second native deadline nor disk floor triggered.
Both runtime/controller exited0 with both streams closed, but the original
did **not** receive ordinary quit. A fourth proposed action was refused by
the local closed-scope guard before any request publication or transport.
All 111 existing original requests have matching immutable replies. There
was no UNKNOWN request, resend, stale contact or second original. Historical
UNKNOWN223 and its endpoints were untouched.

Before original spawn, explicit Node24.18.1 executable SHA and zstd checks,
four media identities, all 153 compiler inputs and strict build provenance
passed. The harmless fixture executed every prepared concrete query, numeric
VK39 and planned mouse shapes; consumption/dispatch, read-only snapshot,
queued-save DONE and ordinary quit passed. Initial runtime pins numbered236;
the compiler's build driver was added as pin237 and strict provenance checked
while original admission was still queued, before its spawn or transport.
Fixture runtime source bytes did not change. All actual fixture/original
loads (137/141 files), including MIDI, match the final pins; postflight found
no drift. An early local readiness poll expired while admission was queued,
without publishing any request or declaring a guest-runtime failure.

Totals: three choices, 187 original advances, at most five total steps per
request. All six fixture/original runtime PIDs and the owned board watcher
were absent after cleanup; weighted slot3 released. Minimum sampled /home
free space was 2,982,146,048 bytes. No worker, WARP, full dump, module/media
copy, remote box, benchmark or public deployment occurred. Box ID/state/
expiry/stop receipt are null. Exact Git identity, relevant source diffs,
owned-script patches and selected named captures remain in the run.
`result.json` is written last after cleanup and publication.
