## Run

**Intro skips are on by default for registered apps.** An app's `skipIntro`
(`lib/apps.js`, [skip-intro.md](skip-intro.md)) adds its game-side lever or
scripted Esc. `--no-skip-intro` keeps the real intro. Any explicit `--input`
turns the skip off unless `--skip-intro` is also given. One
`[skip-intro]` line says what was applied.

**Current deterministic clock selection (2026-12-03):** `test/run.js`
defaults to `--clock=service --cpu-blocks-per-second=5000`. Guest milliseconds
are `floor(total retired blocks across all instances * 1000 / rate)` plus
explicit idle/pacing charges. Reads do not manufacture time. This is an
abstract CPU service model, not an x86 frequency or a presentation rate.
`--clock=batch` selects the legacy batch clock; an explicit
`--tick-ms-per-batch=N` or an app's finite `cliTickMsPerBatch` selects it when
`--clock` is omitted, and so does a usable startup mapping (an app's
`startupClock` or `--startup-clock=`), which the service clock refuses
(Comanche Gold). Explicit `--clock` wins that selection, and `--real-ticks`
uses elapsed wall time. Separately, `--branch-clock` activates branch-based
block charging through `test/runner-experiments.js`; it does not select the
clock source or set milliseconds per batch. For the retained GTA2 window,
raw globals confirm branch charging was active in both instances.
See the [GTA2 clock diagnosis](re-notes/gta2-presenting-window-clock-diagnosis-20261203.md)
for original ledger evidence and bounded presentation-window selection.

**The rate is the CPU the guest believes it has, and it can be changed
mid-run:** `--input=B:cpu-rate:N` or, in a `--control --frozen` session,
`{"action":"cpu-rate","rate":N}` re-prices every later block at `1000/N` ms and
keeps the current millisecond (the ledger's paused offset absorbs the
difference; WAT readers re-attach). A snapshot saved afterwards carries the
rate in its `clock` part and restores it under the original launch flag.
Reach for it when real-time work paid per guest second -- a software audio
mixer -- outgrows the modeled CPU: GTA III's Miles mixer + reverb3 cost ~3M
blocks per guest second in an alley, 15x a 200000 blocks/s CPU, so the mixer
holds Miles' lock and the game gets a frame every few dozen guest seconds.
Booting at 200000 and switching to 5000000 at first control keeps a boot cheap
and the game unstarved ([GTA III notes](re-notes/gta3.md)). Refused under
`--threads` (Worker clocks keep the launch rate).

**An app that always needs a faster CPU registers it:** `cliCpuBlocksPerSecond`
in `lib/apps.js` replaces the 5000 default (the flag still wins; the browser
never reads it; `lib/startup-clock.js` `defaultCpuBlocksPerSecond`). Zuma
Deluxe registers 500000: BASS's update thread costs ~9000 blocks per wake, so
at 5000 blocks/s it was always overdue, took 46% of all blocks and starved the
loading main thread -- the title never drew ([Zuma notes](re-notes/zuma-deluxe.md)).

`--trace-input-dispatch` adds bounded CLI input timing observations (at most
1,000 records plus one suppression notice per process). It works with
`--quiet-api --quiet-blocks`; without the trace flag, existing output stays
unchanged. `[input-schedule]` records the requested `scheduledBatch` and the
actual injection batch, before the action runs; it does not prove an event was
queued. `[input-enqueue]` identifies raw scripted MSG objects actually queued.
`[input-dequeue]` records when `h.check_input` consumes an event, with full
32-bit wParam/lParam, source and a per-consumption `dequeueId`.
`[input-dequeue-route]` uses that ID for the polling guest's focus routing result
(hwnd 0 lets WAT select its default). Empty polls produce no new timing record.
`[dispatch-input]` records mouse/key MSG contents when the main CLI instance
enters DispatchMessageA/W, before its handler runs. These observations do not
cover independent worker API loggers, DirectInput polling or completed wndproc
execution.

