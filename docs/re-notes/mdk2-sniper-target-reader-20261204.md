# MDK2 state18 sniper targets: copied callback classifier, 2026-12-04

Evidence: `scratch/runs/20261204-mdk2-sniper-target-reader/`.
Static original data and **63 small authored controls pass**. No original launch,
restore, guest invocation/write, browser, benchmark, remote box or workers.
This is Windows emulator compatibility engineering: original scripts and
instructions establish what an ordinary accepted hit means. Runtime hits,
physical target death and gameplay completion remain **UNKNOWN**.

## Original contract and pins

`audit.cjs` reads the original `data/scripts.zip` in place (SHA256
`cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`),
decodes only `level1.lua`, and verifies entry length/CRC32. Numbered excerpts
and hashes are in `original-pins.json`; no game media tree was extracted.

| Original `level1.lua` | Meaning |
| --- | --- |
| 2776–2798 | State18 sets tasks0/threshold2; exact named targets **`l1_r1snphit01` and `l1_r1snphit02`**, each assigned `l1_r1.SmallTargetOnDamage` and `TGTOnAnimLoop`. |
| 3097–3110 | Callback arguments `(gob, shooter, damage, damagetype, part)`. Accepts iff `mdkIsDamageType(damagetype,DAMAGE_SNIPER)==1` and case-sensitive `part=="TARGET3_HIT"`. Neither shooter nor damage amount is tested. Calls `omAnimPlay(gob,ANIM_DIE,0)`, then `TaskInc("state 18")`. |
| 3132–3147 | TaskInc increments the named table's tasks, without target deduplication. TGTOnAnimLoop handles only ANIM_SPAWN→ANIM_READY0; **no death flag, destruction callback or death-loop credit** occurs here. |
| 2800–2825, 3079–3093 | Separate large target `l1_r1snpghit01` uses SGTargetOnDamage, sniper AND area, credits state19. State19's other credit comes from dialogue. |
| 4883–4898 | Update advances the current table when tasks≥statetasks and holdstate is false. A total of two does not identify two targets or prove shot type. |

The executable SHA256 remains
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
Seven **additional** byte windows and disassembly are retained, without rerunning
or changing the [existing layout audit](mdk2-readonly-tutorial-state-20261204.md).
Original PE VAs, not emulator region bases:

- `435199–4351a9` registers `mdkIsDamageType` at `43abb0`.
- `43abb0–43ac3d` converts numeric arguments to integers, calls `4102c0`,
  and pushes its numeric result. `4102c0–4102ce` returns 1 for nonzero bitwise
  overlap, otherwise 0; it does not require exact mask equality.
- Constant registrations at `436355`, `43637e`, `437e2f`, through `443760`,
  pass doubles **DAMAGE_SNIPER=8, DAMAGE_AREA=32, ANIM_DIE=17**. Thus sniper+area
  also satisfies the small target's damage test. Area alone does not.

## Executable bounded observation pieces

`target-reader.cjs` is a narrow scratch specialization of the retained reader:
replace the allowed dummy names with the three original sniper names, omit
unused hitcount/dead field lookups, and return the already-resolved stage-table
pointer. `reader-specialization.patch` records the exact changes; `recovery.json`
pins its source. Existing stage-only `observe(null)` remains sufficient and is
covered directly. No generic observer or production file was changed.

Identity reads follow the existing byte-backed Lua intern/global, userdata
header+12/+16/+20, mate and class paths. Every byte uses the owning instance's
`guest_to_wasm`; original code pins and bounded final rereads still apply.
No native getter, native gob field guess, guest function call or write is used.
Scope replacement, unreadability or stale boundaries close the reader. As before,
ABA reuse needs owner lifecycle epoch invalidation; pointer equality cannot
establish continuous lifetime. This reader supplies current identities, stage,
task-table pointer and counters, **not damage arguments or animation state**.

`classifier.cjs` accepts only conditional **copied completed callback packets**,
with current KNOWN identity-reader rows for both distinct small targets (and
optionally the large target). It checks lifecycle/module, increasing observation
ordinals, contiguous event sequence starting1, explicit no-loss/completeness,
matching gob/room/stage-table identities and the full damage tuple. It also
checks ordered task-write continuity against current post-callback counts;
a count reset or unexplained change closes the scope. It evaluates
the pinned integer predicate and requires correlated completed death-animation
calls and committed task increments. Sniper bits are restricted to uint32 input;
unsupported numeric forms remain UNKNOWN rather than emulate conversion guesses.
SGTargetOnDamage and other callbacks cannot earn small-target credit.

Repeated accepted callbacks for one target retain only one distinct identity;
two credits from that target never prove the second target. Output separates
acceptedHit, deathAnimationRequest and taskCredit. **targetDead always remains
UNKNOWN**: an ANIM_DIE request is the script's death response, not an observed
physical death. Missing tuples/consequences, identity replacement, wrong stage,
unreadable state or loss permanently close the classifier with UNKNOWN. Reset
invalidates it and cannot rearm a failed scope. Known wrong damage/part with no
consequences gives a negative decision, not UNKNOWN. This is authored-fixture
qualification of conditional logic; no actual runtime callback was captured.

## Minimal conditional callback integration still required

In a separately authorized ordinary runtime, the owning main Worker must:

1. Admit the unchanged original script/EXE and exact module/host pairing and
   lifecycle epoch. Read current stage and named target identities through the
   bounded owning reader between slices. Packets carry post-callback counts;
   current after-state alone is insufficient.
2. At the **actual script callback invocation**, passively copy the selected
   OnDamage function identity, all five actual arguments and current named-gob
   identity. Bind SmallTargetOnDamage to the original script function, not a
   caller label or an OnDamage field guessed from native offsets. Copy strings
   and numbers while valid through owning guest_to_wasm reads. No getter/call.
3. Keep a unique invocation/ancestry token until normal return. Correlate that
   invocation's actual `omAnimPlay` arguments/completion and actual TaskInc
   state18 table write (table identity, old/new count, commit). Publish one
   immutable envelope only after normal return; nested/unrelated calls cannot
   substitute. The classifier's arrays represent these correlated effects.
4. Sequence every selected callback without gaps and invalidate on overflow,
   unreadable arguments, lifecycle replacement, reset or loss. Supply fresh
   KNOWN observations; missing callbacks must never become an empty successful
   observation. Missing evidence ends that scope.

No callback-PC/stack-location integration is delivered or claimed: the actual
Lua invocation boundary, function identity and argument-copy locations must first
be byte-backed and tested. The fields found here cannot reconstruct hit type,
hit part, causality or death from later task counts. Physical death additionally
needs a separately pinned read-only animation/death observation or reviewed
visible response. Do not invent a `dead` field for these targets. Do not invoke
callbacks, force animation, edit tasks or use the tutorial exit switch.

Recovery/checks from repository root:

```sh
node scratch/runs/20261204-mdk2-sniper-target-reader/audit.cjs
node --test scratch/runs/20261204-mdk2-sniper-target-reader/controls.test.cjs
```

The 128KiB mapped-memory fixtures cover two-target positives, repeated-target
credits, wrong damage/part, stage19/unrelated callbacks, missing/unreadable/lost
records, stage and task-table mismatch, stale/replaced identities and reset.
Positive memory and packet bytes remain unchanged. The retained prior evidence
was read only. Documentation-only publication requires no production build;
no production code was changed. Existing target-runtime and performance
qualification remain open. Box ID/state/expiry/stop receipt: all null.
