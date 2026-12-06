# Alpha Centauri unit9 selector decision, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-unit9-selector-work-dispatch-20261206T040017/`.
Passive guest instruction tracing diagnoses Windows emulator compatibility only.
No security target, guest patch/write, Wine reference, workers or maintained-code
change was involved.

**Unit9 is eligible but loses distance ranking to unit0.** ONE exact normal
S5756 restore and ONE ordinary EndTurn → Yes → OK route establish the next
human decision after successful5033ce. This is a demonstrated guest selection
choice, not a demonstrated emulator defect or mine-work failure.

## Attributed decision

The original selector instructions were read locally before choosing genuine
branch targets and call returns (`selector-native.txt`, `downstream-native.txt`).
`analysis.json` checks both full contiguous candidate sequences against live
instance, nesting, selector invocation, EBP, local candidate9, and
EBX=91e9d0 (unit9 flags pointer). No old eligibility-pair annotation is reused.

| Live batch | Invocation / frame | Candidate records | Return / stored-field records |
| --- | --- | --- | --- |
| 5855 | 1 / 122683020 | 14–29 | 32 / 33 |
| 5866 | 2 / 122683048 | 45–60 | 63 / 64 |

Both paths are:

```
5033ce →5033d9 →503404 →50340d →503420 →50342e →503440
→50344d →503455 →50345d →503466 →503468 →503470
→503487 →50349d →5034a0
```

At5033ce actual EAX=1. The pass is0 (ESI=0), so5033db JGE takes503404,
bypassing the negative-pass flag/order preferences. Unit flags are00010000;
bit2 is clear, so503407 does not skip the candidate and50340d is reached.
The selector origin is48,18 and unit9 is46,22. Absolute coordinate deltas
are2 and4. Actual distance calculation produces ECX=3. The existing best
score [EBP-18]=0 and best unit [EBP-4]=0 are already present when unit9
arrives; this observer does not claim the earlier unit0 ranking sequence.

At50347e CMP ECX,EAX compares **3 against0**, with retained operands
`a=3,b=0,res=3`. JGE503480 takes genuine successor503487. Its JNZ503487
then takes50349d, skipping both the lower-score update503482 and tie-handling
503489/503497. At5034a0 best unit0/score0 are unchanged. This is a strictly
worse score, not a tie or failed eligibility gate.

For each invocation,503511/503535 retain best unit0. Genuine selector return
503580 has EAX=0 and the exact expected post-RET ESP from its own invocation.
Original instruction503582 stores EAX into [ESI+23bdc]. The next genuine
branch successor503594 has ESI=8e40c8, unchanged caller ESP, EAX=0, and copied
selected field907ca4=0. Thus the selected-unit store is bracketed by its
actual return and successor; no interior503582 entry hook is assumed.

## Work outcome and bounded coverage

There are no attributed unit9 observations at506180,51d890,4cdc30 or mode1
work/store successors in the covered window. The positively observed choice
was unit0, so neither of these two selector invocations selects unit9 for the
ordinary selected-unit work route. This does not establish that work can never
run, diagnose a missing dispatch, or infer execution outside the covered sites
and window. Network is0 at every retained unit9 observation; no network ACTION
request/receipt or direct unit9 work call is dynamically claimed.

All52 unit9 bytes agree at initial S5756, post-route S5936, final S5977,
and all78 retained observations. Position46,22, prototype1, owner1, order6,
work byte+37=2 and spent+40=0 remain unchanged. The final ordinary Formers
inspection (05-formers-location.png) explicitly shows Construct Mine / Turns
to go7. Before this route the strictly restored predecessor had that same
seven-turn display and the exact same unit record; this task did not open a
new pre-EndTurn UI dialog. No completed mine or new decrement is claimed.

