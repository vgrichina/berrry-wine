# LF2: guard-consuming decisions and completed original work (2026-12-25)

**Continuous observation of every guard write is not necessary to prove the
game's completed work. Complete synchronous provenance of the decisions that
consume those guards, the work they permit, the original return, and the match
epoch is sufficient. The current ten-site collector does not provide that
certificate. Qualified runtime updates remain 0.**

This resolves a distinction in the [collector report](lf2-normal-observer-light-20261225.md),
[completion contract](lf2-completion-light-20261225.md), and
[round-clock note](lf2-round-clock-semantics-20261225.md). Their literal
“zero throughout the invocation” assertion is stronger than “the original
ordinary work completed without an excluded consuming decision.” The latter is
the appropriate completed-work predicate; they are **not equivalent assertions
about flag history**. Nothing in this task changes the former tests, collector,
qualified counter, or historical outcomes.

Evidence is `scratch/runs/P1-lf2-guard-decision-light-20261225/` (`D`). This is
original guest Windows 98 emulator compatibility analysis, not real-user capture
or security research. Only static original-byte/CFG analysis and offline decision
evaluation ran. No LF2 process, Wasm instance, native fixture, Chrome, WARP,
capture, benchmark, or box ran. No maintained core or Disciples producer file
was edited. The task owns only D and this report.

## Original inputs and bounded scope

The original is
`test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe`,
3,829,760 bytes, SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
All addresses below are original PE VAs. No executable or asset was copied.

The scope is one bounded invocation of `41d690` from the original
`424df7` CALL, in an already initialized ordinary combat epoch, ending through
`424083` RET 4 at `424dfc`. The actual receiver, mode, roster, thread,
stack, epoch and eligibility must be established by the future producer;
this task does not assert an initialized game was observed. Entry ESP S,
working ESP `alignDown(S-4,8)-58c`, and final ESP S+8 retain their existing
meaning. Actual actor occupancy, frame and interaction conditions may legitimately
cause no motion, no candidate, or no damage in a completed invocation.

`inspect.cjs` verifies the retained 6,515 parent instructions against the pinned
original and verifies the selected predecessor callee CFG bytes. It newly follows
reachable local CFGs for `41bb20` (90 instructions, no calls), `41bc70`
(215 instructions, two calls), and `4341f0` (1,292 instructions, 29 calls).
Their returns and every unresolved call boundary are retained. The selected
local CFGs have no unresolved indirect jumps. Calls are **may-return edges** in
this static graph; that abstraction does not certify their contents, callbacks,
termination, or normal return at runtime.

## Consumers that the ten-site sequence does not cover

The actual source contains guard consumers inside helpers and later parent work.
The following branches are concrete work gates, not just rendering counters.
Each occurrence needs its own invocation/call/iteration provenance; a single
sample per helper is insufficient.

| Original call path or site | Original consuming decision and its effect |
| --- | --- |
| `41f769 → 41bc70`, **before** `420327` | `41bf49/41bf52` permit or skip `4063b0` at `41bf61`; `41bf84/41bf93` permit or skip `4030c0` at `41bfa0`. Both use pause/single-step. Actual actor/definition conditions determine whether either gate is reached. |
| `42109c → 41a630` and `42144a → 41a630` | `41a770/41a77f` can divert to `41a9e5` instead of `41a78b`. The permitted region includes conditional actor `+2fc` decrement at `41a7ad` and further linked-actor/resource work. `41ae27` can still return after the diversion. |
| `421119` or `4213d2 → 42c370` | `42f011/42f020` can skip `42f028..42f03b` by branching to `42f042`. The skipped region selects a linked actor and adds 11 to `+348`. Either permitted consumer return (`42f46c`, `42f505`) remains valid; a helper return alone does not distinguish this skip. |
| `42195c/421964` | Can skip `42196c/42196d`, the conditional increment/store to actor `+2fc`. |
| `421995/42199d` | Can bypass the region beginning `4219a9`, including `+2fc` subtraction at `4219d3`, through `421a3a`. |
| `421a77/421a7f` | Can skip recovery work beginning `421a87`, including store to `+308` at `421ad6`, by reaching `421adc`. |
| `423991/423999` | Can bypass the clock advance at `4239a1`. This remains a clock cross-check, not the completed-work event. |

The usual pair is “pause differs from the compared value → work; otherwise
single-step equals the compared value → work.” In the helpers and late clock
the compared value is the source's 1. The parent resource sites compare the
**live EDX**; the future producer must retain the actual operand/branch, not
assume EDX=1 from an unrelated observation. Zero pause and zero single-step
satisfy the ordinary work arm in either comparison case. Pause=1/step=1 may
also permit work, but is still excluded single-step, not ordinary combat.

`contract.cjs` evaluates 32 short, pinned-original decision slices offline:
pause/step 0/0, 1/0, 1/1 and 2/0 at these eight gates. It proves which local
work arm the original comparisons select. The 1/0 cases concretely skip the
named work when the compared operand is 1. These are source-valued controls,
**not an original execution showing that an original writer produced those
values between collector sites**. No such gameplay counterexample is claimed.

