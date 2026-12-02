# Total Annihilation current gameplay — 2026-12-02

Task T-5289186c, nonpublic registered `total_annihilation_demo`. Evidence:
`scratch/runs/20261202-totala-current-gameplay/`.

## Original media and route

All three original media pins in `total-annihilation.md` match locally:
installer `5e41cf05…ba34c49` (21,540,864 bytes), registered nested EXE
`216e4f39…ecfbb57` (809,984 bytes), and HPI `fd53a263…5627e1e`
(20,474,804 bytes). `media.json` retains full hashes and paths. No download,
media mutation, host extraction, guest patch, or Wine reference was used.
The current registered installer-produced files were sufficient; native
installer recovery was unnecessary. The earlier preparation's missing-media
report is historical. Its missing 20261010 capture remains LOST evidence.

The first finite ordinary scope faithfully exercised the older candidate
menu sequence and exited normally, but personally inspected frames show the
DirectX warning still covering the title. Its misleadingly named
`gameplay.wasnap` is a **warning-menu snapshot, excluded from qualification**.
No unit response is claimed from that scope. It is closed, with no endpoint
reuse. This task explicitly authorized a fresh ordinary investigation after
such a closed scope.

The fresh scope uses the documented warning dismissal before the maintained
campaign/selection/move route: 640×480, 20,000 blocks per batch, 16 ms tick,
repaint every 20. At batch 1600 click warning OK (360,334), Single at 1900
(184,402), New Campaign at 2200 (500,145), Arm/Medium Start at 2700
(532,430), and mission briefing Start at 3700 (545,448). At 4900 move the
pointer to the Stumpy at (212,228); down at 4905, up at 4908. Move the pointer
to (430,390) at 4928; down at 4933, up at 4936. These are ordinary emulated
mouse events implementing the guest Windows API, used solely for game
compatibility verification.

## Personally reviewed gameplay

`fresh/battlefield-4900.png` shows the Arm base, units, minimap and resources
697/697. `fresh/selected-4928.png` shows the Stumpy selection outline, orders
panel and Stumpy/Standby status; resources are 843/843.
`fresh/ordered-4976.png` shows the selected tank leaving its initial position,
with resources 951/951. In `fresh/arrived-5726.png`, it is at the ordered
location near (430,390) and reports Standby. Resources have reached 1000/1000;
combat explosions and other units moving in the upper battlefield establish
additional simulation activity. `fresh/economy-6352.png` shows the tank still
at its destination while the rest of the simulation has advanced. This proves
selection, move and arrival, not just cursor motion. No construction or
resource-spending claim is made. Both ordinary scopes exited 0 with native
supervisor `leaked:false`.

## Snapshot and fixed-work preparation

The maintained `tools/snapshot-verify.js` gate passed exactly at S5000 with
100 continuation batches: A/C memory `d65f9c67:96290d72`, all 26,708
crossings and digest `1afec592:edaad5c9`, all 19 part digests and ending PNG
agree. R's save/load round trip agrees for every non-META chunk. Three
instances are represented, including the exited loading thread. No quiet
slide was needed; the permitted slide was bounded to 100. The representative
snapshot is `verify/S.wasnap`, during the ordinary ordered move.

The snapshot-derived WARP covers exactly batches 5000..5625, 626 contiguous
marks, 3,121 run calls and **10,000 actual virtual guest milliseconds**.
The independent maintained grammar audit requires one initial SNAP, balanced
crossings, a final full hash and END at exact EOF, with no trailing segments.
It passed: 61,197 export calls, 155,041 import calls, 19 host memory records
(18,972 bytes), three instances, one 44,240,264-byte segment. Strict replay
through the maintained replay core passed full-memory hash
367299703:2525775072, with no loose exports, settings, flush, cross-build
substitution or resynchronization. Its correctness-only clock is constant
zero; no replay CPU or elapsed timings are collected.

The original SNAP/END observations are guest milliseconds 79,984 and 89,984.
The **all-instance presentation denominator is 464 events**: main 2075→2230
(155), T1 2116→2425 (309), exited T2 0→0. All rows are retained in
`boundaries.json`; none is dropped or replaced with batch/mark counts.
These are presentation events, with logical-frame count unknown. The
recorded start/end PNGs personally show the selected tank moving from its
start toward the order and arriving at (430,390), Standby; resources rise
976/976→1000/1000 within that exact window.

The base module SHA-256 is
`c7d901a17a2c9f4ab013cce07ea00e6e36ee6aab7f5cced0df803414a40eee95`.
The exact recorded snapshot twin is
`57a92e5e160ad3d1e86254390cec717f17c123f3206531d57a4601b306816bdd`.
A full `flock /tmp/wine-build.lock bash tools/build.sh` passed after capture
and reproduced the retained base byte for byte. Commit/source binary diffs,
untracked-runtime patch, source hashes and immutable input/module pins are
retained. No emulator/controller fix was necessary or made.

`scratch/perf-suite/total_annihilation_demo/recipe.json` is now a validated,
self-contained `game-measurement` capture recipe queued for a quiet native
V8/SpiderMonkey benchmark batch, with **zero engine CPU measurements so far**.
The prior preparation recipe is preserved as `preparation-before.json` in
the run. No CPU/FPS measurements, workers, benchmark boxes, public release
or deployment were created. Box id/state/expiry/create/stop receipt are all
null. Every owned native process scope is closed with `leaked:false`;
foreign shared-worktree changes are preserved.
