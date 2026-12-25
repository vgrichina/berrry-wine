# Cave Story English: fresh canonical99d5 armed checkpoint and restore

A genuinely earned current-module armed First Cave WASNAP now exists. Full
maintained A/C/R verification passed, and one fresh restore continued visible
combat, collected an experience drop, produced original mixed audio and exited
through the game's ordinary Escape Quit menu. **The original session's stop
failed after the complete save:** a run-local caller attempted a prohibited raw
controller Quit instead of `client.finish()`. Its cancellation/UNKNOWN result
remains failed. This is not an unqualified end-to-end task PASS.

Evidence: `scratch/runs/P1-cave-current-module-checkpoint-20261224/` (below, RUN).
Recovery, exact inputs, hashes and scope receipts are retained there. This is
Windows 98 emulator/game compatibility engineering; guest input and read-only
inspection do not capture real-user input. No guest state, media, weapon,
health, position or module fingerprint was injected or patched.

## Published source, module and media

After strict pull, startup published main was
`41906eb914cca600f1e4f37f0401e2bb7ace7896`. The maintained Git source hook used
7,812 source entries and excluded 17 foreign tracked code changes and foreign
untracked code. Authentication matched the donor's 176 actual compiler inputs
and 165 compiler facts to published source. The existing module was used by
reference, without rebuilding or using the dirty shared build:

```
scratch/runs/P1-P2-lf2-retired-keyup-owner-20261224/current-main.wasm
2950424 bytes
SHA-256 99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804
```

Node was `/home/user/.nvm/versions/node/v24.18.1/bin/node`, version24.18.1,
SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
Final audit at00:24:33.542 UTC passed 1,223 actual source reads across196 paths,
28 locked dependency entries, unchanged foreign code and runtime-equivalent
published source despite intervening documentation commits.