Each record includes the observed `batch` and a non-advancing `guestMs` from
the existing guest clock's publish path. The trace's legacy `clock=batch`
label means the deterministic publish path: the aggregate service clock by
default, or the batch base with rebases/pauses when batch mode is selected.
`clock=real` uses the existing
scaled/mapped elapsed clock. `lastGuestTick` records the last actual return
through the main host's guest-clock reader, after startup dilation or other
mapping, in either mode. Before its first observed call it is `unavailable`.
This value can be stale, including across startup release: publishing time does
not change it. Host hooks that share this reader also update the observation;
it does not report independent worker threads' last API reads or QPC's separate
microsecond interpolation. It is never the raw underlying batch-clock state.
Neither value is computed from the scheduled batch, and tracing spends no
guest clock probe. Raw enqueues retain `enqueueId`/`scheduledBatch` at dequeue
only by object identity. Renderer actions may suppress, combine or generate
multiple events, so their schedule-to-dequeue identity is unavailable.
Dispatch always says `correlation=unavailable`: an identical MSG tuple cannot
prove which host dequeue produced it, especially with repeated keys or mouse
events. Compare observed windows without treating matching tuples as IDs.

For a separately authorized Penguin follow-up with its registered original
assets installed, retain the matched schedule and add
`--screen=800x600 --trace-input-dispatch --quiet-api --quiet-blocks` to
`node test/run.js --app=penguin_command_1611 --no-build ...`.
`--screen=WxH` is the existing host viewport option; review captures for the
full client/cannon area. Use observed dequeue/dispatch batches to place later
capture brackets; scheduled `34800:keydown:65,34900:keyup:65` alone does not
establish delivery time. This diagnostic change has source-level regression
coverage, not a new Penguin gameplay qualification. Run the lightweight test
with `node --max-old-space-size=256 test/test-cli-tick-ms-input.js --source-only`;
it executes production CLI hook bodies with real clock/trace code and controlled
queues/MSG memory, without instantiating the guest VM.

