# AoE II native return and cursor-consumer boundary, 2026-12-02

Tasks T-5c9f3a19/T-797f7d86. Evidence:
`scratch/runs/20261202-aoe2-consumer-return-contract/`.
Guest input/API inspection here serves emulator compatibility only.

This investigation extends the [hover investigation](aoe2-hover-starvation-fix-20261202.md)
with a paired authored x86 witness. The earlier original Coastal observation
proved visible hover while exact DOWN/UP remained held. It did not establish a
generic consumer acknowledgement. No historical module, snapshot or WARP is
executed here.

## The additional distinction under test

`return-pair.cjs` uses the maintained callback-readiness unit's actual native
USER imports and executable x86. Its outer WNDPROC dispatches an inner
WNDPROC; both execute nested filtered peeks. After DispatchMessage returns,
the actual caller invokes a cursor-consumer function. That function calls
GetCursorPos, calls an x86 helper, and returns. A real periodic SetTimer
keeps the unfiltered native queue nonempty.

The positive helper transforms POINT into an authoritative private consumer
state. The negative helper computes the same value into staging state and
leaves the authoritative state untouched. Both return normally, sample the
same POINT, and use the same public APIs. These authored private writes are
diagnostic ground truth for this fixture only. They are never a proposed
guest-memory predicate for AoE II or a production readiness rule.

The observer assigns each actual callback/helper invocation a distinct ID
at its real guest entry. It retains that invocation's stack return word,
expected stdcall/cdecl stack balance, nesting parent, memory object, native
thread, window object/generation and exact originating move object. A return
observation requires execution at that invocation's saved return PC with the
expected ESP and unchanged lifetime/move. An inner return cannot finish the
outer invocation. These are run-local observation points in authored code;
no PC predicate, synthetic dispatch or acknowledgement enters production.

