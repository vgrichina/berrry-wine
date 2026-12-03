# Cave Story original jump eligibility, 2026-12-03

**Condition `0x84` does not establish grounding. The failed press at 4343 has
insufficient retained operands to decide whether the original ordinary jump
branch was eligible.** No earlier retained landmark proves every predicate
either. The smallest useful next investigation is a passive, bounded observation
of the existing final crossing segment, **4307–4343**, especially the existing
Z release at **4327**. It must choose a launch from observed support and consumed
release, rather than invent another press batch. No emulator defect is established.

Evidence: `scratch/runs/20261203-cavestory-original-jump-eligibility-static/`.
This is CPU-light static compatibility analysis of the original Windows game,
to determine what the WebAssembly emulator must implement. No game, browser,
WASM, build, replay or timing run occurred. No contact attribution or general
collision map was repeated. Only this note changes in Git.

Read CLAUDE, workflow/tracing/capture guidance, Cave Story
[base execution](cave-story-current-execution-20261202.md),
[preparation](cave-story-tier-a-preparation-20261202.md),
[improved crossing](cavestory-health-preserved-enemy-defeat-20261203.md),
[failed early press](cavestory-health-preserved-door-approach-20261203.md),
[first loss](cavestory-first-approach-health-loss-observation-20261203.md),
[contact contract](cavestory-original-player-contact-damage-static-20261203.md)
and the retained controllers, command/ACK ledgers and artifact inventories.
References are hashed in place in `references.json`; no original media, module,
controller or capture was copied.

## Original instructions and field identity

Original `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe`:
**1,478,656 bytes**, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
PE base **`0x400000`**. Retained runtime qualification establishes delta zero;
this task makes no new runtime mapping claim. All addresses below are original
guest VAs, not emulator memory-region bases. The retained JS checker parses PE
sections, validates exact bytes and derives the absolute operands independently.

Let P=`0x49e638`. These descriptive names come from instruction use, not symbols:

| Operand | Original instruction basis |
| --- | --- |
| C: **byte P**, condition | `0x4168c4` loads the byte and tests `0x80`; `0x4156c6` tests its bit `2`. |
| F: **DWORD P+4**, collision/support flags (`0x49e63c`) | `0x415bc7..415bf5` reads this separate DWORD for launch. `0x416e23` resets it; `0x417f41..4f` ORs a tile-helper result into it. |
| M: **DWORD P+0x14**, movement mode (`0x49e64c`) | `0x416934..977` dispatches M=0 to normal movement `0x4156c0`, M=1 to `0x416470`; other values skip these calls. |
| x/y: **signed DWORD P+0x1c/+0x20** | Retained original position contract; `0x416456..462` adds vertical velocity to y. |
| vx/vy: **signed DWORD P+0x34/+0x38** (`0x49e66c/670`) | `0x41642a..462` uses these for position updates; `0x415bfc` assigns the ordinary jump's negative impulse to vy. |
| H / T / Q: **DWORD `0x49e210/214/218`** | `0x4122e3..30b`: T=(H XOR Q) AND H, then Q=H. H is held input, T newly pressed bits, Q previous sampled held input. |
| J: **DWORD `0x493610`**, configured jump mask | `0x415bbf` ANDs T with J; `0x415f61` ANDs H with the same J. `0x412508/51e` can select `0x40` or `0x20`; do not assume configuration from the key name. |
| A: **normal movement's cdecl argument**, `[EBP+8]` after its prologue | `0x410535..552` passes 1 iff game DWORD G=`0x49e1e8` has bit 2; `0x416960..969` passes it through to normal movement. |

The original key switch derives an index from VK−`0x10`. For VK_Z=`0x5a`,
the actual down/up table bytes both select index 12: destinations
**`0x412f14`** (H OR `0x40`) and **`0x4130c8`** (H AND `~0x40`). Thus ordinary
Z can supply jump only when the configured J intersects that bit. The check
validates both switch destinations and handler bytes. A host/controller
keydown ACK is not evidence that these original held/edge fields were consumed.

## Exact normal launch and held-input behavior

In this main gameplay path, `0x4104d0` updates the edge mask before the player
update. Normal ordinary launch requires:

```text
active-player wrapper entered: C & 0x80 != 0
normal movement selected:      M == 0
normal movement not excluded:  C & 2 == 0
control enabled:               A != 0   (main path: G & 2 != 0)
new jump press:                T & J != 0
support accepted:              F & (8 | 0x10 | 0x20) != 0
excluded collision absent:     F & 0x2000 == 0
```

