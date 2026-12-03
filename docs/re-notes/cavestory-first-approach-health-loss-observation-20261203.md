# Cave Story: first approach HP loss, 2026-12-03

**The first post-crossing HP 2→1 loss is accepted ordinary NPC contact damage
of 1 from NPC slot 198, in executed CLI loop batch 4350 (parked states
4350→4351).** The original helper's actual entry, recovery-gate acceptance,
exit and caller return establish this finding. The run stopped immediately;
no gun/combat/death continuation was attempted. No emulator defect is shown.

Evidence: `scratch/runs/20261203-cavestory-first-approach-health-loss-observation/`.
Only this note changes in Git. Original-binary instruction inspection and
ordinary emulated input here serve Windows 98 emulator compatibility engineering.
Read CLAUDE, CLI/tracing/build/workflow/capture guidance, the Cave Story
[base execution](cave-story-current-execution-20261202.md) and
[preparation](cave-story-tier-a-preparation-20261202.md) notes, the
[static contact contract](cavestory-original-player-contact-damage-static-20261203.md),
the [improved pillar route](cavestory-health-preserved-enemy-defeat-20261203.md),
and their actual controllers, command ledgers, probe specifications and
retained original instruction excerpts. This resolves the earlier runtime
actor/batch unknown for this particular approach, not the later death route.

## Original identity, ABI and one observation window

Original `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe` is
1,478,656 bytes, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
The run verified runtime MZ/PE headers, original/runtime base `0x400000`, delta
zero, and 12 exact instruction-byte assertions before arming. Player P was
derived from the recovery instruction's absolute operand minus `0x90`, then
cross-checked against the condition, HP and x/y instruction operands:
P=`0x49e638`, signed16 HP P+`0x94`, recovery byte P+`0x90`, condition byte P,
x/y P+`0x1c/0x20`. The NPC pool operand and stride agree with the inspected
contact caller. Runtime probe addresses apply the verified EXE delta; no
emulator region base was assumed. `static-abi.json`, `runtime-identity.json`
and `probe-specs.json` retain the actual checks and expressions.

At real helper entry `0x419910`, `[ESP]` is the caller return, `[ESP+4]` the
original cdecl damage argument, and EBP still belongs to the contact caller.
Its `[EBP-4]` is the current NPC index. Inside the framed helper, `[EBP]`
recovers that caller frame, `[EBP+4]` the return, and `[EBP+8]` the argument.
At the actual caller return, EBP is restored. NPC fields were copied through
those actual frames; there is no parked-slot lifetime inference.

The original ordinary route's 123 step/key commands through 4343 were reused,
including both improved-pillar attempts. Captures and passive samples add no
guest batches. At parked **4343**, HP **2**, recovery **0**, condition `0x84`,
position **274547/298512** exactly match the predecessor crossing. Personally
inspected `crossing-4343.png` shows the player right of the water pillar.

Only then, the maintained main-instance ordered observer was armed **once**:
helper entry `0x419910`, branch targets `0x419935/0x41996d`, common exit
`0x419b48`, and the five established contact-call return landings
`0x4192e4/0x419316/0x419348/0x41937a/0x4193b7`. No periodic scan/update site,
reset, rearm, interior execution or cap replenishment was used.

The planned continuation remains the predecessor's Right 100/release/settle 5,
Right+Z 90/release Z/Right 100/release/settle 1, ending at 4639. Only its step
requests were subdivided into one-batch chunks; original key edges were
retained until the stop. Just **eight** chunks of the first Right segment
executed. Parked 4344–4350 samples all have HP 2/recovery 0. Parked **4351**
first has HP **1**, recovery **128**; guest progress stopped there. Right was
released without another step, then the report, capture and final sample
were taken while frozen. No later portion of 4351–4639 was run.

## Positive damage acceptance and actor attribution

Generation 1 retained **4/128 records, suppressed 0**, in this order:

| Sequence / true entry | Player HP / recovery | Stack and argument evidence |
| --- | --- | --- |
| 1: helper `0x419910` | 2 / 0 | ESP `0x074ffc30`, caller return `0x4193b7`, original damage 1, contact EBP `0x074ffc40` |
| 2: accepted branch `0x419935` | 2 / 0 | Helper EBP `0x074ffc2c`, saved contact EBP `0x074ffc40`, same return and argument |
| 3: helper exit `0x419b48` | 1 / 128 | Same helper frame, saved caller frame, return and argument |
| 4: actual caller return `0x4193b7` | 1 / 128 | ESP `0x074ffc34`, restored contact EBP `0x074ffc40`, damage argument still 1 at `[ESP]` |

