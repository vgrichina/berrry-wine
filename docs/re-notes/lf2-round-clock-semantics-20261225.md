# LF2 round clock: completed-update qualification blocked (2026-12-25)

**No completed-update measure qualified; no measured guest started.** The new
original clock consumer establishes displayed game-time arithmetic. It does not
establish that a clock increment completes normal combat simulation. This task
stops at that prerequisite, preserving the successful prior RGB565 gameplay and
normal shutdown separately. Busy speed, the [perf entry](lf2-cost-terminal-reservation-20261223.md)
and release readiness remain open.

Evidence: `scratch/runs/P1-lf2-round-clock-semantics-20261225/` (`D`). See the
[game note](little-fighter-2.md), [prior completed-update controls](lf2-completed-update-observer-20261223.md),
[original path observations](lf2-v19-normal-path-discovery-20261223.md), and
[successful RGB565 Stage1-2/ordinary Quit/client.finish](lf2-after-disk-rebound-20261225.md).
Guest-code inspection here serves Windows 98 emulator performance engineering;
it involves no real-user capture or security research. No executable, live
guest state, encoded asset, rendering, clock, pacing, audio or input was changed.

## Proposed scope and acceptance contract

The requested measure would count **completed ordinary combat updates in one
uninterrupted, initialized match epoch**. Each counted invocation must satisfy
the following contract. These are proof obligations, not newly proved meanings
of every scalar or an implemented observer.

| Requirement | Necessary boundary evidence |
| --- | --- |
| Ordinary active combat | Same initialized match, with actual fighting; mode and actor state identified independently of presentation |
| No pause or F2 | Pause `448038=0` and single-step `44803c=0` throughout the invocation, excluding the `420368` short path |
| No loading | `44598c=0` at entry and at the `4210a1` decision; exclude initialization/rejoin and the load-2 skip |
| No menu/screen path | `448028=0`, `445994=0`, and no diversion at `4208bb` to `424086` |
| No ending or Summary | End-age `448020=0` throughout; stop the scope before the first ending transition, rather than counting its tail |
| No reset or wrap | Same match epoch, no reset write, and original counter strictly below its 59940 reset threshold |
| Completed update | Identified actor/interaction work returns once for that invocation, with its normal continuation completed; no unaccounted reentry or alternate incoming edge |
| Honest complete windows | Eligibility and completion established for every contributing invocation, including window boundaries; occasional endpoint flags cannot establish this |

If an interval crosses an exclusion, retain it and report the transition. Do
not silently remove slow samples or redefine a predeclared busy window. Neither
the round-clock delta nor a presentation delta alone fulfills this contract.
No windows were admitted or rates calculated in this task.

## Fresh original-byte checks

Strict pull found published main `9ef79ba846f47ca2d381397e28d047b90a2b89d5`.
The local original is 3,829,760 bytes, SHA256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
`D/match-original.txt` freshly decodes 6,515 contiguous instructions from
`41d690` through `424083`, checks the named original bytes and agrees with
the retained consumer listing through that return.

The PRIMARY `P2-lf2-round-clock-static-20261225` evidence remains unchanged.
Consumer `423f8d` reads `448004`; its format literal is `%02d : %02d`.
Its existing exhaustive 59,940-value arithmetic proof gives
`seconds=trunc((counter+15)/30)`, then minutes and remainder modulo 60.
That arithmetic test was not rerun or represented as x86 execution. A fresh
literal-reference scan finds eleven references, including eight decoded `mov`
stores; `4208d1` is a comparison despite the tool's heuristic `store` label.
Literal references do not prove all aliases, writer values or reachability.

The fresh decode also rechecks the earlier limited region `4208c1..423987`:
3,183 instructions, 479 direct control operations and **121 opaque calls**.
Its checked direct branch targets stay in that region or reach its tail.
This remains local direct-control-flow evidence, not an interprocedural proof,
full executable incoming-edge census or proof of actor integration semantics.
The wider linear listing does not remove any of those limitations.

