# Compact two-game census execution preparation — 2026-12-02

T-cdda2617 is **incomplete: zero trials and zero accepted profiles**. The
requested five repetitions on both V8 and SpiderMonkey for Pharaoh and Heroes
III were not collected. Both assigned disk workers finished without positive
benchmark readiness. The coordinator then explicitly stated at
19:00:17.328Z: “Benchmark2GB reserve remains NOTREADY.” Its separate
`RECOVERY_READY_SEQUENTIAL` exception covered individual build/game scopes.
It did not admit this benchmark. Evidence is retained in
`scratch/runs/20261202-census-compact-cohort-execute/`.

The finite dependency wait began at 18:53:05.749Z with a maximum deadline of
19:23:05.749Z. It closed early after those terminal dependency outcomes and
the explicit coordinator decision; `dependency-closed.json` records its actual
end and elapsed duration. The rollout worker recovered 2,121,728 allocated
bytes; the temporary-file worker recovered 28,532,736. Their reports did not
establish benchmark readiness. No benchmark admission, measured transfer
reserve, credential read, remote allocation or CPU sampling followed.

## Prepared original inputs

The maintained recipe loader admitted these unchanged original capsules.
Streaming SHA-256 readback verified every planned upload against its pin.
No local game, module, WARP or snapshot copy was created.

| Game | Recipe SHA-256 | Module SHA-256 | Fixed work |
| --- | --- | --- | --- |
| Pharaoh | `61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2` | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` | MARK 8873–8923; 352 calls; 10,000 guest ms; 21 presentation events |
| Heroes III modern start | `bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0` | `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d` | MARK 5055–5155; 299 calls; 10,000 guest ms; 8 presentation events |

The preparation reuses the already corrected signed-word Heroes III observer
input. Both expectations cover all 512 MiB of linear memory and all 4,323
mutable globals in each of four Pharaoh or ten Heroes III instances at both
endpoints. These are pinned expectations, not new runtime observer receipts.
The original SM163 ZIP and ELF identities remain those in the
[successful original qualification](sm-original-profile-20261202.md).
That earlier qualification contributes zero repetitions to this task.

`prepare.cjs`, `plan.json`, `pins.json` and `prepared-checks.json` retain the
exact source revision, helper/input identities and five successful syntax
checks. Relevant maintained helper changes were empty and are retained as
`relevant-binary.diff`. No tool prerequisite was repeated or maintained tool
changed. The [compact-input](census-compact-input-20261202.md),
[streamed retention](census-streamed-cohort-20261202.md), actual retained
retention-transfer result and [previous cohort refusal](census-clean-two-game-cohort-20261202.md)
were read.

## Unexecuted collection and retention commands

The prepared run uses five repetitions of plain/maps/sampled modes on both
engines and both originals: 60 trials and 20 sampled profiles. It alternates
mode and engine order. V8 selects optimized compilation; the pinned official
SM163 selects Ion. Per-repetition remote commands use at most the supported
600-second Boat command timeout. Collection, native-range qualification and
postprocessing use the maintained helpers. Both full observers, strict FULL
replay, complete END/counts and actual process custody remain required.

Each closed engine/repetition group would transfer through maintained
`closeNativeProfiles` into a recoverable WARPCE archive, capped at 100,000,000
bytes. Twenty independent caps plus 2,000,000 metadata bytes and 4,096 cushion
form a **2,002,004,096-byte maximum planning reserve** above the 1.5-GB floor.
This deliberately explicit maximum is not a measured compact cohort size,
a minimum storage requirement, or proof that a smaller cohort cannot fit.
The post-readiness measurement was not reached. No compressed-size forecast
is reported as actual data.

The unexecuted driver retains raw samples, perf data, both live native
endpoints, range bindings, observers, successful/failed scope receipts and
UNKNOWN attribution. Regenerable perf-inject products have an explicit hash
and recovery recipe. Every archive and logical member must verify locally
before normal STOP. A separate finite watchdog and bounded server TTL precede
allocation; the intended box prefix is `wine-bench-`, global running-box limit
two and lifetime cap three hours. These scripts passed syntax checks only;
their new orchestration has no runtime qualification in this task.

No new user/system CPU denominators, sampled leaf periods, overhead controls,
medians, native ranges or unknown shares are available. The analysis script
preserves both whole-process user+system receipts and separate user-only
interior sampling denominators when actual data exists. It produced no report
here. No speculative candidate ranking or optimization was made.
`corpus-hotpaths.md` remains unchanged, and withdrawn rankings remain withdrawn.

This is a documentation-only publication; no emulator build was required or
performed. Input pin readbacks, own-script syntax and document whitespace are
the focused checks. No engine/game execution, ops CPU timing, media download,
source-tree snapshot, worker launch, old endpoint contact, public deployment
or automatic-review rejection occurred. The owned patch and publication
receipt are retained; artifact hashes are read back and `result.json` is last.

Box ID, state, creation, expiry, watchdog, STOP receipt and deletion are all
**null**. No box was created and no benchmark watchdog was launched. The finite
local wait and board watcher are closed before ownership release and stop.
