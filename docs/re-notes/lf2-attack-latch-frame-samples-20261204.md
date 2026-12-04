# LF2 attack latch and selected frame samples, 2026-12-04

**During the balanced S hold, the identified row-2 object sampled frame 62,
whose loaded record has state 3. The attack latch sampled zero throughout;
its edge store and consumption remain unobserved.** This is original freeware
game input/animation compatibility engineering inside the emulator. Original
binary identity and passive memory inspection identify required emulator
behavior. Evidence: `scratch/runs/20261204-lf2-attack-latch-frame-samples/`.

This follows the [identified action samples](lf2-identified-action-ingestion-20261204.md)
and [action consumer diagnosis](lf2-action-animation-consumer-20261204.md).
Exactly one original checkpoint1131 restore ran, with the prior run-local
`run.cjs` and compiler-input observer byte-identical. Only ordinary scheduled
`dump-mem` and exit `--dump` spans changed. No ValueProbe attempt, new probe,
instrumentation, guest write, game patch, offline disassembly or key-only proof
occurred. Production, runner/compiler, original media, checkpoint and foreign
trace WIP remained read-only.

All 812 prior admission pins matched before and after; the existing compiler
observer verified exactly 152 inputs without change reports. Original PE:
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Retained base: `fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
snapshot twin: `1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`;
checkpoint: `d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`,
schema `e3e00e329920801b`. All 19 parts restored normally. Recovery references,
exact arguments, Git identity and relevant binary diffs are retained locally;
no source-tree or media copy was made.

Every sample independently verified context `[0x44e328]=2`, active slot
`[0x44e32d]=1`, `[0x44e4c0]=0xb59fcc`, selector `[0x447fc8]=2`, keyboard
marker `[0x447de4]=0`, fifth binding `[0x447df8]=83`, and definition
`[object+0x368]=0xa2cadc`. These are sampled identities, not a guessed
fighter identity or continuous lifetime proof. The contiguous 128-byte dump
at `object+0x70` retains all requested object fields.

| Batch / phase | Previous / current action | Signed latch +0xbe | Frame +0x70 | +0x98 DWORD | Signed +0xea byte | Loaded state |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 1131 restore/start | 0 / 0 | 0 | 221 | 0 | 0 | UNKNOWN: record not retained |
| 1139 before down injection | 0 / 0 | 0 | 1 | 0 | 0 | 0 |
| 1141 held, before up injection | 1 / 1 | 0 | 62 | 0 | 0 | 3 |
| 1143 released | 0 / 0 | 0 | 0 | 0 | 0 | 0 |
| 1145 exit dump | 0 / 0 | 0 | 2 | 0 | 0 | 0 |

States are decoded from actual sampled bytes at
`definition + frame*376 + 0x784`. The held state address is `0xa32d70`,
raw DWORD `03 00 00 00`; the pre-hold/released/end addresses are respectively
`0xa2d3d8`, `0xa2d260`, `0xa2d550`, each raw DWORD zero. For each of loaded
records 0..79, 32 bytes starting at its state field were retained at each
sample, including `hit_a` at relative +0x1c. All four sampled records in
range have hit_a=0. Raw dumps and independent decoding are in `stdout.log`,
`verify.cjs` and `observations.json`.

**Exact missing observation:** restore/start frame 221's state DWORD at
`0xa416f8` (and its adjacent record bytes) lies outside the retained 0..79
record range. The first strict decoder explicitly rejected that missing
record; the final decoder preserves its state as null instead of inferring it.
The before-hold1139, held1141 and released1143 states are available. No further
run, checkpoint-memory inspection or expanded observation was attempted.

The held sample establishes selection of a record with state 3, consistent
with the prior static attack-state diagnosis. It does not show entry frame
60/65/70, execution of update `0x4149d0`, the default branch, a particular
instruction/store, or which invocation selected frame62. Zero latch at these
batch boundaries neither proves nor disproves the intervening edge store of5
or consumption. No claim is made about visible attack presentation, hit,
damage or victory. The reviewed final screenshot shows the arena and HUD;
it cannot assign the memory object or attribute an attack to the S pulse.

The unchanged controller acknowledged released8/down2/up2/step2/quit: one S
down, one S up, 14 guest batches1131..1145, target1145, exclusive cap1146.
No retry or longer boot. Its existing final capture supplies the end screenshot;
no additional capture command was introduced. Opening visual readiness was
personally reviewed. Active60s, independent process-group supervisor80s and
cleanup90s bounds included startup; each command had the prior finite ACK
bound. Exit0, pipe closure and slot release completed in20,681ms. Supervisor
reported leaked=false; tracked PID1059882, wrapper and lock holder were absent
on cleanup. One weighted slot1 was released. Minimum sampled free disk was
9,526,263,808 bytes, above6GiB.

Run-local syntax, route, identity, raw-field decoding and cleanup checks pass
with the missing frame221 state explicit. Only this note is committed; no
code build is required for this documentation-only change. Publication uses
immediate strict pinned SSH pull/push on main. No automatic rejection,
browser, download, Boat, performance or worker occurred. Box ID/state/expiry/
stop receipt are null. Ownership and processes are released before
`result.json`, written last before `final.txt`; this single assignment stops.
