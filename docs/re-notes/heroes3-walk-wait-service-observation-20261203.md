# Heroes III walk wait-service observation, 2026-12-03

For **T-44b9e20f-570d-4c4c-b6f4-10e49c062790**, one fresh original route
visibly moved Orrin south. Runtime findings distinguish actual callers and
already-due wait entries from statically possible service work. **Ordered
helper entry/return/nesting during the walk remains UNKNOWN:** the maintained
observer exhausted its process-wide 256-record cap before its first sampled
walk substep. This is a positive coverage blocker, not proof of no calls and
not completion of the owner's separate quiet-browser same-build comparison.

Evidence: `scratch/runs/20261203-heroes3-walk-wait-service-observation/`.
`runtime-findings.json`, the two generation reports and `probe-sites*.json`
give exact operands, specifications and coverage. `analyze.cjs` checks them
against the raw control replies. Only this note changes in Git; the shared
game index is left to its current owner.

This is original guest disassembly/input observation for Windows 98 emulator
compatibility/performance engineering, not security work. No guest write,
forced call, patched save, synthetic progress or new static callgraph work
was used. There was no browser, WARP/replay, performance A/B, local timing
measurement, download, Boat box or worker launch.

## Route, build and actual inputs

The Dashboard request, H3 base note, clock-dependency diagnosis, static
wait-service note and successful **a2b2231c** movement route were read. The
later successful **6de1b0** quiet replay batch supersedes the older
build/data refusals; those refusals were not repeated as prerequisites.
The ordinary held-input schedule is transcribed from the existing
`20261203-heroes3-movement-producer-preflight-fix/fresh-capture-recipe.json`.
Its character-panel detour and chest interaction are preserved. No snapshot
was loaded, so no historical snapshot compatibility override was needed.

The current ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed,
and the build lock was released before gameplay. Maintained
`test-eip-entry-observer.js` passed eight fixture groups (optional actual-WASM
fixture not requested), `test-value-probe-ordered.cjs` passed eight checks,
and `test-control-session.js` passed its framing/lifecycle/deadline controls.
No shared source or tracked test was edited.

Qualified Node **24.18.1**, libuv **1.52.1**, null `NODE_OPTIONS`, and maintained
`callerClockDomain()` were recorded. Procfs identifies that exact Node binary
for the CLI child. The canonical module was used in place:
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Maintained build provenance passed at admission and postflight; compiler facts
retain the 152 compiler-input identities. All **24 original H3 media files**
and the **27 CLI-mounted standard inputs** passed postflight identity checks.
Optional absent `stdole32.tlb` is unselected under the actual CLI rule; no
repair/download followed. Existing `shell32.dll`/`ole32.dll` fallback warnings
remain in stderr, without being relabeled as observed gameplay failures.

The run used 800×600, batch size 200,000, one cooperative thread slice,
100 guest milliseconds per batch, frozen stdin control, and the ordinary
scheduled paired buttons/keys. `command.json` retains the exact invocation.
Before **5681**, intermediate **5726/5781**, and after **5965** images were
personally inspected. Orrin changes position relative to the castle and
terrain, revealing southern coastline, a chest and creatures; this is travel
with camera following, not a camera-only pan. Gold remains **21,500** across
the before/after walk. No combat, reward increment or audio acceptance follows.

## Ordered observations and their hard boundary

Generation 1 was armed at frozen boundary **5711**, before the second
destination press. At boundaries 5712 and 5716 its reports contain no callbacks.
By boundary **5726**, it reports **389 observations, 256 retained, 133
suppressed**. Its walk-start `0x474850` and wait-entry `0x4d2290` histograms
still have zero samples there. Consequently every retained ordered tuple
precedes the first sampled walk substep; no retained record is a video-helper
entry or return. Zero samples do not establish nonexecution.

The first retained sequence is concrete periodic service:

| Sequence/site | Copied runtime values |
| --- | --- |
| 1, `0x4c8650` | ESP `0x074fc5b8`, caller return `0x40e496`; guard `[0x5fcb34]=0`; palette deadline `0x8cc5d`, 60-clock deadline `0x8cc14`; mode 0, palette enable byte 1; cursor object `0x088f0b50`, `+0x74=0`, `+0x4c=1`; cursor deadlines `0x8cbf4/0x8cbf7`, init byte 3. |
| 2, `0x4e397d` | ESP `0x074fc58c`, now EAX `0x8cfdc`, old 33-clock deadline EDI `0x8cbf4`, same cursor object; periodic guard now 1. |
| 3, `0x4e3a71` | Same ESP/object, now `0x8cfde`, old 100-clock deadline `0x8cbf7`, periodic guard 1. |
| 4, `0x4c867e` | ESP `0x074fc5b4`, saved caller `0x40e496`, now `0x8cfe0`, old palette deadline ESI `0x8cc5d`, enable 1, periodic guard 1. |
| 5, `0x4c87d9` | Same ESP/caller, now `0x8cfe2`, old 60-clock deadline `0x8cc14`; `[0x5faacc]=[0x5fcb08]=[0x5ffc80]=0`, `[0x5ff970]=0x009e62b4`. |

These are positive ordered entries at the actual comparison operands, not
histogram reconstruction. The first four comparisons are signed due. Later
retained tuples include early comparisons: among the 51 retained samples at
each gate, cursor33 is due/early **4/47**, cursor100 **2/49**, palette **1/50**,
and the 60-clock gate **2/49**. These counts describe the retained stream only;
they do not measure cadence, time share or work duration. The 52 retained
periodic entries have callers `0x40e496` (one) and `0x58cf97` (51).
Caller interiors were not newly mapped.

The observed stack changes and known direct call edges support nesting of
these gate observations within periodic service. They do **not** provide a
complete helper entry/return pair. In particular, configured `0x4c8804` is
not sampled: a count probe observes block entries, and configuring a ret
instruction does not force the ordinary fall-through path to start a block
there. The early-guard branch can target that address, but no such entry was
sampled. This is an observer limitation, not a demonstrated instrumentation
defect justifying a source change.

## Actual walk window: caller-specific histograms, not ordered pairs

Generation 1 continued through boundary **5781**: **3,683 observations**, of
which **3,427 suppressed**. It sampled five walk starts, four walk-origin wait
entries and four walk wait-return sites. All four sampled wait callers are
`0x4748f7`; the wait-loop helper continuations have no samples.

Within the same process, generation 2 rearmed after 5781 with initial
wait-clock and exit probes, then stopped at **5965**. This replaced histograms
and **did not replenish the ordered budget**. It added **15,035 observations**;
final total **18,718**, retained **256**, suppressed **18,462**. Retained tuples
remain byte-for-byte identical generation-1 copies; none belongs to generation
2. There was no reset/bypass, second game run or attempt to claim order from
histogram sorting.

Generation 2 positively sampled **14** wait entries with caller `0x4748f7`,
ESP `0x074fc444`, deadline ECX and both outer guards zero. Its **14** initial
clock-return tuples at `0x4d22a0` all have ESP `0x074fc420`, saved caller
`0x4748f7`, and signed `EAX-deadline >= 0`. For example, EAX is `0x8ea6b`,
ESI and `[esp+4]` both `0x8e651`. The original verified branch therefore
selects the already-due exit for those sampled operands, before the service
loop. Fourteen `0x4d2361` exit-site tuples have nonnegative subtraction
results; their stack/caller/unique deadline and subtraction bins agree with
the initial-clock bins. Fourteen `0x4748f7` caller-return hits were sampled.
This is a histogram consistency check and source-based branch inference,
**not an authenticated ordered call pairing**, nor a duration measurement.

Actual helper attribution is more informative than aggregate counts:

| Sampled caller return | Generation 1 periodic entries | Generation 2 periodic entries |
| --- | ---: | ---: |
| `0x5903e0`, screen-update first call | 9 | 32 |
| `0x59044b`, screen-update second call | 9 | 32 |
| `0x58cf97` | 700 | 2870 |
| `0x40e496` | 6 | 20 |
| `0x40e098` | 6 | 20 |
| `0x4c78f0` | 2 | 12 |