All four copy condition **`0x84`** and player x/y **280336/305792**.
They also copy the same current actor through the caller frame:

| NPC field | Copied value |
| --- | --- |
| Caller-local index / N | **198** / **`0x4ae728`** (`pool + 198*0xac`) |
| Condition / flags | `0x80` / `0x8020` |
| NPC HP +`0x40` | 1 |
| Raw type field +`0x28` | 65; semantic type name not established here |
| NPC x/y +8/+12 | **278528/310032** |
| Original contact damage +`0xa4` | **1** |

The actual entry return `0x4193b7`, matching inspected `CALL` at `0x4193b2`
and the observed return landing, identifies the ordinary contact branch in
`0x419030`. The original bytes load this caller's current NPC +`0xa4`, push
it, and call `0x419910`. The matching frame, argument and NPC data across
entry/acceptance/exit/return positively tie **this invocation** to slot 198.
This is not an assignment from an adjacent screenshot or a reused slot sample.

The recovery-zero branch was executed, and the same invocation returned with
HP 1/recovery 128. Together with the inspected original subtraction and these
matching frames, this establishes accepted damage, beyond merely observing a
helper call. Target `0x41996d` retained no tuple; no absence inference is made
from that. A target can be passed within a larger executed block, and this
task neither forces entry there nor treats its probe as an instruction trace.

Records have no intrinsic batch field. The one-batch command/sample bracket
supplies parked 4350→4351. Production CLI `finishPreviousControlBatch` ACKs at
the following loop top, after `tickState.batch` advances, so the executed
loop batch is **4350**. No finer guest instruction time is claimed.
Personally inspected `first-loss.png` shows the player and nearby airborne
enemy close together; runtime tuples, rather than that visual proximity,
establish the damaging actor. NPC type naming, later slot continuity, enemy
defeat and later safe gameplay remain unqualified.

## Validation and closure

Ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed, followed
by maintained entry-observer, ordered-probe, control-session and CLI input
source checks. The build lock was released before gameplay. Under the acquired
game slot, the actual CLI scheduled tick/input test also passed (not skipped).
Qualified Node **24.18.1**, libuv **1.52.1**, current canonical module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
152 verified compiler inputs, original media and actual CLI-mounted standard
inputs were used. All 435 media pins, standard-input inventory, module and
source pins matched postflight. Module/media are referenced in place, with
no byte copies or stale snapshot override. Exact Git identity, compiler facts
and binary source/new-file patches retain the source recovery basis.

One cooperative original gameplay process used weight-1 slot **1**, 800×600
viewport, 100000-block budget, seed 42, batch clock with 20 ms guest increments,
and `WA_SKIP_EXE_COMPAT_PATCHES=1`. Bounds: max step 2000, route end 4639,
action 1200 s, ACK 120 s, independent outer termination 1300 s, CLI 1400 s,
native game 1460 s with cleanup 1480 s, finite slot queue 1800 s. The
independent outer bound is a TERM watchdog, not a claimed quit ACK. Build and
game native scopes carry independent deadlines and a 6.1 GB sampled disk guard.
The CLI's parked-clock deadline behavior is additionally bounded by those
external watchdogs. No yields relinquished the emulator slot during gameplay.

All **150** commands match raw CLI ACKs, with balanced control key edges.
Explicit quit ACK (`quitting:true`), stdin finish, both output EOFs, CLI close
0/null signal, native build/game exit 0 and noLeaks, watcher closure, all
recorded processes absent/non-running and a free-slot reacquisition check are
recorded. No closed endpoint was contacted. Run-local validation checks the
actual stack/actor tuples, sample bracket, identities, capture pixels and
closure. The initial validation workspace was 2,706,317 bytes, under 50 MB;
sampled free disk remained above 6 GB. Only two selected captures remain.

No shared code fix, guest writes, forced calls, patched saves, synthetic route,
second game run, whole combat/death attempt, browser, WARP/replay, performance
measurement, downloads, Wine reference, Boat, worker, public deployment or
rejected-action retry occurred. Box ID/state/expiry/create/delete/stop receipt
are all null. Only this ready note is explicitly committed, followed immediately
by strict-SSH pull/push; final artifact readbacks and `result.json` are sealed
last. Ownership, processes and slots are released; STOP.
