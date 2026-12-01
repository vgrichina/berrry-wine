# Snapshots: save, load, verify

Full-state snapshot and restore of a CLI (`test/run.js`) process. You save
at the top of batch N and load later to continue from N. The continuation
is identical to the run that never stopped, and VERIFY proves this for every
app in the corpus. The design, open questions and rationale are in
[design/host-snapshot.md](design/host-snapshot.md). This page covers how to
use snapshots and what they cover today.

## Flags

| flag | what it does |
|---|---|
| `--snapshot-save=B:PATH[,B2:PATH2]` | save at the top of batch B |
| `--snapshot-save=B+:PATH` | save at the first quiet batch at or after B (a refusal slides) |
| `--snapshot-save=B+N:PATH` | the same, but slide at most N batches: past B+N the run stops with the last refusal reason instead of running on unsaved |
| `--snapshot-save-exit` | stop after the last save |
| `--snapshot-load=PATH` | boot, restore at the loop top, continue at the saved batch |
| `--snapshot-verify-at=M:OUT.json` | at the top of batch M, write the memory hash, the import-crossing digest and per-part digests, then stop |
| `--snapshot-crossing-log=FILE` | write the crossings themselves, to find the first divergent one |
| `--snapshot-info=PATH` | print the chunk table and META, then exit || `--entropy-seed=N` | host entropy (`entropy_u32`, the shared-heap generation) comes from a seeded xorshift, so two boots match byte for byte |

A load must use the same app, the same execution flags and the same wasm.
The fingerprint in META covers these. Flags that do not change execution may
differ between the save and the load. These include `--png`, tracing,
`--max-batches`, `--input` after N and `--replay-*`; `NON_EXECUTION` in
`lib/snapshot/session.js` lists them.

Without a `--snapshot-*` flag, a snapshot run costs nothing at runtime:
- no gexport twin is compiled;
- no imports are wrapped;
- the batch loop runs one `snapLoop !== null` test per batch.

The wiring lives in `lib/snapshot/run-wiring.js`, not in `test/run.js`'s
`main()`; see the cost notes below for why.

The parts are registered at boot, which is cheap.

Example: save Heroes II at batch 1700, then replay the next 120 batches from
the snapshot.

```sh
node test/run.js --app=heroes2_demo --quiet-api --snapshot-save=1700+:h2.wasnap --snapshot-save-exit
node test/run.js --app=heroes2_demo --quiet-api --snapshot-load=h2.wasnap --max-batches=1820 --png=h2.png
```

A `--replay-record` run that starts from `--snapshot-load` records a window
that starts at the restored batch. `tools/wasm-replay.js` replays it like
any other window, so a game state reached after minutes of boot can be
benchmarked from a few seconds of replay.

## How it works

**Restore over boot.** A loading process boots exactly like the saving one
up to the batch loop: PE load, DLL resolution and the host factories. Then
the loop top does five things in order:
1. Overwrites linear memory.
2. Overwrites every instance's mutable globals.
3. Restores every registered host part in `after` order.
4. Checks each part's digest against the saved one.
5. Continues at batch N.

There is no second "skip the loader" path to keep in step with boot.

**Globals.** When a snapshot flag is present, the wasm is recompiled with a
gexport twin at load time: one `__wrg` export reads and writes every mutable
global by index (`lib/snapshot/wasm-state.js`). The WATX compiler is not
changed. A run without the flag compiles the normal module.

The twin also carries the run-depth count VERIFY needs (see VERIFY):
`addRunDepth` appends a global and a wrapper function, points the `run`
export at the wrapper (depth+1, call the original `run`, depth-1), and
exports the global as `__snap_run_depth`. No existing index moves. The
shipped module has no counter at all.

**Format.** WASNAP is a chunked file holding these chunks:
- META: fingerprint, batch, instances, schema hash;
- MEM: zero pages are skipped;
- GLOB per instance;
- one PART chunk per host part;
- DIGS: the per-part digests.

`lib/snapshot/format.js` defines it. A part version change or a part-set
change refuses the load. It never loads half a snapshot.

