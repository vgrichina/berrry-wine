# GTA2 presenting-window clock diagnosis — 2026-12-03

The recorded 2707..2708 interval retires CPU work but completes no original
presentation, consistent with **sampling part of a frame**. Its 8,912 guest ms
are exactly accounted for by the maintained service clock. No concrete clock
or accounting defect is established. Whether a nearby roughly ten-second
interval contains presenting driving work remains **UNKNOWN**; the next
recording prerequisite is to observe such an interval first.

This is original guest input/rendering compatibility inside Wine Assembly's
Windows 98 emulator. No new game binary disassembly, emulator/game/browser run,
recording, WARP replay, perf timing, guest write, forced call, save patch,
download, module/media/snapshot copy, Boat box or worker was used. This task
changes documentation only. `audit.cjs` in the evidence directory parses
existing files as data; it neither compiles nor instantiates WASM.

Evidence: `scratch/runs/20261203-gta2-presenting-window-clock-diagnosis/`.
The retained inputs remain in
`scratch/runs/20261203-gta2-original-driving-perf-capture/` and
`scratch/runs/20261203-gta2-first-vehicle-interaction/`; their paths and hashes
are references, not copied artifacts. `clock-audit.json` contains the new
read-only typed audit and selected raw global/ledger observations.

## Clock selection and charged work

`test/run.js` selects `clockMode` at the `createServiceClock` call. With no
`--clock`, explicit `--tick-ms-per-batch` and finite app `cliTickMsPerBatch`
select batch mode; otherwise service mode is the default. Explicit `--clock`
wins that choice; `--real-ticks` instead selects elapsed wall time. The actual
retained `command.json` and `capture-command.json` contain none of those
overrides. `lib/apps.js`'s `gta2_demo` entry has no `cliTickMsPerBatch`.
The service rate therefore is the default **5000 charged blocks/s**.

Branch charging is a separate choice. `test/run.js` delegates experiments to
`test/runner-experiments.js`; its `BRANCH_CLOCK`, `visitMain` and inheritance
path call/retain `set_branch_clock(1)`. `lib/worker-imports.js` transfers the
setting to siblings. The retained raw globals, mapped by the matching
`current-facts.json`, establish **`branch_clock=1` in BOTH instances at BOTH
2707 and 2708**. Thus it was active here; it is not inferred just from the
legacy flag spelling. `src/05-alu.wat` implements branch charging, including
crediting artificial block cuts and charging folded trips. A charged block is
neither an instruction nor a rendered frame.

`lib/batch-clock.js:createServiceClock` computes
`floor(sharedRetiredBlocks * 1000 / blocksPerSecond) + pausedMs`, masked to
31 bits. The observed endpoints are far from that wrap. It synchronizes active
instance readers; export facades flush on exit and cover nested callbacks and
loader execution too. In-memory readers use `svc_attach`/`svc_flush`.
`src/13-exports.wat:$blocks_now` includes banked, outer and current-run work;
`$svc_flush_self` adds only the unsigned delta since `$svc_last`, then updates
that last value. Guest WAT clock reads and JS reads share that ledger. Reads
do not add per-call milliseconds in service mode. `lib/guest-clock.js` routes
both `ticks()` and non-consuming `publish()` to this clock.

The loader's `ctx.advanceGuestTime` is present and wired to service
`advanceIdle`. `lib/dll-loader.js` uses it for a DllMain Sleep continued in
place. `test/test-cli-gta2-dllmain-sleep-clock.js` covers the formerly missing
500 ms charge; its retained five-check pass was reviewed, not rerun here.
That fixed startup case is not evidence that the present window is faulty.
The separate browser `host.js` pause/RPC changes are outside this cooperative
CLI clock path and were not edited.

## Exact original interval

The read-only audit checks WARP signature/hash identity, typed crossings and
balanced stack through exact EOF; it does not repeat the prior strict FULL
replay. It reads shared-ledger bytes from retained WASNAP sparse MEMM and
WARP sparse `.final`, using the matching facts' region location, and compares
the retained all-instance raw global rows at the original loop tops.