The launch tests are `0x415b5e`, `0x415bba..415bf5`; success at
**`0x415bf7..415c00`** assigns vy=−K and requests sound 15. K is the normal
function's local `[EBP-0x28]`: **`0x500`** normally, **`0x280`** when F &`0x100`
selected the alternate parameters at `0x4156d7..415757`. Do not assign that
selector's value at 4343 without observing F. This note does not expand its
terrain classification.

**There is no vy sign, zero, threshold or vx test in ordinary launch.**
Neither HP nor recovery is a direct operand of this branch. Condition bit 4
is also not a launch gate. At C=`0x84`, bit `0x80` is set and bit `2` is clear;
this satisfies only the observed condition tests, not M/A/T/J/F. Testing
`0x84 & 8` as grounding would read the wrong field.

The flat-floor helper corroborates the meaning of support bit 8 narrowly:
`0x417095..41711a` tests horizontal overlap and the player's lower extent
against a tile top, snaps y to that top minus the lower extent, then
`0x417138..151` clamps positive vy to zero and ORs **8 into its result**.
The caller accumulates that result into F. The launch additionally accepts
bits `0x10/0x20`; their acceptance is proved by the branch bytes, without
assigning particular route tiles or expanding a slope/collision map.

F is accumulated after movement in this main loop: player update, then
`0x41056e → 0x416e20` reset, `0x410573 → 0x417e40` tile collision, and the
already studied NPC contact call. Launch uses support carried into its update.
An arbitrary parked CLI sample is not necessarily at that consumer phase.

Held input has a different role from the launch edge. On the ordinary gravity
path at **`0x415f4c..415f87`**, signed vy<0 **and** A!=0 **and** H&J!=0 add
the smaller rising gravity (`0x20`, or `0x10` for the F&`0x100` parameter set).
Otherwise that path adds `0x50` or `0x28`. A negative vy is a predicate for
this held-gravity choice, not for launching. Earlier branches handle equipment
motion or F&`0x2000`; this ordinary-gravity formula is scoped to reaching
`0x415f4c`. Supported entry clears the equipment-motion byte at `0x41578f`.
No equipment mode is inferred for the retained falling samples.

The edge routine overwrites T on each call. Holding Z does not create another
edge on a later landing. A new press requires the relevant held bit to have
been observed released by the original edge updater, then pressed again.
The static formula does not establish when either consumption happened in a
particular CLI batch. There is no ordinary launch buffer/coyote timer in the
inspected launch branch; no claim about every other movement mode is made.

## Retained observations versus unknown operands

`retained-operand-audit.json` reconstructs all **123** original step/key commands
ending at 4343 and their key states. Both later 150-command observation scopes
have matching sequence ledgers. Their passive sampler reads C/HP/recovery/x/y
only; the earlier improved-route sampler likewise lacks F, M, vy and input masks.

| Landmark | Retained evidence | Eligibility operands still UNKNOWN |
| --- | --- | --- |
| 3838, earlier land approach | C=`0x84`, HP2/recovery0, x/y=153641/286720; earlier ordinary Left released | F, M, A/G, vy, H/T/Q/J; no full launch claim |
| 4166, second higher-land return | C=`0x80`, HP2/recovery0, x/y=145391/283640; Left released and settle1 | Same unknowns; land description/position is not a support-bit sample |
| 4262, existing crossing launch command | Right96 ends here, then original Z down; no passive player sample at this exact edge | C/F/M/A/vy/H/T/Q/J at consumption; an input command alone is not eligibility |
| 4307, retained near-pillar sample | C=`0x84`, HP2/recovery0, x/y=244340/279344; Right+Z still held in controller | F/M/A/vy and guest masks UNKNOWN; held Z prevents a new controller edge without release |
| 4327, existing Z release | Exact ledger ends the next held20 here and releases Z, with Right retained; no passive sample at 4327 | Player operands and original release-consumption phase UNKNOWN |
| **4343**, failed pre-gunsmith press | **C=`0x84`, HP2/recovery0, x/y=274547/298512**, all controller keys released before Right+Z | **F/M/A/vy/H/T/Q/J and exact consumer phase UNKNOWN** |

