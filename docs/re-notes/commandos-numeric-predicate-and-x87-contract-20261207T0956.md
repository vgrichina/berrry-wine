# Commandos: the live target predicate is an ordinary circle-gap range check

Evidence: `scratch/runs/commandos-numeric-predicate-and-x87-contract-20261207T0956/`.
Original-game inspection and ordinary guest input here are Windows 98 emulator
compatibility engineering. The actual `576d90` deferral now has numeric evidence:
the measured geometry gap exceeds the unit's range. No x87/API defect or source
fix is proved. A useful approach, knife execution, objective and new useful save
remain unverified, so the complete assigned gameplay goal is unmet.

## Live operands and actual branch

The sole original restored DIRECT0676 inspection S52942, SHA-256
`29b2e08e15e3051152d536f67d062b1e9a329c872ddc361c6d48d91a0876938e`.
The retained normal module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
twin `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`,
layout `fdcc71c454050a29`. The immutable runtime remains Git a31ab1f plus
its retained patches, 177 runtime sources, 152 compiler sources and 33 media
pins. Absolute Node24, fixed512MiB, batch20000/tick16, no threads and640×480
match the inherited route. Before STEP, all512MiB, three banks of4410 globals
and all19 host digests match the snapshot. No shared runner hunk was edited.

A reviewed image grounds `(268,68)`, hold20/settle30. Six actual predicate calls
on unit98c68c with target10a2fbc reach the call-return block576e02 with the
computed value in ST0. The first call supplies:

| Operand | Raw IEEE bits | Decoded value |
|---|---|---|
| unit +8, +c | `44955f6e`, `4556f89a` |1194.982177734375,3439.53759765625 |
| target +8, +c | `448a7b19`, `45458ae2` |1107.8468017578125,3160.68017578125 |
| both shapes +50 | integer2 | circle branch type |
| both radii +54 | `41200000` |10 each |
| unit +17c threshold | `40000000` |2 |
| computed gap, f32 / ST0 f64 | `438813bb` / `4071027760000000` |272.154144287109375 |
| saved vertical gap | `00000000` |0 |
| second comparison constant, f64 | `3ff0000000000000` |1 |

Read-only disassembly of576d90,4013d0,4013f0,581fd0 and451ed0 explains the
arguments. +8/+c/+10 form a copied position; +44 supplies the orientation
scalar; +50 is the **inline shape**, not a pointer to a shape. With both type2
shapes, the geometry formula in the read-only code is
`max(0, sqrt(dx*dx + dy*dy) - radius1 - radius2)`, with explicit f32 stores
on the coordinate differences and result. The second output is vertical
separation after shape heights/positions; these live z coordinates are0,
heights29 and the saved gap0. No claim is made that an unobserved interior
geometry instruction was itself sampled; the raw inputs and returned value
are observed and the independent formula reproduces that value exactly.

At actual block576e02 the following comparison is `FCOM [ESI+17c]`. At actual
join576e2e, AX contains status0x25, C0/C2/C3 are all0, `TEST AH,41h` has ZF1,
EDI0, and the next paired return at4b2898 is EAX0 followed by4b2a78. The
observed value is far above2; the first test short-circuits the second test.
For finite ordered operands, the function returns1 exactly when the circle
gap is **<=2** and **abs(vertical gap)<1**. The first comparison includes
equality; the second excludes it. The game's bit masks also let unordered
comparisons through; actual operands in this run are finite. The stored second
quantity and constant are captured, but its load/comparison/flags at576e16
are **not observed in this original**, because execution takes the earlier
exit. Native cases validate that branch separately; missing interior-PC hits
are not used as proof.

## Independent arithmetic and x87 contract

`original-numeric-audit.cjs` and `offline-audit-v2/check.cjs` use BigInt dyadic
arithmetic, integer square roots and midpoint/ties-to-even rounding. They
independently decode raw IEEE inputs, round the actual arithmetic at PC53,
perform the explicit f32 stores and compare raw operands/status/branch flags.
They do not use host Math.sqrt as an x87 oracle. The observed control word is
`023f`: PC53, round-to-nearest, exceptions masked. Its precision matters: for
the first tuple, a PC24 calculation would yield `438813ba`, whereas PC53 and
PC64 yield the observed `438813bb`. This does not claim the emulator implements
every x87 precision mode. The captured FPU image includes raw80 fields and
valid/stale metadata; stale raw80 mantissas are not treated as authoritative.

All **51 observed computed values** match the independent PC53 calculation
bit-for-bit. **50 complete actual predicate pairs** additionally match the
comparison, ZF, EDI0, EAX0 and exit. Their gaps span272.154144287109375 to
360.976806640625, all above2. The256-record cap lands on the51st numeric
call's computed-value boundary, before its comparison/return. Its arithmetic
is checked, but its branch/return are explicitly excluded from the50 complete
pairs; one pending token remains in the retired observer. This is diagnostic
bookkeeping, not an outstanding guest call at shutdown. No absence or later
behavior is inferred after the cap. The narrower immutable x87 source reads
are recorded in `source-inspection.json`; no API participates in the geometry
calculation and no source change is justified by these observations.

