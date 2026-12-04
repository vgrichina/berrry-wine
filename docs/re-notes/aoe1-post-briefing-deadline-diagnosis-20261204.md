# AoE I post-briefing ACK deadline: retained-evidence diagnosis, 2026-12-04

**No emulator defect or timing repair is established.** The surviving report
says a single post-briefing `step:450` exceeded the old controller's 30-second
ACK deadline, with last ACK batch 1260 and shutdown batch 1538. CLI close 0
does not establish step completion, successful briefing dismissal, world
readiness, or a Granary order. This is original-game compatibility engineering
on the Windows 98 WebAssembly emulator; all proposed input is ordinary guest
control, not real-user input capture.

Evidence for this read-only investigation is in
`scratch/runs/20261204-aoe1-post-briefing-deadline-diagnosis/`.
No game, WASM, build, browser, capture, media copy, disassembly, worker, benchmark
or Boat execution occurred. No production or maintained-test file was edited.
No run-local controller or fake-child experiment was needed or created.

## Surviving records and missing witnesses

The inspected predecessor is
`scratch/runs/20261202-aoe1-current-granary-construction/`.
Its surviving `controller.cjs`, `request.cjs`, `route.config.cjs`, `slot.cjs`,
`locked.cjs`, `result.json`, `RECOVERY.md` and `06-briefing.png` establish
controller configuration and the retained report's claims. I viewed the full
PNG: it shows the Homelands briefing, with the bottom OK button; it is not a
world frame. No coordinates from it are an automated future input plan.

The raw `commands.ndjson`, requests/replies (including request 7 and reply 6),
stdout/stderr, ready/command records, game/controller/slot/scope/launch closure
records and both native receipts are now absent. The native directories are
empty. The old result lists these artifacts but their listing is not their
contents. `audit.json` records exact relevant presence and hashes. The older
note and result agree on the following **reported**, not newly reconstructed,
observations:

| Record claim | Limit of inference |
|---|---|
| Briefing at 1230; balanced OK edges acknowledged through 1260 | A frozen input ACK can mean queued, not guest consumption or completed wndproc. Raw per-command replies are unavailable. |
| One `step:450`, then controller ACK timeout | No exact send, admission, progress, ACK emission/arrival or timeout-fire timestamp survives. |
| Final batch 1538 | Numerically 278 above 1260; no timed sample assigns those batches to the 30-second interval or excludes shutdown progress. No throughput can be computed. |
| CLI code 0, signal null, both EOFs; wrappers 1; native noLeaks; PIDs absent | Reported scope closure, not ordinary quit or successful command completion. No fresh process inspection was performed. |
| Controller sent one SIGTERM; no explicit quit ACK or stdin end | Controller catch is a plausible documented path. Missing logs/receipts prevent independent attribution of actual signal sender, time or competing trigger. |

Final game state, partial command delivery/consumption, construction, deadlock,
input failure and any exact signal attribution remain **UNKNOWN**. No late ACK
is retained. No stale endpoint was contacted. The old scope remains closed.

The exact missing causal witness is the correlated raw command ID and payload,
send/write callback timestamp, CLI command admission and batch-progress samples,
ACK write/arrival timestamp (or their explicit absence until closure), timeout
fire timestamp, signal log, child exit plus close/EOF records, and native
deadline/termination-reason receipts. Recover those original records read-only
if available; do not reconstruct timestamps from file mtimes, totals or summary
start/finish times. A fake child cannot recover them.

## Old controller versus current helper

The old controller called `startControlSession` without a helper deadline and
wrapped each `s.send(c)` in a `Promise.race` with `setTimeout(...,30000)`.
That is a whole-command ACK deadline independent of progress, not an idle
progress deadline. Losing the race did not cancel the helper's pending request
or retract the CLI's step credits. Its catch set failure and signaled the child,
then awaited close. It logged replies only on success. A timer cannot preempt
synchronous controller JS, and the old race did not check elapsed time at reply
settlement; without timestamps its precise ordering is not recoverable.

The helper at recorded source HEAD
`0405364619a16e904302f47a16a6ea99f7415812` had no `ackTimeoutMs` support.
That Git version is context, not proof of the exact old loaded helper: the
old run reported dirty source patches/pins which are also unavailable here.
The surviving controller source does directly establish its outer timer.

