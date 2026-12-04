# LF2 frame185 and fall/recovery geometry, 2026-12-04

**The ORIGINAL checkpoint resolves frame185 as state12, center(39,79),
interaction/body counts0/0, pointers0/0 and exact array extents0/0.**
The original game selects falling frames through physics, independently of
declared `next`. A landing bounce explains the missing185 selector in the
[last stopped preflight](lf2-recovered-target-single-contact-20261204.md)
(bc20dbc91/f72232050). This is Windows98 guest-game emulator compatibility
engineering. No emulator, browser, game, WASM instantiation, input injection,
guest patch, observer, download, build, worker or Boat run occurred.

Evidence/scripts: `scratch/runs/20261204-refill-lf2-recovery-geometry/`.
Read first: the LF2 game note, selected contact contract, target230 geometry,
and recovered-target note. Prior rejected actions and retired runtimes remain
closed. Only this new note and the new ignored run folder were owned.

## Provenance and exact185 bytes

`decode.cjs` reuses the already verified historical direct-window reader from
the recovered-target preparation. Its historical Git codec/format/wasm-state
identities, snapshot digest/container, batch1131,19 host parts/schema
`e3e00e329920801b`, base/twin, executable, reduced index and Deep profile pins
are checked. No current-format substitution or allocator/heap decoding is
introduced. Direct-window addresses below are original guest addresses, not
compiler region bases.

Checkpoint SHA256:
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`;
original executable:
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`;
Deep profile:
`e73cc8d72e8839a743eb380c4e5f533dfb944dcdc0413340bc399b8f56f9c718`;
536-byte reduced index:
`50ac07f9d1615771d5fc3e4eaec2b4938ae2e30ac4ce852420ef36074ff43bbc`.
All eight consumed artifact pins match; these checks do not claim a new audit
of all517 media files. Original123-byte-prefix/key subtraction round-trips.

Loaded object definition `0xa2cadc` is ID1/type0 for both identified slots.
Record address is definition + frame×376; field offsets remain +0x784
state, +0x788 wait, +0x78c next, +0x7cc/+0x7d0 center and
+0x8a4 counts/pointers (interaction count, body count, interaction pointer,
body pointer). Frame185's checkpoint-loaded spans are:

```text
0xa3e218:12  0c0000000300000000000000   state12 wait3 next0
0xa3e260:8   270000004f000000           center39,79
0xa3e338:16  00000000000000000000000000000000   counts/pointers
0xa3e348:16  00000000000000000000000000000000   aggregate interaction
0xa3e358:16  00000000000000000000000000000000   aggregate body
```

The original frame185 declaration independently agrees and declares no
`itr` or `bdy`. Zero is actual loaded data here, not a missing-byte default.
The retained1132 sample identifies target slot2/object0xb59ba4, definition
0xa2cadc and selectors185/185/185 at +0x70/+0x78/+0x7c; position is
(265,−5,451). **It contains no live185 record bytes.** Applying the checkpoint
definition to that sample requires unchanged definition contents. This task
does not manufacture a contemporaneous dump or claim a runtime invocation.

## Complete neutral fall/recovery preflight

These are checkpoint-loaded headers/pointers, cross-checked against the
original Deep declarations. Body stride is40, interaction stride80. The
pointer and extent are exact even when the pointed-to array is unavailable.
Full interaction pointers, aggregates, raw spans and declarations are in
`geometry.json`.

| Frame | State / wait / next | Center | I/B counts | Body pointer / bytes |
| --- | --- | --- | --- | --- |
| 180 | 12 / 3 / 0 | 39,79 | 1/1 | 0x08401550 / 40 |
| 181 | 12 / 3 / 0 | 39,79 | 2/1 | 0x084012e0 / 40 |
| 182 | 12 / 3 / 0 | 39,79 | 1/1 | 0x08401070 / 40 |
| 183 | 12 / 3 / 0 | 39,79 | 2/1 | 0x08402d90 / 40 |
| 184 | 12 / 3 / 0 | 39,72 | 0/0 | 0 / 0 |
| 185 | 12 / 3 / 0 | 39,79 | 0/0 | 0 / 0 |
| 186 | 12 / 3 / 0 | 39,79 | 1/1 | 0x08402b20 / 40 |
| 187 | 12 / 3 / 0 | 39,79 | 2/1 | 0x084028b0 / 40 |
| 188 | 12 / 3 / 0 | 39,79 | 1/1 | 0x08402640 / 40 |
| 189 | 12 / 3 / 0 | 39,79 | 2/1 | 0x084023d0 / 40 |
| 190 | 12 / 3 / 0 | 39,75 | 0/0 | 0 / 0 |
| 191 | 12 / 3 / 0 | 39,79 | 0/0 | 0 / 0 |
| 230 | 14 / 30 / 219 | 39,72 | 0/0 | 0 / 0 |
| 231 | 14 / 30 / 219 | 39,75 | 0/0 | 0 / 0 |
| 219 | 15 / 2 / 999 | 33,79 | 0/1 | 0x08404bf0 / 40 |
| 212 | 4 / 1 / 0 | 39,79 | 0/2 | 0x08403230 / 80 |
| 215 | 15 / 2 / 999 | 32,79 | 0/1 | 0x08404f30 / 40 |
| 221 | 11 / 3 / 999 | 42,79 | 0/2 | 0x08404a50 / 80 |
| 0 | 0 / 4 / 1 | 37,79 | 0/1 | 0x083faa50 / 40 |
| 1 | 0 / 4 / 2 | 37,79 | 0/1 | 0x083fa980 / 40 |
| 2 | 0 / 4 / 3 | 37,79 | 0/1 | 0x083fa8b0 / 40 |
| 3 | 0 / 4 / 999 | 37,79 | 0/1 | 0x083fa7e0 / 40 |

