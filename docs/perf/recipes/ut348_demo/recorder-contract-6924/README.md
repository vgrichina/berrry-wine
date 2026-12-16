# UT348 recorder contract recovery

This is a diagnostic recovery note, not a qualified performance recipe.
See [dated findings](../../../../re-notes/ut348-recorder-contract-6924-20261216.md).
6924 stopped on a wrong-cause regression prerequisite. No repair or corpus
registration was earned; do not replay a failed scope or rerun its helpers.

The immutable inputs are under
`scratch/runs/tier-a-ut348-20261216T6908/{d3d-null,gl-null}/record/`:
`window.warp.gz`, its original segments and authenticated transport manifest,
its exact `.recorded.wasm`, original `.globals.jsonl`, `.end-native.json`,
`start.wasnap`, `end.wasnap`, native FP/report/parts records, and original
strict-negative/source-disposition records. Their recorded source revision is
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`.

New evidence and finite job recipes live in
`scratch/runs/ut348-recorder-contract-20261216T6924/`. `plan.json` defines source
and custody before execution; `input-source-custody.json` pins original bytes,
current maintained sources and all nine ROOT6892 recovery originals. Use only a
genuinely new independently supervised scope for further authorized diagnosis.
Do not invoke old scripts that write back into the original run directory.

`decode.cjs` authenticates and decodes the original event sequence without
rewriting a capture. `diagnose.cjs` requires the original native snapshot's
complete memory to hash to the original native MARK1200 manifest, then observes
raw MARK memory during unchanged strict FULL replay with the exact original
module. Its END comparison is diagnostic only. This does not qualify either
original WARP or repair its original strict failure.

Actual retained evidence: both decodes passed and show a sole clock-byte `00`
MEM after MARK1200 and its light observer calls. The new D3D diagnostic found
one differing byte, replay `01` versus native snapshot `00`, at original
`SERVICE_CLOCK+16`; all four raw global sets matched. Its original END comparison
found zero differences. GL's diagnostic was withdrawn before admission and
has no complete-memory verdict. The native snapshot target's hash agreement
with the native MARK manifest is recorded, without substituting END for MARK.

The proposed unit test's saved replay buffers were shared views, subsequently
mutated by END. Its assertion label alone was a false acceptance of old RED.
Preserve `old-red-actual-cause-gate-negative.json` and the exact retired
`failed-regression-own-new-file.patch`; neither is a passing maintained test.
`gl-pending-stop-intent.json`, the GL outer close/EOF records and final result
retain the intentional pending-only withdrawal. No second fixture/candidate
was tried. Recovery requires a newly authorized task, not these closed scopes.

Preserve the original input/window: `DM-MorpheusDEMO -window`, the 41 bytes
`450:mousedown:320:240,451:mouseup:320:240` without newline, and NULL600..1200.
SOFTWARE visible evidence stays separate. Every fresh repair qualification
would require current compilation, separate fresh D3D/GL NULL boots, maintained
snapshot verification and all original strict native/replay checks before any
corpus registration. No PMU or gate boxes belong to this bounded investigation.