At 4343 the original condition tests are observed satisfied at the parked
sample; no support or edge predicate is observed satisfied. Right+Z then
produced no established upward launch: y increased to304512 at4350, then
305792 at4351, HP2→1/recovery0→128. Positive position differences support the
observed descent, but are not direct vy reads and cannot reconstruct F or the
exact missed branch. The duplicate position at4344/4345 further cautions
against treating one CLI batch as one original movement update.

The later actual trace's NPC198/damage1 attribution stands as recorded in
the first-loss note. It is not rederived or reassigned to the failed-press
scope here. The exact operand(s) that rejected its attempted jump remain
UNKNOWN. No input, physics or collision patch is justified.

## One bounded next observation, not an asserted launch

**No fully justified retained launch landmark exists.** The evidence-supported
earlier opportunity to inspect is the existing **4327 Z-release vicinity**,
while the character is still traversing the final crossing. The prefix already
has a retained landmark at4307 and a fixed 36-batch tail ending4343. Observing
this tail can reveal support before walking off it without inventing a press.

For a separately authorized ordinary investigation:

1. Reproduce the unchanged original prefix through **4307**, checking the
   retained C/HP/recovery/x/y landmark. Do not remove the earlier pillar attempts.
   Verify original identity/base/delta and the new byte/field assertions first.
2. Observe **only 4307→4343, at most36 batches**, retaining exactly the existing
   schedule: Right+Z20 to4327; release Z; Right15 to4342; release Right; settle1
   to4343. Subdivide steps into1 for observation; introduce **no new Z press**.
   Stop sooner on HP loss, identity mismatch, missing observation, cap or closure.
3. Use one passive bounded observer at the **real normal-function entry
   `0x4156c0`**, once, max128 records/no rearm, to copy `[ESP]`, `[ESP+4]` (A),
   C, F, M, signed x/y/vx/vy, H/T/Q/J, G, HP and recovery. Relocate by verified
   delta. This phase reads the support the function will consume, before the
   post-movement collision reset. Also retain a parked sample per step for the
   batch bracket. Never force guest calls/writes or infer absence from a missing
   tuple. Stop at capacity rather than replenishing it.
4. Choose the **first observed post-release** normal entry with active C,
   C&2 clear, M=0, A!=0, F&`0x38` nonzero, F&`0x2000` clear, J matching ordinary
   Z, and **H&J=Q&J=0**, plus HP2. That supplies an observed support/release
   candidate for one later ordinary press; it does not itself prove a jump or
   safe enemy clearance. Retain its exact batch/phase/position, rather than
   rounding it to4327. If no such tuple exists by4343, report no eligible
   opportunity in this window and stop; do not sweep other timings.

This is an observation proposal only, not a run performed here or a certified
HP2 doorway route. It deliberately leaves actual launch and subsequent safety
for evidence after a candidate is found. The earlier held portion can explain
whether support existed while a fresh edge was unavailable, but does not
authorize calling that support a successful second jump.

## Validation and closure

`node scratch/runs/20261203-cavestory-original-jump-eligibility-static/inspect.cjs`
passes **40 exact byte assertions**, derives the fields and both VK_Z switch
destinations, retains **16 bounded disassembly spans / 1,456 original bytes**
with hex/hashes/commands, and passes **66,801** Boolean/edge/boundary checks.
These are static transcription/algebra checks, not emulator execution tests.
The first checker had an incorrect guessed keyup destination; its table check
failed, and the checker was corrected to the actual `0x4130c8` ECX handler.
`initial-check-failure.json` records that harness error; original bytes unchanged.
Both pre/post executable hash checks pass. No code change or full build is needed.

Exact Git identity, relevant original-binary diff, own-note patch, retained
reference identities, check output and publication receipts supply recovery.
Evidence remains below20MB; observed free disk remains above6GB. Only this note
is committed, followed immediately by strict-SSH pull/push; artifact readbacks
and `result.json` are sealed last. The global evidence checker reports historical
foreign errors (120 containment errors, 65 missing references, 335 invalid
records); no global pass is claimed. Own schema, containment and artifact hashes
are checked separately. No game processes, locks or emulator slots were acquired;
the board watcher is closed before release.

No browser/game/WASM execution, full build, replay, timing, Boat, download,
media/module copy, guest write, forced call, patch, worker, deployment or
rejected-action retry occurred. Box ID/state/expiry/create/delete/stop receipt
are all null. Foreign WIP is preserved; ownership is released and this task stops.
