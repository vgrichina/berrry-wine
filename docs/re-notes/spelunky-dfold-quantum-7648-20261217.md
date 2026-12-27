# Spelunky actual DFOLD entry and quantum accounting, CPU7648

Evidence: `scratch/runs/spelunky-dfold-quantum-cpu-20261217T7648/`.
This task is emulator compatibility and performance engineering. Original game
bytes and tracing were used only to establish Delphi/GML guest semantics.
The change remains **uncommitted and unqualified for gameplay/performance**.
No CPU gain, Classic acceptance or HD neutrality is claimed.

## Repair and evidence

The inherited actual in-program CopyRecord service attempts the helper once.
On decline it executes the original checked PUSH EBX fallback and continues
at entry+1. It does not substitute CPU6984's threaded-return shortcut.

The first fresh RToken/budget15 reproduction isolates a missing entry decode:
threaded and original compiled modules leave 254 steps, inherited7628 leaves
255. The candidate now leaves 254 with identical registers, memory, stack,
blocks and history. `fresh-before.stdout.log` and `fresh16.stdout.log` retain
the before/after observations; the original7612 module is pinned separately.

Exact threaded equality needs actual transfer bookkeeping beyond the service:

- Under DFOLD's existing opt bit, the compiler emits entry checkpoints carrying
  the guest PC and the preceding block's possible Jcc fall-through PC.
  A changed local branch budget identifies a transfer; helper-internal charges
  and layout fall-throughs do not create an extra dispatch.
- A live transfer spends its quantum step and records the actual entry history.
  An existing specialized adjacent Jcc fall-through spends its step without
  writing history, matching jcc-finish. A cold entry decodes the original block,
  records its desk entry and starts its dispatch quantum there.
- A guard at an already-accounted entry resumes its original live block once.
  An exhausted quantum exits through the enter handler's real dispatch-next /
  resume_ip path. The dispatcher refills without charging a second block.
- A live declined CopyRecord resumes the original continuation directly. A
  second hot-gate visit at that service exit could retire the continuation and
  spuriously refill the quantum.
- With DFOLD enabled, hot compilation rebuilds a previously live target
  synchronously after installation. If its Jcc already had an adjacent
  fall-through, that layout is rebuilt together. Retiring a live target without
  rebuilding changed steps; losing its adjacency changed history in long runs.

The synchronous exit pointer/charge/skip flags are cleared before dispatch;
no pointer or skip flag is retained across a host slice. New callback census
entries remain ownership-pending and make no Host/native authority assertion.
Generic laptop SEH, CALLRET, indirect-IC and peer Host work were preserved.
No equality was relaxed and no final counter adjustment was used.

Intermediate ordinary build/census/lint and assertion failures are retained.
They were not automatic review rejections. `entry8` exposes the overlap hot
refill, `entry10` the nested RToken refill, `long11` quantum exhaustion,
`long13` adjacency loss and `quantum14` missing cold-entry history. Each
subsequent investigation used separate ordinary processes; no stale endpoint
was contacted or a failed process scope relabelled.

## Validation

Physical Node24.18.1, candidate SHA256
`ac54dcfcbc1e1d4c542df0d5bc505b8666f574644a0502ea3be8c234e05022c0`:

- Unchanged `test/test-uop-copyrecord-entry.js`: seven cases, 423 exact budget
  cuts, accepted/declined/nested paths and one semantic attempt per actual call.
  Its original SHA256 is
  `a6454a63a285ed6aeb818d58caaac40c09c4b73e12f9472b1d7531bb37328cd6`.
- New `test/test-uop-copyrecord-quantum.js`: seven cases, 105 genuinely fresh
  module-instance cuts, fourteen long 100/1000-trip calls and resumed interrupted
  states through six more slices. Steps/history/attempts/registers/flags/stack/
  memory/blocks are exact; complete calls also compare the fixture's FP image.
- Original `test/test-delphi-fold.js` and `test/test-uop-compiler.js` pass.
- The unchanged strong regression also passes with the uop histogram enabled.
- All three Delphi/CopyRecord tests are discovered in UNIT. Node24 flock builds
  pass, including build17; final receipts and source pins are in the run.

This is fixture validation, not a full512 gameplay capsule or actual-game
native-tier/performance acceptance.

## Remaining qualification and recovery

`prepare-pair.cjs` builds the control in memory from recorded Git HEAD for only
three owned WAT files, preserving other peer source identically. It retains
exact control/candidate modules and hashes in `module-pair.json`; no source-tree
snapshot is kept. Both future arms explicitly use common `0x766ffdb7`, enabling
actual DFOLD in both sources. This shared flag change from the old route's
`0x666ffdb7` is explicit, not an accidental stock-versus-enabled comparison.

`capture-plan.json` preserves the exact Classic29400..29700/300 and
HD214550..240550/26000 inputs, clocks and game flags, plus fresh output/module
paths. It is PREPARED_NOT_LAUNCHED. Each source still needs its own earned and
verified snapshot, complete original END/FULL512/GHASH/all-mutable/Host proof,
exact API/block/work/FP/PNG comparison, actual-game Node24/V8/SpiderMonkey tiers,
and quiet interleaved C/V/exact-byte-null instruction/null/spread/gain gates
including HD <=1% regression. No old WARP, snapshot metadata rewrite or old6984
native capture qualifies this change.

Large production remained unadmitted while Sam7644's 256MiB planned-output
reservation was active. Actual free disk was approximately1.74GB; subtracting
that reservation crosses even the owner's decimal1.5GB floor before this task's captures.
Existing old snapshots alone are approximately13.4MB Classic and80.6MB HD;
those are size observations, not new-source admission or fit proofs. No peer
artifact was removed and no resource guard was lowered.

The run retains explicit owned Git/binary diffs, new-file patches, source hashes,
module hashes, process-close receipts and a result written last. Reconstruct
from its recorded Git plus owned patches and rebuild with Node24 under the
build lock. The old diagnostic trace module is evidence only; it is not the
qualifying candidate. No benchmark box was created: ID/state/expiry/create/
stop receipt are null. No commit/push or complete-change validation was earned.
