# Disciples II demo: fresh clean capture, 2026-12-02

Task: Tier A `T-c2cdfca7` / `T-797f7d86`. Evidence:
`scratch/runs/20261202-disciples2-clean-record/`; accepted gameplay lineage is
`final/`. This task inspects the original game only to establish emulator
compatibility and controlled quest movement. No guest patch or save import.

## Admission and controlled gameplay

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed before runtime.
The task independently audited all 152 actual compiler source inputs. DirectX
source and committed HEAD both hash
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
After the compiler naming worker published readiness (`3a97fa57d`), a NEW
`--names` compilation produced:

- Base: `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`.
- Snapshot twin: `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
- Compiler fingerprint:
  `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.

Complete compiler names were checked structurally (base 18092 functions / 6110
globals; twin 18093 / 6111). No names were injected into an old capsule.
Original 128-file media were already present and independently hash checked;
nothing was downloaded or overwritten. Host sources, dependencies, fonts,
system data and app manifest were pinned before the final ordinary boot;
actual file reads, compiled host sources and actual WASM compilations are
logged and checked against those pins. Git HEAD plus binary diff and untracked
source patches retain the source recovery recipe without a source-tree copy.

Fresh original route: Single Player → New Quest → Search for Timmoria →
Undead Hordes → Warrior Lord / Average → Day 1 → Huun’reh → Tab → plot / confirm.
The historical input schedule was only a route hint. The final boot used
`--tick-ms-per-batch=10`, batch budget 100000, fixed entropy 42 and fixed clock.
The worker personally viewed `final/leader-before.png` (leader in capital,
Move 20/20), `route-plotted.png` (blue path flags), and `leader-after.png`
(leader displaced outside capital, camera moved, Move 16/20). This proves
input-caused quest movement; it makes no battle or completion claim.

Fresh S at batch 2829 passed A/C/R through batch 3429 (600 batches): full memory
`93672114:9e283861`, 56,428,186 crossing observations, all 19 host parts,
identical end PNG, and independently checked byte-exact non-META snapshot
roundtrip. S is retained. Redundant S2 was removed only after per-chunk identity
and data hashes were retained in `roundtrip-retention.json`.

## Recorder policy and qualification

The paired fresh allocation map and actual snapshot-module getter bodies prove
that `SYNC_TABLE` is the same allocation in both. The maintained recorder uses
heavy synchronization with impure import scans, complete pure probes, and
restricted `wait_single,set_event,create_event` scanning of that exact table.
Those installed imports write guest memory through the ThreadManager sync view;
other impure imports keep full scans. Light export selection is retained in
`final/policy.json`; the APC zero-return path must be independently checked in
the actual log. No writer promotion, loose replay setting, flush, memory-hash
exclusion or skipped crossing is allowed. A two-batch calibration precedes a
full capture. Every mutable global of every retained instance is compared at
both boundaries with an independently failing changed-global negative control.

The two-batch calibration completed END and strict FULL: 289,222 imports,
929 exports, 11 MEM events / 91 bytes, 15 run calls and three marks. All
60 APC checks return zero. All 4,323 mutable globals in all five retained
instances match at both boundaries. The guest clock advances 39278 → 39311
(33 ms), and one presentation is observed.

The fresh full stream reaches END at batch 3429 with seven segments,
56,441,186 imports, 265,422 exports, 3,044 MEM events / 161,078 bytes, and
4,172 run calls. Strict FULL passes every crossing and all memory:
`2473009428:2653436001` (`93672114:9e283861`), also exactly the A/C/R
endpoint hash. The recorder end PNG equals both A and C byte-for-byte.
All 4,323 mutable globals in each of five retained instances match at both
boundaries; the changed-global negative control refuses a changed word.
All 18,428 APC checks return zero, pure probes remain enabled, and there are
no promoted writers, settings, loose results, flushes or full-memory exclusions.

Independent decoding of the saved clock gives 39278 → 49278: **10000 guest ms**.
The exact module getter identifies the saved presentation global. Reading that
global for EVERY retained snapshot instance gives main 1356 → 1656 and zero
for each of the other four instances, including both retired and live tid3.
Those totals agree with the live original boundary ledger and strict replay
end getters. Thus there are **300 presentation events**, with logical game
frames unknown. The **601 MARKs are not frames**.

The canonical `scratch/perf-suite/disciples2_demo/recipe.json` now selects only
`clean-20261202/`, with immutable recipe SHA-256
`9a48246557f3c5fbb5901de7a89545854b7f8b2c07bc1ade5717150b13913c22`.
`loadRecipe` AND `projectCapture` pass; all seven segment SHA-256 identities,
work counts, complete END, original logs, snapshot and module are sealed.
`final/quiet-batch-queue.json` prepares exact fixed work for future quiet
V8/SpiderMonkey measurement. No measurement was performed in this task.
Original historical canonical bytes remain in place; only the root recipe was
replaced after preserving its exact excluded bytes under the new directory.

All actual returned host/data reads and eight actual module compilation logs
match prelaunch pins. Read-only Git blobs plus the retained binary/unified
patches independently reconstruct all 152 compiler inputs and 121 unique
loaded source files. The other 22 loaded files are pngjs dependencies: their
prelaunch/actual-loaded hashes were independently recovered from the existing
npm tarball cache using exact lockfile SHA-512 integrity and in-memory tar
decoding (`final/dependency-recovery.json`). Thus all 295 source entries have
explicit recovery evidence; no dependency source tree was copied. The ignored slot helper is
preserved as a small new-file patch. Later foreign edits to the uop sources
and focused tests were never read by this accepted runtime and did not alter
the retained module. The own launch helper changed only supervision deadlines
and detached launch handling; actual emulator host sources remained pinned.
All 70 focused perf-suite tests pass. No production source change was made.
The accepted original, calibration and correctness scopes all closed with native
exit 0, no leaks and absent tracked PIDs. The excluded interrupted predecessor
retains its missing-receipt/exit-143 limitation explicitly.

## Exclusions and limits

The first ordinary boot used tick 100 and remained at the quest intro. Its
snapshot consistency check passed, but it proved no movement and lacked two
host-data prepins; that entire scope is diagnostic only. It was closed before
the final fresh ordinary boot, and its snapshot was never restored into the
accepted lineage. No emulator bug or source fix was inferred from that route.
A calibration queue attempt was cancelled before admission because its runtime
deadline could expire while waiting. The fresh queue starts its finite runtime
deadline after obtaining two weighted common slots.

The first full recording was interrupted with outer exit 143 before END. Its
launcher, supervisor and guest were absent, no supervisor receipt was produced,
and the cause is unknown. That scope is CLOSED and excluded under
`final/withheld-interrupted/`. No partial stream was replayed; invalid bulk was
discarded after retaining hashes, sizes and original logs. A separate fresh
capture restores the qualified S with an independent detached launch parent,
maintained finite native supervision and the same two weighted common slots.
This changes the process launch boundary, not the recorder or emulator.

Historical c343bec4 / 08c54b76 compiler facts contain the retired rejected
GetCaps input e5fa6a0d. Those modules and all old capsules were preserved and
excluded; none were rebuilt, executed or replayed. Existing canonical files
are bound by `historical-canonical-manifest.json`.

No CPU or wall-clock performance measurement, headless FPS, benchmark box,
public deployment, compiler/recorder edit, or cross-build variant qualification
was performed. Any accepted entry queues exact fixed work for a future quiet
V8/SpiderMonkey batch. Box ID/state/expiry/stop receipt are all null.