**Parts.** A part is a registry entry (`lib/snapshot/registry.js`). Most
parts are one line, `registry.state(id, objectOrGetter, opts)`. The codec in
`lib/snapshot/codec.js` handles these shapes:
- Map, Set, typed arrays and cycles;
- array holes;
- listed classes;
- `replace`/`revive` tokens for live objects such as canvases or exports.

`assignInPlace` refills live containers, so closures that captured them keep
working. A part with live resources writes `save`/`restore`/`digest` by hand.
A part whose live state cannot be saved returns a reason from `quiesce()`,
and the save refuses (or slides, with `B+`).

| part | holds |
|---|---|
| wasm (session) | memory, globals of every instance |
| clock | batch clock epoch, tick/PIT/CMOS/startup state, service-clock readers |
| run-loop | scheduled input, queues, counters, stuck-detector state |
| dx-pacing | live DirectDraw present limiter: pending flag, last present time (guest clock in a session) |
| threads | cooperative thread table, per-thread instances (created before memory), spawn and queue state |
| named-events | named event authority (`[handle, name, manual, signaled, refs]` through a read-only `peek`) |
| storage | registry/INI store, registry handles, COM class registrations |
| vfs | a diff against the boot baseline: handles (as `{file: path}` tokens), counters, written files |
| desktop | process desktop session |
| gdi | surface bindings and region presentations (rebuilt through `gdi_set_region_bands`) |
| renderer | windows, z-order, titles, menus, cursors, presentation state |
| dx-present | the DirectDraw fallback presenter: polled slots, last-presented signature per slot (hashed from guest memory), explicit-primary pin, allocation generations |
| di-keyboard | DirectInput keyboard buffers |
| audio | shared audio state, voices, MCI and MIDI state (the headless audio clock is the guest clock) |
| gps | GPU stream executors and bridge stats, for Glide, D3D IM, GL and D3D9: software executor tables (their data is already in wasm memory); a WebGL executor as a journal (see below) |
| workers | under `--threads`, one SNAP per guest-thread Worker plus its descriptor (see below) |
| net | socket event records |

## Refusals

A refusal is reported as `part: reason`. With `B+` the save slides to the
next batch where every part is quiet. A save that never becomes quiet before
the run ends reports the last reason.