Current `test/control-session.js` accepts **opt-in** `ackTimeoutMs`; omission
still allows an unbounded wait. It measures each request from admission using
`performance.now()`, checks the oldest outstanding deadline at admission and
settlement boundaries, and makes `CONTROL_ACK_TIMEOUT` terminal for all pending
requests. Progress does not renew it, and a late reply cannot revive the
session. It does not kill the child. After failure, the owner must close its
native scope, not retry commands or attempt a compensating quit over that
retired session. Its timers still cannot preempt synchronous JS.

The helper guards new sends using child exitCode/signalCode but settles pending
work on **close** so final stdout replies can drain. A future controller must
retire *new work* at observed child **exit**, while retaining listeners through
close/EOF and recording any final ACK. Do not equate helper `exited` with the
OS exit event: that promise resolves on close. The old controller set its
terminal flag only on close; idle request-file polling could continue between
exit and close (and while waiting after a normal exit with no new request).
Its send guard reduced admission risk but was not immediate loop retirement.

The CLI resolves a step only when `finishPreviousControlBatch` has counted all
requested batches. In frozen mode ordinary input replies can mean **queued**;
an acknowledged subsequent step is needed to advance consumption, and even
that is not a gameplay assertion. The `stepping.progress` comment concerns the
HTTP control server's renewable inactivity timeout. This run used stdin, whose
ordinary command chain waits for the full step then writes `[ctl]`. The HTTP
server's progress rule does not override the old controller's outer 30 seconds.

## Deadline precedence

| Layer | Old configured semantics | What is actually known |
|---|---|---|
| Controller command | 30 s whole ACK race per send | Report says this failed; no raw timing witness. |
| Request-file caller | 32 s for a whole request's reply file | Starts on file publication; may cover many commands/inspection gaps. It does not cancel the controller or CLI. Not a 32 s allowance per command. |
| Controller autoquit | 340 s after successful startup ping | Separate timer may send while another command is pending; not guaranteed to preempt synchronous work or finish quit. |
| CLI | 350 s in-process guard; 16,000 absolute batch ceiling | Frozen parked time extends `deadlineMs`; checks between batches cannot preempt one long batch. Current code and recorded Git version both show this. |
| Native game and queue | Absolute epoch now+370 s; cleanup now+380 s, evaluated when config is required | Each process can require config at a different time. Missing native receipts mean exact epochs, actual trigger and cross-layer ordering are UNKNOWN. |

These are different origins and clocks, not a universal 30 < 32 < 340 < 350
precedence proof. The old result's entire reported interval is shorter than
the long configured limits, which is consistent with the controller account;
it does not replace their missing runtime receipts. `native-supervise.cjs`
currently terminates the owned group/known descendants on its elapsed deadline
and bounds escalation/cleanup. It supplies containment, not a command ACK.

## One next task, prepared only: briefing to world readiness and ONE Granary order

**Not dispatched or executed; prerequisite-blocked.** Continue from a verified
production full-state snapshot at the visible Homelands briefing (or an
equivalently evidenced post-OK parked boundary), with no held or queued input.
No `.wasnap` is retained in the inspected run. Its PNG and `current.wasm`
cannot recreate live state; the old failed process cannot be adopted. Do not
substitute an imported game save, historical module, blind batch replay or a
fresh-boot long route. If a compatible snapshot cannot be supplied, stop and
report that missing prerequisite; obtaining one is separately authorized work.

Before a later authorization launches anything, verify the registered original
`aoe1` executable and complete declared asset/support manifest by path, size
and SHA-256, with a recovery recipe and no media modification. The old report
names 129 assets / 47,069,189 bytes but the manifest itself is missing, so its
hash alone cannot verify today's installation. Preserve original campaign
selection and settings. Verify the snapshot container/digests, META app,
execution fingerprint, exact canonical WASM identity, clock/tick, 640×480
software rendering, cooperative 512 MiB mode and every required host-part
schema/version against the intended production loader. Require production
restore acceptance and its established exact-restore verification evidence.
No fingerprint/schema bypass, compatibility assumption, wrapper substitution
or source change. A refusal ends this task. The old run's batch clock/50 ms
must be explicit if that is the snapshot configuration; current service-clock
defaults are not interchangeable. No snapshot compatibility is claimed here.

