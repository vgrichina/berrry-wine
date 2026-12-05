# Total Annihilation Demo

## Original installer

The local fixture is the unchanged 21,540,864-byte `Total Annihilation.exe`
self-extractor linked from `sources.md`. Wine-Assembly runs that executable
directly. Its numeric `ADD` resources produce `TADemo.exe`, `TADemo.hpi`, and
the readme; the browser/CLI app launches those installer-produced files rather
than a host-extracted substitute. The installer and installed payload remain
local and gitignored.

## Frozen gameplay route

`test/test-total-annihilation-gameplay.js` launches the registered
`total_annihilation_demo` app through the headless CLI with frozen stdio
control at **20,000-block batches and a 16 ms guest tick**, the candidate
route's settings (`total-annihilation.md`). It clicks **Single**, **New
Campaign**, the default Arm campaign on Medium, and the briefing's **Start**
(batches 1600-4600), then plays: a left-click on the Stumpy tank at (212,228)
selects it (orders panel down the left, "Stumpy / Standby" bar), and a
left-click on open ground at (430,390) orders a move (TA's default interface;
right-click and a ground click with nothing selected deselect). The tank drives
there and reports Standby about 800 batches later. The test asserts terrain,
minimap, HUD, the panel opening, the tank leaving its start and arriving.

**Do not run TA at 1,000-block / 200 ms batches.** The battlefield renders,
but a TA frame costs more than such a batch and the simulation paces off the
guest clock: no unit moves, the economy never ticks, and a pointer move only
changes the cursor. The previous version of this test did exactly that and its
"pointer response" was the cursor sprite.

## Frame counter

TA draws its 8bpp primary with Lock/Unlock and never calls Flip, Blt or
BltFast. Over a gameplay window the main thread does exactly one primary
`Lock` (returns to `0x47c211`) and `Unlock` (returns to `0x47c34a`) of one
surface per frame, and `dx_present` on presentation slot 1 fires once per
Unlock, so `--present-distinct`/`--frame-stats` count frames 1:1. From batch
4700 to 6100 (22.3 guest-s, covering the move): 321 frames, 291 changing the
picture, 14.3 frames per guest-second, interval p50 4 / p99 10 batches,
identical across runs. `--frame-stats-out=FILE` writes the raw intervals.
Evidence: `scratch/runs/20261010T0250Z-total_annihilation_demo-control-frames`.
Browser FPS is not measured.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route `total_annihilation_demo` in `scratch/runs/20261130-bench-more-apps/routes/rtb.json`. Args: `--app=total_annihilation_demo --screen=640x480 --batch-size=20000 --tick-ms-per-batch=16 --repaint-every=20`, max-batches 12000, window 5000:12000.
Inputs: DirectX warning OK 1550-1558 (360,334), Single 1900 (184,402), New Campaign 2200 (500,145), Arm 2700 (532,430), briefing Start 3700 (545,448), select tank 4905 (212,228) and move 4940 (430,390); in the window drag-select + move orders at 5300, 6500, 8500, 10500 and arrow-key scrolls at 7500 (right) and 9500 (left).
Frames: 5005 Arm base with Commander, minimap and orders panel; 8500 scrolled right to a cliff edge with unexplored black; 11300 selected group (green boxes) moving at the bottom; end the same group arriving.
Box CPU: window 28.4 s user, run ~47.5 s. Exact across D, D2, `--uop-opt=0x6ffdb7 --no-fpu-direct`, `--uop-opt=0xffdb7` (471617 API calls, end sha 0f2b12cd...).

## 2026-12-04 battlefield follow-up

See [the current battlefield note](total-annihilation-battlefield-20261204.md): original media present with exact hashes, tank movement/arrival viewed, current checkpoint retained; disk guard closed two-slot restore admission before runtime, so strategic continuation and a new strict capsule remain unverified. Frozen parent corpus preserved.

See [the strategic-order investigation](total-annihilation-strategic-order-20261204.md): decoded current memory is exactly 512 MiB and needs one slot; finite disk admission with reserves refused before guest creation, so useful strategic consequence, current restore and a strict capsule remain unverified.