| reason | why it is not data |
|---|---|
| main yield 3/4/5 (COM DLL, help, LoadLibrary load) | a host fetch in flight (main yields 10/17, a cross-thread send, are data: see Cross-thread SendMessage) |
| a DLL lookup/load or read fill inside a cross-thread send callback, or a send step, not finished within the 10 s settle bound | safety net: both are settled first (see Cross-thread SendMessage) |
| a cross-thread send callback in a network wait (yield 8) | **not hermetic** |
| a cross-process send or a process-send root wait | the process tree's |
| a Worker DLL lookup still in flight after settle | safety net: a Worker's lookup runs inside a command, and settle waits for command replies. A spawning, starting or retiring Worker, a command reply in flight and a cooperative read fill (`t.ioFill`) are settled at the save point; open cross-thread send frames, wave/MIDI registrations, a callback observation and an in-process COM runtime are saved |
| a Worker COM operation pending; a Worker COM runtime holding an owned proxy, export, local-server registration or automation object, or registered on the shared process desktop | cross-process COM: the process tree's (snapref-procs) |
| a Worker draw observer or native user-causal observer armed; a Worker writer observation session enrolled | **wall-clock deadline: not hermetic** (each expires, or admits, by `performance.now`) |
| a Worker D3D command port or synchronous Flip observation | browser stage D (the browser's render Worker) |
| a named-event wait is pending, or the event is shared with another process | the waiter or the peer is outside the snapshot |
| child process live; other processes on the desktop; cross-process COM or messages | a process tree is out of scope |
| the browser's render-Worker GPU route (stage D); GPU stream dump tee | a live Worker or file. The CLI render owner (`--d3dim-render-owner`) is saved by its journal (S10) |
| a live AudioContext; DirectSound notify pump; an MCI wall timer | browser audio nodes and wall timers. Headless, MCI sequencer, waveaudio and CD plays end on the guest clock (the per-batch completion pump) and hold no timer |
| a parked lazy file read (IO_WAIT); a resumable read; a directory change notification | an async host read |
| virtual LAN wire attached | the room peers are outside the snapshot |
| `--real-ticks` | the clock is wall time |
| guarded input ticket pending | it has a wall deadline |
| `--control` session | snapshot through `--snapshot-save` only |
| DrawAnimatedRects animation; a GPU frame layer no GPU stream bridge owns | a wall-clock animation; GPU-resident pixels with no journal behind them. A bridge-owned layer is rebuilt by the gps part, a software DirectDraw frame layer is saved as pixels, and a button/hover hold is guest-clock data (a headless host arms no wake timer for it) |

## GPU executors: the journal (S10)

The common path for every GPU API is the GPU stream (`lib/gpu-stream.js`):
Glide, D3D IM, GL and D3D9 bridges all drain records into one executor. In a
snapshot session `gpu-stream-host` wraps a non-software executor in a
`GpsJournal` (`lib/snapshot/gps-journal.js`) before the first record, through
the `wrapExecutor` hook `host-imports` passes to all four bridges. Nothing
is per API.

The journal keeps a CPU **keyframe** and a **tail**:
- the keyframe is a `Tracker`: every live resource with its guest-side
  texture and buffer bytes (copied from the record's arena when it uploads),
  shaders, layouts, samplers, render targets, clear colours, and the viewport,
  raster, clip, bind and constant state;
- the tail is every record since the last keyframe.

At each PRESENT the keyframe moves to the latest record boundary at which no
target or texture held GPU-derived content (drawn into, or a COPY
destination); in most engines that is the frame-opening full CLEAR, so the
tail is about one frame (an **exact** rebase). An engine that never clears in
full (Quake's `gl_ztrick`, so Hexen II) has no such boundary; when the tail
passes its byte cap or frame count, the keyframe moves to the start of the
last whole frame anyway (a **lossy** rebase) and marks the targets whose
content only the GPU produced.

Restore opens a fresh executor and replays keyframe then tail: textures and
buffers upload from the saved guest bytes, targets are created and re-cleared,
and the current frame is drawn again. **There is no GPU readback anywhere**;
the stats lines report `readbacks=0`. GPU-derived content at a lossy keyframe
is restored as created, and the save log names its ids. A game that redraws
its frame every PRESENT (every corpus row) is unaffected; render-to-texture
that survives many frames without a clear would lose it.

The gps part relinks the presenter to the frame layer the renderer part
restored, so the presented GPU surface is the restored executor's.

**The `--d3d-worker` render Worker.** The CLI's software-OpenGL record
stream (`lib/d3d-command-stream.js` Encoder into `lib/d3d-render-worker.js`)
is part `d3d-worker` (`lib/snapshot/d3d-worker-part.js`). The Worker draws
into the shared memory; its own state is a second instance's globals (its
heap arena taken from the shared cursor, GL scratch, counters). `settle`
drains (every queued record replays; it counts no guest fence, or a
load-then-save would differ) and asks the Worker for those globals
through the gexport twin; quiesce refuses a failed Worker, records queued but
not submitted, or a batch not yet replayed. Restore has the run's own fresh
Encoder adopt the producer's slot sequences and control words and the
Worker's globals, so its next batch reuses the saved arena instead of taking
a second one. Batch boundaries race the consumer, so the digest holds the
Worker's globals and the guest-determined counts only.
`test/test-snapshot-d3d-worker.js` saves a Worker that replayed a batch and
adopts it into a fresh one; corpus row `gl-quake2-d3d-worker`. (CLI GL is
always GPU stream, `$glg_on`, so in an app the Worker is attached and idle.)

**The CLI render owner.** `--d3dim-render-owner` executes the D3D IM stream
in a Node Worker (`lib/gpu-stream-node-worker.js`) whose software device lives
in that Worker's own memory, out of the snapshot's reach. In a snapshot
session the bridge opens it with the journal on (`journalNodeOwner`), so the
Worker drives its executor through a `GpsJournal` too. The part's async
`settle` (run before quiesce at a save or VERIFY point) asks the owner for its
journal (`{op:'journal'}`, answered after every kick posted before it) and
keeps it against the bridge's kick count; save and digest refuse to use a
journal not settled at that count. Restore opens a fresh owner on the saved
ring and replays the journal into it (`{op:'replay'}`); the replayed PRESENTs
post no frames, the renderer part already restored the layer.
`test/test-snapshot-render-owner-journal.js` checks a replayed owner reads
back and presents what the original does; corpus row `d3dim-flip3dtl-owner`
saves at batch 60 with the route live since batch 16.

`test/test-snapshot-gps-journal.js` (unit tier) drives a CPU model executor
through the journal: keyframe + tail (also through the codec) rebuilds the
live state exactly, and a capped never-cleared stream names the lost targets.

## Worker threads (S8)

Under `--threads` each guest thread runs its own instance in a Worker. A save
asks each Worker for a SNAP: its instance's mutable globals (the Worker runs
the gexport twin too) and its worker-local JS scalars. A Worker refuses while
it holds anything live (see Refusals), and a `B+` save slides. META.workers
holds one descriptor per Worker (slot, thread id, start state, stack); each
SNAP is a WRKR chunk. Memory is shared, so it is in MEM already.

Restore creates the Workers from the descriptors before memory is written
(only `start()`, no guest code), then adopts each SNAP after memory and the
main globals. The thread table re-attaches each restored link by slot.
Snapshot commands do not bump the slot's RPC MAIL word, because that word is
in guest-visible shared memory the save carries.

**Settle.** Before quiesce at a save or VERIFY point the registry awaits
each part's `settle`. The thread table's starts the pending-thread spawn pass
and waits for it (a Worker boot, by wall clock, while the page holds the guest
clock); the backend's waits out Workers starting or retiring (Node's
`terminate()` is a promise) and command replies in flight, bounded at 10 s.
Each would finish a few batches later anyway; at the save it finishes first,
in the saving run's own timeline, so the state saved has the Worker or none.
A cross-thread send in flight is parked at its next step boundary (below).
In free-run (the browser's scheduler arm f, which dispatches Worker slices
without awaiting them) settle holds new slices at the slice boundary (the
writer-observation boundary's mechanism), waits for the in-flight ones,
including a slice servicing a DLL or read yield, and the registry `release`
dispatches the held threads (`test/test-snapshot-freerun-hold.js`). The CLI
has no free-run arm: its parallel `--threads` awaits every slice inside its
batch. `test/test-cli-snapshot-freerun.js` saves parallel runs of
`freerun-spin.exe` (two spinning Worker threads, one looping on a missing-DLL
lookup) at several batches, none refused, and continues each load with
`--threads-serial` to exit; `--threads-serial` is not part of the run
fingerprint, since it picks one schedule a parallel run may take. A slice
still running at the bound refuses as "did not reach its slice boundary".
A cooperative thread's lazy-read fill (`t.ioFill`, yield 12) is awaited, so
the thread saves with `ioFillDone` and its next slice re-runs the ReadFile on
the cache hit (`test/test-snapshot-io-fill.js`).
`test/test-snapshot-thread-settle.js`; corpus row `threads-sndrec32-retiring`
saves at batch 5, inside the batch 2..14 window in which Sound Recorder's
exited thread's Worker is retiring.

**Cross-thread SendMessage.** Every open send frame is a plain record, driven
by one step function, so a save is the records and a load rebuilds them and
re-enters the step function.

- Worker backend (`GuestThreadHost`): one record per receiver frame on
  `link.sendDrivers` (`{slot, frameToken, depth, args, phase, r, polls,
  yieldState, nested, child}`; phase `dispatch`, `response`, `nested` or
  `resume`), driven by `_threadSendStep` from `_driveThreadSendToLink`. A
  nested send is a child record named by `{slot, frameToken}`. The sender's
  send is `thread.sendRoot` (`{request, toMain, sliceSize, child}`) in the
  'threads' part. Settle sets `_sendPark`; each drive loop stops at
  `_sendParkPoint` between steps; quiesce accepts the parked records; the
  registry's `release` (after the save attempt) lets them run on. A loop
  whose callback is inside a DLL lookup, its DllMain and publication, or a
  read fill (yield 3/5/12: local VFS/provider data) does not park until that
  is finished (`_sendCallbackBusy`), so no loader transaction is ever part
  of the saved state (`test/test-snapshot-send-dll-lookup.js`). The Worker
  descriptor carries `sendDrivers`, `threadSendDepth`,
  `threadSendWaitResults` (without promises) and `nextThreadSendFrameToken`
  (a restored host would otherwise re-issue tokens the Worker has seen); the
  Worker SNAP carries `threadSendFrames` and the `ThreadSendWaits` epoch and
  resumes; META `workers.local` carries the in-process main adapter's. After a
  restore `ThreadManager._resumeRestoredSendRoots` re-enters each root
  (`resumeThreadSend`) and completes the sender as the yield-10 branch would.
  Under `--threads-serial` the drive loop ends inside its batch, so a frame is
  open at a loop top only in free-run, which VERIFY cannot replay;
  `test/test-snapshot-send-driver.js` saves a parked nested send and replays
  it from the records command for command.
- Cooperative backend: `_renderSendContinuations` holds one record per
  sender (`{targetTid, request, depth, phase, saved, vblankPark, nested}`)
  driven by `_driveCooperativeSend`, saved by the 'thread-sends' part. A
  frame parked on a vertical blank (yield 13) or a nested send crosses batch
  boundaries, so this case is VERIFY'd: corpus row `threads-xthread-send`
  (fixture `test/helpers/xthread-send-pe.js`) saves at batch 10 with the
  frame parked before its nested send.
- Main yields 10/17 are data, not a host continuation.

Corpus row `threads-xthread-send-workers` runs the same fixture with both
ends on Workers. Found while building the fixture, not fixed: on the
cooperative backend, a main thread whose nested WndProc (A -> B -> A) parks
on a vertical blank never resumes its own send; this hang exists before this
work.

**Wave/MIDI registrations.** A Worker's live waveOut and MIDI
CALLBACK_FUNCTION/WINDOW registrations ride in its SNAP as descriptions (MIDI
invocation roots as strings), with its accepted-offer token; the link's
`_waveToken` rides in the descriptor. Adopt re-creates them in the new
Worker, MIDI under the new endpoint identity, and re-announces each
(`waveRegistered`/`midiRegistered`) so the main-side link knows them again.
The CLI's audio owner for a Worker registration is `{kind, slot}` as data; it
binds the restored link by slot on the next offer
(`test/cli-wave-callback-owner.js`). `test/test-snapshot-worker-wave-registration.js`
saves a real Worker holding both, adopts the SNAP into a fresh Worker and
delivers a wave callback through it. (A MIDI callback from a Worker thread is
browser-only: the CLI's MIDI route is cooperative.)

**COM runtime.** A Worker's `ComInterfaceRuntime` with no operation pending is
data. Never initialized, it is what the first `com_interface_operation`
makes. Initialized with in-process interfaces only (no owned proxy, export,
local-server registration, automation object or suspended frame), its SNAP
carries its twelve bridge words; adopt builds the runtime with
`initialize(savedApi)` (no guest allocation) on a fresh private desktop.
Anything held, or a runtime on the shared process desktop
(`WINE_PROCESS_DESKTOP`), is cross-process COM and refuses (process tree).
`test/test-snapshot-com-runtime.js`; `test/test-snapshot-worker-com.js` initializes
it in a real Worker through guest code (a bridged VariantClear), saves, adopts
into a fresh Worker and runs the next bridged call there.

**Diagnostic sessions.** A callback observation (no deadline) rides in the
SNAP with this Worker's endpoint written as `self`, and adopt re-arms it
(`test-snapshot-worker-wave-registration.js`). A draw observer and the native
user-causal observer expire by wall clock, and a writer session admits by
one: these refuse as "wall-clock deadline: not hermetic". The D3D command
port and the synchronous Flip producer are the browser render Worker's
(stage D).

Two Workers interleave by wall clock, so a `--threads` run is deterministic,
and VERIFY can compare it, only with `--threads-serial`.

## VERIFY

`tools/snapshot-verify.js --out=DIR --at=N --k=K -- <run.js args>` makes
three runs:
- **A** boots and runs to N+k;
- **C** loads S@N and runs to N+k;
- **R** loads S and saves again at once.

It compares these between A and C:
- the memory hash;
- the import-crossing digest since N;
- every part digest (the first differing field is named);
- the final PNG.

It also requires `save(load(S)) == S` chunk for chunk.

Only guest-caused import crossings count: those with the guest `run` export
on the JS stack (the twin's `__snap_run_depth` is nonzero). The host also calls exports on its own schedule (the
compositor reads window origins, input maps points, the desktop publishes
rows), and a restored run repaints on its own schedule; those crossings are
host presentation. Memory and part digests still cover what they write.

The compare point N+k need not be quiet, only encodable. When a part cannot
be digested there (heroes3 attaches a DirectDraw frame layer between N and
N+k), the row is REFUSE with the quiesce reason and "(VERIFY compare point)".

`tools/snapshot-corpus.js --out=DIR [--only=..] [--heavy]` runs VERIFY over
the corpus rows and writes `corpus.json` and `corpus.md`. The verdicts are:
- PASS;
- REFUSE (the part and reason);
- FAIL (the first difference);
- ERROR.

The tests:
- `test/test-snapshot-corpus-gameplay.js` (e2e tier) pins the light rows;
- `test/test-snapshot-codec.js` (unit tier) covers the codec and the registry;
- heavy rows (gameplay routes) run on the bench box.

## Coverage gate

`tools/check-snapshot-coverage.js` runs inside the `wat-js-constants` build
step. It runs a regex census over the `require` closure of `test/run.js`
under `lib/`. It matches three patterns:
- `this.X = new Map/Set/WeakMap | [] | {}`;
- `ctx.X =`;
- `const|let X = new Map/Set/WeakMap`.

Every match must be classified in `tools/snapshot-coverage.json` as one of:
- a part id;
- `wiring`;
- `derived`;
- `transient`;
- `unclassified` (the pre-gate inventory, which is a ratchet: it may only
  shrink).

A new holder fails the build until it is classified. `--write` adds new
holders and drops stale ones; `--stats` prints the counts.

## Wasm globals that are process state (S12)

Moving process-wide wasm globals into STATE memory regions is not on this
branch. It is `fix/s12-help-state`: the clipboard format counter and eight
help globals, with `tools/globals-census.js` and `tools/globals-to-state.js`.
A snapshot saves every mutable global of every instance either way (GLOB), so
nothing here depends on it.

## Corpus results (2026-11-30)

Light rows, laptop: sol, notepad, mspaint, skifree, taipei, win16-sol,
win16-winmine, d3d-boids, d3d-twist, ddraw-donuts, audio-winamp-mod,
threads-smoke and threads-winamp (two Worker threads, `--threads-serial`)
all PASS.

WebGL rows, laptop (`--gl`; they need `--headless-gl`'s native deps and an
awake display, so they do not run on the bench box): glide-nfs2se-webgl,
gl-hexen2-webgl, d3dim-flip3dtl-webgl, d3d9-pawn-webgl (surface uploads, no
draws) and d3d9-spelunkyhd-webgl (shaders, ~1100 draws) all PASS. A gl row
also FAILs unless runs A and C each print a `[gps]` stats line (the WebGL
executor ran) and every one reports `readbacks=0`, so a restore that reads
pixels back fails even when its frames match. `test-snapshot-gps-journal`
asserts a replay never issues a READBACK, lossy keyframes included. The one
readback in these runs is the CLI's exit PNG (`[d3d9-gps] capture:` line in
`test/run.js`), outside the guest's frames.

Heavy rows, bench box (`--heavy`, saves slide to the first quiet batch):

| row | verdict | time | note |
|---|---|---|---|
| spelunky_classic | PASS | 3s | |
| heroes2_demo | PASS | 6s | the button hold is guest-clock data |
| heroes3_demo | PASS | 59s | software DirectDraw frame layer saved; live presents paced on the guest clock (`dx-pacing`, see below) |
| diablo | PASS | 329s | canvas tokens as base64 RGBA; mixer peak on the guest clock |
| starcraft_shareware | PASS | 7s | |
| red_alert_95_demo | PASS | 6s | |
| gl-hexen2 | PASS | 2s | host-initiated export calls no longer count as crossings |
| audio-moorhuhn3 | PASS | 21s | a closed VFS handle keeps its provider-backed data |
| glide-nfs2se | PASS | 14s | software executor; the WebGL row passes on the laptop |
| threads-diablo | PASS | 89s | `--threads --threads-serial`: two guest-thread Workers adopted |

heroes3 failed from origin/main 3759b01f1 on. Memory, crossings and PNG
agreed, but at batch 4200 the restored run held a `_dxFrameLayer` and the
straight run did not. Bisecting the four DirectDraw commits since 14ec8ff7b
put it on 704c1f139 (GetSurfaceDesc split outputs): from then on Heroes III
goes through the live DirectDraw present path (`presentDxIfDirty`, armed by
`--repaint-every`). run.js rate-limits those presents to one per
`--dx-present-min-ms`, and it measured that on host wall time, so whether a
pending present had run by N+k depended on how fast the run went; a restored
run is far faster than the straight one. A snapshot session now paces them
on the guest clock (a pure read), and part `dx-pacing` carries the pending
flag and the last present time; a run without a snapshot flag keeps the wall
clock. The fallback presenter's own bookkeeping (it re-presents a primary
only when its signature changes; live slots, explicit primary, generations)
lived in host-imports closures the coverage list had as "unclassified"; it
is part `dx-present` now. Saving that alone did not fix the row -- the
pacing did. No readback in either.