## Ordinary action and its limit

The retained manual documents right-click to restore the movement pointer,
left-click a reachable destination, and X followed by clicking a soldier for
Tiny's knife. After the first paired observations, a fresh reviewed view
grounds a right-click `(355,240)` followed by a ground click `(285,110)` with
hold20/settle200. A reviewed X view then grounds the soldier at `(257,60)`;
that click has hold20/settle350. No camera or portrait is changed.

The renewed actor109933c receives command104. Its live fields now show
+db4=3, +db8=98c68c, +dbc=0, +dc0=b350e8; its +f80 container's +14 is0 at
that entry. Thus the earlier current-action object is not blindly assumed to
remain current after the ground order. The later actual predicate still
receives unit98c68c and target10a2fbc. The unit is1194.803955078125,
3439.35205078125, the same position as the last pre-move numeric sample,
while the target patrol moves farther away. This establishes no useful
approach. It also does not establish a permanent path refusal or a knife
implementation defect. A future ordinary investigation should inspect why
the requested approach does not move this unit before changing x87 behavior.
No extra original is authorized or run in this task.

The sole original normally quits atS53621:679 advances,12 conservatively
counted choices and five decoded, personally reviewed PNGs. The initial
observer-address decimal transcription mistake is replaced before any STEP;
both configurations remain in the command log. No useful milestone is earned,
so no new original snapshot is saved. The exact S52942 inspection snapshot
above remains the recovery checkpoint.

## Native qualification, failures and closure

The first two synthetic attempts exceed the16 count slots when adding a
cooperative return address. Each fails before any original, closes its scope
with SIGTERM-requested orderly VM cleanup, awaits both output EOFs through
gzip finish/fsync, and releases its slot. They are **not normal Quit** successes
and their files are unchanged. A new `attempt-v3/` separates native call-chain
and numeric sessions instead of overflowing the available slots.

The successful native call-chain fixture proves20 nested pairs, exact
cleanup4/12/20, EAX0/1, main/cooperative instances, dynamic actor forwarding,
independent guest counters and input dequeue/dispatch checks. The numeric
fixture proves16 paired calls and all actual first/second/join boundaries for
known sqrt25=5 arithmetic, below/equal thresholds, positive/negative second
quantities, equality, infinity and NaN. Independent raw-IEEE ordering and branch
oracles pass. The exact5 arithmetic is precision-independent; it does not
substitute for the PC53 audit of nonexact original operands. Separate offline
oracle self-checks cover signed zero, subnormal ordering, adjacent f32/f64,
negative ordering and rounding ties. Native qualification passes before the
sole original.

The inherited actual controller also exercises all11 key pairs, both mouse
buttons at four coordinate-family points, query/input/PNG/save/quit families,
7-byte native Buffer splitting before StringDecoder, an independent raw ACK
parser, and an atomic review reader that ignores incomplete files. Native
saves at287/305 surround17 advancing steps. A fresh process restores305 with
all512MiB, two banks of4410 globals and all19 host digests matching before STEP.
An armed count observer records the known loop after this trace-OFF restore,
then17 steps and normal Quit complete. RF0948's shared trace hunk is untouched.

All four successful VMs, detached controller and supervisor exit0; both EOFs,
gzip finish and fsync precede release of the single weighted slot. Inputs are
released, held inputs and credits0, observable queues empty; button and guest
post queues remain unknown. All recorded owned runtime PIDs are absent or
non-running. Each admission is finite900 seconds, fixed512MiB, never bigMemory.
Free home space remains above8.4GB. The first final offline checker rejects
the capped incomplete pair; its failure is retained, and the new offline-v2
checker explicitly separates50 paired cases from the one computed-only case.
No failed runtime or closed endpoint is retried.

`recovery-command.json` references exact argv and immutable Git/patch/module,
snapshot and media recipes. `owned-inputs.patch.gz` recovers new helpers into
a NEW directory, and the pinned Git fixture helper rebuilds each authored PE
byte-for-byte. Git holds the note, not media or run artifacts. Only this note
is committed; no production code/build change is claimed. The unique per-game
perf entry remains preparation only, CPU/FPS null. No heavy capture/profile,
WARP, benchmark, Wine, Python, worker, worktree, public deployment or Boat box
is used. Box ID/state/expiry/create/delete times and stop receipt are null.
FrozenLF20320, protected UT input, foreign WIP, and automatic-review rejected
actions **and parts** remain unchanged. No automatic-review rejection occurs.