| Original quantity | 2707 | 2708 | Delta |
|---|---:|---:|---:|
| Shared retired blocks | 117,389,588 | 117,434,149 | 44,561 |
| Main `svc_last` / banked blocks | 106,095,273 | 106,135,273 | 40,000 |
| T1 `svc_last` / banked blocks | 11,294,315 | 11,298,876 | 4,561 |
| Shared paused ms | 1,016 | 1,016 | 0 |
| Shared active export count | 0 | 0 | 0 |
| Guest ms | 23,478,933 | 23,487,845 | **8,912** |
| Main original frame ends | 487 | 487 | **0** |
| T1 original frame ends | 0 | 0 | **0** |

The exact arithmetic is
`floor(117434149 / 5) + 1016 - (floor(117389588 / 5) + 1016) = 8912`.
The underlying charge is 8,912.2 ms; fractional work survives partitions, so
one must subtract floored absolute endpoints. There is no 500 ms loader
Sleep, idle jump or duplicate ledger charge in this interval. Both instance
rows have zero running-outer work and equal start/budget globals at these
loop tops; their flushed and banked totals agree exactly.

The typed log has eight `run(10000)` calls, alternating main/T1 four times.
Main retires exactly 40,000 blocks across its four calls; T1 retires 4,561
across its four, rather than its requested 40,000 budget. Main's yield is 0
and T1's is 1 at both boundaries. This agrees with `test/run.js`'s normal
main run, four cooperative slices (`THREAD_SLICES=4`), and main re-entry
between the first three slices while runnable. `lib/thread-manager.js`
checks waits and allocates slices; requested steps are not actual retired
blocks. The idle clock advance requires a no-work pass and an observed
finite eligible deadline (`serviceIdleDelay`); it did not advance here.

`tools/wasm-replay/record.js:mark` snapshots at FROM, writes the loop-top MARK
and raw globals, calls the original boundary observer, and finishes at TO.
`test/run.js` invokes it before desktop/message/callback work at each loop
top. Thus 2707..2708 contains execution of batch 2707, not 2708. The control
step ACK reports the next parked batch. Ordinary Up+Right runs inside this
window; releases at 2708 execute outside END in the additional batch to 2709.
The two MARKs, eight runs and elapsed service ms establish no completed frame.
`$present_frame_end` in `src/09a8-handlers-directx.wat` increments the actual
frame-end counter; that counter stays unchanged in both instances.

The prior FULL replay verifies captured execution, not useful presenting
work. Its zero presentation count, identical personally reviewed endpoint
images and genuine recipe rejection are mutually consistent. Source and
ledger show an allowed slice ending before any presentation; the precise
in-frame game/render stage and absence of a later rendering defect are
UNKNOWN. No speculative clock fix follows from this sample.

## What 1,097,689 ms over 121 batches means

The original raw ACKs `ctl-101` and `ctl-107` in `cli.log` return
22,381,244 and 23,478,933. The corresponding lifecycle requests use
`ctx.sharedAudio.audioClockMs()`, wired to non-consuming `guestClock.publish`.
Step ACKs bracket parked batch 2586, Up for 120 batches, release at 2706, and
one more step to 2707. These are actual service-clock observations, not
`121 * tickMsPerBatch`, wall time, a branch count converted to frames, or a
presentation interval. Their difference is exactly **1,097,689 ms**, averaging
9,071.809917 ms/batch. The neighboring measured batch's 8,912 ms has the same
scale because several main/sibling slices contribute to each batch.

There is no retained block/paused ledger at 2586, so an exact long-interval
CPU-versus-idle decomposition is **UNKNOWN**. One must not assert all 121
batches had the same eight calls or the same charge. The end ledger does
bound it: paused time is cumulative, nonnegative and only 1,016 ms at 2707.
Thus the long interval contains between 0 and 1,016 added idle/pacing ms, and
between **5,483,364 and 5,488,448** retired charged blocks (including the
sub-ms endpoint uncertainty). Almost all this observed time is necessarily
CPU service, not an unexplained million-ms Sleep. This bound uses the
maintained clock's monotonic nonnegative charges, with no wrap/reset in
the retained ordinary continuation. It does not manufacture a missing
2586 ledger or assert a constant cost per batch.

The sizing arithmetic in `capture-plan.json` correctly estimated a one-batch
time span. It supplied no guarantee of a presentation. Actual recording
endpoints were still required, and correctly withheld the recipe. Original
driving over 2586..2707 and steering through 2773 remain established separately
by `352a3c0b4`; the positive longer route cannot qualify this empty window.

## Bounded next-window prerequisite — proposal only