## Loading, pause, menu, ending and reset remain exclusions

The original loading decision at `41d70c` must take the non-initialization arm;
loading must be zero at `4210a1`. Loading 2 executes `4210aa` (clear to zero)
and `4210b4` (jump to `4210c4`), skipping `4210bf → 41b910`. The normal
call returns at `41ba68`. The existing committed helper-return provenance is
therefore necessary; a post-join scalar cannot replace it.

Context-state provenance is also original, not just a collector convention.
`4397ad/4397b3` supplies receiver `44e328` to `424d60`; `424d7f` saves it in
EDI and `424d8a` reads `[EDI]`. After the state-1 test, `424de8` requires
the loaded state 2 before `424df7` calls `41d690` with that receiver in ECX.
The separate initialization arm writes state 2 at `424dca` and exits through
`427f70`, without invoking the match body in that same arm. Constructor
`41bfc0` writes state 0 through its actual receiver at `41bfcd` and clears
100 dwords beginning at receiver+4. An unexpected constructor/reinitialization
is an epoch exclusion, not an innocuous opaque return. These pointer-relative
state stores are another reason literal global-address scans are insufficient.

`420327..4203e2` resets single-step at `420337`, converts pause 2 to the
single-step arm through `42033f/420344/420349`, or enters the paused-render
arm `420368` and returns at `4203d9`. Other paths clear pause at `4203dc`.
Source branch provenance and the input values reject both F2 and pause even
when they later share a join or clear a flag. The named earlier input decisions
that request ending/menu/reset must also be recorded or excluded, not excused
because a later flag is zero.

Screen `445994` is loaded at `4208b3`; `4208bb` diverts to `424086` and
the separate menu return `42415d`. Menu/debug `448028` is consumed at
`42035c` and `42371c`; pause is also formatted at `4237e8` in the debug arm.
The debug formatting read is not an actor gate, but a normal scope can simply
reject that arm and retain the evidence. Initialization reads of `448028` in
`4394f0` are outside the bounded match body; an unexpected call there is not
silently treated as harmless.

Ending is not consumed only at `423987`. Parent reads at `420485`,
`4204aa`, `420542`, `42056b`, the normal screen decision and the later
ending-derived comparisons control ending progression and actor processing.
Writes at `4204b3/420550`, `42058a`, `420876/420887/4208a1/4208a8` and
`42093f` must be attributed to their actual branches and excluded when they
enter ending/screen/reset behavior. Sampling zero at the late gate alone is
insufficient. At `423987`, ending >=100 bypasses the clock via `4239bf`;
`4239bc` remains rejected as an event marker.

The stage call at `42147a → 4341f0` receives **the address** of screen
(`421472` pushes `445994`). Its `435569/43556c` path writes 300 through
that argument. This is a real alias writer; a literal-address store census
would miss it. It also consumes ending at `434a90/434aa9`, and its transition
path clears ending at `434dd5`, resets the original timer at `434e84`, and
can rebuild stage state. These paths require exclusion/epoch provenance even
if the numeric timer was zero before and after the reset.

The original literal timer stores also include reset sites `42b84f`, `42c110`,
`431517`, `4335b4` and `437ac6`, besides `434e84`; `4239b6` is the parent
wrap store. `contract.cjs` checks their actual bytes. This is a list of concrete
reset exclusions, **not an alias-complete epoch proof or a claim that every
site is reachable inside an ordinary invocation**. An original reset/reinit
path must invalidate the epoch even when its stored value equals the old value.
It can be detected through its committed original control path/cutpoint;
universal interception of all stores is not required for that detection.

## What a transient value does and does not prove

The original's 24 literal pause references put its literal pause writers in
the parent input/pause prefix, through `4203dc`. No new original late pause
writer has been established by the authored fixture. Literal scanning is only
discovery: aliases, pointer arguments, callbacks and other modules are not
excluded by this count. In particular, heuristic xref “store” classifications
are not trusted as instruction semantics.

`prefix-path.cjs` supplies an additional original-byte example, with explicit
limits. In its call-free local input prefix, mode field 0 and two input bytes
set to 100 select original ending writes `41f836: 350`, then `41f953: 0`.
There is **no ending read between them**. This 53-instruction offline path
valuation is not an initialized gameplay witness. The second input also changes
`448008/448064` and other counters, so it is not a same-work control or proof
that the whole invocation is ordinary. A proper ordinary-input/reset decision
certificate rejects these control requests. It illustrates why “a flag was
transiently nonzero” and “a consuming decision skipped actor work” are different
facts, without assuming the other input effects are harmless.

The predecessor's retained actual authored-x86 witness remains exactly as it
was: pause witness 1, final pause 0, paired candidates 1, qualified updates 0,
coverage gap 1. That proves the ten samples cannot establish a continuous-zero
history. Its code was authored to write/read/clear pause between sites; it is
not the pinned original actor/update path. It is not evidence that an original
consumer skipped work, and it is not promoted by this report. Original-code
identity, missing consumer/call/epoch coverage, and the producer's hard zero
still prevent acceptance. No assertions were weakened or rerun to pass it.

