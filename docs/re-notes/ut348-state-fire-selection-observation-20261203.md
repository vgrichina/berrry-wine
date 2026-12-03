# UT348: the ready-screen player selects PlayerWaiting.Fire

Evidence: `scratch/runs/20261203-ut348-state-fire-selection-observation/`.
Task `T-c2cdfca7-6fdf-4927-aa08-823742849143`. **The first selection boundary
is observed:** the original player's ScriptConsoleExec resolves bare `Fire`
to a Function whose outer is the actor's current `PlayerWaiting` state.
**LetBool execution, readiness, the first following Timer, countdown and
gameplay remain UNKNOWN.** No emulator fix or promotion follows.

This is read-only inspection of original guest code for Windows 98 emulator
compatibility. It follows [the static readiness boundary](ut348-fire-script-readiness-static-20261202.md)
and [the synchronous command observation](ut348-synchronous-command-observation-20261202.md),
using the maintained [original UT route](unreal-family-demos.md).
Only this note and its ignored run directory are owned. No shared source,
tests, media, configuration or TODO was edited.

## The actual selection tuple

All addresses in this table are **this run's guest addresses**, retained as
observations, not reusable addresses for another launch. Original PE VAs
below use module-relative resolution afresh.

| Observed identity | Value |
|---|---|
| Actor | `1e4d7800`, loaded name `TMale0`, class `1c9b6e00` / `TMale2` |
| Actor state frame | `[actor+0c] = 1de0e858` |
| Current state node | `[frame+18] = 1c91b400`, loaded name `PlayerWaiting` / FName `8a8` |
| Parsed command name | FName `3ef`, loaded name `Fire` |
| Returned field | `1c929e00`, FName `3ef` / `Fire` |
| Returned field outer | `1c91b400`, exactly the current state node |
| Returned field class | `10b50d78`, loaded name `Function` |
| Function flags | `00000202`, including the exec bit |
| ScriptConsoleExec caller | `10ddb956`, freshly resolved Engine original `103c5956` |
| Observed x86 frame / stack | EBP `179fee00`, ESP `179fed44` |

`value-probes.json` records **one** main-instance lookup-return hit with all
these fields in the same histogram key at Core original `1014f593` (loaded
`10ab1593`). At this call-return boundary ESI is still the receiver actor,
EAX is the FindObjectField return, and `[ebp-20]` is the parsed FName. The
same key copies token DWORDs `00690046 00650072`, a terminating UTF-16 zero,
and zero at the remaining command pointer: bare `Fire`, with no argument.
`[ebp+4]` identifies the original UPlayer actor-call return, independently
of assumptions about an actor name. Fresh original instruction listings
and relocated loaded bytes validate these register/layout interpretations.

Bounded control reads resolve the actual loaded FName table and selected
objects in `resolved-objects.json`; no historical object pointer or package
name index substitutes for a loaded identity. The state's loaded name and
the returned Function's loaded outer are measured, not inferred from the
ready prompt or a handled result.

Entry coverage is positive: ScriptConsoleExec entry and its lookup-return
landing each record four main-instance hits, including this actor. The
state-bucket comparison probe at Core original `1014f81f` records one key
with this actor/frame/state, requested and candidate name `3ef`, candidate
`1c929e00`, its outer `1c91b400`, and caller `10ab1593`. The common lookup
return at `1014f847` has the corresponding positive key. Combined with the
validated original state-first lookup code, this supports state selection.
The broad comparison/return totals (985 / 1346) include unrelated lookups.
**Histogram entries are unordered:** no callback order, cross-call sequence
or first-following transaction is claimed. These probes cover main only;
no zero-hit or all-instance absence claim is made.

## One route and its limits

One fresh registered `ut348_demo` runs `DM-MorpheusDEMO -window`, cooperative
`--no-threads`, 100000-block batches, 20 ms guest ticks, seed 42, and the
registered OpenGL renderer. There is no snapshot, replay, retained-module
execution or alternate gesture. At frozen batch 671 I personally reviewed
`ready.png`: textured Morpheus, Tournament DeathMatch, 30 frags wins the
match, Press Fire to start. One ordinary renderer down at (320,240), batch
671, is balanced by up at 681; final capture is at 695. I personally reviewed
`final.png`: the same prompt and camera remain, with an animated sign changed.
Neither image establishes readiness or a started match.

The selected Function alone does not establish its ProcessEvent execution
or LetBool assignment. No loaded property descriptor was sampled, so
bReadyToPlay Offset, BitMask, destination and value remain UNKNOWN; none is
derived from serialized bytes. No store or Timer probe was armed. The
existing histogram observation does not supply ordered same-actor store /
first-following-Timer correlation. This task therefore stops at selection,
without a readiness/countdown claim, speculative instrumentation change,
binding/focus/character-delivery variant, console command, guest call or
guest field write.

Before launch the finite envelope declares CLI 180 seconds / 720 batches,
15-second total per-command ACK limits, a 125-second controller action
cutoff, quit cutoff 145 seconds, termination guard 165 seconds, native
deadline 195 seconds and cleanup deadline 210 seconds. A separate 25-second
ready-review bound fits that scope. One weighted slot is appropriate for
the registered 512 MiB app; no bigMemory override is used. There is no longer
inherited outer runtime deadline or expired-request retry. Actual CLI scope
closes in 46.447 seconds; native scope closes in 46.548 seconds.

## Identity, checks and closure

The control-session ACK-deadline owner, heap classifier owner and Dungeon
Keeper owner release before this source lease. An ordinary full build passes
under `/tmp/wine-build.lock`, held through actual route/native closure and
postflight. Strict provenance verifies all 152 compiler inputs and the
matching current module/facts before and after; the inventoried source/host
inputs have zero drift. The fresh built module is 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 600 installed original-media sizes/hashes match before and after.
Core and Engine preferred/load identities and three exact loaded code spans
match the original PEs after HIGHLOW relocation; loaded Core delta is
`00962000`, Engine delta `00a16000`. No old module or snapshot is executed.

The existing control-session and eight entry-observer test groups pass without
WASM fixture execution. A task-local synthetic check validates the actual
supported selection-tuple expressions and rejects a different outer state;
it is not guest execution evidence. Task-local retained-evidence checks
validate the positive selection, bounds, identities and cleanup. Exact Git
identity, relevant binary diffs, own-note patch and recovery details are retained.
The initial task-local check wrongly required the shared build lock still be
globally free after release; another owner's recorded lease had acquired it.
That assertion failure and its probe are preserved. The corrected ownership
check uses closed/absent owned holders; it makes no demand on a later owner.
The global evidence checker reports unrelated existing records; this run's
schema, containment and completeness are checked separately.

All 18 commands receive ACKs, including actual quit. Stdin ends; CLI exit
and close are 0 and both pipes reach EOF. Native supervision exits 0 with
noLeaks, no termination or polling failure; recorded owned PIDs are absent,
the board watcher is joined, and owned build/slot locks are released.
Original stderr notices about unavailable real shell32/ole32 DLLs and C++
throw diagnostics are retained; they are not assigned a readiness cause.
Evidence stays below 60 MB; minimum sampled free disk is 7,805,759,488 bytes,
above 6 GB. No browser, WARP, snapshot, replay, timing/benchmark, download,
worker, rejected-action retry, public deployment or promotion occurred.
No box was created: ID/state/expiry/create/delete/stop receipt are all null.
The own note is published with strict SSH pull/push; result.json is written
last, board ownership is released, and this single task stops.
