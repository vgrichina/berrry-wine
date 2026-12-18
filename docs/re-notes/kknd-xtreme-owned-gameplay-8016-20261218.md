# KKnD Xtreme owned-unit control, worker 8016

Evidence is `scratch/runs/kknd-xtreme-owned-gameplay-20261218T8016/`.
The original restored Windows demo and all companion assets remain unchanged.
This task inspects game input only for Windows 98 emulator compatibility and
performance. It does not change game code or force game state.

Main was pulled first and was current at
`fad7c0f265aa6ee71cf3eac07ba19846a11056c3`. The retained experimental
`09a6cc6d…` module was not adopted. `compile-main.cjs` reads every WAT/WATX
source directly from this Git commit into the maintained compiler's in-memory
VFS, verifies the compiler inputs against Git, applies the normal protected
closure and canonical layout stamp, and validates the emitted module. The
result is 2,871,885 bytes, SHA-256
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`.
No shared source or canonical build output is replaced. This excludes all
foreign uncommitted WAT, including the concurrent Spel optimization. The
prelaunch binary diff separately preserves shared host JavaScript changes;
compilation alone is not reported as a full locked build.

The earned menu route in [the recovery note](kknd-xtreme-recovery-20261218.md)
works on this canonical-source module. The original README specifies left
selection and left destination commands; right clicks deselect and right drags
scroll. No right-button action is used here.

## Matched owned-unit command

Both runs use identical original media, module, branch clock, 100000-block
batches, route and 4500-batch endpoint. At 3000 the pointer moves to the visible
infantry at (382,282); left goes down at 3100 and up at 3102. At 3300 the pointer
moves to clear ground (450,285). `matched-no-command` sends no further button
input. `command20` adds left down at 3400 and release at 3420.

Personally reviewed `pulse2/end.png`, `command20/end.png` and
`matched-no-command/end.png`: the selected infantry remains by (382,282) in
the matched control and reaches (450,285) in the command run. The claw hall,
cliffs, trees, vehicle and other infantry establish the fixed camera. The unit's
health bar and corner markers accompany the moved infantry. The destination
was empty in the earlier image. This proves an ordinary player command affected
the selected unit; passive movement alone does not explain the matched pair.
Both original scopes exit 0 with both output EOFs, no tracked leaks and no
resource veto. No emulator repair is indicated.

The initial `pulse2` trace records no DirectDraw kind 5/6 presentation between
3100 down and 3102 up. It does record normal mouse message delivery. Its
`--trace-host=get_async_key_state` observes no polling rows because the CLI
subsequently installs its renderer-backed function; that absence is not evidence
of absent game polling. The maintained `--trace-mouse-state` in `command20`
records physical held API answers `0x8001`, then `0x8000`, and zero after release,
plus several genuine DirectDraw presentations while held. These observations
do not establish that a longer hold was necessary for selection: the subsequent
successful command used the same two-batch selection pulse.

A further ordinary `return20` run commands the same selected infantry back to
(382,282), with the camera and landmarks fixed. Its personally reviewed endpoint
corroborates a second distinct response. This run also traces the original
two-batch selection: `0x8001` then `0x8000` are returned before release, and no
kind 5/6 presentation occurs during the hold. The pulse spans actual input
polling and successfully selects this infantry despite not spanning a present.

The first earned-seed preflight refused before spawning a guest because actual
available RAM was below its 3.9 GB threshold. No failed process was resumed and
no snapshot result is inferred from that refusal. The fresh `earned-seed2` scope saved batch 5500 before closing. Its 4,733,882-byte
original snapshot is SHA-256
`e8154b8b0e0639e800308e07c5f84b2dbc56e44caf18337e479fb7e1a0c55065`.
The save contains two instances and 21 Host parts. The wrapper nevertheless
exited 1: the source observer incorrectly rejected the installed, untracked
`pngjs` dependency at exit, before writing its source report. This failure
remains frozen, with both EOFs, no tracked leaks, minimum observed available
RAM 3,637,182,464 bytes and the original save/PNG/logs. It is not relabeled
successful.

A separate read-only authentication passes all 25 chunk hashes, original
module identity, batch and full 512 MiB memory extent. The first read-only
checker incorrectly assumed 64 KiB WASM pages in MEMM; the actual snapshot
codec uses 4 KiB pages. Its assertion failure is retained, and the corrected
ordinary checker passes. No guest state or snapshot bytes changed. The
source observer's installed-dependency classification was separately repaired
and tested with actual pngjs and the modified shared guest-thread host: all
29 compiled source pins and the exact Git replacement patch reconstruct
byte for byte. This helper repair changes no emulator code.

The fresh ordinary A/C/R verifier now passes from this exact earned seed,
with the original input argument retained. At 5530 both continuations match
all 512 MiB of memory, all 5150 globals in each of two instances, every Host
part, all 5116 import crossings and their digest, and the endpoint PNG. The
full endpoint comprises 25 chunks. The immediate load/save round trip also
passes every non-META chunk. Exact page-delta storage authenticates every
original encoded snapshot byte; it changes storage only. The personally
reviewed A endpoint remains the selected infantry on the original battlefield.
A, C and R exit 0 in 4492, 3339 and 1883 ms respectively; the outer supervised
scope exits 0 with both EOFs, no leaks or veto, and minimum available RAM
3,444,895,744 bytes. These local durations are operational observations,
not quiet-box performance numbers.

Every source actually compiled by the three fresh guest processes is pinned
and cold-recovered: 157 pins per guest plus six in the verifier, no dirty
tracked-source patches and no loaded-source changes during these scopes.
The original failed seed wrapper remains failed. The successful fresh
verification does not rewrite its history or substitute another save.

At the snapshot-verification milestone all guest scopes were closed. Free disk was about 13 MB above
the 1.5 GB floor while Sam's already running CPU batch still needed output
space. Original WARP, suite acceptance and quiet numbers then awaited disk
and RAM coordination. No Boat box has been created. Telegram messages 5735,
5736 and 5737 report the control proof, honest save/observer failure and fresh
verified snapshot. No performance number or deployment claim is made.

## Original capture work in progress

The restored-S probe `window-probe-v3` reads counters at actual run boundaries
and proves its observer leaves every mutable global and all 512 MiB unchanged.
The earlier probes are retained as failures: adding `--present-frames` correctly
changed the snapshot fingerprint; the next observer used the wrong context
memory accessor. Neither refusal justified an API repair. The corrected probe
shows real API calls and presentations after the earned seed. Its counters
select 5501..5533 for the original 32-million-block capture; only the completed
original capture can establish that window's final work and presentation count.

The first full original capture was deliberately cancelled after its diagnostic
worker used console output that queued during synchronous guest execution.
There was no END or acceptance. Both EOFs and no tracked leaks were confirmed.
The second attempt refused on its actual available-RAM preflight before guest
creation. Fresh `capture3` uses a bounded read-only direct-fd progress worker,
all-crossing full-512-MiB recording, and the same original module, seed and
scheduled command. All failed observations remain separate and immutable.
`native-global-proof.json` proves the recorded module is byte-for-byte the
maintained snapshot preparation of canonical `7b44…`: one appended depth global,
7003 total cells, 5151 mutable, with the original 7002-global prefix unchanged.
No foreign WAT is adopted. Completion and native CPU qualification remain pending.

## Complete original window and exact measurement seed

`capture3` closed exit 0 with both EOFs, no leaks or veto, minimum observed
available RAM 3,034,267,648 bytes and actual free-disk minimum 1,547,173,888
bytes. All four complete-effects scanner workers joined successfully. The
original 5501..5533 window contains 32 guest run calls, 32,000,000 blocks,
15,907 API calls, 115 actual DirectDraw presentation events and 6,400,000
virtual guest milliseconds. Original WARP records 59,374 export and 52,274
import crossings across both instances. Full-state scanning has no import-name,
range, allocation-map or pure-import waiver.

Fresh strict replay passes the original complete log: full hash, both instances,
every byte of the 512 MiB END and every one of the 14,006 raw global values,
including immutable cells and the appended depth counter. No settings,
translation flush, loose mismatches or guest-only hash mode are used. Complete
START, MARK and actualEND Host JSON/blob bytes are authenticated, and MARK and
actualEND state agree. The ordinary run with identical scheduled input matches
the entire endpoint state/import-crossing report and PNG. Both original and
ordinary PNGs were personally viewed: the selected infantry has reached the
commanded open ground while the claw hall, cliffs, trees and camera remain fixed.

The measurement recipe does not relabel the bootstrap's batch. The matched
ordinary run saves an actual batch-5501 state, after the one-million-block
warmup from batch 5500 and before the measurement input. Its stored exact
page-delta envelope is SHA-256
`01080c84a30edf3d1379ffa89dfe5a74e313d2c5a2c6a3a8d33122962eeae22f`.
Fresh A/C/R from this save passes all memory, mutable globals, Host parts,
51,587 original import crossings and digest, endpoint PNG, and non-META
round trip. `measurement-start-proof.json` additionally compares every START
memory byte, all 10,300 original mutable global values, both zero depth cells
and all 21 Host parts with the actual recorder START. The 5501..5533 recipe
therefore starts at its actual restored snapshot boundary.

`source-recovery-capture3.json` cold-authenticates all 175 actually compiled
source pins and the retained one-file Git patch (`tools/fold-capture.cjs`,
SHA-256 `4ab727f035369e36ab8d7e475cf918aa23916029b2875989d65dcdff8d40b85c`),
with no loaded source changes
during the scope. That concurrent worker-owned JavaScript change publishes boundary counters
for every recorder instance, including retired ones, and is disclosed rather
than committed by this worker. Its exact source bytes are recoverable from
the retained patch. The canonical WAT module remains explicitly compiled from
`fad7c0f…`; the live JavaScript source base is `55020e2de…` plus its exact patch.
The decoded 21,214,852-byte original WARP is SHA-256
`ba007390c0e8e66dd1fbd7d1c3da301da210b637b94ff9783b9e5819e5e02891`.
Its gzip transport, snapshot dictionary and raw boundary-global log remain
retained and authenticated.

The first suite packaging attempt failed because it included an empty stderr
file as a required nonempty artifact. The failed candidate and terminal receipt
remain intact. Fresh `suite-candidate-v2/kknd_xtreme_demo` retains that empty file
and its EOF receipt but lists only nonempty files as artifacts. The maintained
recipe loader, capture projection, all-5151-mutable-global native boundary proof
and full-512-MiB boundary proof pass. This remains a private candidate until the
quiet V8/SpiderMonkey repetitions finish; no CPU result is inferred from local
replay duration. No Boat box has been created at this milestone.

## Quiet completion and canonical entry

All 20 original quiet samples pass: KKnD and the retained Total Annihilation
reference, five samples each in V8 16.2.50 and SpiderMonkey JavaScript-C163.0.
KKnD median whole-process wait4 user+system CPU is 1409.638 ms in V8 and
1641.077 ms in SpiderMonkey, or 12.257722 and 14.270235 ms per actual
presentation event. All threads, compile, startup, restore, tier-up and
verification are included. These corpus costs do not establish an optimization
improvement or achieved browser FPS.

Own four-core AMD EPYC box `bx_4q2ggs5n` was created
2026-12-18T10:19:44.646Z with recorded expiry 13:09:44.646Z. The maintained
independent finite watchdog started before allocation. All unique original
native receipts were retrieved and verified before archive at 10:20:57.685Z,
verified 10:20:57.900Z, operation `stop_ae6d5b8f2239b0af`. Missing results are
empty. The outer quiet scope exits 0, both EOFs, no leaks or veto, minimum
available RAM 4,483,424,256 bytes. No other box was touched. The two-MiB quiet
output cap and actual disk floor applied to the runner and inherited watchdog.

The earlier quiet preload mistakenly created the destination directory before
the maintained runner's exclusive mkdir. It failed before allocation and
remains a failed scope with an empty output directory. Fresh quiet v2 installs
the identical guard immediately after the maintained mkdir; its own complete
results qualify the measurements. The first publication checker also failed
before creating the canonical entry: it expected a nonexistent media-summary
boolean. Fresh v2 compares all 16 before/after file rows and hashes literally
and passes. No media or qualification predicate changed.

`scratch/perf-suite/kknd_xtreme_demo` now contains the byte-identical verified
recipe used by the quiet batch, the exact measurement save and dependencies,
original WARP/module/source patch, original proof logs, all five own-app native
record pairs and the complete two-game original quiet batch. The maintained
recipe/project-capture/global-memory endpoint checks and every per-repetition
aggregate pass from the canonical entry. Its recipe SHA-256 is
`f5d0f826b5d22318436e947cc985945f4cf1f0222808f8e69892289d3a4b83f5`.
Tracked [recipe metadata and recovery instructions](../perf/recipes/kknd_xtreme_demo/walkover-8016/README.md)
preserve the provenance without committing run artifacts. The final media
audit matches all 16 original files, 15,653,500 bytes. No emulator or production
source was edited by this worker; no code build or API repair is claimed.

Final cold recovery checks pass all 24 pinned artifacts and all 73 new run-source
files reconstructed from the retained Git new-file patch. The first read-only
closeout arithmetic check compared separately divided USER and SYS floats and
failed at 1409.638 versus 1409.6380000000001 ms. Its observation is retained;
the fresh check uses the original integer microseconds, sums before division
exactly as the maintained metric does, and passes without tolerance or sample
changes. Tracked and canonical recipes remain byte-identical. Only this dated
note and the small recipe/recovery documentation are published by this worker.