- **Browser:** Open `index.html` (at repo root), select an app, click Launch. Live build deployed at https://wine-assembly.berrry.app via `tools/deploy-berrry.js --update`.
- **CLI:** `node test/run.js --exe=path/to/exe [options]` — headless execution with auto-build. A registered EXE gets that app's explicit file manifest; an arbitrary bare `--exe` mounts only the executable. Add repeatable/comma-separated `--vfs-include='*.dat,plugins/**/*.dll'` patterns (relative to the EXE directory) for ad-hoc companion assets, or prefer `--app=ID`. Repeatable `--vfs-mount=HOSTPATH=GUESTPATH` mounts one host file at an exact guest path, and is applied after the app's manifest, so it replaces a single manifest file for one run without touching disk (e.g. a test INI: `--vfs-mount=scratch/x.ini=c:\System\UnrealTournament.ini`; mount every alias the manifest gives that file). `--vfs-stream=HOSTPATH=GUESTPATH` is the same but provider-backed like a streamed browser file (async range reads with `--lazy-ranges=MS` latency, the page chunk cache), so a reader parks on IO_WAIT per missed chunk; harness EXEs (`tools/snapshot-harness-fixtures.js`) use it. Key flags: `--verbose`, `--trace`, `--trace-api`, `--trace-gdi`, `--trace-host=fn1,fn2`, `--no-close`, `--break=0xADDR`, `--break-api=Name`, `--watch=0xADDR`, `--dump-gdi=DIR`, `--max-batches=N`, `--batch-size=N`, `--tick-ms-per-batch=N`

  **`--quiet-api` is close to free speed on any API-heavy app, so pass it unless you are reading the API log.** Every Win32 call prints an `[API]` line by default — Diablo emits 96,787 of them by its main menu and 724,015 by the time it reaches gameplay — and that write is blocking I/O on the thread the guest runs on. Measured back to back on the same 1000-batch Diablo command line: 3:53 wall / 25.1s user CPU by default against **1:17 wall / 25.1s user CPU** with the flag. Identical CPU, three times the wall clock — the whole difference is the process waiting on stdout, and on a loaded box it is the difference between a run finishing and a run being SIGKILLed at its timeout. `--trace-api` and friends are unaffected; this only suppresses the unconditional one-liner.

  **`--tick-ms-per-batch=N`** selects the legacy batch clock when `--clock` is omitted and sets its milliseconds per batch (200 if batch mode is otherwise selected without a rate). Reach for it whenever a game's engine steps on a `WM_TIMER` and the capture shows the clock already expired: at the default 200ms/batch Chip's Challenge burns its entire 100-second level timer in 500 batches and puts up "Ooops! Out of time!" before any `--input` lands. `--real-ticks` is not the fix — a 16-bit app runs 5000 batches in a third of a second of wall clock, so its 110ms timer fires about three times in a whole run and nothing ever moves. `--tick-ms-per-batch=5` reaches real gameplay. An app that always needs another clock registers it in `lib/apps.js` as `cliTickMsPerBatch` (the flag still wins; the browser never reads it). A batch is a fixed block budget, so for a CPU-bound renderer 200 ms/batch reads as a machine that takes minutes per frame: the seven Plus! 98 D3DRM savers register `2`, because at 200 their scene timers expire before the first Flip and the device is rebuilt after every frame.

  **The guest calendar is pinned by default to `1999-06-01T12:00:00Z`** (it then advances with guest time), so two runs of one command are the same run even when the guest seeds from the time of day — Deus Ex diverged per wall-clock second before this. `--wall-clock-ms=N` or an app's `wallClock` in `lib/apps.js` picks another date; `--real-calendar` gives today's date; `--real-ticks` keeps the real calendar unless a calendar pin takes precedence. **The time zone is pinned too, to UTC**, so `GetLocalTime` reads 12:00 on a PDT laptop and on a UTC box alike, and agrees with `GetTimeZoneInformation`'s zero bias. `--tz=IANA/Name` picks a zone; `--real-timezone`, `--real-calendar` and `--real-ticks` keep the host's. The browser always uses the real date and zone.

  **An explicit `--wall-clock-ms` advances the calendar by the deterministic backing clock (`batchClock.batchTicks()`), which uses legacy batch time under `--real-ticks`.** For interactive captures whose deadlines use CRT `time()` and must track elapsed wall time, use `--real-calendar --real-ticks` and omit `--wall-clock-ms`; specify `--tz=UTC` if the capture needs a fixed zone. Barrage 1.0.5 uses `time(NULL) + 180` for its round deadline: its [clock audit](re-notes/barrage-105.md) found that the pinned calendar expired the round early, while the unpinned real-calendar run matched host and guest tick intervals and preserved the full round deadline. This applies to calendar-based deadlines; retain the batch-timer guidance above for short 16-bit `WM_TIMER` runs.

  **`--batch-size` is a budget of BLOCKS, not steps, and a block is not a fixed amount of work.** `run(N)` spends one `$block_budget` per basic block, and the `$steps` quantum is 256 block transfers per visit to the run loop, counted at block ends rather than in every dispatch — so one block can be a 3-instruction loop head or an entire folded sprite row. Measured on Diablo (`--batch-stats` + `--handler-hist`): **6.9 ops per block** in its Smacker intro against **282 ops per block** in its menu, a 41x spread inside one app. Ops per second is flat at ~7-9M across both, so the emulator is not "slower" in the menu at all — batches are simply a meaningless unit of work, and any per-batch number (batches/s, ms/batch) silently changes meaning when the guest's code shape changes. Quote ops, or quote wall time for fixed work.

  **Under the legacy batch clock, this is also why time-paced content stalls.** Its base is `batch * TICK_MS_PER_BATCH` before rebases and pauses, so guest time advances per batch while *work* per batch varies 41x — and it varies the wrong way: an app sitting in a tight polling loop retires tiny blocks, so it is granted the fewest ops per guest-second exactly when it is waiting for time to pass. At the defaults that intro is being run on a machine doing ~35,000 ops per guest-second against ~100M for a real Pentium. Anything pacing itself off `timeGetTime`/`GetTickCount` — an intro video, an animated menu, a timed fade — then renders a fraction of a frame per guest second and looks *stalled*, which reads convincingly as a broken decoder. Diablo's Blizzard North logo is byte-identical for 23,000 batches for exactly this reason (`--trace-sched` has the main thread inside smackw32 working the whole time, and an API census counts 10,068 `timeGetTime` calls against 62 surface Lock/Unlock pairs) and plays straight through at `--batch-size=200000`. When a timed animation appears frozen, raise `--batch-size` before you go looking for a decoder bug.