Use the existing current `startControlSession` with `ackTimeoutMs:30000`, and
`tools/native-supervise.cjs` / `tools/route-scope.cjs`. Only a new run-local
controller may compose these helpers after prerequisites and authorization;
do not patch production or reuse the old file-polling controller unchanged.
The following finite choices are bounds, not claims about game speed:

1. Prearm one immutable monotonic controller elapsed limit of **150 s** from
   child spawn, including frozen inspection and human think-time. Use a single
   native epoch deadline at launch **+170 s**, cleanup **+180 s**, grace at most
   5 s; pass those same values into both wrapper layers. CLI `--max-seconds=120`
   is secondary. Independently supervised elapsed deadlines must survive a
   blocked controller; no timer reset on replies, inspection or progress.
   Preserve >6 GB free disk and the required weighted emulator slot.
2. Observe child exit immediately: stop admitting commands, cancel idle polling
   and timers, record exit, then drain final ACKs/stdout/stderr through close
   and both EOFs. A missing ACK, unexpected exit, deadline or scope failure
   closes the task as UNKNOWN with native receipts; no retries, restart or
   stale endpoint contact. No second command while any ACK is pending.
3. After successful restore, ping and capture the full parked state. Inspect
   only with no queued or held input and no outstanding command. If the briefing
   is still present, identify its actual OK button visually, send ordinary
   `mousemove:X:Y`, then `step:1`, then one `click:X:Y`, then `step:1`.
   If already past OK, do not click again. The AoE notes establish that its
   hover state matters: move onto each later click target and acknowledge a
   small step before clicking; do not assume click coordinates update hover.
   Reuse the CLI's existing balanced click action (renderer down/up in one
   action). Use no separate held mousedown, drag, key chord or arrow gesture.
   The queued ACK alone does not establish click consumption.
4. Advance sequentially in steps **at most 8**, at most **64 such readiness
   steps / 512 batches**, capturing after each completed small step or at an
   earlier apparent world transition. Log command IDs, monotonic send/reply
   times, returned batch/ran and child state. The independent elapsed guard
   also bounds each human inspection. Stop if readiness is not established
   within either bound; never extrapolate from batch 1538.
5. World readiness requires a personally viewed full world/HUD, current food
   and wood, Stone Age context and an identifiable available villager. Select
   that observed villager using hover then one balanced click, advance at most 8, inspect
   its panel. Open the visually identified basic Build menu. Hover candidate
   icons with ordinary `mousemove`, each followed by a small acknowledged step.
   Require **Build Granary (G), Wood: 120** and current wood >=120. No inherited
   coordinates, hotkey guess or historical 250/220 stock assumption. Permit
   at most **16** such pre-placement click/hover commands and **128 batches**.
6. Select Granary once, move to one visually identified revealed empty site,
   step and inspect the valid preview with all buttons up. If the preview is
   invalid or ambiguous, stop without placing; no search loop. Send exactly
   **one** balanced placement click, then small sequential steps, at most
   **16 × 8 = 128** further batches. Capture the stock delta, foundation and
   villager Builder panel. Expected wood consequence is observed W -> W-120,
   not a fabricated 220 ->100 or 250 ->130. Do not place a second building if
   evidence is ambiguous. Granary completion is outside this one-order task.
7. Normal success or bounded no-progress uses one sequential quit only when
   the session is healthy and idle, then stdin end/finish, exit, close, both
   EOFs and native cleanup receipts. A terminal ACK failure uses scope teardown
   instead. Record all ceilings, all pending commands and any unresolved input
   state. No human inspection while held input is pending; if a balanced
   action fails mid-execution, close the scope without inspecting or retrying.

The total post-restore execution ceiling is **770 batches** (two initial
briefing hover/consumption batches + 512 readiness + 128 UI + 128 post-placement),
with no fresh-boot budget hidden in it. Set the CLI's absolute `--max-batches`
from the verified restored batch plus that allowance using its loop-top
semantics, and enforce the controller's own counted allowance too. Captures,
ping, quit and any restore calls are also bounded by the same elapsed/ACK
limits. Every queued input must receive its small step before another input
or inspection. Balanced click behavior is existing code, not proof that AoE
will accept it; failure ends this bounded task.

The displayed objective requires **two different eligible Stone Age building
types and 500 food; houses are excluded**. One Granary order is progress only.
No victory predicate, research start/completion or construction success is
claimed. The exact missing raw timing witness and compatible production
snapshot are the stopping boundary, not a reason for speculative repair.