The paired actual-x86 executions pass on fresh module
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`.
`pair-comparison.json` checks exact equality of all 121 observed host import
calls, arguments and results, all 15 invocation frames, and all 15 actual
returns. Each case returns five outer WNDPROCs, five inner WNDPROCs and five
post-sampling helpers. The first callback dispatch is for the originating move;
four subsequent real periodic timers keep the pump nonempty.

Both sample POINT (10,20), transform it to 30 and return from their helper.
The positive commits authoritative state five times. The negative commits
only staging state five times and has zero authoritative completions. Their
public observations and return identities match despite that difference.
Both retain the identical original DOWN with `polled=false`. Only real
KillTimer followed by a real unfiltered empty owner query admits it. Thus the
positive's admission still has the old liveness failure; the passing pair
assertions are diagnostic checks, not a repair/newPASS claim.

The move association in these observations means the exact pending move
object and live owner/lifetime remain unchanged. It does not assert that a
timer callback consumed that move. The positive/negative private-state
distinction supplies fixture-specific evidence that even a correctly owned
post-sampling return cannot establish the required general association.

Both maintained native hover/callback `--unit` suites pass on this same fresh
module. Their nested callback, filtered/sibling refusal, replacement/hidden/
retired window, wrong-memory/thread, native owner change and generation-reuse
controls remain intact. Their source is unmodified. The known unrelated
`--observer-unit` failure from the prior task is not rerun or relabeled.
The retained real timer-only negative also passes on this fresh module:
32 periodic timer callbacks actually return, zero cursor samples occur and
the exact DOWN stays held until real KillTimer and a real empty owner poll.
Its separately supervised scope closes 0/no leaks, with its independent
unchanged disk guard joined.

## Maintained interface inspection

Native DispatchMessage replaces its own API frame with WNDPROC arguments and
the original caller return word. The real x86 RET consequently resumes the
caller directly. `user_observe_end` describes the handler's disposition; it
cannot claim the guest callback returned. The existing public-consumer
observer already distinguishes the actual caller block/stack continuation
from both handler exit and POINT consumption.

`th_ret`, `th_ret_imm` and the fused stack-return path update EIP/ESP and
contain diagnostic return hooks. `thread_return_record` recognizes a
specifically armed thread-exit stack slot. `callback_feed_ret` recognizes
the retained multimedia continuation while multimedia callback depth is
nonzero. Neither exposes a general USER cursor-consumer-completion event.
Extending a RET hook would expose another return event; it would still need
an independently justified association with completed consumer work.

GetCursorPos writes a POINT and returns success. Its destination storage
belongs to the application, which may stage, transform, forward or defer
that value. Its native API return does not describe the later application's
authoritative cursor state. `input_consumed` confirms guarded message/API
delivery, including separate native modal fences; it does not acknowledge
this later cursor consumer. `guest-rpc.js` preserves the order of existing
`input_pump_idle` notifications without inventing one. The renderer's native
completion still requires the correct memory, owner thread, live visible
window object and window generation.

## Precise remaining boundary

An authentic invocation-owned return can be observed diagnostically through
the real x86 execution, with nesting and lifetime association. The unresolved
boundary is the later application's semantic commit of cursor-consumer work
for the originating move. The paired programs deliberately place that commit
on opposite sides of otherwise identical observable return/API histories.
Adding a general USER RET notification, or following a sampling caller to an
arbitrary helper RET, would not distinguish these cases.

None of the inspected maintained public interfaces supplies an acknowledgement
whose contract guarantees that later commit. This is a finite counterexample
to the inspected return/sample association, not a claim that every possible
future generic contract is impossible. A future repair needs a separately
justified public completion contract, including move identity and live memory,
thread and window-generation ownership. More timer counts, elapsed time,
POINT reads or arbitrary returned frames cannot fill that missing contract.
No guessed rule, private game-PC predicate or synthetic idle is committed.

## Qualification and closure

No maintained emulator, recorder or tracked test change is made. There is
no oldFAIL/newPASS repair claim. A fresh compile verifies the before/actual
read/after hashes of all 152 compiler inputs and the compiler fingerprint;
all 96 original registered media paths pass SHA-256 and size verification.
The initial named module was freshly produced, despite matching the prior
task's SHA, and was never executed. A concurrent Warcraft CRT repair later
changed an input. Preflight refused that old source identity; following the
source owner's stable-input acknowledgement, a second fresh compile repeated
the complete 152-input/actual-read/after and 96-media proof. Only that second
module is used for the paired and focused runtime checks. Actual fixture
runtime reads, including process IDs and source/module hashes, are recorded
separately. Original media verification is not original execution.

The first native queue closes 143/no leaks before admission when its
independent unchanged 1.7 GB disk guard observes 1,696,620,544 free bytes.
There is no guest, module read or endpoint in that scope. Its outer wrapper
incorrectly exits zero because its final guard-exit listener was installed
after the guard exited; the native receipt and explicit correction are
authoritative. The helper now registers the exit promise before waiting.
A premature board admission line following a failed source-pin assertion is
also explicitly corrected; no native scope started from that refusal.
After external closed-artifact compression/deduplication restores headroom,
the separately named four-scope pair/focused run closes 0/no leaks. Its
watcher and independent disk guard are joined. No closed endpoint is contacted.

The first full locked build fails on another worker's raw-region literals
in its new recorder fixture. That owner corrects its file; a separate full
locked build passes. Both scopes and the earlier failure log are retained.
Neither failure is an emulator compatibility result. A third full locked
build passes on the current CRT source and its canonical module is byte-equal
to the second fresh compile's unnamed module. It is separately identified
rather than relabeling the earlier build.

Ordinary Coastal villager selection and responding movement remain
unqualified. No fresh original game run, S/A/C/R, endpoint-state comparison,
tiny strict FULL replay or complete ten-guest-second capsule is claimed.
AoE II preparation remains excluded; no canonical recipe or quiet queue is
promoted. There are no ops-box benchmark numbers, benchmark boxes or public
deployment. Box ID/state/expiry/create/delete/stop receipt are all null.