## Equivalent completed-work predicate and direct implementation step

For the bounded original path, use the following certificate instead of an
unnecessary universal write-history assertion:

1. Bind the pinned original code and initialized match/roster/mode to the actual
   owning instance/thread and monotonically identified match epoch. Pair the
   original entry CALL, every relevant helper invocation and return, and final
   committed `424083 → 424dfc` RET 4 using actual stacks and receivers.
2. Observe each **executed** named guard load/compare and committed consuming
   branch synchronously, including the AI prefix, both preparation calls, every
   interaction-consumer occurrence, the later resource gates, loading and the
   ending/screen decisions above. Carry a loaded value's provenance through
   its use; a later memory read is not the value that an earlier branch consumed.
   Require ordinary zero guard values at these consumers, not merely a branch
   result that F2 could also take. Record the original work loops/continuations
   and actual helper returns, allowing the source's legitimate per-actor skips.
3. Reject initialization, pause/F2, menu, ending/reset requests and transition
   paths, reset/wrap, reentry, exceptions/nonlocal returns, changed owner/thread,
   missing/overflowed records, unsupported execution or unmatched transfers.
   Reset-to-zero occurrences are events; endpoint equality is insufficient.
4. Close the **read/call-path coverage** obligation. Every guard-consuming read,
   including a read through an alias, must have a known original consuming-site
   attribution or invalidate the whole window. Every executed opaque/indirect
   call must have validated target/body/return and callback provenance for this
   scope, or remain disqualifying. The selected direct-call CFG alone does not
   discharge this obligation. Do not mark an unexpanded call harmless because
   its continuation was seen. Reentry means more than another `41d690` entry:
   a callback that invokes reset or changes the epoch is also relevant.

The sufficiency argument is about original execution semantics: a guard value
can change these original decisions/work only when the game reads it, or when
an excluded control/reset/callback path changes the scope. With all such reads
and paths accounted for, the original allowed work and paired return prove
completion. A guard-only change restored between reads cannot by itself alter
that work. If it is consumed in an opaque callee, it is **not between all reads**;
item 4 catches it. If it resets actors/epoch without consuming a guard, item 3
and the call-path certificate catch it. Thus the certificate is equivalent to
completed ordinary work under the game's consuming decisions, not to the old
stronger claim that no guard ever changed. Missing coverage remains a failure,
not an assumption in this argument.

The next maintained implementation should extend the existing owning collector
with the **named consumer/branch events and repeated callee provenance first**,
plus original reset/transition cutpoints and an actual initialized epoch binding.
Its ten-row capacity cannot hold the conditional repeated consumer events.
Use a bounded event capacity and invalidate the whole declared window on loss;
do not infer an unexecuted conditional gate from an absent row without verified
path coverage. A narrow effective-address guard-read coverage fence can reject
unlisted alias consumers while the visited call closure is qualified. That is
a read/provenance seam, not an all-writes requirement. If a visited callee cannot
be qualified, keep its invocation unqualified and inspect that actual boundary;
do not add a blanket “all opaque calls safe” assumption.

The published `src/05d-lf2-normal.wat` still hard-returns qualified=0 and
gap=1; it has none of the newly identified consumer/reset sites. Its current
owning-CALL and three helper/final committed-RET facts remain useful and intact.
This task supplies the next contract, not its producer or original runtime
qualification. Owning-Worker execution-time bounds, original positive/negative
controls, normal-tier coverage and same-work observer-off/on cost remain future
requirements before measurement. No game/FPS/cap/overhead acceptance follows.

## Executable evidence and closure

Run only these light offline commands, replacing D with the evidence path:

```sh
node D/inspect.cjs
node D/contract.cjs
node D/prefix-path.cjs
node D/validate.cjs
```

The contract checks 34 exact anchors, 14 CFG assertions, six named interprocedural
paths, 32 original-slice cases, the six literal reset stores, and independent
`objdump` instruction boundaries in 23 bounded ranges. Retained listings are
reverified against the original rather than regenerated broadly. All scripts
are JavaScript; no module or guest runs. Three initially undersized bounds for
the stage CFG failed offline and are preserved; the final bound includes its
three original returns. Exploratory mid-instruction starts were discarded
and supply no evidence. No manual disk/session recovery occurred.

This docs-only task uses real byte/CFG/source/evidence checks, with no FULL build
required or claimed. Git identities, foreign diffs/hashes, exact own report
patch, publication and closure receipts are retained in D. Concurrent Disciples
source ownership is recorded separately from unchanged foreign files; none is
adopted. The finite owned watcher closes before sealing. ROOT guardian
3370277/start201240116 (expiry 11:12:42.043Z) and watchdog 94040 are read-only
checked and untouched. No box was created: box ID/state/expiry/stop receipt are
all null. Artifact hashes precede `result.json`, written last. Ownership is
released and this single-task worker stops.
