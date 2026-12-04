# LF2 contemporaneous loaded contact samples, 2026-12-04

**The attacker’s loaded frame61/62 geometry is now retained. Eligibility of
active target slot2 remains UNKNOWN: at held batch1141 its contact frame is230,
whose loaded center/body record was outside the prepared spans.** No second
run, new observer, contact-execution claim or emulator repair followed.

This is original LF2 input, animation and combat compatibility engineering
inside the Windows emulator. It fills part of the precise gap in the
[selected contact contract](lf2-selected-attack-contact-contract-20261204.md),
following the [identified action](lf2-identified-action-ingestion-20261204.md)
and [latch/frame](lf2-attack-latch-frame-samples-20261204.md) samples.
Evidence: `scratch/runs/20261204-lf2-contemporaneous-contact-samples/`.

## Preparation and immutable inputs

The existing verified historical snapshot reader was reused offline, without
WebAssembly instantiation or new disassembly. `prepare.cjs` verifies the
historical Git codec identities, container digests, checkpoint batch1131,
19-part schema `e3e00e329920801b` and module identity. It resolves slot1/2
object and definition pointers, frame61/62 contact/body pointers, and the
target’s checkpoint frame183. Prepared observations total320 deduplicated
spans/6,136 bytes per sample: object fields, state/centers/counts/pointers for
records0..79 plus183, and known pointed-to rectangles. Heap pointers are
resolved from retained checkpoint fields; their bytes are obtained by the
runner’s existing `dump-mem`, not by extending the offline direct-window
decoder. Body stride40 is verified in the retained immediate-consumer listing
at `0x419f97..0x419f9d`; interaction stride is80.

