# Spelunky CopyRecord accounting investigation — 2026-12-17, CPU7628

Evidence: `scratch/runs/spelunky-copyrecord-accounting-cpu-20261217T7628/`.
Guest bytes exercise Windows emulator compatibility and CPU/memory semantics.
This task inherits only the actual in-program DFOLD CopyRecord single-attempt
WIP from 7576/7600/7612. It does not adopt the older 6984 threaded-return
shortcut. Main was pulled first and was already current. Prior workers were
absent; their SIGTERM/unknown-sender/no-result outcomes and 7612 failures remain.

## Findings

A fresh four-arm matrix uses the retained 7612 control module (compiled from
HEAD for the two owned WAT files), the inherited candidate, and both threaded
and compiled drivers. For RValue and nil-source accepted paths, **both original
and inherited modules** produce 249 remaining steps threaded and 256 compiled.
History also differs in both modules. This isolates an existing compiled
transfer accounting difference from the inherited single-attempt change.
The original fast transfer arms decrement local budget but do not update
`steps` or `dbg_prev*_eip`; the DFOLD service is not the only transfer in the
original-byte looping driver. Exact threaded equality therefore also needs
work outside the assigned `uop_run`/`uop_dfold` function boundary. No transfer
arms or compiler emission were changed, and no equality was relaxed.

The inherited change introduces a second discrepancy on declines: compiled
RValue-overlap ends with 227 versus original 225 steps, and RToken 219 versus
original 217. The old service decline exits through its entry stub and
`branch_end` before the original PUSH EBX fallback. Executing that fallback
inside the service bypassed that entry transfer's steps/history bookkeeping.

The six added WAT forms/comments preserve that transfer's quantum and history
before the checked fallback PUSH. The existing feature-owned callback review
hash was updated for this synchronous bookkeeping only. Complete execution of
all five original CopyRecord cases then exactly matches the retained original
compiled module, including steps/history/registers/flags/FP/memory/stack and
blocks. This is a partial diagnostic repair, **not an accepted implementation**.

A stronger 1..50 budget matrix leaves an RToken boundary failure at budget 15.
In a separate fresh-instance scope, all registers, stack, EIP, blocks and
history agree, but remaining steps are original 254 versus candidate 255.
The sequential matrix reports 244 versus 255 at that boundary, showing that
run-loop/translation history also matters. `run` refills the 256-block quantum
when entering a fresh outer-loop visit or resuming `resume_ip`; merely charging
an extra final counter cannot reproduce those actual boundaries. This failure
must be fixed through the actual execution/transfer lifecycle, not masked.

## Validation and disposition

Physical Node 24.18.1:

- Full `flock /tmp/wine-build.lock bash tools/build.sh` passes (build-2).
  Build-1 failed the normal callback census before the owned review hash update;
  it was not an automatic safety rejection or a guest runtime failure.
- `test/test-delphi-fold.js` passes, and both focused tests are discovered in UNIT.
- `test/test-uop-copyrecord-entry.js` remains unchanged and fails exact threaded
  steps/history equality (256 versus 249 on the first accepted case).
- Original/candidate compiled complete-call equality passes five cases.
- Budget matrix retains the nested RToken failure; no acceptance is inferred
  from the diagnostic process's successful file-writing exit status.

The WIP and dated note remain uncommitted. No Classic/HD gameplay qualification,
actual-game native captures, quiet instruction A/B, adoption, commit or push
was earned. Exact accounting is the preceding gate. No benchmark box was
created: box ID/state/expiry/create/stop receipt are all null. Host/native
authority and peer tools were untouched. Source recovery is recorded Git HEAD,
owned binary diff/new-file patches, and the retained exact tested module; no
source-tree archive was made. A scope clarification for necessary transfer-arm
ownership was sent in chat and had no answer at preparation time.