The observer was armed through the exact fixture-tested `alphaArmEntries()`
query on all three existing instances before the first ordinary mouse input
at S5756. The original CLI recipe, including its5757 automatic arm, was left
unchanged. The final read is S5977; CLI trace-to6357 is beyond this window.
Live clock tags can name the preceding batch during between-batch callbacks;
commanded step ranges are retained separately. No exact input-edge causation
is inferred from that clock tag alone.

Fresh candidate/stack/frame checks occur BEFORE record retention. Selection
return/store observations that choose another unit are retained only for an
invocation that actually saw unit9. Other selected-unit observations require
fresh selected9. The original retained78 of4096 records, suppressed0;1700199
unrelated hook hits were rejected before retention. This count describes hook
hits, not missed unit9 calls. No cap-based coverage gap remains in this run.

## Qualification, checkpoint and cleanup

The final harmless authored fixture positively covers all64 required selector,
selected-field, processing, direct-dispatch and mode1/store hook sites in main,
synchronous callback and both cooperative instances. It rejects5000 wrong-unit
hits before retention and checks fresh candidate operands. Its64-site path is
authored test behavior, not a game route or reference implementation. The fixture
also compiles/executes the verbatim read and arm queries, exercises numeric13/39
held/released state, balanced mouse consumption/dispatch, snapshot/read/PNG,
normal save DONE and ordinary Quit. Final fixture receipts are exit0/bothEOF.

Four harmless fixture scopes were used, all closed before the original. The
first failed before advances because a CLI eval could not access a lexical
trace helper; it was closed and replaced with an exposed diagnostic helper.
The second exercised the hooks but failed mouse-consumption qualification:
its repeated5000-hit filter exercise delayed message pumping. The fixture was
changed to perform that exercise once. Third and final fourth fixtures passed;
the final one also qualified the tightened selected-field filter. These earlier
qualification failures are preserved; none was an original game run, UNKNOWN
reply, stale endpoint contact or resend. A postflight draft assertion about
an uninterpreted caller stack word was removed; it was never evidence for a
candidate and is excluded from the final analysis.

419 complete pretransport source pins cover runtime/MIDI, all153 historical
compiler inputs, watx-facts.js, build-compile-wat.js and all compiler stages.
Actual176 original loaded-source records and all pins stayed unchanged.
Explicit Node24.18.1 executable SHA f3432a45… and zstd checks guard runtime,
controller, launcher and qualification children. Preparation tools used the
same explicit Node24 path; no historical full host byte identity is claimed.

Strict restore verified full512MiB memory, all three instances'4411 mutable
globals and all19 host parts before rearm. Module613b8a3e…,
snapshot8d7bf7e3…, all512media identities and original execution fingerprint
are unchanged. TWO weighted global emulator slots and loop-top readiness
preceded requests; queue admission and55000ms reply timers are separate.
67 original immutable nonce/id/digest requests all matched, max5 TOTAL steps
per command.221 advances and5 gameplay choices fit500/8/15-minute bounds.

ONE useful normal checkpoint saved DONE at **S5937**, before optional mine
inspection and Quit: `game/selector-route.wasnap`. All23 chunks, decompressed
lengths/payload hashes/trailer,19parts,3instances and exact fingerprint were
verified offline. `checkpoint-resume-recipe.json` records its hash, metadata
and recovery arguments. It was never restored again. No additional EndTurn,
unit order, cancellation, guest mutation, WARP, full dump or module/media copy.

Original Quit was acknowledged, native/controller/guest exit0, bothEOF,
no signals/leaks/UNKNOWN. All15 runtime/controller/launcher PIDs across five
scopes are absent; owned slots released, no watcher created. Minimum sampled
/home free2610270208bytes exceeded1.5GB. All historical interrupted scopes,
UNKNOWN128 and their **initial signal sender UNKNOWN** are preserved unchanged.
No test boxes: ID/state/expiry/stop receipt are null.

This unique note is the only tracked change. Runtime-specific helpers/tests
remain in ignored evidence; no maintained code changed, so no build was needed.
The author publishes this note directly with explicit own-path commit and
immediate strict pull/push; result.json is written last after release.
