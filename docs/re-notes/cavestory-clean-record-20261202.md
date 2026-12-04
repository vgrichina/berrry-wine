# Cave Story fresh clean recording, 2026-12-02

Current registry/recovery check (2026-12-04): see
[the canonical capsule and retained CPU recovery recipe](../perf/cave-story-registry-recovery-20261204.md).
The recipe below still passes the maintained offline loader and capture
projection. The later quiet batch measured it; this note's original
“queued”/“no CPU measurement” statements describe this producer task only.
Raw benchmark receipts are now absent locally, so the surviving compact
table cannot supply fresh receipt validation. The later interrupted
earned-gun capture remains excluded. No current-main promotion follows.

Tasks `T-c2cdfca7` and `T-797f7d86`. Evidence:
`scratch/runs/20261202-cavestory-clean-record/`. This is Windows 98 emulator
compatibility work: ordinary emulated keys control the original Japanese
Cave Story demo. No guest patch or collection of the host user's input.

## Independent provenance

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed. A separate
task-local compiler invocation read and hashed all 152 actual WAT/WATX
inputs and the compiler sources before any guest ran. The DirectX input
and its committed HEAD version both match
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The retired `e5fa6a0d` GetCaps source was never recreated, built or executed.
Source recovery is admission HEAD
`cc97c8c007fd084bf04f82b7924aa08f9f35c229`, `source.patch` and
`runtime-new.patch`, with exact source and dependency hashes in
`runtime-pins.json`. No source tree or game media archive was copied.

