# Disciples Continue timing: retained trace and source attribution (6312)

The retained evidence locates the acceptance difference at delayed guest message
consumption, but does **not** identify the source change causing that delay. Both
mouse edges reach the current guest. Its down dispatch moves from batch 1515 to
1518, after the original release has already been scheduled. Added queue-status
clock reads are a specific source difference worth isolating, with a demonstrated
clock amplification mechanism; neither their responsibility for this game nor a
harmful uop regression is proved. No emulator repair is justified by these data.

This task concerns Windows 98 emulator compatibility. Input and guest API/source
inspection describe the emulated game, not host input capture or security work.

Evidence: `scratch/runs/disciples-input-timing-20261215T6312/`. The retained inputs
are the sealed [6292 recovery](disciples-baseline-recovery-6292-20261214.md),
especially healthy historical8/current8 and the immutable original-timing
current3 prefix. Current3 supplies a title-window observation only; it is not a
qualified completed pair. Interrupted historical scopes and parked routes were
not used for acceptance. No new game, full emulator compile, benchmark box or
clock/input adaptation was run here.

## Version and execution boundaries

| Role | Git | Actual retained module SHA-256 | Retained runtime |
| --- | --- | --- | --- |
| Historical8 | `e54c8c9ffd1f9f62d3a9204589db7262a3e29b04` | `46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22` (2,645,132 B) | Node 20.20.2 |
| Current8 | `09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b` | `478c6debe003af9e75c3350c8be523918d9f179fe8a2a1c8e249fc627c62263c` (2,862,613 B) | Node 24.22.1 |

Both module bytes, both runtime binaries and selected retained records were
rehashed against the 6292 manifests. The existing authentic 128-file guest closure
and its `4228e96b...` manifest are inherited from 6292, not reconstructed again.
The two Node major versions remain an uncontrolled variable in the retained pair.

The initial strict normal pull fetched
`9c0edee3e2f164280c2ee71d05bd5a90692e4512`, then failed on foreign
`lib/host-imports.js` modifications. Offline comparisons pin that fetched commit
explicitly. A peer later advanced the shared `origin/main` ref to `6f13283...`;
this did not retarget the fixed comparisons. Neither newer revision was executed
as a game here. The canonical source loader uses Git bytes in memory, records
SHA-256/length per read, and does not load peer source overlays or preloads.
All new probes actually ran under Node 24.22.1. `provenance.json` distinguishes
those executions from the retained game runs and records publication separately.

## What the actual trace establishes

`trace-attribution.json` retains raw lines and line numbers. Times below are batch
clock bases; they are not wall time or callback return times.

| Observation | Historical | Current |
| --- | --- | --- |
| First retained input schedule, batch 576 | 6,695 ms | 6,711 ms |
| First corresponding dequeue with different batch, down at 630,155 | batch 661, 7,735 ms | batch 660, 7,735 ms |
| Title hover schedule, batch 1488 | 19,428 ms | 19,428 ms |
| Title down schedule, batch 1498 | 19,595 ms | 19,595 ms |
| `WM_NCHITTEST` dequeue 29, batch 1498 | base 19,601; last tick 19,606 | base 19,601; last tick 19,608 |
| `WM_LBUTTONDOWN` dequeue 30 | batch 1514, 19,868 ms | batch 1517, 19,918 ms |
| Down dispatch | batch 1515, 19,885 ms | batch 1518, 19,935 ms |
| Original release schedule | batch 1518, 19,928 ms | batch 1518, 19,935 ms |
| Original release dispatch | batch 1518, 19,935 ms | batch 1519, 19,951 ms |

The first retained clock difference precedes all scheduled input and disappears
again before the title down. It cannot explain the title failure as a constant
offset. The first dequeue batch difference elsewhere even goes in the opposite
direction at equal guest time. Fixed batch numbers therefore do not normalize
guest execution progress across the versions.

From the title down schedule to down dequeue the lag is 16 versus 19 batches.
The 50 ms difference at down dequeue comprises 30 ms of extra batches plus 20 ms
of accumulated clock offset. At common batch 1518 the base difference is only
7 ms. The current3 original-release prefix and current8 delayed-release prefix
have the same down dequeue/dispatch observations. The latter moves only the
release to 1523 and succeeds, as already established by 6292. That adaptation
is an observation, not a repair.

The trace proves delivery and ordering, not which game predicate rejects the
click. In particular, both canonical `test/run.js` dispatch filters exclude
`WM_NCHITTEST` (0x84). Its missing dispatch line does not locate the callback or
show it stalled. There is no callback entry/return, instruction-budget, vblank
debit or scheduler series covering the missing interval. Enqueue correlation is
explicitly unavailable. An actual guest async-button sample was not recorded.

## Concrete source finding and bounded production probes

The ten inspected renderer input methods, including capture, FIFO retrieval,
button snapshots and async state, are identical across historical, retained
current and fetched 9c0e. Their CLI caller settings also match: release floor -1,
coordinate hover 30 ms, and the same guest-peek clock. `GetKeyState`,
`input_sync_note`, `GetAsyncKeyState`, and `msg_store_input_tail` match. Equal
functions do not establish equal callers, execution budgets or prior guest state.

The changed canonical Get/Peek fetch paths introduce two specific clock-reading
chains before ordinary retrieval:

