# LF2 DirectDraw scalar alias/mirror repair landed

The held scalar Blt/BltFast alias and mirror repair passed the complete public-COM
oracle, every required focused suite, and the normal physical locked FULL build.
Only the scalar implementation, its independent oracle, and this report are
published. The interleaved quotient/remainder sampler remains unaccepted WIP.

Evidence: `scratch/runs/P0-P2-lf2-bltfast-land-20261224/`.
Fresh worker 2364379/start196410736 received the 18:47:47Z assignment, with whole
deadline 19:47:47.885Z. ROOT guardian 2285714/start196159337 was verified and left
untouched. Claw's final heavy/source handoff at 18:57:37Z followed its foreign
source audit and actual runtime closure; ROOT admitted the exclusive source
window through 19:08:35Z. No original game, capture, replay, benchmark, Windows
reference, Wine run, external box or deployment was needed. These authored x86
COM calls test Windows 98 guest graphics compatibility, never real-user capture.

## Reviewed implementation and exact isolation

The scalar helper reflects the sampled source offset within the original
rectangle after scaling and before bounds/key tests. Destination clipping and
clip-list holes preserve that anchor. Blt and BltFast detect intersecting backing
extents with widened arithmetic. Distinct bases or unequal pitches take a
complete immutable source snapshot; equal-base, equal-pitch translations keep
the existing ordered paths. Reflected Blt copies do not use cursor background
save/stale-restore behavior. Snapshot allocation failure returns before writes.
BltFast retains its own flags, bounds, wait and clipper admission behavior.

The retained predecessor `4b559907957b3ddef7ac420178accde6b823c219` is an ancestor
of tested HEAD `914adcf326541eb7e5095778b802bb09037313da`; there were no intervening
changes to this source fragment. Both have source SHA-256 `92e3b535…`.
Retained `candidate.patch` recovers the scalar source `6a269db5…`.
Applying `sampler-excluded.patch` recovers the physical combined source
`a2d675ac…` byte for byte, independently confirmed against `combined-after.patch`.
The retained fixture patch recovers `823b8c90…` exactly. No implementation or
fixture correction was needed after adoption; the previously uncompleted cases
now ran to completion.

For FULL, the exclusively owned working file temporarily contained that exact
scalar candidate. Other shared WIP remained present. Separately, a read-only
in-memory Git view compiled all 165 WAT inputs from tested HEAD with only the
owned scalar fragment overlaid; tracked JavaScript/JSON dependencies also came
from that HEAD. The fault overlay was compiled through the same view. The two
inherited untracked literal axis fixtures and excluded sampler test were pinned
by hash. They were not changed or adopted. Compiler facts and import audits
identify these views independently; the physical foreign-WIP module is not
claimed as the module qualifying the published scalar candidate.

## Completed checks

Node 24.18.1, with `NODE_OPTIONS` unset, ran the ordinary physical command
`flock /tmp/wine-build.lock bash tools/build.sh` from 18:58:15Z to 18:58:43Z.
It exited 0. The whole supervised check sequence finished at 19:00:01Z; all
14 jobs exited 0 without signals or tracked leaks. Every disk guard retained
the exact 6,000,000,000-byte floor. The lowest scope-sampled free space was
6,683,029,504 bytes; this is a sampled minimum, not a continuous measurement.

The current-HEAD scalar-only canonical module is 2,950,424 bytes, SHA-256
`99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`.
The compatibility module is 2,953,504 bytes, SHA-256
`9d3385d2382b0b7079dccd2d7bf8f1373ad7a16a9138a31266632d6bf534a67b`.
The retained allocation-overlay module is
`99cdd13c30bd457e56d19ce50e4169e99183ad16d4979d5f30b58a03eb66f8e6`.

The unchanged oracle completed:

- Production: 1,632 regular Blt cases, 864 distinct-surface alias cases and
  **2,112 BltFast cases**, across 8/16/24/32bpp; 28,678 public COM calls.
- Fault overlay: **864 Blt and 720 BltFast allocation failures**, plus the
  corresponding successful disarmed calls, all 2,112 BltFast cases and armed
  ordered/disjoint safe-path controls; 26,374 public COM calls.
- Every applicable whole-backing pixel comparison, failure atomicity, complete
  source-allocation request, rectangle/effect immutability, guard, nonvolatile
  register, stdcall, guest-span and COM cleanup assertion completed.

All required focused jobs also passed: horizontal mirror, vertical mirror,
keyed mirror with clipping, source-key range, keyed overlap, created-surface
keys, rectangle boundaries, excluded range-copy sampling, system-memory tail
and compatibility modules, and the extracted BltFast overlap suite.
The excluded sampler oracle completed all 1,232 cases/8,486 COM calls against
the scalar-only candidate. Each system-memory module completed 422 checks and
1,076 COM calls. The new test is discovered in the normal unit tier. No cases,
pixel/HRESULT expectations or backing assertions were narrowed.

A preparation-only provenance check initially assumed the two literal axis
fixtures were tracked; Git correctly refused those nonexistent HEAD paths.
The check was corrected to record their actual inherited untracked hashes.
No runtime scope or source edit occurred in that error. Earlier disk-stopped
runs remain immutable and are not promoted to successful matrix results.

## Publication, preservation and limits

Before publication, all 226 audited published sources/dependencies were compared
with the tested base. Claw's intervening documentation-only commit `46ef5b7bc`
changed none of them. A pre-mutation HEAD guard first refused that harmless
advance; the retained fresh comparison proves the actual source predecessor
order and byte equivalence without rerunning unchanged runtime scopes. At commit time the owned working file is
arranged as the tested HEAD-plus-scalar candidate, because explicit-path Git
commits consume working-file contents. The exact excluded sampler is restored
on top of the new HEAD immediately afterward and checked against its retained
recovery and original combined hash. All 39 other tracked WIP files and their
complete binary diff are verified unchanged. Recovery patches, new-file patch,
actual module identities, receipts, publication and cleanup records are retained
in the run; `result.json` is written last.

HRESULT choices and permissive tail/origin behavior are local emulator
contracts, not measured Windows parity. This task establishes correctness of
the tested scalar repair, with no sampler optimization, gameplay, CPU or
performance claim. No box was created: box ID/state/expiry/stop receipt are null.
