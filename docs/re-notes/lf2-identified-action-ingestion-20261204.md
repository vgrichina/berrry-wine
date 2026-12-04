# LF2 identified action sampling, 2026-12-04

**The identified row-2 object's current action byte sampled 0 → 1 → 0
around one balanced S hold. Helper invocation and store attribution remain
UNKNOWN.** This is original freeware game input compatibility engineering
inside the Windows emulator. Memory observations only explain what the
emulator must implement. Evidence:
`scratch/runs/20261204-lf2-identified-action-ingestion/`.

This extends the [loaded-binding diagnosis](lf2-loaded-attack-binding-20261204.md)
and [key-byte witness](lf2-guest-key-byte-witness-20261204.md) with identified
object samples, rather than another key-only conclusion. All 812 identities
from that witness's admission matched before and after the run: 287 runtime
dependencies, retained modules/checkpoint, media and explicit pins. The existing
read-only compiler-input observer verified 152 inputs without change reports.
The original executable SHA-256 is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`;
the three previously identified binding/key-comparison/action-store instruction
spans at `0x41bdb9`, `0x41bdbc`, `0x41bdc7` also matched its PE bytes.

Exact retained base SHA-256:
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
snapshot twin:
`1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`;
checkpoint1131:
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`,
schema `e3e00e329920801b`. All 19 parts restored normally. Recovery references,
exact arguments and relevant binary source diffs are retained locally. No
snapshot compatibility override, runner/compiler/production edit, guest state
write, altered game code or media copy occurred. Foreign trace WIP and the
published cap fix remain read-only and unadopted.

The existing ValueProbe constructor is guarded by `batch === 0` in the pinned
`test/run.js` (line 11774). Restore occurs before the loop and starts it at1131,
so this route cannot construct that observer or arm a delayed spec. No runner
or instrumentation change was made. Existing scheduled `dump-mem` actions
and an exit `--dump` supplied only ordinary batch samples. They do not identify
an invocation of `0x41bc70` or execution of the interior store `0x41bdc7`.

At **every** listed sample, context `[0x44e328]=2`, slot active
`[0x44e32d]=1`, pointer `[0x44e4c0]=0xb59fcc`, selector `[0x447fc8]=2`,
row marker `[0x447de4]=0`, fifth binding `[0x447df8]=83`, and object
definition `[0xb5a334]=0xa2cadc`. Thus pulse-time identity was sampled directly,
instead of assuming the checkpoint pointer still applied.

| Batch / phase | Gate `[0x448088]` | Key `[0x44aeef]` | Previous action `object+0xca` | Current action `object+0xd1` |
| --- | ---: | ---: | ---: | ---: |
| 1131 restore/start | 0 | 117 | 0 | 0 |
| 1139 before down injection | 1 | 117 | 0 | 0 |
| 1141 held, before up injection | 1 | 100 | 1 | 1 |
| 1143 released | 0 | 117 | 0 | 0 |
| 1145 exit dump | 0 | 117 | 0 | 0 |

The scheduled1131 dump was emitted in this run. The scheduled1145 actions
were not executed before quit; the ordinary exit dump supplies that row.
`stdout.log` preserves each dump's ordering relative to injection and ACKs;
`observations.json` retains decoded values and raw sampled bytes.

The held sample establishes the identified object's **action value = 1**
while S's game-local key value =100, followed by action value =0 after release.
This is sampled action evidence consistent with ingestion of the pulse. It
does not prove the causal write or its helper invocation. In particular,
gate=1 at1139/1141 cannot be treated as the helper's first argument: its value
between samples is unknown. The earlier static diagnosis says a nonzero
argument skips reconstruction, but no such invocation was observed here.
Pointer/definition equality at these samples is not continuous lifetime proof.
Action ingestion is not attack animation, hit, damage or victory; none of those
outcomes is established by this task.

Exactly one restore and the unchanged finite controller ran:
released8/down2/up2/step2/quit, one S down and one S up, 14 guest batches,
target1145, exclusive cap1146. All commands acknowledged; no retry or long boot.
The personally reviewed opening showed P2 and Com standing with positive HUD
life and P3 prone; this visual observation did not assign the object pointer.
The process closed cleanly with exit0 in20,013ms, both pipes closed, tracked
PID1034114 absent and `leaked:false`. Active60s, independent supervisor80s and
cleanup90s bounds were retained. One weighted emulator slot was released;
sampled free disk minimum9,693,458,432 bytes exceeded6GiB.

Run-local syntax, route, original PE, pin stability, dump decoding and cleanup
checks passed. Only this note is committed and immediately strict-SSH
pulled/pushed on main; no code build is required for a documentation-only
commit. No automatic rejection, browser, Boat, download, performance run or
worker occurred. Box ID/state/expiry/stop receipt are null. Publication and
ownership release precede `result.json`, written last before `final.txt`;
this single assignment then stops.