The neutral closure comprises front180..183 plus185, back186..189 plus191,
lying230/231, get-up219, grounded idle0..3, and air fallback212→landing215.
Attacker221's recovery is also covered.184/190 are conservatively retained
definitions; this physics subset emits neither. Walking5..8 and ordinary
punch60..62 retain the previous preflight's geometry without prescribing any
such input. This is a closure for the identified neutral recovery, not for
arbitrary external hits, another definition, or voluntary flips/special moves.

The verified direct window does not cover these heap arrays. Existing raw1131
samples independently supply arrays for183,219,221, idle, walk and punches.
Loaded pointed-to arrays for180/181/182/186/187/188/189/212/215 remain
**MISSING**. Their original declaration rectangles remain separately labelled
declarations, never substitutes for loaded array bytes.185/191/230/231 have
no arrays to retrieve. `prepared-spans.json` augments the old plan to138
exact spans/5,236 requested bytes, including every resolved array extent.
It is a future sampling plan only; no ranges were sent to a runtime.

## Why declared-next missed live185

`fall-recovery-original.txt` retains bounded original executable listings;
`check.cjs` verifies their raw instruction bytes against the pinned PE and
rejects an altered-byte control. No guest code is executed.

At0x41373f..0x41376c the ordinary frame updater checks elapsed wait, reads
declared `next`, and skips the selector write when next=0. Thus183→0 in a
naive graph does not mean183→idle: **next0 holds**, while physics can replace
the frame. The old plan never discovered185 by following next links.

The type0/state12 physics at0x416187..0x41629a selects front180/181/182/183
from vertical velocity thresholds−8,1,8; the back family is186/187/188/189.
Negative +0x320 has an additional front181/182 override using velocity12
and global mode≥6.185 and191 bypass these airborne reselections.

Landing requires integrated height≥−0.0001; the later landing branches require
height and vertical velocity>0.0001. At0x416546..0x4165c2, velocity<11 and
−9≤horizontal velocity<9 settles a non-state18 fighter into
230+(old frame≥186), clears vertical motion and resets the wait counter.
Otherwise0x4165c7..0x416640 bounces with vertical velocity−3.5, clamps
horizontal velocity to±7, and selects185 (front) or191 (back). These selector
stores do not consult declared `next`.

The actual checkpoint has target183, floating height−6.8000000000000504,
vertical velocity14.899999999999995, horizontal velocity−4 and +0x320=0.
The next integration crosses ground; velocity is above the settling threshold,
so the original branch selects185 and bounces. With no intervening changes,
the small arithmetic check gives height0,−3.5,−5.3,−5.4,−3.8,−0.5, then0;
the last landing selects230 with velocity5. This vertical-only calculation
holds horizontal speed inside the settling interval; it does not model ground
friction, caller integer projection, or intervening contacts. It is consistent with retained
1132's185/height−5, but is not a trace proving those individual instructions
ran or a guarantee of how many guest batches recovery takes.

230/231's declared219 transition occurs through the wait updater;219's999
sentinel resolves to idle0 on ground, or212 when airborne for type0
(0x413794..0x4137b6). Air212 holds by next0, then ordinary landing can select
215, whose999 resolves the same way. Idle3 and attacker221 also use999.
State14 has an additional conditional wait-counter reset at0x4136c7..0x4136fb;
therefore wait30 alone cannot promise eventual recovery or a fixed batch.

## One supported future route and checks

Only a **released recovery route** is supported: after a separately admitted
fresh ORIGINAL1131 restore, keep keys released, step2 at a time for at most40
released batches with the existing finite-ACK controller. Use the complete
prepared spans and stop on unknown selector, missing bytes, changed definition,
identity/ACK/retirement failure or the bound. Observe230/231→219→grounded idle,
and attacker grounded idle. Record the existing one-batch sample lag. This
task neither launches nor modifies that controller.

No movement or S packet is earned at the retained stop: target185 has no body
under the checkpoint definition and attacker221/state11 is not ready. Recovery
alone supplies no facing, overlap, invocation, hit or damage witness. Any
subsequent attack requires fresh identified current/contact selectors, nonzero
loaded bodies, attacker ready/facing, depth and independently calculated strict
planar overlap. No blind attack is prescribed.

Run the two syntax checks, then
`node scratch/runs/20261204-refill-lf2-recovery-geometry/check.cjs`.
Checks pass identity/declaration/raw-array comparisons, original instruction
bytes, airborne threshold equality, front/back landing boundaries, the
conditional checkpoint arithmetic, missing/truncated/out-of-window/unknown
controls, edge/depth controls and rejection of the old live1132 sample by the
expanded plan. Missing live185 geometry remains missing, not retrospectively
zero. Early development checks exposed an out-of-window array read and two
incorrect check assumptions; the final checks preserve the restriction and
use the original constant1/3 and the actual direct-window lower bound.

Only this independently ready note is committed and immediately published via
strict pinned-SSH pull/push main. Run-local scripts are ignored evidence; no
production/test code commit or build is needed. Exact relevant Git diffs and
owned new-file patches are retained. No emulator slots, timers, endpoints or
boxes were acquired. Box ID/state/expiry/stop receipt are null. Disk stayed
above6GiB and the run is below the200MiB reservation. Ownership release and
publication evidence precede `result.json`, written last; this task then stops.