The guest-caused crossing filter first captured a JS stack per import call.
That cost about 0.4 ms per call and made Moorhuhn 3's and Diablo's VERIFY
runs take hours. A run-depth count replaced it, with identical counts. It
first lived in the shipped `$run` (two global writes per batch) and measured
+0.3..0.8% Spelunky gameplay CPU on the bench box, above the ±0.15% layout
band of placebo builds, and a wrapper function in the shipped module cost the
same. It now exists only in the snapshot twin (`addRunDepth`), so the shipped
`$run` is main's.

What the branch costs a run with no snapshot flag (bench box, cores 4,6,
fixed work, n=6, gameplay-window user CPU against two origin/main arms):

- The shipped wasm is byte-identical to origin/main's. The earlier wasm
  difference was the S12 moves, now on their own branch.
- The JS cost was all in `test/run.js`; main's run.js with this branch's
  lib/ measured +0.06%. The `run-loop` part's save/restore closures named
  about twenty locals the batch loop touches every batch (stuck detector,
  counters, input queues). A local a closure names lives in `main()`'s
  context instead of a register, so the loop paid for it with no snapshot
  armed: +0.39% Spelunky. The loop now builds the part's state object only
  when a session is active and applies a restore inline, and no closure
  names a loop local. Two runs after that measured Spelunky at +0.15% and
  +0.40% (null band 0.06%); heroes2_demo is in the band.