The screen-update caller identities use the existing bounded
`screen-rectangle.asm`, not a new callgraph search. All sampled periodic-entry
guards are zero; copied gate tuples retain the guard set to 1. No sampled
periodic entry has the wait-loop caller `0x4d234f`. There are **5/18** sampled
video entries in generations 1/2, all caller `0x4d1e92`, outer guard zero,
both Smacker handles zero, both Bink handles zero, and both family inhibit
DWORDs zero. Video ret-site histogram samples have matching caller/ESP/zero
guard bins; they are not ordered pairs. No sampled video entry has wait-loop
caller `0x4d2343`. Neither helper's aggregate is attributed to the wait.

No positive Sleep observation was obtained. Generation 1 probed the valid
`0x530230` argument-preparation block and `0x530238` call-return landing;
`0x530232` itself is an interior instruction. Generation 2 retained the return
probe. Recursive wait would be identified by a sampled `0x4d2290` caller
`0x590aab`, identifying the reached original `0x590aa6` call edge; generation
1 also probed its return. None was sampled. Both outcomes remain **UNKNOWN
outside this limited coverage**, not proven absent. Generation-2 loop clock
`0x4d2355` and both helper continuations have no samples. No indirect dispatch
target was observed at its dispatch boundary, so none was newly resolved.

## Coverage, provenance and closure

The observer is the maintained synchronous main-instance ValueProbe, not a
cooperative-thread/Worker stream. Getter observations at arm and boundaries
5716/5781/5965 give guest TID **1**; there is **no per-tuple TID or immutable
call token**. Raw tuple sequence/spec/generation/slot/EIP and copied scalars
are retained; all 256 retained tuples have matching configured/observed EIP
and readable values. No thread-authentication or TICK/RPC join is invented.
Interiors, middleware, other instances and suppressed records remain unknown.
The ordinary probe changes execution fast paths, so these observations cannot
qualify uninstrumented browser behavior or an optimization.

The bounded source pins and module/media/standard inputs agree at postflight.
Git identity, relevant binary diff, the untracked runtime-file patch and
compiler facts provide recovery. They are **not a complete actual runtime-read
journal or an exclusive source lease**; an edit/read/revert detector was not
installed. One postflight evidence script initially failed to parse because
`const module` collided with the CJS binding. That was corrected to
`modulePin`; only postflight reran, with no endpoint contact or game restart.
Its tracked-PID field was also corrected to use the receipt's actual `tracked`
array before the final all-PID check.

One free weight-1 slot **2** contained the entire gameplay scope, with no slot
queue. Action/ACK/quit bounds were 1900/180/90 seconds, CLI bound 2000,
native game/cleanup 2100/2130, outer/cleanup 2160/2190; each step was at most
2000 batches and the controller admitted at most 250 requests. Observer output
was bounded at 8 MB, with few named captures and no broad API trace. Incidental
CLI throughput summaries were discarded by the task-owned console filter;
no timing/performance flags or analysis were used. Native disk sampling stayed
at least **6,836,928,512 bytes free**, above the 6 GB guard.

All **27 requests have matching ACKs**. Scheduled mouse/key pairs balance.
Quit ACK, stdin finish, CLI exit/close 0 with both EOFs, and native game/outer
exit 0 with `leaked:false` are actually recorded. All 56 recorded build/game/
outer PIDs are absent; slot-release receipt and a free-slot probe pass.
The board watcher is stopped before sealing. No closed endpoint was contacted.
No remote box exists: ID/state/expiry/create/delete/stop receipt are all null.

Only this ready note is explicitly committed and immediately strict-SSH
pulled/pushed. Small evidence `result.json` is sealed last. The remaining
question is specifically **ordered wait-service entry/return/nesting during
the walk**; this run supplies a precise maintained-observer blocker and the
positive runtime findings above, without restarting the task or closing the
owner's quiet-browser comparison.