## Exact remaining blocker

At `4210a1`, loading value 2 clears the flag and jumps from `4210b4` to
`4210c4`, skipping `41b910` at `4210bf`. Reading loading=0 after this point
cannot distinguish the skip from an ordinary call that returned. Prior live
traces did not cover this branch. Excluding it requires invocation-level
provenance at the decision, rather than a post-call scalar sample. Even an
observed `41b910` return is insufficient alone: the previous complete Summary
trace contains four such calls/continuations and zero clock advances.

At `423987`, end-age is tested. Age >=100 bypasses `4239bc` via `4239bf`;
therefore **the rejected `4239bc` marker stays rejected**. With age <100,
the pause/single-step comparison conditionally reaches `4239a1`. The clock
write is `4239ae`, with threshold-reset store `4239b6`. These identify a
conditional clock advance, not a completed simulation event.

The original path still has a primary presentation call at `424062` and
another callee, `41bfe0` at `42406a`, before `ret 4` at `424083`. Thus the
increment is earlier than the routine's return. The maintained marker counts
entry before its original instruction; moving it to a shared presentation or
return would additionally require proving the invocation's qualifying path.
Neither the formatter nor the local branch checks establish the opaque
callees' effects, return/reentry behavior, complete actor integration, or a
one-to-one pairing between qualifying updates and completed invocations.

The [callee findings](lf2-counter-callees-20261224.md) remain limited too:
the pair-overlap predicate and 20-slot interaction helper do not establish
all actor work or resolve `419af0`. Restricting the intended scope excludes
known unwanted paths, but does not supply these missing completion semantics.
That is the concrete qualification blocker. No actual emulator defect is
demonstrated by it.

## Controls, publication and closure

`D/mechanical-equivalence.json` checks actual published source hashes against
the earlier nine-file control record. Four complete sources are byte-identical:
`src/13-exports.wat`, `src/07c-block-exec.wat`, the published
`src/07e-uop-compiler.wat`, and `test/test-present-logical-frame.js`.
Their source-specific mechanical evidence is retained without rerunning the
90-control snippet matrix or 50 maintained assertions. The five host/Worker/RPC
files have changed; the old full-source runtime qualification is not silently
extended to them. The physical uop compiler has foreign WIP and was not used.
No new module was instantiated, and no current fdac-module/input equivalence
or final547684-client runtime acceptance is claimed by this task.

No native qualification fixture was consumed: another unchanged conditional
snippet cannot establish the missing full initialized invocation contract.
No game, Chrome, original audio/input route, endpoint, CPU profiler, benchmark
box, second fixture, asset decoder or full recording was started. New Escape,
census and actual `client.finish()` results are therefore not applicable.
The predecessor's 104 runtime PIDs plus model/launcher were independently
checked absent without contacting endpoints. Its successful route and all
earlier failed scopes retain their original outcomes.

One offline listing-parser failure is retained: the initial parser required
two spaces after instruction bytes, whereas long instructions have one. Token
parsing corrected it before the successful static audit; no native fixture
or guest was involved. The static inspector and all run-dependent evidence
remain in `D`; no production code or tracked test changed, so no FULL build
or new runtime test is claimed. Only this report and its game-note link are
published by explicit paths with immediate strict pull/push. Foreign tracked
WIP is hashed before/after and preserved.

ROOT's ACTIVE registration was `03:46:36.683Z`, deadline `04:46:36.683Z`.
The finite task-owned board/resource watcher is closed and its PID checked
absent at closeout; no emulator/native lease was acquired. Resource samples
and final checks enforce disk >=6,000,000,000 B and available RAM
>=2,500,000,000 B. ROOT guardian3015146 and the ops watchdog are untouched.
Git identities, relevant foreign binary diff, owned report patch, recovery
references, exact sampled minima and publication/cleanup receipts are retained
in `D`; the artifact inventory precedes `result.json`, written last.
External box ID/state/expiry/stop receipt are all null. Ownership is released
and this single-task worker stops at the qualification blocker.
