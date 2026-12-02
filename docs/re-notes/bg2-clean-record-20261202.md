# Baldur’s Gate II clean capture, 2026-12-02

Task T-c2cdfca7 / T-797f7d86. Evidence:
`scratch/runs/20261202-bg2-clean-record/`. This task runs the original Windows
game inside the WebAssembly Windows 98 emulator for compatibility and
performance engineering. Historical route descriptions are text references
only; no historical snapshot, derived module, or replay is executed.

All 645 installed originals match the retained inventory by size and SHA-256.
No fetch, media edit, imported save, Wine reference, or public deployment.
BGMain.exe is `944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.

The fresh named compile retains every compiler input before, at its actual
read, and after compilation: 152 inputs, with DirectX
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
`compiler-before.json`, `compiler-reads.jsonl`, `compiled.watx-facts.json`,
`admission.json`, source patches and actual runtime read audits retain source,
compiler, host, media and module identity. The fresh base is
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`;
its actual snapshot twin is
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
The base has 18,092 unique function names and 6,110 unique global names;
the twin adds the maintained run wrapper and depth global. The full locked
build passes and reproduces the unnamed control exactly. Focused clock input
and recorder export-range regressions pass.

The first ordinary scope personally confirms the main menu, character creation,
the Name modal, the named human fighter, and the opening dungeon. It has no
player movement acceptance. A foreground command sender exited 143 during
the second cutscene step, after the last acknowledged batch 8320. That pending
request is UNKNOWN. The exact native game process group was stopped; its
receipt is exit 0, leaked false, and all tracked PIDs are absent. Endpoint
18562 is permanently retired and never contacted again. This is a controller
scope failure, not a demonstrated game crash or an automatic review rejection.

The separately authorized fresh ordinary2 run completes character creation,
Imoen dialogue and two player-directed floor movements from boot. Personally
reviewed movement-before.png, movement-first.png and movement-second.png show
the named fighter moving from the cage platform to (439,374), then (373,421),
while Imoen remains at the cage. Both the geometry and selection ring support
the movement interpretation. Native supervision closes exit 0, leaked false,
with all tracked PIDs absent and no endpoint. The exact new S is batch17701,
after the clock switches to 200ms/batch; its memory is 512 MiB (one slot).
image-review.json retains the selected image hashes and candid limitations.

The first restored scope fails before any game instance at the production
ProcessDesktop 3000ms hello timeout. The inherited evidence preload was
redundantly hashing the full media inventory in every desktop Worker. Only
this run's ignored preload was corrected: the main thread still checks all
media, and every actual read/open/module remains guarded in every Worker.
A production ProcessDesktop hello/close fixture passes with the unchanged
deadline and confirms socket cleanup. The failed scope is closed exit 1,
leaked false; a separately fresh verify2 S/A/C/R sequence uses new exact host
pins. This is an evidence harness correction, not an emulator repair.

Fresh verify2 passes S17701 → A/C17721 and A → R17701. A restores S and
immediately re-saves it, then advances 20 batches; C restores A and advances
the same interval. Both have full memory hash c58ae71:1b80d20e, 5,751
crossings and digest d1dad65b:4be2422a. All 19 host parts compare deeply;
A/C PNG bytes match. All 4,323 mutable globals of all six actual instances
compare deeply, and every non-META S/A/R chunk matches by length and SHA-256.
These are restored-branch comparisons, not a claim of an independently
continued pre-save original endpoint. Each native scope closes exit 0 with
no leaks. The restored image was personally reviewed. After proof, the two
unused duplicate round-trip snapshots are losslessly gzip-compressed with
SHA/byte-count round-trip verification; the original S remains ready to load.

The immutable compile identity above remains distinct from later host/runtime
Git identities. Other owners may edit WAT after the compiler read window
closes; those edits are not relabeled as part of this retained module.
Recovery uses compile-source.patch and actual compiler read pins separately
from runtime source patches.

The final published recorder is newly pinned for seed, calibration and full
recording to ancestor commit 0ca142f05, SHA-256
c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268.
No emulator or recorder repair is needed in this task. The allocation-aware
seed uses bounded ranges, source-declared WINDOW_RECT_SCRATCH/GPU_STREAM
regions proven against the paired compile map, full impure-import scans,
pure-import probes and endpoint-proven allocation tracking. Its six actual
written chunks inform the subsequent policy. Both seed and tiny calibration
pass strict FULL replay: 400 guest ms, two actual presentations, every
crossing, all memory and all mutable globals of all six instances.

The complete full window is 17701..17751: 10,000 actual guest ms, 650 actual
run exports, 24,688 export calls and 13,859 import calls. Complete END, full
memory hash ac339948:e64e408d and every mutable global of all six instances
match strict replay. No loose settings, writer promotions or final flush.
The independently decoded presentation getter is global3998, mutable slot2893:
main advances 5375→5405 (30 presentations), all five other instances remain
zero. The S clock part independently reconstructs the start guest time;
the original loop-top endpoint clock supplies the measured 10,000 ms delta.
Batch marks are not the presentation or time denominator. CPU timing is
disabled in local strict validation. The final dungeon image is personally
reviewed; no combat or logical-frame count is inferred from it.

The maintained loader and projection validate the supported immutable recipe:

- Canonical: scratch/perf-suite/baldurs_gate2_demo/recipe.json
- Immutable: scratch/perf-suite/baldurs_gate2_demo/clean-current-20261202/immutable-recipe.json
- Recipe SHA-256: 994ba3eb895d4ea632a34bec3c13dac79f51ce67b51e492bf714fd183ad80630
- Queue: scratch/perf-suite/baldurs_gate2_demo/quiet-batch-queue.json

The queue is for the existing quiet benchmark worker. No CPU measurements or
performance improvement are claimed. The historical canonical recipe remains
preserved as excluded-before-bg2-clean-20261202.recipe.json; every other old
canonical file remains byte-identical and no old capsule is requalified.
Recovery uses Git plus exact source patches, retained unique inputs/modules,
actual read receipts and RECOVERY.md. No source tree or media copy is retained.
All runtime scopes, launchers and endpoints are closed, with slots released;
final-validation.json records actual-read pins, media identities, native
receipts, full-memory/global/END checks and the disk floor. Browser Worker
parity, audio, fullscreen, full stock threading, licensing and release promotion
remain unqualified. This worker creates no box: box ID, state, expiry,
creation/deletion times and stop receipt are null.
