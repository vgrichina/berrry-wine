# GTA2 next gameplay consequence — 2026-12-04

**No presently compatible retained checkpoint is established. Do not launch a
gameplay assignment yet.** The next assignment below is source-only; the
ordinary driving plan remains gated on a production-compatible restore.
This is emulated guest input/rendering compatibility, not real-user input
collection. Evidence: `scratch/runs/20261204-gta2-next-gameplay-route/`.

The [first vehicle route](gta2-first-vehicle-interaction-20261203.md) establishes
normal entry into the brown WELLARD, $50, forward driving and clockwise
steering by 2773. Space was delivered; a complete stop was not established.
Its 2773 image is the furthest demonstrated progression, but has no snapshot.
The chronologically later [discovery](gta2-presenting-driving-window-discovery-20261203.md)
ends its observed gameplay at 2709: near-horizontal WELLARD under the gantry,
$50, five hearts and small road-relative forward movement from 2707. Releases
execute through 2710 without a new image. I inspected both named 2773/2709
images in place; they belong to different runs, not a continuous route.

The still later [2708 capture](gta2-presenting-driving-2708-capture-20261203.md)
only observes the earlier 2708 state. It saves S2708 and captures its image,
then request ctl-10 times out: completion, 2709 presentation and END remain
UNKNOWN. The [ACK diagnosis](gta2-2708-recording-ack-static-diagnosis-20261203.md)
does not establish a deadlock or repair. No newer finalized GTA2 driving result
was found among the GTA2 run directories. Request ACKs alone establish neither
delivered input nor presentation. No logical-FPS or performance inference follows.

Retained closure, observed read-only on December 4:

| Item | Exact prerequisite / status |
|---|---|
| Preferred S2707 | `20261203-gta2-original-driving-perf-capture/gta2_demo/gameplay.wasnap`, SHA-256 `3dc16f1e94fc6668d215e3959e7e16e54566ea65f7737d0aff9f39091b3628a2`; prior exact round trip established |
| S2708 alternative | `20261203-gta2-presenting-driving-2708-capture/gta2_demo/gameplay.wasnap`, SHA-256 `82ca71224a0cbf36f56444db0f858a54d748f3a62d22f263e16ecd4797ef39a1`; saved without slide, never independently restored; Up+Right held |
| Required canonical module | Both META headers require `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`. Current build is `6de09a65ae03c73a6230e7e5a8f3bed4a115efe9ab235bc04e80f3e2b2668103`; incompatible |
| Retained twin | Original run's `gta2_demo/snapshot.wasm` matches `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`; this prepared twin is not a replacement canonical module |
| Host schema | Both headers: `f239f5bd148618c8`, 19 parts, main + cooperative T1. Saved VFS v1 lacks clean eager byte identities; current VFS is v2. Complete current schema was not instantiated |
| CLI source recovery | Original run records Git `dd5270d751fcb62f0e92b9b94dab9dccbc07a4ea` plus `source.diff.gz`, `new-source.patch.gz`, `source-pins.json`, `RECOVERY.md`. Full reconstruction/build was not performed. Recorded VFS pin exactly matches that Git blob's v1 source |
| Execution | Original `capture-command.json`, `capture.cjs`, `controlled.cjs`; discovery `execution-config.json` removes recording. Fingerprint: app `gta2_demo`, batch size 10000, branch clock, DX slot 7; service clock 5000 blocks/s, Node 24.18.1. Preserve production module/config/schema checks |
| Media | Existing original 71-input and 27-standard-input manifests retain paths/hashes. Current availability/size checks pass; bytes were neither copied nor rehashed. Current byte equivalence and authentic complete installer provenance remain UNKNOWN |
| Recipe | Original `gta2_demo/recipe.json` is rejected for zero presentations. S2708 partial WARP has no END/qualified recipe. Neither is required or admissible as a gameplay/performance qualification |

All run-relative paths above are under `scratch/runs/`. Exact selected identities
and raw-META digest checks are in `review.json`. Missing prerequisites are the
matching canonical module **and** a fully recovered matching CLI/host closure,
or a separately earned current-schema checkpoint. There is no retained 2709,
2710 or 2773 snapshot here. Do not force module/schema equality, reinterpret v1
as v2, substitute another image for an endpoint, boot a long replacement route,
or reattempt the failed recorder. Remote original-media exception is unanswered:
no upload or Boat payload permission is implied.

**One next assignment (source-only fallback):** make the production snapshot
schema refusal identify a version-only incompatibility, specifically saved
`vfs:1` versus current `vfs:2`, rather than printing two identical part-name
lists (`lib/snapshot/session.js:restoreFrom`, `lib/snapshot/registry.js`). Use
small synthetic snapshots/registries and a focused Node-only check proving the
refusal precedes admission, beforeMemory and restore callbacks. Preserve strict
module/config/schema rejection; add no migration, identity fabrication or
automatic fallback. Stop if the saved version cannot be recovered from a valid
HOST record. Done: actionable refusal with a side-effect sentinel, no guest
execution, original files unchanged. This is a demonstrated diagnostic gap,
not evidence that the deliberate schema rejection is incorrect.

The eventual visible target is one short forward consequence from S2707, after
compatible closure is established: capture parked 2707; ordinary
`di-keydown:38`, step one batch twice, `di-keyup:38`, step one batch; inspect
parked 2710. If needed, allow only released one-batch observation steps through
2727 (20 additional batches total), stopping on the first presented road/gantry
shift relative to the centered WELLARD. No Right, Space or Enter. All steps,
input delivery and images must have actual receipts; no guaranteed response
latency is inferred from batches. Cap active work at 60 seconds with bounded
cleanup; stop on missing prerequisite, mismatch, timeout or unknown completion,
and never contact a closed endpoint. No fresh boot route or recorder. This
gated plan was not launched and is not a second current assignment.

Only this note changes in Git. Originals remain read-only; no build, test suite,
WASM/emulator/browser/game/capture/download/disassembly/benchmark/Boat/worker
ran. Authored static checks pass; an initial local checker mistook standard
manifest `size` for `bytes`, corrected before accepting availability. No timer
or fixture remains; board watcher is retired before sealing. Free disk stays
above 6 GB at observations. Box ID/state/expiry/create/delete/stop receipt are
null. `result.json` is written last after publication and owned-file checks.