No step below was run. A separately authorized future discovery should use
one fresh ordinary S2707 restore, preserve its execution fingerprint and
current module/config/host schema requirements, and stop on incompatibility.
Do not silently add explicit clock flags, change the CPU rate, change batch
size, remove `--branch-clock`, or switch scheduling: the snapshot fingerprint
includes these execution settings. `set-batch-size` is an existing runtime
interface, but it does not change blocks per guest second and cannot solve
the time/work mismatch by itself. A clock-rate experiment needs its own
fresh qualification, not an unannounced modification of this saved route.

1. Use the existing `--control-stdin --frozen --snapshot-control` transport
   and `--snapshot-load` from `capture-command.json`, with replay flags
   omitted for discovery. Use an admitted current build, weighted slot and
   finite native supervision. Keep ACK 180s, total action 1500s, CLI 1800s,
   quit/close 90s and native cleanup guard; stop on the first failure without
   contacting closed endpoints. Reserve disk before any later recording.
2. Record parked endpoints with a read-only `eval` returning
   `({guestMs:ctx.guestPeekMs(), pausedMs:tickState.pausedMs,
   mainBlocks:exports.get_blocks_now(), branch:exports.get_branch_clock(),
   mainFrameEnds:exports.get_present_frame_ends()})`. This uses actual exposed
   control parameters; `threadManager` and `batchClock` are not exposed to
   eval. Step ACKs, rather than `tickState.batch` inside eval, supply the
   next loop-top batch label. Main-counter growth alone is sufficient to
   establish a positive original presentation witness; final recording must
   still audit every instance, including any retired instance.
3. Bound discovery to at most 66 additional batches, through 2773, and
   600,000 additional guest ms, whichever first. Step **one** at a time;
   check the guest-time guard at every ACK (a final batch may overshoot).
   Use the previously established ordinary sequence: Up+Right for 35 batches,
   release both, Space for 30, release, one final batch. Stop earlier when
   the prerequisite is established. On early stop, release every held key
   and execute at most one bounded cleanup batch outside the candidate
   interval. Do not extend input to hunt indefinitely for a frame.
4. Examine the retained adjacent endpoint pairs, or a contiguous group of
   them, for **8,000..12,000 actual guest ms and a positive original main
   frame-end delta**. Select the first eligible interval `[N,M)` after 2707,
   with M no later 2773. This shifts the window to observed presenting work;
   it never equates one batch with a frame. Keep the candidate's endpoint
   images and personally verify world-relative WELLARD driving/steering.
   Capture a bounded set only when presentation count grows, not a frame
   series. If no qualifying pair/group exists, the roughly-ten-second
   presenting prerequisite remains UNKNOWN; do not record or queue a recipe.
5. Only after a candidate exists, a separately authorized recording can
   restore the same S2707 in a fresh process, reproduce the exact ordinary
   prefix and observer/capture choices, and use current static
   `--replay-window=N:M --replay-sync=heavy --replay-page-hashes`.
   The recorder has static batch boundaries, not a command that stops when
   a guest-time or presentation threshold is reached. Validate its own exact
   original `[replay-boundary]` guest-time delta and all-instance raw
   presentation delta against the candidate; require positive count,
   visible driving endpoints, strict FULL proof, and genuine loader/producer
   acceptance before any timing. Stop if replayed prefix endpoints drift.

This proposal makes success observable and failure finite. It does not
predict an eligible N/M from the existing sparse evidence or promise that
66 batches will contain a roughly-ten-second presenting interval.

## Validation and publication

The retained typed audit, shared ledger arithmetic, raw branch settings and
zero presentation endpoints pass the task's JS-only data checks. Initial
audit drafting assumed an integer block-derived delta; the observed 44,561
blocks corrected it to subtraction of floored endpoints. A first sparse
snapshot read with default Node 20 failed because it lacks zstd support;
the read-only audit uses the already installed qualified Node 24.18.1.
Neither was a game run, automatic-review rejection or production defect.

Documentation corrections cover service-clock defaults, the trace's legacy
`clock=batch` label and historical batch-only pacing advice in `docs/cli-run.md`,
plus the current GTA2 prerequisite pointer. No code change means no build or
runtime test was required or performed. Source/archive evidence is exact Git
plus relevant dirty diffs and owned new-note patches; artifacts remain ignored.
`result.json` is written last after publication and resource checks. No test
box exists: box ID/state/expiry/create/delete/stop receipt are all null.