The present442-file English media inventory was freshly hashed before/after.
The historical442 catalog is missing: historical per-file equality is **not**
claimed. ROOT explicitly authorized a fresh complete inventory tied to the
registered source and known EXE. `media.json` retains all present paths/hashes,
437 manifest/game files, two metadata files and three shared dependencies.
Registered `cavestoryen.zip` SHA-1 is
`aa9aca14e95914acc9799b651b5f5bd21847edb1`; Doukutsu.exe SHA-256 is
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`.
No media or missing music was downloaded.

## Predesignated state and ordinary route

`route-plan.json`, written before the attempt, designated the armed east
First Cave corridor after the normal Gunsmith return: positive HP, Polar Star,
stationary support and released keys, saving at the first quiet boundary within
40 single batches. The route began at actual boot, not a save or old snapshot.
Normal New/opening dialogue, Start Point jumps and Down entered First Cave.
Both spike approaches were crossed by ordinary jumps. The Life Capsule's
original award dialogue was visible and health increased2→5. A candidate
max-life inspection offset was not validated and supplies no max-HP claim.

Ordinary lower-cave movement and corrected dry run-ups crossed both barricades,
then two short jumps reached the Gunsmith door. Down and normal dialogue
opened the chest and visibly awarded the Polar Star (`24-polar-star-message.png`),
weapon2/level1. Normal transmission dialogue and Down returned to First Cave.
Left/jump movement and opposite-arrow braking reached the designated corridor.
Some jumps undershot and required ordinary repositioning; no death, Retry,
reset, reload, invented save or state injection occurred.

The exact adaptive command/acknowledgment history is `first/route.jsonl` and
`first/queue/completed-exchanges.jsonl` (5,250 successful exchanges), including
misses, corrections, key edges and guest batch observations. `input-recipe.json`
indexes the actual commands; it is not reconstructed historical input.
Selected original route images include13 Life Capsule,17/18 barricades,
24 Polar Star and28 armed checkpoint.

```
RUN/first/earned.wasnap
2316397 bytes
SHA-256 49f85c378b015c1153e5b67486d9ac59dd3ef932b9ed1f4ddf88a19c6a09dde4
META batch8822; schema16592c1d01da09f1; exact module99d5 above
```

Immediately before save: batch8821/counter6564, stage12, flags3,
x619.53515625/y617.767578125, HP3, weapon2/level1, vx/vy0,
pending input0 and all observed keys released. The supported session snapshot
request saved at the **first** next quiet loop top, batch8822 (1/40), with
`lastRefusal:null`. The nonhermetic refusal policy was unchanged.
The full parsed/fsynced file has26 chunks, 4,680 memory pages, two instances and
22 HOST parts, including run-loop state/future inputs. Raw META is retained
in the original container; memory zeros, globals and HOST were not pruned.

The subsequent run-local `checkpointStop` incorrectly called raw controller
Quit. The maintained queue rejected it locally before assigning/publishing an
endpoint request: `controller Quit requires client.finish(); retire the guest
first`. Client cancellation then produced queue UNKNOWN; `client.finish` was
never invoked. Original native/client/outer joined1, although the orderly
SIGTERM-shutdown CLI child exited0. `first-closed.json` records this failure,
the already acknowledged complete save and actual cleanup. This was neither
successful save-exit nor ordinary guest Quit. No failed endpoint was contacted
again, and no second fresh route original was run.

## Exact verification and fresh onward restore

Only after complete original cleanup, the separately authorized maintained
`tools/snapshot-verify.js` ran A/C/R with this earned seed reused, at8822/k10,
the same module/flags and reference snapshots. All three fresh verification
processes exited0. `verify/exact/verdict.json` is PASS:26 continuation chunks,
two instances with5,175 globals each, fullMemory/allGlobals/allHostParts true,
equal A/C PNG MD5 `115a21b6dda51e356e855a7b53c9b0b1`, memory hashes
`fea9e657:17e7631e` and17,466 crossings. R used supported
`--snapshot-save-exit`; its maintained comparison checks all non-META chunks
(with the maintained shared-heap identity rule), not raw META byte equality.
The original raw META remains intact. No cross-build, ignore-fingerprint,
Spelunky, translation or page-delta tooling was used.

After verifier cleanup, the one authorized fresh onward session loaded8822.
Its restored armed image and scalar player state matched the checkpoint.
Ordinary arrows and X fired the Polar Star. Same-stage observations changed
nearby critter slot185/type64 HP2 into type3, with visible combat/smoke;
player contact reduced HP3→2. A type1 drop at slot264 was then collected by
ordinary movement: it disappeared from the nearby census while the weapon
array changed `[2,1,0,0,0]`→`[2,1,1,0,0]` (experience0→1).
Images32–34 and281 complete onward exchanges preserve the consequence.

The unchanged passive host audioTap retained97 original guest PCM chunks,
650,281 input bytes, zero drops; it was detached/restored before Quit. The
existing maintained PCM mixer produced `original-generated-mixed.wav`:
44.1kHz stereo16-bit,153,467 frames,613,912 bytes,
peak0.7868875265/RMS0.09802077374,301,387 nonzero samples, SHA-256
`925457c5e24b878bddb0a380a3a62c3026fcb41a4cc5f118d4efb232b6bf1c43`.
This is original guest-emitted audio, not newly composed/generated audio;
speaker output, isolated shot sound and a live browser AudioContext are not
claimed. There was no external audio or music fetch.

First Escape visibly opened `ESC:Quit / F1:Resume / F2:Reset`; second Escape
at00:23:56.375 requested ordinary guest Quit. The closed stdout archive proved
`[Exit] code=1` before the separate `client.finish` at00:24:19.188. The onward
queue passed and native/client/outer actually joined0, without a forced signal.
`ordinary-quit-observed.json` preserves the before-finish observation.
This proves CLI guest Quit and native process cleanup, not browser Worker or
browser memory-retirement semantics.

## Recovery, cleanup and remaining gate

Keep the earned file and exact99d5 module together; never load the retained
old canonical2d63 earned7272 file under99d5. Full flags are in
`execution-flags.json`: app=cave_story_en, screen800x600, batch100000,
clock=batch/tick20, present-cap0, entropy42, live-present, trace-input-dispatch,
stuck-after0, max-seconds2400/max-batches200000 and quiet API/blocks/FS.
Interactive sessions additionally used control-stdin, frozen and snapshot-control.
`runtime-call-recipe.json` and `owner.cjs` retain exact launch/verification
arguments. Reference verification containers require their retained seed/A-end
files. Recovery requires a fresh authorized namespace/deadline and unchanged
identity, lease, cancellation, EOF and resource protections; consumed session
namespaces and the failed original endpoint must never be reused.

Read-only preparation continued until LF2 actual source/runtime handoff and
ROOT's23:54:59 grant. Before guest creation, a host-only admission attempt
failed because the outer supervisor closed inherited flock FDs; its actual
cleanup is retained. Correct ordering acquired locks inside the unchanged
outer supervisor, before owner execution. No guest existed in that attempt.
A strict-pull/source-reference race and a host generator assertion were also
resolved before the single fresh route; neither is hidden as gameplay success.

Original, verifier and onward scopes ran sequentially, with actual joins,
pipes EOF/gzip finish/fsync, temporary-directory removal and independent PID
absence before each next scope. The00:25:07 whole handoff proves45 known PIDs
absent and all five build/heavy/emulator locks free. Actual limits remained
6GB free disk,2.5GB available RAM, disk-backed private TMP, no /dev/shm,
bounded output/RSS, finite inner/outer deadlines and ROOT guardian protection.
Source/build/runtime were released to ROOT at that handoff. Whole task deadline
remains00:41:30.003 UTC. No worker, browser, deployment or benchmark box was
created; external box ID/state/expiry/stop receipt are all null.

No maintained code changed; no new FULL/build claim is made. Focused evidence
audit and maintained A/C/R passed, while the original stop failure remains
explicit. Only this report is published; run evidence is ignored. RECOVERY and
result are written last after publication, then ownership is released.

The current-module state prerequisite is now available and verified. The full
ORIGINAL/RECORD attempt remains **unrun**, and the existing diagnostic cost
blocker remains open: prior reader2853.063s/whole3147.269s against ORIGINAL2400s.
Old180-window/active100 policy and capture bounds are unchanged. This work
neither replaces the required full recording nor establishes perf acceptance
or release readiness. See [snapshot](../snapshot.md), [CLI](../cli-run.md),
[lifecycle](../lifecycle.md), [perf method](../perf-method.md),
[capsule route](cave-story-life-capsule-armed-play-20261223.md),
[barricade/Gunsmith](cave-story-barricade-gunsmith-20261223.md),
[busy browser](cave-story-busy-browser-20261223.md) and
[reader-bank blocker](cave-exact-reader-bank-backend-20261223.md).
