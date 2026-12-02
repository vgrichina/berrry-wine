# Elasto Mania: fresh clean named gameplay capsule, 2026-12-02

Evidence: `scratch/runs/20261202-elasto-clean-record/`, accepted attempt under
`final/`. Canonical recipe: `scratch/perf-suite/elasto_mania/recipe.json`;
immutable copy: `clean-named-20261202/immutable-recipe.json` beneath that directory.
Tasks: T-c2cdfca7 / T-797f7d86. This is original guest compatibility work in
the Windows 98 WebAssembly emulator. No guest media or emulator code changed.

## Provenance before execution

The full locked build passed. A separate task-owned compile audited the actual
reads of all 152 compiler inputs and matched the compiler facts and fingerprint
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`. DirectX source and committed HEAD both match
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The exact source archive is commit `cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus
`final/source.patch` and `final/runtime-new.patch`, with individual runtime
and dependency hashes in `final/runtime-pins.json`.

After compiler-owner readiness was read before the first guest, this task used
a newly compiled named base `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` and exact snapshot twin
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`. The twin has 18,093 complete unique function names,
6,111 complete unique global names, and 4,323 mutable globals. No names were
injected into an old capsule. Future candidates must earn their own maintained
cross-build qualification. The initial readiness helper used an overly broad
board filter; its retained correction records the actual owner readiness read
before original execution. No module changed during any run.

All 512 original media files matched the retained preparation pins before and
after execution. The accepted attempt additionally pinned the browser manifest,
stdole2.tlb, font configuration and all loaded host dependencies before boot.
The audit recorded 1332 loaded host compilation records
(140 unique files), 8
actual WebAssembly.compile hashes, and 4128 media reads.
Every actual compiled module matched the admitted twin; every loaded source/data
hash matched its prelaunch pin. Concurrent working-tree changes, if any, are
listed in `final/provenance-validation.json`.

## Original route and snapshot proof

The ordinary route used Enter down/up at 120/121, 260/261, 400/401, 540/541,
700/701; 200,000-block batches, tick 16, copy-superops, entropy seed 42,
640×480, cooperative scheduling. The representative snapshot saved exactly
1040 (requested 1040+20). I personally viewed the bike beside the clifftop tree,
Up acceleration from 1060 through 1160, camera/edge movement at 1100, and the
inverted airborne rider at 1250. This is gameplay, not Loading. The final image
was also personally reviewed: the game reaches the Level 16 “You Failed to Finish” menu. The workload covers acceleration, the fall and failure; there is no level-completion claim.

Fresh A/C/R through 1350 passed all memory, crossing count/digest
(4,643,174 crossings), all 19 host parts, identical end pixels, and every
non-META snapshot chunk in the roundtrip. A/C end PNGs are identical at 1350; record-end.png is a separately reviewed scene after the recorder CLI stops at 1351, one batch outside the WARP, and is not asserted pixel-identical to the exact-boundary A/C image. See `final/acr/verdict.json`.

## Recorder calibration and complete strict replay

A fresh two-batch maintained heavy/impure recording passed complete END,
strict FULL and all mutable globals. Its actual get_window_rect calls supplied
the 16-byte output destinations used to derive the bounded export seed; no page
was guessed. The retained fresh calibration contained no MEM patches or live
host allocations. `final/bounded-policy.json` binds this derivation to the
source writer contract and observed arguments. A second two-batch recording
used maintained range scans and both-endpoint allocator tracking, retained
impure-import scans and full pure-import probes, and also passed strict FULL. Its actual writtenChunks report, together with the observed rectangle output, derived six import-scan chunks. A further strict-FULL calibration passed with maintained bounded import scans; no guessed page list or pure-policy override was used.

The final WARP 1040..1350 is complete END, 131256944 bytes
in 1 segment(s). Strict FULL checks every crossing/result,
the entire memory hash `3655929783:3607080092`, and all 4,323 mutable
globals on the sole instance at both boundaries. Counts: 310 run calls,
28835 export calls, 4643200 import calls,
1 MEM events / 156953 bytes. No settings,
flushes, loose mismatches, dropped hashes, or pure-import promotions were used.

Actual original loop-top clock values 16668..25753
give **9085 guest ms**. All-instance presentation counters
give **336 presentation events**; 311 MARKs are
not frames. Clock reconstruction from S and exact-verified C, starting snapshot
presentation globals, and ending strict replay instance counters independently
match both original recording boundaries. Logical game-frame count is unknown.

`loadRecipe` and `projectCapture` pass; 70 perf-suite tests pass.
The immutable recipe SHA is `664ad14c6faf2fb1ca5eff5c6adb69af9d584230e8145ed82e233bf69bc0872d`.
`final/quiet-batch-queue.json` queues this clean named capsule for designated
quiet V8 and SpiderMonkey measurement. No CPU, wall-time benchmark, FPS,
release promotion, or optimization claim is made here.

## Withdrawn attempt and cleanup

The first current-module attempt reached and restored original gameplay, but
its actual-read audit found missing prelaunch pins for stdole2.tlb and the font
configuration. Its partial recording was explicitly withdrawn and terminated
(outer 137 / SIGKILL after the supervisor's TERM and finite cleanup; no leaks).
It is never a measurement input. The accepted `final/` attempt earned a new
snapshot, A/C/R, both calibrations and final WARP from a new ordinary boot,
with expanded pins; it reused no snapshot or WARP from the withdrawn attempt. A later broad import-scan recording was also explicitly closed with no leaks before completion; its partial WARP is withheld under final/withheld-full-import-scans/. The accepted new recording loaded the already-qualified final snapshot with the supported, evidence-derived bounded import policy. No partial WARP was replayed or promoted.

All 38 historical canonical files remain byte-preserved;
the previous recipe bytes live at `clean-named-20261202/excluded-recipe.json`.
The c343bec4/08c54b76 modules, snapshots and WARPs were never loaded or replayed,
and the retired e5fa6a0d DirectX source was never recreated, built or executed.
All native scopes are closed, their tracked PIDs are absent, and no endpoints
remain. Runs used the common weighted slots and finite native supervisor;
free /home stayed above 1.5 GB. Foreign WIP was preserved. No workers, Wine,
Python, /dev/shm scratch, deployment or benchmark box were used; no automatic
review rejection occurred. Box ID/state/expiry/create/delete/stop receipt are
all null. Root result.json is published last after final validation.