Exact retained base SHA-256:
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
snapshot twin:
`1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`;
checkpoint1131:
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`.
Original executable:
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
All812 admission identities match before/after this run;152 compiler inputs
match the existing read-only compiler observer. Relative to the prior
admission, only foreign `lib/host-audio.js` changed before launch. Its old/new
hashes are explicit in `runtime-pin-delta.json`; the current bytes were pinned,
not edited or committed here. This is not a claim that all prior runtime pins
were unchanged. Module/schema/checkpoint/media identities are unchanged.
`runtime-current.patch` and Git identity retain recovery context.

## Held sample1141: loaded fields

Context `0x44e328`, active slot1 pointer `[0x44e4c0]=0xb59fcc`, selector2 and
the row’s fifth binding83 identify the attacker. Slot2 is active with pointer
`[0x44e4c4]=0xb59ba4`. Both sampled definition pointers are `0xa2cadc`, with
loaded ID1/type0. The pinned reduced index maps ID1/type0 to `data/deep.dat`;
both sampled loaded frame records also match its decoded original geometry.
This supplies loaded evidence for the profile binding, independently of
fighter appearance. Pointer equality at samples is not continuous lifetime
proof.

| Field | Attacker slot1 | Target slot2 |
| --- | --- | --- |
| +0x70 / +0x7c | 62 / 61 | 230 / 230 |
| Object X / Y / depth (+0x10/+0x14/+0x18) | 331 / 0 / 437 | 252 / 0 / 451 |
| Facing +0x80 | 0 | 0 |
| Affiliation +0x364 | 11 | 12 |
| +8 / +0xec | 0 / 0 | 0 / 0 |
| Target signed +0xf0+attackerSlot | — | 0 |

These are object coordinates, not screen coordinates. Sampled candidate
selection at attacker `+0x280/+0x2d0/+0x2e4/+0x2e8` is10/0/0/1000;
count0 supplies no registered-target witness at this boundary. Target index10
with count0 must not be interpreted as a live registered candidate.

| Loaded field | Frame61 (individual contact record) | Frame62 (selected current frame) |
| --- | --- | --- |
| State / center | 3 / (23,79) | 3 / (24,79) |
| Interaction count / pointer | 1 / 0x083fd640 | 1 / 0x083fd3d0 |
| Body count / pointer | 2 / 0x083fd570 | 2 / 0x083fd300 |
| Kind0 interaction (x,y,w,h) | (8,47,43,17) | (31,32,47,26) |
| Kind0 bodies (x,y,w,h) | (7,14,30,65); (2,38,60,18) | (9,14,31,67); (2,38,60,18) |

Both loaded interactions have dvx2, fall25, effect1, bdefend30, injury35,
arest0, vrest0 and zwidth0. Those zeros are actual loaded DWORDs here;
the corresponding absent textual declarations remain absent declarations.
The run-local oracle compares original frame61/62 declarations with these
loaded arrays. Neither injury35 nor a sampled state3 proves damage.

Using the retained static projection, frame61’s sampled interaction projects
to X316..359 and Y−32..−15. Depth difference437−451=−14 passes the strict
default15 test for loaded zwidth0. Different nonzero affiliations11/12 avoid
the equal-affiliation rejection at this sample. These calculations are only
partial predicate evaluation: planar overlap and target-state/body filters
cannot be evaluated without frame230. Frame62’s different rectangle must
not replace frame61 in the individual consumer calculation.

## Exact remaining witnesses and stop boundary

Target frame230 was not known from the retained target checkpoint frame183
and was outside prepared records0..79 plus183. At1141 the missing loaded
spans are state `0xa42430:4`, center `0xa42478:8`, counts/pointers
`0xa42550:16`, and the body array pointed to by unobserved
`[0xa4255c]` (40 bytes per body). Its state at +0x78 was also not resolved.
No frame230 pointer or geometry was recovered retrospectively from the
checkpoint or inferred from literal declarations.

The preliminary aggregate overlap also lacks attacker frame61 aggregate
interaction `0xa32d28:16` and target frame230 aggregate body
`0xa42570:16`. The sampled target +8 and per-pair byte are zero, but its
loaded current/contact states and body kind/count remain unknown. Actual
caller mode, invocation, rejection branch, registration writes and subsequent
damage handling remain unobserved. The mode global dump is not a call argument.
Thus neither eligibility nor ineligibility of this particular active target
is established, and no collision defect is established. The unrelated
restore attacker frame221 state remains missing, as previously documented.

## Single run, verification and closure

The prior controller and compiler observer are byte-identical. Only passive
scheduled/exit dump spans changed: restore1131, before-down1139, held1141,
released1143 and ordinary exit1145. Released8/down2/up2/step2/quit produced
exactly14 guest batches, one S down and one S up, target1145, exclusive
cap1146. All commands acknowledged. No extended/repeated input, ValueProbe,
guest write, production edit, download, browser, Boat, performance run or
worker occurred. The opening800x600 image was personally reviewed for arena
readiness and positive HUD life; it assigns no object identity.

Active60s, supervisor80s, cleanup90s and finite per-command deadlines stayed
in force. Exit0 and both pipe closures completed in22,582ms; supervisor
`leaked:false`, tracked PID1087157 absent, one weighted slot released.
Minimum sampled free disk9,560,371,200 bytes exceeds6GiB. The owned board
watcher is retired before final evidence. Box ID/state/expiry/stop receipt
are null. All earlier rejection closures, including the rejected temporary
deletion and earlier closed runtimes, remain untouched; no rejection occurred
in this task.

Run `node --check scratch/runs/20261204-lf2-contemporaneous-contact-samples/verify.cjs`
and that script to verify identities, raw decoding, controller equality,
loaded/literal geometry, strict edge/depth negative controls, explicit missing
span rejection and cleanup. The bounded decoder/oracle passes with the
target230 gap explicit. Only this ready note is committed and immediately
strict pinned-SSH pulled/pushed on main; no code build is required.
Foreign WIP is preserved. Publication and ownership release precede
`result.json`, written last before `final.txt`; this single task stops.