- **CLI, by app id:** `node test/run.js --app=sol` — takes the exe, its DLLs, its data files and its command line from `lib/apps.js`, the same registry the desktop icons read, so the CLI mounts exactly what the browser mounts. `--app=` with an unknown id prints the full id list. An explicit `--exe`/`--args` overrides the registry.
- **DirectX version key:** every fresh registry has `HKLM\SOFTWARE\Microsoft\DirectX` `Version` "4.09.00.0904" / `InstalledVersion` 00 00 00 09 00 00 00 00 (DirectX 9.0c, as Wine's wine.inf writes it; `lib/storage.js`). An app's `startupRegistry` overrides a value; `directx: 'absent'` on the app (or `--directx=absent`, which also works for a direct `--exe` run) removes the key before any installer registry or `startupRegistry` is applied, for a launch that must see no DirectX installed (Shadow Man's genuine DSETUP path).
- **PNG render:** `node test/run.js --exe=path/to/exe --png=output.png`
- **GPU stream dump:** `--gpu-stream-dump=FILE` tees every GPU stream v2 record (plus the arena bytes it reads) into a `GPSD` dump for `tools/gpu-stream.js list|stats|replay` ([format](gpu-stream-v2.md)).
- **GPU stream texture-cache diagnostics:** `--gps-tex-diag` hashes every decoded Glide/D3DIM texture and counts evictions, invalidation causes and content repeats (`gps_stat` 16..31); the exit `[gps]` lines print them next to the shared per-API frames/draws/readbacks/uploads ([accounting](gpu-stream-v2.md#ring-directory-entry)).
- **Remote/headless control:** add `--control-stdin` for newline-delimited JSON
  commands on stdin. Add `--frozen` to park before the first batch and advance
  only through `{"action":"step","n":N}` commands; snapshots and PNG captures
  remain available while parked. Use `--max-seconds=N` as the in-process wall
  clock guard for controlled runs, so no external `timeout -s KILL` wrapper is
  needed. With `--snapshot-control`, `{"action":"snapshot-save","path":P}`
  queues a snapshot at the next quiet loop top (it replies at once; the save
  is logged, and `{"action":"snapshot-status"}` lists each save's done flag
  and batch), and `{"action":"snapshot-load","path":P}` restores over boot,
  so it is admitted only while a `--frozen` run is parked before its first
  step; the next `step` continues from the saved batch
  ([snapshot.md](snapshot.md)).

  Keep the owning controller's stdin open. With Codex `exec_command`, use
  `tty:true` for a persistent stdin-driven launcher, then send commands with
  `write_stdin` using its returned session ID. Giving only the child
  `stdio: 'pipe'` does not keep the launcher's stdin open. Check a new launcher
  through the actual tool transport with a finite host-only probe before
  starting a guest. The Cave Story probe on 2026-12-23 observed immediate EOF
  without a TTY; the same TTY controller received both input lines and exited
  normally (`scratch/runs/P2-cave-interactive-launch-probe-20261223/`).
- **Real threads (CLI):** guest threads use the cooperative scheduler by default; `--no-threads` selects that mode explicitly for reproducible A/B commands. `--threads` instead gives every guest thread its own node `worker_thread` over the one shared memory — the headless twin of the browser's Worker backend. The guest's *main* thread stays in-process, so this is not identical to the browser, but it is the only automated coverage of the shared-memory locks, the per-thread RPC blocks and the wait-completion path. The two mode flags are mutually exclusive. Add `--threads-serial` to run one guest thread at a time (splits "race" from "wrong per-thread state" in one run) and `--thread-batch-size=N` to set the steps per worker slice (default `--batch-size`, min 1000 — the browser's own rule: host.js hands its main step count to every worker, so main and workers retire work at parity. The old default, `--batch-size` × `--thread-slices` with a 20000 floor, let workers outrun main ~27× and manufactured a startup race in Hype that no real machine and no page run has). `--trace-thread` also reports why a thread got no slice this batch. Runs print a `critical sections:` line, a `held critical sections at exit` list (each section's owner, `LockCount` and `RecursionCount`) and a per-thread `csPark/steal`, `csBadLeave`, `waitingOnCS=… heldBy=…` column whenever a guest thread blocked on a `CRITICAL_SECTION`. **Read the held list first on any threads hang:** a climbing `csPark` says somebody is waiting, but only the owner/counter state says why — a section whose counters sit below the values `InitializeCriticalSection` writes (`lock=-1 recursion=0`) can never be released by the guest again, and a nonzero `csBadLeave` names the thread that put it there. A section owned by a thread that has already exited is released automatically at exit. Sections are never taken by force by default, because doing so rewrites `LockCount`/`RecursionCount` under the owner and the guest CRT reads those — `--cs-steal-after=N` turns it back on for the one measurement it is good for, telling "waiting forever" apart from "took it". See `docs/design-real-threads.md` for what worker mode does and does not get right yet.
- **Child processes (CLI):** a guest CreateProcess with redirected std handles always runs as a real child emulator (pipes over the vlan wire, `docs/design-anonymous-pipes.md`). Any other CreateProcess only does with `--spawn-processes` (or `spawnProcesses: true` on the app in `lib/apps.js`); without it the call reports success and no child runs, which installer-extraction tests rely on. A spawned child gets a snapshot of the guest's C:\ and registry, finds its exe on that C:\ (current dir, exe dir, SYSTEM, WINDOWS), and what it leaves is merged back before the parent's wait on it returns — so `instmsi -> msiinst -> msiexec` installs Windows Installer in one run. `--pipe-child-args="..."` passes flags to every child down the tree (`--input=B:dlg-cmd:ID` answers a grandchild's dialog). Each child is another 512 MB guest: a three-level chain is boat-sized. The browser does the same with visible in-page instances (host.js `process_spawn`, `VirtualFS.mergeChildFrom`).
- **Memory child handoff:** `--spawn-processes --child-transport=memory`
  forks real CLI hosts for ordinary CreateProcess/ShellExecute/WinExec children
  and grandchildren. The default `--child-transport=disk` retains the host-tree
  transport. Memory mode sends PE bytes, the private writable C: namespace,
  empty directories, file names, attributes, FILETIMEs, C: volume metadata and
  registry/INI state over token-bound, sequenced, hashed Node IPC chunks. It
  preserves raw command-line spelling, quotes and spacing in GetCommandLineA/W,
  and explicit/inherited cwd. The current startup layout supports ASCII raw
  lines up to 383 bytes and parsed arguments up to 200 bytes; memory launches
  outside those bounds fail closed, rather than silently truncating them.
  Readonly drives carry source-owned mount recipes and pins; children reopen
  and verify the original sources without exporting media bytes. Writable lazy
  entries must support synchronous materialization. Other writable drives and
  redirected-pipe children are currently refused in memory mode. Launch faults
  fail closed instead of falling back to a trace-only process ACK.

  Each child sees a fork-time snapshot, not live parent/sibling edits. After a
  normal guest ExitProcess (including nonzero exit), a complete validated delta
  merges changed files, directories and whiteouts before its wait is signaled.
  Untouched parent files and registry keys survive. Conflicting parent writes,
  open parent file handles, changed registry keys, altered volume/source
  ownership, malformed/incomplete IPC, host failure and cancellation reject the
  delta. Refused writes restore the original namespace, bytes, metadata and
  registry before returning failure; watcher notifications are deferred until
  commit. A hook with irreversible external side effects is outside that
  transaction; an exceptional rollback failure is explicitly `partialApplied`.
  A guest-exit message alone never permits merging: the native host must
  exit and both output pipes must close. Guest process handles keep virtual IDs;
  optional `WINE_COM_PROTOCOL_DIR` receipts correlate them with actual OS PIDs,
  exits, EOFs and merge results. A normally exiting parent keeps its host and
  desktop authority until its children drain. Cancellation terminates children
  and discards their deltas. Volatile installation lasts only for that process
  tree; this provides no durable installation or concurrent shared filesystem.

- **Process desktop polling (`lib/process-desktop.js`).** Every CLI process
  joins one desktop namespace (the root hosts its authority) so related
  processes see each other's windows. Its `poll()` runs every batch and from
  every `check_input`, but costs a synchronous round trip only when there is
  news: the authority pushes a frame when it queues a post/activation for a
  session and when the number of live sessions changes, and the client worker
  mirrors those into shared counters main reads without blocking. A lone
  process therefore polls nothing and publishes its rows only from the
  window-changing host imports; once another session is live, rows are
  published every poll again (a new peer forces one publish on the next poll).
  Lookups (`FindWindow`, foreign `GetWindow*`) still round-trip on demand.
- **Batch-loop fast path.** With a local main owner (the default) and neither
  `--trace-main-scheduler` nor `--d3dim-render-owner`, the batch loop makes the
  same owner calls in the same order without `await`ing them
  (`mainExecutionSuspendedSync`, `ThreadManager.noteMainSleepLocal` /
  `checkMainMessageWaitLocal`), and awaits the COM drain, wave-callback pump,
  io/timing-wait services, native-fault latch and Worker send resolver only
  when each has work. It keeps one microtask turn per batch at the top of the
  loop. Each settled `await` used to suspend and resume the whole (huge,
  interpreted) `main()` closure. Output is unchanged: same PNGs and API/batch
  counts (evidence `scratch/runs/20261125-cli-harness-overhead`).

- **Vsync'd DirectDraw Flip** (`docs/frame-pacing-census.md`, "Vsync'd Flip"):
  - It is on by default.
  - `--no-flip-vsync` restores the instant, unpaced Flip, for A/B runs.
  - `--flip-caps=interval,novsync` makes GetCaps report
    DDCAPS2_FLIPINTERVAL / DDCAPS2_FLIPNOVSYNC, so DDFLIP_INTERVALn /
    DDFLIP_NOVSYNC are honoured.
  - At exit, the `[flip-vsync]` line reports:
    - vsync'd flips, and flips that passed NOVSYNC (and how many were honoured);
    - parks by kind (flip, lock, blt, spin);
    - WASSTILLDRAWING answers;
    - frame ends left to the vsync, with a per-thread breakdown.

- **Prefer the CLI's own `--max-seconds=N` guard.** Controlled test harnesses
  should launch `run.js` directly and ask it to stop or quit over stdio; do not
  wrap normal runs in `timeout -s KILL`. The internal guard is checked between
  batches, preserves shutdown diagnostics and lets the process clean up. An
  external SIGKILL deadline is only a last-resort harness guard for an
  untrusted regression that might never return from one WASM batch.


### Superseded shared-worktree defaults (preserved baseline)

The paragraph below preserves the pre-reconciliation shared text verbatim. The current defaults and instructions are in the Run section above.

- **Real threads (CLI):** guest threads use the cooperative scheduler by default; `--no-threads` selects that mode explicitly for reproducible A/B commands. `--threads` instead gives every guest thread its own node `worker_thread` over the one shared memory — the headless twin of the browser's Worker backend. The guest's *main* thread stays in-process, so this is not identical to the browser, but it is the only automated coverage of the shared-memory locks, the per-thread RPC blocks and the wait-completion path. The two mode flags are mutually exclusive. Add `--threads-serial` to run one guest thread at a time (splits "race" from "wrong per-thread state" in one run) and `--thread-batch-size=N` to set the steps per worker slice (default `--batch-size` × `--thread-slices`, min 20000 — **not** `--batch-size`, which is tuned for the opposite constraint). `--trace-thread` also reports why a thread got no slice this batch. Runs print a `critical sections:` line, a `held critical sections at exit` list (each section's owner, `LockCount` and `RecursionCount`) and a per-thread `csPark/steal`, `csBadLeave`, `waitingOnCS=… heldBy=…` column whenever a guest thread blocked on a `CRITICAL_SECTION`. **Read the held list first on any threads hang:** a climbing `csPark` says somebody is waiting, but only the owner/counter state says why — a section whose counters sit below the values `InitializeCriticalSection` writes (`lock=-1 recursion=0`) can never be released by the guest again, and a nonzero `csBadLeave` names the thread that put it there. A section owned by a thread that has already exited is released automatically at exit. Sections are never taken by force by default, because doing so rewrites `LockCount`/`RecursionCount` under the owner and the guest CRT reads those — `--cs-steal-after=N` turns it back on for the one measurement it is good for, telling "waiting forever" apart from "took it". See `docs/design-real-threads.md` for what worker mode does and does not get right yet.