| Current source location (09cf/9c0e) | Chain |
| --- | --- |
| `src/09a5-handlers-window.wat:7392` / `:7909` | `user_queue_observe` → `user_queue_check_new` → unconditional `host_get_ticks` at `src/09a5b-handlers-window-late.wat:100` |
| `src/09a5-handlers-window.wat:7393` / `:7910` | `user_queue_status_observe` → `user_queue_status` → unconditional `host_get_ticks` at `src/09a1-comctl-handlers.wat:1371` |

Git history attributes the fetch observation additions to `cf4a681a...` and
`34a1d527...`. This identifies source paths, not guilty commits. The extra reads
can alter the within-batch sample seen by a subsequent deadline operation.
They cannot directly change the batch base. The observed +2 last-tick difference
at the title hit-test is compatible with additional reads, but no retained call
census establishes which reads produced it. Changed `clock_spin_step` and
message-fetch/dispatch paths also remain uncontrolled. Exact function hashes and
line edits are in `source-comparison.json`, `changed-function-edits.json` and
`queue-clock-source-paths.json`.

The following finite probes exercised canonical production functions, with
authored harness state and no Disciples process:

- FIFO probe: 12 cases across all three versions. With production CLI floor -1,
  queued DOWN and UP can drain in one pump (susceptibility RED). Ordinary
  separate pumping, or the pre-existing 30 ms browser floor, separates the
  edges (control GREEN). Every edge survives in every case. The mouse async
  high bit follows current physical state rather than a queued down snapshot
  in three negative controls. The probe authors the FIFO; it does not reproduce
  the game's capture or acceptance predicate. The browser floor is not proposed
  as a change to the CLI or as a repair.
- Batch-clock probe: 12 cases, 0/1/100/1,000 tick reads. The base stays 19,595 ms;
  samples advance and cap at base+9. All versions agree.
- Vblank phase probe: actual extracted production WAT next-boundary functions
  compiled to the same 83-byte module (SHA-256 `93c8511f...`), coupled to the
  actual production `serviceMainTimingWait` function. At base 40, samples 48 and
  49 both charge 11 ms; samples 50 and 51 both charge 28 ms. Thus crossing 49→50
  adds 17 ms (RED), while adjacent same-period negative controls do not. All
  three versions agree. This proves phase amplification is possible, not that
  queue probes caused a particular retained vblank decision.

These are susceptibility reproductions, not a regression RED/GREEN or evidence
that a generic emulator fix is earned. Frozen wait/input/presenter code remains
unchanged.

## Endpoint clock and pixel attribution

At batches 2517 and 2828, all of the +240/+227 ms current tick difference is in
`pausedMs`: historical 9,485/10,998 versus current 9,725/11,225. For both runs and
both endpoints, `lastTick - pausedMs - batch*10 == -1`. The batch-clock factory,
vblank boundary/block/elapsed functions and main timing-wait service are
identical. The common service charges `max(0, deadline+1-base)` for vblank; with
this positive-step clock its spin path does not add paused milliseconds. The
retained old final vblank log accounts for 10,998 ms, and current final log for
11,238 ms after its extra closing step. Exact causal debit history is absent.

Offline RGBA comparison independently reproduced 9,126/2,952 changed pixels.
Every change lies at x≤639 in the map viewport; the entire right panel x≥644 and
all alpha values match. Before bounds are (57,0)..(639,493), after bounds
(0,53)..(639,445). Connected components and 50-pixel tile counts are retained in
`pixel-attribution.json`. The castle glow and scattered map differences are
consistent with presentation/animation phase differences. Two static pairs
cannot prove that interpretation or explain every changed pixel. They supply
no additional evidence that original title input was accepted or lost, and do
not establish measured harm or uop causality.

## Prerequisite for a causal repair

The earliest causal divergence is **not observable** in the retained material.
The first observation already differs at batch 576. Resolving the specific
queue-clock candidate requires a bounded production public Get/Peek caller
fixture that records the two observation reads, subsequent real deadline
selection and scheduling, with meaningful old/current RED/GREEN and controls
that preserve queue semantics. The present phase/FIFO probes do not meet that
causal standard.

If that fixture earns a game check, the single qualified historical/current
pair must use the healthy 6292 final recipe with fresh fixed scopes and
observer qualification before input. It must include clock/debit and scheduler
observations from startup (to locate the pre-576 drift), plus title-window
Get/Peek arguments/results, 0x84 callback entry/return, down dispatch and actual
guest button sampling. Merely adding 0x84 to dispatch logging would still omit
callback return and the causal scheduler gap. Keep the original route unchanged
for acceptance. No such pair was spent on an unproved candidate here.

## Verification and publication

Run the retained task-owned `analyze.cjs`, `offline.cjs`, and `provenance.cjs`
with `/opt/actions-runner/externals/node24/bin/node` from the repository root.
They load pinned Git sources read-only and use already retained evidence; no
media, source-tree copy or peer preload is required. Final outputs pass. Two
earlier harness failures (module extension resolution and an incorrect mouse
state field in a fixture) remain as attempt logs; neither was a guest failure.

Only this note is tracked. Full-build claim: false; no production code or
tracked tests changed. The evidence manifest records SHA-256 and length,
publication receipt and exact note patch; `result.json` is written last. No
native game scope, emulator slot or test box was created (box ID/state/expiry/
stop receipt all null). Offline work left priority DeusEx6308 and its resources
untouched. Parent regression work remains open; source cause and harmful uop
regression remain unproved.