- Pass 5 moved every snapshot closure out of `main()` into
  `lib/snapshot/run-wiring.js` (main() gains `snap` and `snapLoop`, which no
  closure names). On the old base that measured the same as before (+0.33%),
  so the remaining number was not main()'s locals. Placebo arms of main's
  run.js with five extra `ctx` keys, or five extra main() locals, measured
  -0.33% and -0.19%: with this function size, a few tenths of a percent on
  Spelunky is code layout, either way.
- On opt/merge-stack 8fcd9f3cf (n=6): Spelunky +0.15% (the two main arms
  span -0.09..+0.05%), heroes2_demo +0.08% (main arms -0.12..+0.44%).
  **Keep it that way:** a closure in `main()` must not name a local that
  the batch loop reads or writes.

Replay recording also works from a snapshot. Steps:
1. Save with `--snapshot-save` on the gexport'd module.
2. Record `--replay-record` with `--snapshot-load` over the window.
3. Replay with `tools/wasm-replay.js replay`.

On heroes2_demo, saving at 1700 and recording 1700..1705 gave a replay end
hash equal to the recorded one.

## Gaps

- **Workers (S8).** Parallel `--threads` runs are not deterministic, so
  VERIFY needs `--threads-serial`, and a Worker send frame open at a loop
  top (free-run only) is covered by a unit test, not VERIFY.
- **GPU journal (S10).** Content only the GPU produced is not reproduced past a
  lossy keyframe (see the journal section). The browser's render-Worker GPU
  route (stage D) still refuses.
- **DirectSound notify pump** still refuses while its interval runs.
- The browser host (stage D) is out of scope.