The compiler owner's `3a97fa57d` readiness was posted at 12:28:49 UTC,
before this task admitted its newly compiled named artifact. The exact
base SHA-256 is
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`;
the maintained snapshot twin is
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
`names-check.json` independently proves complete, unique, contiguous
identities: base 18,092 functions / 6,110 globals; twin 18,093 / 6,111,
including `__snap_run_wrapper` and `__snap_run_depth`. These are newly
compiler-emitted names, with the maintained snapshot extension. No old
capsule was relabeled, and the module never changed during a run. A future
optimization comparison still needs its own full cross-build qualification.

All 435 registered media entries were pinned before execution and checked
again afterward. The original `Doukutsu.exe` hash is
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
The final execution also pins bundled fonts, auxiliary type libraries,
manifest, host code and Node dependencies. Its preload rejects an unpinned
repository file read or a hash mismatch before consumption, rejects a
foreign WebAssembly compilation, and logs actual file reads and CJS loads.
`provenance-validation.json` records those actual observations.

All historical `c343bec4` / `08c54b76` modules and capsules remain excluded.
Historical Cave Story `bd5fdae3` / `ed3b7e4b` provenance is **withheld**;
this task does not claim it was proved contaminated. Their old capsule was
never executed. Only the ordinary route text in
`20261202-cavestory-active-window/qualified-input.txt` and the investigation
notes supplied historical input guidance. `historical-preservation.json`
proves every prior canonical file remains byte-identical; its old recipe is
retained separately when installing the new recipe.

## Controlled original gameplay and snapshot

The new boot uses cooperative threads, the normal 100,000-block budget,
explicit `--clock=batch --tick-ms-per-batch=20`, seed 42, and an 800×600
viewport. Balanced Z pulses advance dialogue; later arrows and Z control
movement and jumping. There is no 100-block budget reduction.

I personally reviewed the final fresh `active-start.png`, `active-jump.png`,
`active-return.png`, and exact endpoint `acr/A.png`: the character begins
on the central platform, jumps airborne to the right, returns through the
lower cave, and remains alive with health 3 and air 97 at the endpoint.
These are gameplay images, beyond the opening dialogue.

The newly earned snapshot is actually saved at batch 2700. Maintained
A/C/R verification through 3200 passes full memory
`60037f39:4dfa2a6c`, 374,313 guest-caused crossings and their digest, all
19 host-part digests, exact end PNG, and every non-META round-trip chunk.
All three verification children exit 0. `acr/verdict.json`, the reports,
part data and logs retain the comparison.

The first harness attempt omitted the ignored slot helper from its pin
list and stopped before any WebAssembly compilation or guest startup.
A subsequent fresh A/C/R and short calibration passed, but I found that
font/system-data prelaunch pins were incomplete before promotion. Its
recording was explicitly closed by its supervisor (TERM, then KILL), with
no leaked processes. Those unqualified artifacts are retained under
`withdrawn-unpinned-fonts/`, never restored or replayed after withdrawal.
The final snapshot, A/C/R, calibration and recording come from a wholly new
original boot with the expanded fail-closed read gate. These are harness
provenance corrections; no emulator defect or regression is claimed.

## Complete strict-FULL window

A bounded two-batch calibration used the maintained recorder's supported
`heavy` export synchronization, `impure` imports, complete pure-import
probes and full memory scans. Its complete END replay passed all memory,
205 export / 2,225 import crossings and all mutable globals. No writer was
promoted, and no hashes, memory pages or guessed scan ranges were dropped.
The final 500-batch recording uses the same admitted options and module.

The complete single-segment WARP is 32,108,488 bytes, SHA-256
`e6f64cbf19147e78e2c34407f697b2f43f826ea1f4947bd1b0fea74876dbe9cd`.
Independent grammar inspection finds END with an empty crossing stack and
no trailing bytes. Maintained strict replay passes full memory
`60037f39:4dfa2a6c`, all 39,282 export and 374,097 import crossings,
500 memory events / 3,000 bytes, and 624 actual `run` calls across both
instances. There are no loose settings, flush, overridden values or
relaxed mismatches. Every one of the 4,323 mutable globals in each of both
instances matches the recording at both boundaries. A negative control
refuses a changed global word; the identical module pins immutable state.

Clock reconstruction from S and exact-verified C host parts agrees with
the original recording's boundary observations. Presentation starts come
from S globals using an independently parsed getter; replayed end globals
also agree with the original recording for **every** instance:

| Observation | Start | End | Difference |
| --- | ---: | ---: | ---: |
| Virtual guest clock, ms | 54,060 | 64,060 | 10,000 |
| Main instance actual presentations | 2,099 | 2,599 | 500 |
| Cooperative T1 actual presentations | 0 | 0 | 0 |

The 501 MARKs are batch boundaries, not frames. The original guest clock
window is exactly 10,000 ms; its all-instance presentation delta is 500.
No CPU, wall-time performance or FPS measurement was taken on this box.

Final actual-load validation passes 886 CJS observations, 3,374 file-read
observations, all 435 distinct original media entries, 170 font reads and
seven actual WASM compile/module observations, all matching prelaunch
pins. There is no postflight source drift. All five final native scopes
exit 0 with no leaks; the earlier withdrawn recording's forced stop is
retained honestly. The full locked build and all 70 perf-suite tests pass.

## Immutable recipe and quiet queue

The new canonical `scratch/perf-suite/cave_story/recipe.json` points into
`clean-named-20261202/`. Its SHA-256 is
`0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d`.
The subdirectory contains a read-only immutable recipe, exact named
module/twin, fresh S, complete WARP, unique input, capture evidence and
quiet-batch queue. `loadRecipe` and `projectCapture` pass. Prior canonical
files remain byte-identical; their excluded recipe is preserved separately.
Do not execute the historical or withdrawn capsules.

The task run contains `recovery-plan.json`, exact source patches, compiler
read facts, source/media/dependency pins and artifact hashes. Recovery
requires matching those inputs, fresh output paths and finite common-slot
supervision. Git plus the patches archives source; original media stays
at its existing pinned paths. Selected named images are retained, without
a frame series or source/media archive.

The clean capsule is queued for a future quiet-host measurement; this task
creates no benchmark box. Box ID, state, expiry, creation/deletion/stop
receipt fields are all null. No emulator contract change was necessary.
Japanese dialogue correctness, original-package integrity and distribution
review remain unresolved release gates. This evidence establishes the
controlled gameplay and exact replay baseline, without a performance or
release-promotion claim. Ownership is released after publication, process
closure, hash validation and the final `result.json` write.
