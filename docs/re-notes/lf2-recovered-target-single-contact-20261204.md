# LF2 recovered-target single-contact attempt, 2026-12-04

**The one route stopped at target frame185 after two released batches. It did
not reach recovery past frame230, and sent no movement or attack input.**
The intended gameplay advance remains unproved. This is a bounded partial
investigation, not a hit, damage, collision-defect or playability result.
Evidence: `scratch/runs/20261204-lf2-recovered-target-single-contact/`.

Input and original data decoding here implement and verify Windows-game
compatibility inside this emulator, not real user input capture. The
[target230 note](lf2-target230-contact-geometry-20261204.md),
[contemporaneous samples](lf2-contemporaneous-contact-samples-20261204.md),
[selected contact contract](lf2-selected-attack-contact-contract-20261204.md)
and game note `little-fighter-2.md` were read first (`lf2.md` is absent).
The earlier successful S ingestion and frame61/62 selection remain valid;
the old14-batch attack against bodyless target230 was not repeated.

## Offline preparation and its limitation

`prepare.cjs` reuses the exact historical direct-window snapshot reader from
the target230 task. It verifies the three historical Git codec identities,
container, batch1131,19-part schema `e3e00e329920801b`, module identity and
original executable. It never instantiates WebAssembly, reads allocator
regions as direct-window memory or adds heap decoding. The original Deep
profile's123-byte-prefix/key subtraction round-trips exactly.

The loaded and original declarations agree on this recovery chain:

| Frame | State | Wait | Next | Center | Body count / pointer / extent |
| --- | --- | --- | --- | --- | --- |
| 230 | 14 | 30 | 219 | 39,72 | 0 / null / 0 |
| 219 | 15 | 2 | 999 | 33,79 | 1 / 0x08404bf0 / 40 bytes |

Loaded frame219's kind0 body is `(18,21,29,59)`; the remaining five DWORDs
are zero. Idle0..3 each has one40-byte body `(21,18,43,62)`, center(37,79).
The run retained their exact loaded arrays, plus ordinary walking5..8 and
punch60/61/62 records. Frame61's two bodies and80-byte interaction agree
with prior retained evidence. `oracle.json` contains complete arrays and raw
spans. These definitions being loaded does not mean they were selected.

The exact plan comprised80 deduplicated spans/3,084 bytes per sample:
identified object fields, relevant state/wait/next/center/count/pointer/
aggregate records, and arrays at pointers resolved before launch. The
checkpoint-selected attacker221 and target183 records were included, along
with their declared next chains and the explicit230→219 recovery chain.
**That preflight was insufficient for the actual initial falling transition:
frame183's declared next chain did not cover runtime selection185.** No new
disassembly was authorized to explain that transition. The controller's
unknown-selector stop was deliberately honored rather than expanding the
prepared ranges. No185 state, center, body count, pointer or array was read,
and none is inferred from appearance or nearby records.

Immutable identities remain:
base `fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
twin `1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`;
checkpoint1131
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`;
original executable
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
All517 media pins, four manifest/installer/executable/index pins, three module/
checkpoint pins and287 runtime pins matched. Runtime pin delta from the prior
target230 task is empty. The existing compiler observer is byte-identical;
152 actual compiler records/137 unique paths matched pins, with no consumed
file-change event. Git identity, relevant tracked binary diffs and untracked
runtime patches are retained; foreign WIP was not edited.

## One finite route and actual observations

One original checkpoint restore, one weighted512MiB slot, screen800×600,
100000-block batches, batch clock200ms. The retained finite-ACK/retirement/
supervisor controller was adapted for recovery packets, at most8 balanced
movement batches and a conditional single S packet. No new runtime observer
or instrumentation was added. The plan capped released recovery at40, all
additional batches at60, active time90s, supervisor110s and cleanup120s.
Existing2s nonstep/4s two-batch ACK deadlines remained finite.

Actual commands were `before PNG; step2; opening PNG; final PNG; quit`:
five matching successful ACKs, exactly two guest batches, final boundary1133.
No key edge, movement, S packet, guest memory write or second launch occurred.
Dump samples occur before guest work at1131/1132; the final screenshot is at
1133. The prepared controller would have exposed that one-batch sample lag
at any attack decision; no such decision was reached.

Both active sampled pointers and loaded ID1/type0 definition `0xa2cadc`
remain identified independently of appearance. Teams are11/12; facing0/0.
All three frame selectors `+0x70/+0x78/+0x7c` agree at each sample:

| Sample | Attacker slot1 | Target slot2 |
| --- | --- | --- |
| 1131 | frame221/state15, (334,0,437) | frame183/state12, (276,−6,451) |
| 1132 | frame221/state15, (334,0,437) | frame185/state UNKNOWN, (265,−5,451) |

Coordinates are X/Y/depth. Target185's selected geometry is UNKNOWN. Attacker
221 is not the required idle ready state. No potential attack/body overlap
was established at the stop sample, so no attack was earned. The independent
depth difference is−14, but depth alone is insufficient. Loaded target
`+8`, attacker `+0xec` and target signed per-pair byte were zero; these do not
supply the missing selected body geometry or an invocation witness.

I reviewed before/opening/final images. The tag3 tumbling pose visibly lowers
toward a prone pose while central fighters animate and the arena remains
visible. Appearance is not used to assign sampled object identities.
184,863 whole-image pixels differ before→final, which includes uncontrolled
animation and is not a contact measurement. Opening and final are identical
because no guest work separates them. All three red-health rectangles
(y55..72, x79..205/277..404/475..602) are byte-identical before/opening/final;
row64 red counts remain124/103/55. Guest health fields were not identified or
sampled. No attributable damage, invocation, registration, hit, knockback or
recovery past230 is demonstrated.

The exact remaining gap is the selected target185 record and its real
transition into230, then contemporaneous nonzero selected bodies after230,
attacker ready/facing, depth and independently calculated overlap. It is not
a request for another blind S pulse. The single process scope is closed;
there was no range expansion, stale-endpoint contact or retry.

## Checks, cleanup and publication

Run `node --check scratch/runs/20261204-lf2-recovered-target-single-contact/verify.cjs`
then `node scratch/runs/20261204-lf2-recovered-target-single-contact/verify.cjs`.
`prepare.cjs` reproduces the historical-reader checks; `sample.cjs` supplies
strict horizontal/vertical edge, interior, empty extent, ±default depth,
explicit depth, mirrored projection and missing/truncated-byte controls.
Loaded ready-frame bodies independently match original declarations. Missing
185 bytes stay UNKNOWN, never zero. These checks pass the bounded stop; they
do not pass the intended gameplay objective. Do not rerun `run.cjs`.

Quit/exit0, both output pipes closed, supervisor `leaked:false`, all four
owned controller/supervisor/guest/slot PIDs absent. Total elapsed23,274ms;
minimum sampled free disk9,623,683,072 bytes exceeds6GiB. The weighted flock
slot was released and independently reacquired. No Boat box was created:
ID/state/expiry/stop receipt are null. No rejection occurred; every prior
rejection closure and closed runtime scope remains untouched.

Only this note is committed with an explicit path and immediately published
through pinned-SSH pull/push main. No production edit means no build is needed.
No browser, download, Wine reference, new disassembly, workers or performance
run occurred. Evidence/scripts and their new-file patches remain ignored.
Ownership release and cleanup precede `result.json`, written last before
`final.txt`; this one assignment then stops.
