# Snapshots: save, load, verify

## Current shared checkout integration (2026-12-02)

This document was recovered from upstream `536063c4c7763a527f94efee03efd1102995e6ce`.
The current CLI now wires these flags to the snapshot session and WARP
recorder. Host parts, clocks, input queues, storage, cooperative threads,
Worker state and GPU journals are restored over boot. Recovery was applied
incrementally, preserving the shared checkout's existing host changes.

Snapshot compression is optional per chunk. Compression requests use native
Node zstd when available, or portable zlib-wrapped DEFLATE on hosts without
zstd (including maintained Node 20). Uncompressed chunks remain raw; META
and DIGS remain raw in session saves. No caller selection change is needed.

WASNAP container version 1 now defines codec tags `0` (raw), `1` (zstd), and
`2` (zlib-wrapped DEFLATE, RFC 1950/1951; neither raw DEFLATE nor gzip).
Lengths describe the original and stored bytes; chunk SHA-256 and the trailer
digest retain their existing meaning. Decompression and exact length checks
precede chunk hash verification. Restore fingerprints, host schema checks,
per-part digests and non-hermetic refusal rules are unchanged.

Updated readers accept legacy raw files on Node 20 and newer, and legacy
zstd files on a host with native zstd support. Node 20 still explicitly
refuses zstd input; this fallback does not transcode retained recordings.
Readers predating codec `2` reject these new compressed chunks with
`unknown codec 2`; update the reader or write all chunks with `compress: false`
through the format API when legacy-reader compatibility is required. The CLI
has no raw-output override. No existing codec tag is reinterpreted and the
container framing/version is unchanged. The perf-gate metadata reader only
reads the session's raw META chunk; engine-shell replay readers consume WARP,
not WASNAP, so neither needs a new decompressor.

The isolated replay helpers are available. For a genuine existing WARP,
use its exact recorded module (including the snapshot run-depth wrapper):

```sh
flock /tmp/wine-goal12-emulator.lock node tools/wasm-replay.js replay \
  --log=/absolute/window.warp --wasm=/absolute/recorded.snapshot.wasm \
  --engine=d8 --process-receipt=/absolute/d8-process.json
```

Set `WARP_D8` or `WARP_SM` to the actual shell executable; `--engine=sm`
selects SpiderMonkey. Bound the command with the normal supervisor/watchdog.
`--process-receipt` retains the raw child stdout/stderr, status and signal,
including CPURUN's whole-process user+system counters. The replay fails if
the nested process fails, is signaled, or lacks an unambiguous successful
CPU receipt. This output is an observation, not a perf-suite game receipt:
original guest time, presented frames, capture provenance and engine metadata
still require their original evidence and the existing receipt assembly.
Use the engine binary directly for an engine-process measurement. A shell
wrapper that starts a descendant cannot establish the suite's `descendants:
none` scope. The counters include compilation, restoration, tier-up and final
verification; replay `pureMs`/`windowMs` are not replacements for them.

`node tools/wasm-replay.js prep --snapshot --wasm=/absolute/base.wasm`
creates the actual snapshot twin, `base.snapshot.wasm`, and its unshared twin.
Ordinary `prep` creates a different `base.gexp.wasm`; it must never be
substituted for the snapshot twin when replaying a snapshot-derived WARP.
Prefer the retained exact module over regenerating it.

The recorder prints `[replay-boundary]` JSON at its exact SNAP/END loop tops.
Subtract the original `guestMilliseconds` and presentation `frameEnds` counters
there to obtain the window's denominators. These guest observations are
separate from the replay engine's whole-process user+system CPU counters.
The full locked build and focused snapshot tests are required when changing
this integration; compiling a module alone does not establish a passing build.

Full-state snapshot and restore of a CLI (`test/run.js`) process. You save
at the top of batch N and load later to continue from N. The continuation
is identical to the run that never stopped, and VERIFY proves this for every
app in the corpus. The design, open questions and rationale are in
[design/host-snapshot.md](design/host-snapshot.md). This page covers how to
use snapshots and what they cover today.

### Owned shared heap restore (6344, 2026-12-15)

A load runs after normal PE/DLL bootstrap. That bootstrap may already use
`HeapCreate(HEAP_SHARED)` and allocate live system-heap storage. A populated
target is therefore normal for snapshot-load, while the ordinary authority
import default must still reject it with `ESHAREDHEAP_TARGET`.

In run `snapshot-shared-heap-fix-20261215T6344`, the actual upstream Deus Ex
restore control makes `HeapCreate(0x04000000, 1, 0)`, two zeroed
`HeapAlloc(..., 8, 20)` calls and their bookkeeping writes before restore.
Its boot export contains two 24-byte extents, sizes 20, top 48, no free
blocks or critical sections. The unchanged upstream restore fails with
`ESHAREDHEAP_TARGET`. The retained transport trace maps the actual wasm
stack to `$shared_heap_api`, `$handle_HeapAlloc` and API dispatch through the
exact compiler facts. The retained 40-frame stack continues through
`dllMainSteps`, `callDllMainAsyncOwned`, `callDllMainAsync`, `loadDllsAsync`
and `initializeNativeGuest`: these allocations occur in real DLL attach
execution, before the run-loop's `restoreAtStart`. This is initialized heap/restore coverage, not a
gameplay milestone. The minimal populated-target regression also includes
a recursive critical-section owner and queued waiter.

Replacement is an explicit private-owner transaction. The authority first
validates its complete current transport census and the old heap graph,
including live creators, owners and waiters. It builds and validates an
isolated candidate under the proposed fresh thread identities. Preparation
does not register those identities over the boot heap. Commit rechecks the
exact census, participant revision, heap object, epoch and generation, then
installs candidate heap and participant identities at one serialized point.
All heap operations and registration changes remain `EBUSY` while staged.
The session also validates actual restored manager records and native Worker
endpoint/physical CPU custody before commit.

A later part/digest/commit failure restores the old heap object, full backing
bytes, allocator and synchronization graph, participant identities, manager,
memory, globals and session state. Finish retires the successful transaction.
Participant disconnection invalidates commit; rollback never recreates a
disconnected session. Unowned/external or retired participants and stale
generations/epochs remain hard errors. Allocator and thread-incarnation ABA
tests retain the monotonic epoch check. No refusal exception or empty-heap
guard bypass is involved.

Physical identities are fresh on every load: host process key, transport
session, process incarnation and thread incarnations. VERIFY records a
complete checked source/target mapping covering identities, source census,
holders, section creators, owners and waiters. Both complete heap graphs pass
the production importer in opposite directions before equality is accepted;
old physical sessions or thread incarnations cannot be reused. Guest TIDs,
holder handles, heap generation/handle, all 16 MiB backing bytes (including
freed/tail storage), allocations, free ranges, section cursor, liveness,
recursion, grants and waiter order remain significant. Unknown envelope
fields remain significant. Container and shared-heap format versions remain
unchanged; no saved UUID is used to reconnect to a live authority.

The 6344 maintained `tools/snapshot-verify.js` matrix used freshly earned
quiet saves, Node 24.22.1 and the exact origin `a1fa5f8e5` compiled module
(module SHA-256 `1a29a1697bbdc68322ef6f49f35f78aa0e85a58cedf2b77f18b4c05e3fc38d30`)
with the candidate's audited Git-source overlays. Local unpublished 6276
was a starting implementation, not upstream acceptance evidence. The
upstream-only Deus Ex control failed with `ESHAREDHEAP_TARGET`.

| App | Quiet save / continuation | Instances | Shared heap in actual export | Maintained verdict |
|---|---|---|---|---|
| `deus_ex_demo` | 20 / 30 | 1 | two live allocations | PASS |
| `ut2003_demo` | 20 / 30 | 1 | two live allocations | PASS |
| `unreal_special_demo` | 20 / 30 | 1 | two live allocations | PASS |
| `spelunky_classic` | 300 / 310 | 2 | two live allocations | PASS |
| `sol` | 20 / 30 | 1 | absent (`state: null`) | PASS |
| `elasto_mania` | 20 / 30 | 1 | absent (`state: null`) | PASS |

Every row compared all 25 container chunks except timestamp-bearing META,
including complete MEMM, all 5,126 mutable globals per instance and all 21
host parts, both at continuation and round trip. Output PNGs matched.
Shared-heap comparison recorded the validated physical identity mapping;
all other state bytes matched exactly. All 72 observed desktop/authority
Workers exited and their terminate Promises joined. The common flags were
`--no-threads --no-audio --clock=batch --tick-ms-per-batch=25
--entropy-seed=6344 --batch-size=20000 --screen=1024x768`, with
`--d3d9-gps=null` for UT2003 and Spelunky, and verifier `--k=10`.
These are technical initialized-state restore checks. No retained failed
gameplay route, run-local handoff patch, or refusal override was used.
The first attempted second nonshared app, `winmine_wep`, lacked its EXE
and failed before guest execution; the installed Elasto export qualified
its replacement.

After the owner-authorized main sync, commit `1cdc14ad9` was published in
main `9e11f6222`. The complete six-app table above passed again using
direct main runtime source and a fresh exact-Git main module, SHA-256
`89b29ae1680bfba060fbf19710dc7b92baf15d57ee2257c1946dc5e99de7eb23`.
That module has 5,149 mutable globals per instance; all were compared.
All 72 actual desktop/authority Workers exited and joined. This final
matrix used no runtime source overlay or handoff patch. The separate
shared-checkout focused-test module includes pre-existing frozen WAT WIP;
its distinct hash and read-only Git diff are retained rather than calling
it the exact published module.

The post-sync two-native-Worker test also exposed an existing completion
race: `readExports` sent its reply inside the command, before the command's
finally block cleared its physical busy bit. A receiver could see custody
`6` while the strict adoption guard requires quiescent custody `2`.
`guest-worker.js` now publishes that reply after releasing the command lock
and busy bit. The guard still requires `2`. The 6344 actual-Worker regression
holds the sender for 100 ms after posting each reply, then runs the maintained
two-waiter FIFO fixture and all eleven rollback controls. It asserts the
delay probe actually ran; the old reply ordering is a causal negative.

Focused coverage includes `test-shared-heap-runtime-snapshot-5672.cjs`,
state transfer 5656, the kernel/REP/global-CS cases, actual native Worker
snapshot/actor/restore/FIFO suites 5700/5716/5728/5740 and populated-target
6344 regressions. Native reuse 5752 also passes original/fresh restore and
all four intentional failure controls in both serial and parallel modes,
with actual Worker exit/terminate joins and retired-actor rejection. Its
observer reads the real authority census after atomic commit, rather than
assuming restored births must arrive through a registration request.
The final Node 24 locked build and `check-load-pe-callers.js` pass.
The populated-target regressions verify successful replacement, exact rollback
after a later part failure, complete identity/census preservation, stale
epoch/generation and allocator/participant ABA, foreign participants,
retirement, reentrant mutation and significant-byte negative controls.
Evidence, raw maintained verdicts, commands, source/media/module identities
and recovery recipes are retained in
`scratch/runs/snapshot-shared-heap-fix-20261215T6344/`.

### Compact verifier storage and compatible seeds

`tools/snapshot-verify.js --from-snapshot=FILE` starts its A run from an
already earned snapshot at or before `--at`. C and R load A's newly saved S.
The actual session still validates the exact source-module hash, execution
fingerprint, schema and complete restore; this does not enable cross-build
loads. Use `--snapshot-retranslate` in every translation-policy arm, including
the arm whose flags match the save. Incompatible source modules require a
legitimately earned save from the intended source, without META edits.

Optional `--compact-snapshots --compact-min-free-bytes=N --compact-max-bytes=M`
compares the complete A/C endpoint before R runs. It then stores C-end as a
zstd delta against retained A-end; after the full round-trip comparison it
stores S2 against retained S. `N` includes the owner disk floor plus the
**remaining unallocated** peer reservations; allocated peer bytes are already
in the free-disk measurement. `M` bounds each patch output. These bounds cover
storage conversion, not admission of a new game or its whole capture pipeline.
Retain the normal outer resource guards and serialize with peer captures.

`*.wasnap.recovery.json` pins the exact original bytes, retained base and
patch. `tools/snapshot-phase-storage.cjs` uses the existing
`zstd --patch-from` path with bounded streams, a finite subprocess deadline,
normal close and both pipe EOF checks. An independent decoder compares every
byte against the original before its retirement. Recover into a **new** path
with `restore(manifest, newPath, {maxOutputBytes, minimumFreeBytes})`; this checks
the complete original length and SHA-256. Neither snapshot fields nor raw FP,
Host or instance state are canonicalized. Missing/drifted bases, corruption,
existing output paths and exceeded bounds reject recovery.

## Flags

| flag | what it does |
|---|---|
| `--snapshot-save=B:PATH[,B2:PATH2]` | save at the top of batch B |
| `--snapshot-save=B+:PATH` | save at the first quiet batch at or after B (a refusal slides) |
| `--snapshot-save=B+N:PATH` | the same, but slide at most N batches: past B+N the run stops with the last refusal reason instead of running on unsaved |
| `--snapshot-save-exit` | stop after the last save |
| `--snapshot-load=PATH` | boot, restore at the loop top, continue at the saved batch |
| `--snapshot-retranslate` | with a load: drop every translation even when the µop flags match the save's (all A/B arms start cold) |
| `--snapshot-verify-at=M:OUT.json` | at the top of batch M, write the memory hash, the import-crossing digest and per-part digests, then stop |
| `--snapshot-crossing-log=FILE` | write the crossings themselves, to find the first divergent one |
| `--snapshot-info=PATH` | print the chunk table and META, then exit |
| `--snapshot-census=FILE` | one line per loop top: the refusal (or `-`) and the live host state the parts would save as data; `tools/snapshot-census.js` runs it per app and summarizes first/last batch per state |
| `--snapshot-control` | arm a session with no path, for the `--control`/`--control-stdin` commands `snapshot-save`, `snapshot-load` and `snapshot-status` ([cli-run.md](cli-run.md)) |
| `--entropy-seed=N` | host entropy (`entropy_u32`, the shared-heap generation) comes from a seeded xorshift, and every thread's COM identity stream (`lib/com-ids.js` `seedFromEntropy`: the desktop authority's OXIDs, each process's and Worker's IPIDs and tickets) from the seed and the thread's role, so two boots match byte for byte |

A load must use the same app, the same execution flags and the same wasm.
The fingerprint in META covers these. Flags that do not change execution may
differ between the save and the load. These include `--png`, tracing,
`--max-batches`, `--input` after N and `--replay-*`; `NON_EXECUTION` in
`lib/snapshot/session.js` lists them.

To A/B an execution knob from one saved state, set it with an `--input`
action at the first window batch instead of a launch flag:
`B:spin-park-k:N` and `B:cpu-rate:N`.

### Translation-only flags (µop tier policy and census)

The µop tier's launch knobs only decide how guest code is translated, never
guest state, so they are not in the fingerprint and a snapshot loads under
any of them: `--uop-sse`/`--no-uop-sse`, `--no-uop-sse-native`,
`--no-uop-sse-packed` (§43's natives only, not §44's packed ones),
`--uop-retry-ladder[=N]`, `--uop-opt=MASK`, `--uop-hot-age`,
`--block-exec-walk-k`, `--no-uop-hot-sticky`, `--uop-evict`,
`--uop-desk-bump`, the per-kind `--no-uop-*` switches, `--no-uop` itself,
and the censuses `--uop-census`, `--uop-win-census`, `--uop-x87-census`.
`TRANSLATION_ONLY` in `lib/snapshot/session.js` is the list; a flag goes
there only if every global it sets is in 07d's `xlat_policy_*` table.
`--aggressive-stack` (it elides stack stores), `--branch-clock` and
`--x87-double` (app policy `x87Double`; FLD m80 and x87 register moves drop
extended precision, inexact by design, uop-tier-design.md §49) stay
fingerprinted.

META keeps them as `translation`. A load whose list differs (or any load
with `--snapshot-retranslate`) logs `[snapshot] retranslate: saved [...],
now [...]`, and for every instance:
1. reads this run's policy globals (boot + its own flags) before the restore;
2. restores memory and globals as usual, then writes the policy back;
3. calls `xlat_reset`: every µop program and verdict (`$uop_flush_all`),
   the hot table, the A1 arena choice and fold maps, census buffers, and the
   instance's whole decode cache at its next `$run` loop head (which also
   drops the page index's no-bump marks and every enter op). It is the flush
   `FlushInstructionCache(NULL)` makes; guest state is untouched.

So every arm of an A/B starts from the saved guest state with nothing
translated, each under its own flags. An arm whose flags equal the save's
does not retranslate (it keeps the saved, warm translations and stays
byte-exact for VERIFY); pass `--snapshot-retranslate` to every arm when
they must all start cold. Tier counters (`uop: compiled=...`) are
cumulative from boot, so compare their difference over the window.
A save with guest-thread Workers (`--threads`) retranslates them too.
Their policy globals live in each Worker's instance, so the load works out
the policy a spawn under this run would give a Worker: the module's boot
values plus the setter table it inherits (`lib/worker-imports.js`
`INHERITED_WASM_GLOBALS`, read from the main instance before the
restore). Each fresh Worker applies that table and reports its
`xlat_policy_get` values (`xlatProbe`, before memory is restored, so a
setter's write to shared memory is overwritten). After it adopts its SNAP
the Worker writes them back and calls `xlat_reset`, as the main instance
does. The log line then ends `(main + N guest-thread Worker(s))`.

A VERIFY report carries `xlatPolicy` (every instance's and every Worker's
policy values) and, in `.parts.json`, the globals part `workers` digests.
After a retranslating load a Worker's translation globals differ from a
fresh boot's as the main instance's translation regions do:
`TRANSLATION_GLOBALS` in `lib/snapshot/session.js` names them (decoder
scratch, threaded-code cursor, decode cache, page index, chains, block-exec
and µop state and their counters). A thread record's `uop` (the Worker's
µop counters for the exit report) is not saved in part `threads`.

Exactness needs `--branch-clock`: under the block clock a tier config moves
the block count, which is the guest clock, so two fresh boots under different
tier flags already differ ([uop-tier-design.md](uop-tier-design.md)).
`test/test-snapshot-translation-flags.js` proves it on `dx_boids`: save at
150 under the defaults, then for sse off, ladder 7, ladder 15 with SSE-native
off, census, hot gate (age 512, k 64), tier off and same flags, a fresh boot
under those flags and a load of that one snapshot agree at batch 300 on
`guestHash`, every part digest, crossing count and digest, API call count
and frame, and each instance's `xlatPolicy`. With `--app=winamp_mod
--save=60 --at=140 --args="--threads --threads-serial"` it proves the same
with two guest-thread Workers live at the save, comparing part `workers`
without `TRANSLATION_GLOBALS` (names from `build/watx-facts.json`) when the
load retranslated. Part digests are compared unmasked: the COM session OXID
is drawn from the entropy seed. `--uop-census` from a snapshot logs every
compile after the load (`tools/uop-census.js` reads it as usual).

`B:uop-gate:AGE[:K]` ([uop-tier-design.md §42](uop-tier-design.md)) still
switches the gate mid-window without dropping anything translated before it.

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

`--replay-scan-threads=0` uses the recorder's existing serial full-memory
chunk search instead of scanner Workers. Values 1 through 4 select that many
Workers; omission preserves the default of 4. This changes recorder resources,
not the compared memory, synchronization policy or replay checks. It does not
remove the memory shadow or establish a CPU/FPS improvement. Invalid values
are rejected before auto-build or guest allocation.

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
| desktop | the desktop namespace (owner): every process's session by serial, its published rows and order stamps, queued cross-process posts and activations, the foreground; a child: its own client state |
| process-tree | this process's side of its process tree: exited children and their exit codes, the child count, unread frames on the tree's own pipe wire |
| tree (TREE, TFIL chunks) | each live child process's own whole snapshot, the descriptor that re-forks it (META.tree) and the files it boots from |
| gdi | surface bindings and region presentations (rebuilt through `gdi_set_region_bands`) |
| renderer | windows, z-order, titles, menus, cursors, presentation state |
| dx-present | the DirectDraw fallback presenter: polled slots, last-presented signature per slot (hashed from guest memory), explicit-primary pin, allocation generations |
| di-keyboard | DirectInput keyboard buffers |
| audio | shared audio state, voices, MCI and MIDI state (the headless audio clock is the guest clock); with a live AudioContext or MCI wall timers, a `graph` (ring offsets, stream cursors and queued PCM, notify clocks, remaining MCI/beep time) rebuilt on restore through `audioContextFactory` and re-armed with the time left (`test/test-snapshot-audio-graph.js`); a DirectSound notify pump on a wall interval in a session is an invariant error |
| gps | GPU stream executors and bridge stats, for Glide, D3D IM, GL and D3D9: software executor tables (their data is already in wasm memory); a WebGL executor as a journal (see below) |
| workers | under `--threads`, one SNAP per guest-thread Worker plus its descriptor (see below) |
| net | socket event records (refuses only a wire to a real room) |

## Refusals

A refusal is reported as `part: reason`. With `B+` the save slides to the
next batch where every part is quiet. A save that never becomes quiet before
the run ends reports the last reason.

A save refuses only for a state that is **not hermetic**: one that lives
outside the saved process tree or runs on wall time. The allowlist is
`lib/snapshot/refusals.js`; a part builds its refusal with
`nonHermetic(key, detail)`, and `registry.quiesce`, the tree and the session
throw on any other reason. `test/test-snapshot-refusal-allowlist.js` (unit
tier and build step `refusal-allowlist`) checks statically that no quiesce
hook, `snapshotQuiesce`, Worker `snapshotSaved` reply or tree save returns
anything else.

| key | part: reason | why it is not data |
|---|---|---|
| `vlan-room` | `net`: virtual LAN wire attached | the room peers are outside the snapshot (a tree's own pipe wire is part `process-tree`) |
| `real-ticks` | `clock`: --real-ticks clock is wall time | the clock is wall time |
| `control-lease` | `run-loop`: guarded input ticket pending | an external control client's lease and the absolute wall deadline it chose (see Gaps) |
| `named-event-peer` | `named-events`: a wait registered in the authority; named event X also held by another process | the event is shared with a process outside the saved tree. In a session a wait on an event only this process, or its tree, holds is timed on the guest clock and saved |
| `network-wait` | `threads`: a cross-thread send callback is in a network wait | yield 8: the peer is outside the snapshot |
| `wall-clock-observer` | `threads` (Worker): a draw observer / native user-causal observer armed; a writer observation session enrolled | diagnostic observers a controller arms; each expires, or admits, by `performance.now` |

Everything else is data, settled, or a bug:

- **Settled, with no time bound.** A part's `settle` waits for a hermetic
  operation however long it takes (a Worker starting or retiring, a command
  reply, a slice reaching its boundary, a thread spawn, a DLL lookup or read
  fill inside a send callback, a cross-thread send reaching its park point, a
  wave callback offer's reply, a COM service, lazy mapping fills and chunk
  fetches, the render Worker's queued and submitted batches). A wait longer
  than 10 s logs `[snapshot] settle still waiting on X after Ns` every 10 s,
  so a real hang is visible; it never becomes a refusal.
- **Invariant breaks throw** (`snapshot invariant: ...`): anything settle
  finished still being in flight at quiesce, a host stopped or pumping a
  nested wait at a loop top, a backend that cannot adopt its Workers, a
  Worker module that is not the gexport twin, a COM service or callback frame
  outside settle, a service clock reader inside an export, a GDI presentation
  without a surface or a region presentation that is not a region, a GPU
  executor or render owner without the snapshot journal, a pending executor
  error, a retired desktop session, a tree child exiting mid-save.

## Live host state saved as data

These used to refuse. Each is a request or plain data at a loop top, saved
with its part and re-issued by the restored host. A save that catches one
logs `[snapshot] saved live: part: note` (the part's `live` hook), and
`tools/snapshot-verify.js --expect-live=REGEX` errors unless the save
logged a matching note, so a corpus row proves it saved WHILE the state was
live (`live` rows in `tools/snapshot-corpus.js`).

| state | saved as | restored by | evidence |
|---|---|---|---|
| main yield 3/4/5/10/17 at a loop top (COM DLL, help, LoadLibrary, cross-thread send) | nothing extra: the batch loop awaits every host service inside the batch that sees it, so a yield set at a loop top was raised by a later main slice and is only a request in wasm globals and guest memory | the restored batch meeting it at the same point and issuing the same service | `live-yield5-winamp` (yield 5 at batch 164) |
| parked lazy read (IO_WAIT) | the request by open handle: path, position, offset, length, attempts | the restored host's next IO_WAIT service, which fills it from the same provider | `live-iowait-moorhuhn` (`--lazy-ranges`, batch 71) |
| resumable read | its progress by handle (buffer, count, start, bytes moved) and the fill-attempt latch | the identical retried ReadFile | `live-resumable-moorhuhn2` (batch 129); moorhuhn_2 at 426 holds both |
| lazy chunk-cache residency | per provider: resident and pinned chunk indices in LRU order, sequential state, fetched/used sets, stats; a session turns background prefetch off (it lands on the wall clock) | re-reading those chunks from the provider | the two rows above |
| lazy MapViewOfFile fill; RTF open / profile (INI) read parked on a whole-file materialize | `settle` (before quiesce) finishes the fill the IO_WAIT service would await -- the guest is stopped -- so the save holds the settled operation: its key, result (address or error), shared-view token or allocation, and whether the guest is still parked on it | a rebuilt operation whose fill is already done; the guest's identical retry takes its result | `live-mapview-harness` (batch 20), `test/test-snapshot-vfs-settle.js` (legacy and shared-section paths, RTF open) |
| file mappings | section handles, mapping records (file by path, or pagefile bytes), published views with their tokens, the handle and allocation cursors -- aliases kept by the codec | the same tables; guest memory comes back with the memory part | `live-mapview-harness-exit` (save at 39, both CloseHandles before 78) |
| lazy chunk fetch in flight | `settle` awaits it; it is then residency (above) | as residency | `test/test-snapshot-vfs-settle.js` (no CLI route leaves one at a loop top: main fills are awaited in the batch, a session has no prefetch, a cooperative thread's fill is the threads part's) |
| read parked or resumed on a closed handle | the request naming the handle's tombstone (closeHandle keeps it) | the restored IO_WAIT service finds it stale and drops it, as the saving run does | `test/test-snapshot-vfs-settle.js` (closeHandle clears a parked read, so no guest reaches it) |
| finite wait on a named event only this process holds | the CLI routes every named event through the named-event authority; in a session such a wait is instead polled with `acquire` and timed on the guest wait clock. Saved per thread: handle, timeout, deadline, result | the same wait record over the re-created event | `live-namedwait-harness` (batch 3), `live-namedwait-harness-late` (batch 10, after SetEvent) |
| directory change notification | per handle: directory, subtree, filter, armed, pending | re-registering with the host's callbacks (`vfs.changeNotificationCallbacks`) | `live-dirwatch-far` (Far Manager, two watches, F7 make-folder after the load) |
| `--gpu-stream-dump` tee | path, byte length, record count; the gps part reads the executor under the tee | cutting the same file back to that length and appending | `test/test-snapshot-gps-dump-resume.js`: save+load dump == straight dump |
| DrawAnimatedRects outline | plain renderer data (a headless renderer never retains one) | a browser renderer re-animates it from its start | renderer part |
| `--control` session | save and load are control commands (`--snapshot-control`) | load restores over boot while parked `--frozen` | `test/test-snapshot-control.js` |

## Process trees

A guest `CreateProcess` under `test/run.js` forks a real child emulator:
a pipe child (redirected std handles; its bytes ride the virtual LAN wire to
a `ParentHub` in the parent, which is not a room) or a `--spawn-processes`
child (a copy of C:\ and the registry in a temp dir, merged back at its
exit). Without a snapshot flag children run free on the wall clock, as
before. In a snapshot session (`lib/snapshot/process-tree.js`) each child
is forked with `--snapshot-tree-child=MODE`, which makes it a session too,
and the tree runs in **lockstep**: a child parks at its loop top until its
parent says `step`, runs one batch and parks again. A parent steps its live
children one at a time, in spawn order, at the top of each of its own
batches, after its own save or verify. Every pipe byte, desktop row and exit
then lands at the same batch in every run, and at a parent's loop top the
whole tree is parked, which is the save point. The IPC messages ride the
fork channel the wire frames use, so a frame sent before `step` is in the
child's inbox when it runs.

- **save**: the parent asks each live child to save itself to a temp file
  (a child saves its own subtree the same way, recursively). The bytes are a
  TREE chunk per child (id = guest pid), the descriptor that re-forks it is
  in META.tree, and the files it boots from (a `--spawn-processes` child's
  exported C:\ and registry, or a memory child's launch payload) are a TFIL
  chunk. Part `process-tree` holds what no live child carries: exited
  children with their exit codes, the child count, and frames on the tree's
  pipe wire the guest has not read yet.
- **load**: after memory, globals and parts, each child is re-forked from its
  descriptor with `--snapshot-load=<its TREE chunk>`; it boots and restores
  over its own boot. A re-forked child that dies before its first loop top
  fails the load.
- **verify**: each child's VERIFY report (memory hash, crossings, part
  digests, its own children's) is folded into its parent's as part `tree`.
  A tree child's META has no `savedAt`, so `save(load(S)) == S` holds for
  the nested bytes too.
- **fingerprint**: a child's temp root (`--snapshot-tree-root=DIR`) is
  normalized to `<tree-root>`, so a re-forked child in a new temp dir
  matches its saved fingerprint.

**The desktop.** The root of a tree owns the desktop authority. In a tree the
parent reserves a session for each child before forking it (authority op
`reserve`) and the child claims it (`WINE_PROCESS_DESKTOP_CLAIM`), so a
child's process id and HWND range follow spawn order, not the order its
hello reaches the authority. Session ids are `session-<serial>`, not random.
The owner's part `desktop` saves the whole namespace: every live session
by serial with its rows and order stamps, its queued cross-process posts and
activations, the serial and order counters and the foreground. Restore
recreates the other sessions unbound, and each re-forked child claims its
own back and reads what it had not read. A child's part keeps only its client
state. In a tree, desktop clients publish and poll every batch, since the
change signals arrive on another thread at wall-clock times.

**Named events** shared inside a tree are saved: the per-process "also held
by another process" refusal does not apply to a tree member, and a child
restored after its parent opens the event its parent recreated. A finite
wait on a shared event is a guest-clock wait like a private one (polled with
`acquire`, timed on the waiter's guest wait clock, saved in part
`named-events`), never a `registerWait` with the authority: the other
holders are tree members stepped in lockstep between this process's batches,
so the poll sees their SetEvent at the same batch in every run. (Without a
snapshot flag such a wait still goes to the authority, whose hrtime clock
check is Linux-only: on other hosts it fails fast with ECLOCKSCOPE, as
before.)

**Cross-process COM** is data. Its identities (OXIDs, OIDs, IPIDs, call
tickets, lease tokens, object keys) are drawn from a counter stream over the
entropy seed and the thread's role under `--entropy-seed`
(`seedFromEntropy`; a random draw before the seed throws). Without a seed
they are random only until a snapshot asks for them: `lib/com-ids.js` then switches that thread to a counter stream
and saves its position, so every identity drawn after the save point is the
same in the run that continues and in a restored tree; those drawn before
it are saved as data with everything else. Two halves, naming the same
identities:
- the authority (namespace owner, part `desktop`):
  `OwnedComAuthority.snapshotState` -- every session's OXID, owners and
  generations, every export with its proxy leases, every request row
  (queued, executing, or a reply the caller has not polled) and the
  activation tables (class registrations, waiting jobs, launch claims;
  a deadline is saved as the time it had left);
- each process (part `com`, `lib/snapshot/com-part.js`):
  `ComInterfaceRuntime.snapshotState` -- marshaled exports and object
  keys, owned proxy and channel objects with their leases and buffers,
  reference lists, local-server registrations and completed results not yet
  consumed. Every address in it is guest memory. Restore rebuilds the
  runtime without registering its owner again (the restored authority holds
  it).
  Also data in it: an operation the guest raised (yield 23) that the
  next batch services; a Worker's parked activation, as its activation
  record (`{kind, args, classId, ticket, launched, consumed, delivered,
  deadline}`, `lib/com-owned-localserver.js activationLoop`), which restore
  re-enters with `activationResume` -- the poll loop is a function of that
  record, never a saved generator frame; and every native automation object
  (`lib/com-automation-native.js`): factory, typeinfo, typed and proxy rows
  with their type tables (the method lists read from the guest's type
  library or the built-in contract table) as JSON, rows naming each other by
  index, and each descriptor lease the guest holds with its cleanup scope as
  data-tagged actions (`AutomationScope.data`/`fromData`).
A COM wait for another process (an activation, a remote QueryInterface or
call) is a **turn** of the tree instead of a 2 ms sleep: this process steps
its own children one batch, then, when it is itself a child, sends its
parent `tree-turn`. The parent -- still inside that child's step -- runs
its own COM service (local-server and marshaler drain), steps every other
child that is not mid-step, passes the turn on to its own parent, and
answers `tree-turned`. So a server anywhere in the tree (a sibling, the
parent, a cousin) runs a counted number of batches per wait, in spawn
order. The waits' deadlines (30 s per call or QueryInterface, 60 s per
activation, 30 s per guest callback) run on a virtual clock that each turn
advances by one batch of guest time (`--tick-ms-per-batch`), saved with
part `com`; the authority's own activation deadline is off in a session
(op `lockstep`). At a loop top no such wait is open (part `com`'s settle
lets a running service finish), so the in-flight part of a call is the
authority's request row and the guest memory of both sides. A Worker's
runtime on the shared desktop is saved the same way; its adopt reclaims the
desktop session it was saved on.

A session passes its `--tick-ms-per-batch` down the tree: a child on the
CPU service clock retires no blocks while it waits, so a finite wait on a
local event never came due in a child that only waits.

**Cross-process SendMessage** (a scalar message >= WM_USER to another tree
process's window, as the browser's ProcessSendBroker carries it) is data
too, built on the cross-thread send records (Cross-thread SendMessage). On
in a session tree, or with `--process-sends` (env `WINE_PROCESS_SENDS=1`,
inherited by children); otherwise such a send fails ERROR_NOT_SUPPORTED as
before. The desktop authority keeps one row per sender thread (`send`,
`send-take`, `send-reply`): `{id, from, fromTid, to, hwnd, generation,
msg, wParam, lParam, state: queued | taken | done, result, lastError}`. The
sender, parked at yield 10, re-asks once per scheduling pass
(`ThreadManager.processSendRoute`) and holds no host state. The receiver
(`ProcessDesktop.serviceSends`, each batch after the desktop poll, and at
the yield-17 message point) delivers at a message point through
`_dispatchCooperativeSend`; a delivery whose WndProc parks is held as
`incoming = {id, tid, rec}` (the cooperative send record) and driven again
next batch. The authority rows are saved by the owner's part `desktop`,
`incoming` by the receiver's. A retired receiver fails a send queued on it
(ERROR_INVALID_WINDOW_HANDLE). Not covered: a cross-process send made from
inside a WndProc that is itself serving a send (a nested cross-process
send) -- it returns 0, as before; and Worker-backend threads (`--threads`):
there the CLI has no process-send resolver, so such a send, from or to a
Worker thread, fails ERROR_NOT_SUPPORTED with nothing in flight.

The browser's Worker-backend process send (`processSendResolver`, the
ProcessSendBroker) is data too, by the same send-table design: a stepped
resolver (`processSendStep`, idempotent per {slot, tid, frame}) is polled
once per turn and parks between polls at the send park point; in a session a
promise resolver is adapted through a saved `ProcessSendTable`
(`lib/thread-send-waits.js`). A save holds the root wait token (Worker SNAP
`sendWaits.rootSend`, main's `local.rootSend`), the request and the table
rows; a restore re-enters through `_resumeSendRoot` and polls the same row
(`test/test-snapshot-process-send-browser.js`). A row whose reply never
arrived is issued again on restore: the live broker request is not saved, and
restoring the receiving side of a broker delivery is not covered (the browser
has no snapshot entry point yet).

Still refused: a wire to a real room, `--real-ticks`.

`test/test-snapshot-process-tree.js` (unit tier) drives the lockstep
protocol against a forked child (step, save, verify, arm, re-fork on load, a
child that dies before restoring, release), the TFIL file trees and the
fingerprint normalization, and the desktop authority (reserve and claim,
whole-namespace save, restore into a fresh authority, an unread
cross-process post read by the re-forked child), a turn (a child blocked
mid-batch has its parent serve itself and step its sibling), and
cross-process SendMessage (queued, delivered at a message point, a parked
delivery saved and driven to its reply after a namespace restore, a retired
receiver). `test/test-snapshot-com.js` covers settle, a parked activation
record, automation rows and leases, and the virtual clock and turns;
`test/test-snapshot-worker-com.js` a real Worker's private-desktop
namespace through adopt.

Corpus rows (`tools/snapshot-corpus.js`, `exact: true` so the save never
slides off the batch, `tree: 1` so the row FAILs unless that save held a
live child), laptop, 2026-12-01, all PASS:

| row | save@ | +k | time | what is live at the save |
|---|---:|---:|---|---|
| tree-winboard-pipes | 13050 | 10000 | 35s | GNUChess on pipes: WinBoard has written e2e4, the bytes sit unread in the child's wire inbox; the restored GNUChess answers 1...c6 |
| tree-inno427-spawn | 25000 | 3000 | 15s | Inno Setup 4.2.7's `--spawn-processes` child with its own C:\ copy (TFIL, 7.8 MB snapshot) showing Select Setup Language: a second session on the desktop |
| tree-sharedwait-harness | 20 | 60 | 10s | parent and child both in a guest-clock wait on the named events they share (`--live`: `named-events: 1 guest-clock named-event wait(s)` in each) |
| tree-comserver-harness | 60 | 60 | 15s | a client holding an owned proxy (lease, OXID, a 300 ms wait) between remote QueryInterface round trips, and the local server its CoCreateInstance launched holding the export and its class registration |
| tree-comsibling-harness | 20 | 15 | 14s | the same client and server started by a launcher (`tree: 2`): the server is the client's sibling, so the client's activation and QueryInterfaces ran by tree turns; the server holds the export and registration, the client the proxy. Run on, both the original and the restored tree exit 260 / 1576717 / 0 |
| tree-xsend-harness | 8 | 5 | 11s | a child's SendMessage(WM_USER+1) to the parent's window answered in the authority's send table, the child still parked at yield 10 (`desktop: 1 cross-process send(s) in flight`); original and restored trees exit 21 / 56 |

The Inno row's end PNG is the root loader's empty desktop (the dialog is
the child's); the child's end state is compared through part `tree` (its
memory hash, crossings and part digests).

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
through the gexport twin. `settle` (`Encoder.snapshotSettle`) waits, with no
time bound, for readiness, submits queued records and waits for every
submitted batch to replay; a failed Worker, or saving state settle did not
see, throws. Restore has the run's own fresh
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
keeps it against the bridge's kick count; save and digest throw on a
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
the gexport twin too) and its worker-local JS scalars. A Worker refuses only
while a wall-clock diagnostic observer is armed (see Refusals), and a `B+`
save slides; anything else it holds is data or settled. META.workers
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
fingerprint, since it picks one schedule a parallel run may take. Settle
waits for a running slice with no bound (a 10 s log line names it); a
quiesce that finds one still running throws.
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

**COM runtime.** A Worker's `ComInterfaceRuntime` is data
(`snapshotState`, see Process trees: cross-process COM). Never initialized,
it is what the first `com_interface_operation` makes. Its SNAP carries its
twelve bridge words and its owner state. On the shared process desktop
(`WINE_PROCESS_DESKTOP`) adopt reclaims the saved desktop session and
`restoreState`s the runtime under its restored authority owner; on a
private desktop (no `WINE_PROCESS_DESKTOP`) the Worker is its desktop's
only client, so its SNAP also carries that desktop's whole authority
namespace (`snapshot-all`: sessions, COM tables, sends); adopt restores it
into the fresh private authority (`snapshot-restore-all`), then the
identity stream, then `restoreState`s the runtime under the restored
owner. Proxies, exports, registrations, a parked activation (its record)
and automation objects are data on either desktop.
`test/test-snapshot-com-runtime.js`, `test/test-snapshot-com.js`;
`test/test-snapshot-worker-com.js` initializes it in a real Worker through
guest code (a bridged VariantClear), saves, adopts into a fresh Worker and
runs the next bridged call there.

**Diagnostic sessions.** A callback observation (no deadline) rides in the
SNAP with this Worker's endpoint written as `self`, and adopt re-arms it
(`test-snapshot-worker-wave-registration.js`). A draw observer and the native
user-causal observer expire by wall clock, and a writer session admits by
one: these refuse as `not hermetic (wall-clock-observer)`. A render-Worker
command stream (the shared render Worker's explicit-fence port, or a Worker
of its own) is drained and saved in the SNAP as the producer's state plus the
render Worker's globals (`Encoder.snapshotSettle/State/Worker/Adopt`), and a
synchronous Flip observation as its producer's counters, leases and journal
bytes (`SynchronousFlipProducer.snapshotState/fromSnapshot`), both adopted
on restore (`test/test-snapshot-render-command-stream.js`). An open wave
callback offer is waited for, then saved by registration handle and token
(`test/test-snapshot-wave-offer.js`).

Two Workers interleave by wall clock, so a `--threads` run is deterministic,
and VERIFY can compare it, only with `--threads-serial`.

## VERIFY

`tools/snapshot-verify.js --out=DIR --at=N --k=K -- <run.js args>` makes
three runs:
- **A** boots and runs to N+k;
- **C** loads S@N and runs to N+k;
- **R** loads S and saves again at once.

It compares these between A and C:
- the memory hash (the report also carries `guestHash`, memory without the
  translation regions, `TRANSLATION_REGIONS` in `lib/snapshot/session.js`:
  equal for two runs that translated the same guest differently;
  `tools/snapshot-mem-diff.js` names the regions two saves differ in);
- the import-crossing digest since N;
- every part digest (the first differing field is named);
- the final PNG.

It also saves exact `A-end.wasnap` and `C-end.wasnap` at N+k and compares
every non-META chunk, including the entire MEMM image, every mutable global
of every instance, every host part and Worker state. Shared-heap physical
identities use only the validated mapping above; the full mapped envelope
must match. The reports carry all per-instance global values, and the verdict
records their counts and both continuation and round-trip identity mappings.
Every A/C/R process must exit successfully.

It also requires `save(load(S)) == S` chunk for chunk.

Only guest-caused import crossings count: those with the guest `run` export
on the JS stack (the twin's `__snap_run_depth` is nonzero), and never
`log_i32`, a print channel whose call count depends on translation (the
census, the cache-overflow note). The host also calls exports on its own schedule (the
compositor reads window origins, input maps points, the desktop publishes
rows), and a restored run repaints on its own schedule; those crossings are
host presentation. Memory and part digests still cover what they write.

The compare point N+k must now be a quiet save boundary as well. If a part
cannot save there, VERIFY reports the actual refusal; it does not omit that
part or substitute a memory hash for the full endpoint comparison. Saves at
the VERIFY boundary run before its stop/report step.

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
- `diagnostic` (output-only observation history, never guest authority or a
  required restore input);
- `unclassified` (the pre-gate inventory, which is a ratchet: it may only
  shrink).

A new holder fails the build until it is classified. `--write` adds new
holders and drops stale ones; `--stats` prints the counts.

`CliVideoRecorder.presentTimes` is diagnostic recording history. It orders
the output frames and their final encoding; it does not drive guest execution
or participate in restoring the guest. The journal remains populated while
recording, so it is not classified as loop-top-empty `transient` state. Live
present recording must stop before a control snapshot load, as enforced by
the existing CLI. This classification does not resume a video encoder or its
output journal from a guest snapshot.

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

Audio rows that save while the state is live (2026-12-01, laptop): a row
with `live:` decodes the saved `audio` part and FAILs unless that state is in
it, and `exact:` FAILs a save that is not at the row's batch (no slide).
audio-aoe1-mci (open.mid playing through MCI sequencer with MCI_NOTIFY, saved
at 3500) and audio-lmarbles-waveout (SDL's CALLBACK_FUNCTION waveOut with a
WAVEHDR due on the guest clock, saved at 1000) PASS; so does the heavy
audio-slavezero-dsnotify (wDSound's intro stream with an active
CTRLPOSITIONNOTIFY voice at 620; this save refused before). A queued header's guest
memory authority is data (`{exports}` or `{g2w}`, resolved at WHDR_DONE); it
was a pair of closures, which the save dropped.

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

- **Browser storage prerequisite (2026-12-24).**
  `lib/snapshot/browser-writer.js` exports `WineSnapshotBrowserWriter` as a
  browser script (or CommonJS). `writeSnapshot(chunks, sink, limits)` writes
  WASNAP v1 raw/deflate chunks with WebCrypto SHA-256 and CompressionStream,
  readable by the maintained Node reader. `limits` requires positive safe
  integers `maxOutputBytes`, `maxChunkBytes` and `maxChunks`; an optional
  AbortSignal cancels between asynchronous operations. The sink supplies
  asynchronous `write(bytes)`, `close()` and `abort(error)`: it must stage
  privately, publish only on close, and discard on abort. No filesystem,
  download, endpoint or sink implementation is selected by this module.
  The caller must hold a complete quiescent snapshot through completion;
  copying each chunk before hashing does not synchronize live guest memory
  or ensure consistency across chunks. Raw chunks are copied and hashed one
  at a time; compressed output is bounded while draining the Web stream.
  These limits bound storage, not whole-process RSS, resource admission or
  completion time. The unit test runs a Web-only API realm and the actual
  Node reader, including an authored input-bearing HOST payload. This is
  container interoperability, not browser gameplay capture or restore.
  Browser session/Worker orchestration and WARP recording remain unwired;
  the browser entry-point gap below still applies. See the
  [MDK2 route report](re-notes/mdk2-fixed-work-route-20261224.md).
- **Workers (S8).** Parallel `--threads` runs are not deterministic, so
  VERIFY needs `--threads-serial`, and a Worker send frame open at a loop
  top (free-run only) is covered by a unit test, not VERIFY.
- **GPU journal (S10).** Content only the GPU produced is not reproduced past a
  lossy keyframe (see the journal section). The browser's render-Worker GPU
  route is saved by the same journal (`{journal:true}` endpoint, replayed into
  a fresh endpoint; `test/test-snapshot-gps-browser-routes.js`).
- **DirectSound notify on a real app** has one short window: of 85
  registered apps carrying IID_IDirectSoundNotify, only Slave Zero set
  positions in a 30 s headless run (run 20261201-snapref-audio), and its
  intro streams end in the pre-existing "AudBuffer error in lock" box a few
  batches later. audio-slavezero-dsnotify saves inside that window.
- The browser host has no snapshot entry point yet. Its live state (the
  render-Worker GPU route, a live AudioContext, MCI wall timers, the Worker
  D3D command stream, a synchronous Flip observation, the process-send
  broker, a dump to a sink function, an unowned GPU frame layer) is saveable
  in the shared code and covered by unit tests with fakes, not by a browser
  run.
- **Guarded input tickets** refuse, by design: external control client lease
  / wall deadline: not hermetic. A ticket belongs to an external control
  client: its deadline is an absolute wall time that client chose, and it is
  bound to the client's reviewed-scene lease (references to live renderer
  and window objects, a nonce whose receipts promise no replay). A restored
  process has no client to hold the lease.
- **Named-event authority waits** refuse only when they are truly
  cross-process: the event is held by another process (the process tree is
  snapref-procs' part), or the wait comes from a Worker thread. The
  authority times a registered wait on the caller's hrtime clock domain
  (Linux only; elsewhere ECLOCKSCOPE), so its outcome is wall time and the
  wait is a registration in that process. A wait on an event only this
  process holds goes through the authority only because the CLI routes every
  named event there; in a session it is a guest-clock wait (above).

### Native child first-input-idle

The existing `process-tree` inventory (`nativeProcessObjects` and aliases)
now carries the guest queue/first-idle scalar in both live VFS/memory/pipe
child descriptors and completed original/alias-only object rows. Missing
fields normalize to zero in the decoder; a restored live child republishes
its own saved guest word before tree hello/done ordering. The publisher's
last-sent scalar is derived duplicate suppression and starts fresh on each
fork. It is not an independent readiness authority or persistent guest state.
The underlying queue word and wait retry frame already belong to memory and
mutable-global capture. Qualification covers this revision's save/restore;
cross-revision snapshot compatibility is not claimed. No refusal or
non-hermetic-state exception is added.

## Private resized µop arena (6420, 2026-12-15)

`set_uop_arena_mb` now owns sparse **physical** backing through the shared
`UOP_PRIVATE_OWNER` region (`{wasm base, byte size}`), under
`LOCK_VIRTUAL_MAP`. It does not create guest VA, reservations, mapped views,
PTEs, or protection entries. The owner occupies an allocator-placed alignment
gap; existing region bases stay unchanged. New extents are sought from the
high end of the primary window, then the optional extension, preserving normal
low-to-high guest backing placement while space permits. Physical exhaustion
remains real: private bytes cannot also back a guest allocation.

MEMM saves the shared owner and the entire private byte span; GLOB saves the
main instance's arena base, home arena and layout. Restore must retain both,
using the ordinary complete memory/global restore. No reconstruction from a
guest mapping, new host part, snapshot exception or comparison mask is used.
`xlat_reset` keeps private ownership/capacity and discards translations in that
arena. Guest Workers retain their fixed per-thread arenas and consult the same
shared owner during guest backing allocation. Snapshot capture still requires
the ordinary quiet/parked-instance boundary.

The setter validates sizes before mutation, supports in-place shrink/grow or
relocation, and leaves the previous owner, bytes and layout intact on allocation
failure. Successful switches flush translations; zero restores the saved region
arena, scrubs the private bytes and releases ownership. Every physical placement
path excludes the owner, including stale holes/cursors and gap scans with no
live guest records. Guest allocation and old-heap retirement semantics remain
unchanged.

`test/test-uop-private-arena.js` is a CI-discovered unit regression. It checks
actual VirtualAlloc/VirtualQuery/VirtualFree results, complete guest registry
and PTE bytes, real 12-MiB capacity, exhausted resize atomicity, primary and
extension placement, concurrent shared-memory Worker allocation and natural
Worker exit, repeated release/reuse, and the production full memory/global
codec round trip into a fresh instance followed by cold retranslation.

## Windowless software presenter surfaces (2026-12-15)

A local software GPU-stream presenter can retain a frame after its window disappears, or before it has a window. The renderer part has no window layer through which to save that canvas, and the software executor treats its canvas as construction wiring. The GPS part therefore saves the complete CPU pixel surface, dimensions, and its presenter-owned, executor-owned or separate identity for these windowless frames. Restore rebuilds the surface and relinks the presenter without presenting a new frame or changing its counters. Ordinary window-owned and journal-backed payloads keep their existing representation. This change adds no new windowless guarantee for remote render-owner or render-endpoint routes.

This adds optional data to GPS part version 2. Existing valid window-owned snapshots remain readable. Older windowless software snapshots omitted the pixels and were already unable to pass the restored digest; they now fail read-only admission with a recapture diagnostic before memory or host restore begins. Their missing pixels are not synthesized. Capture a fresh snapshot with the corrected serializer. Malformed dimensions, byte counts and roles also fail admission; a later part failure rolls the saved software surface and its aliases back with the other host state.

Validation is retained in `scratch/runs/snapshot-gps-windowless-20261215T6550/`: the full Node 24 build, focused old-code RED/new-code GREEN, software dump-tee and transparent-RGBA coverage, existing GPS browser-route/journal tests, admission controls and rollback all pass. The original Deus Ex failure case saved at 1580 and continued 410 batches restores all memory, all 5,150 globals in each of four instances, all host parts, crossing counts and the identical final PNG; its saved payload contains the real windowless executor canvas and nonzero pixels. That checkpoint is already at an out-of-memory dialog: this proves failure-state restoration, not healthy gameplay or a fix for the game's allocation failure. The separate Boids dump-resume integration test could not start because its registered SDK executable is missing; it is not reported as passing.

For tighter disk bounds, `snapshot-verify.js --reference-snapshots` uses the same
explicit `--compact-max-bytes` and `--compact-min-free-bytes` limits, but writes
C-end and S2 directly as exact encoded-span envelopes. It never writes their
full duplicate capsules first. S and A-end remain ordinary WASNAP files. Every
referenced encoded chunk must match byte for byte; offsets may slide when META
length changes. Unequal small chunks are retained inline and unequal large
chunks in a bounded `.payload` sibling. A large mismatch can exhaust the cap and
refuse; this mode is not a prediction that a later capture will fit.

The maintained session options are `--snapshot-save-reference-base=RAW_WASNAP`,
`--snapshot-save-reference-max-bytes=N`, and
`--snapshot-save-reference-min-free-bytes=N`. They change storage only. The exact
raw base and optional payload are pinned by absolute path, byte length and
SHA-256. `require('./lib/snapshot/references').read(FILE)` reconstructs the exact
original encoded WASNAP bytes in memory, checking every span and the complete
length/SHA; `format.readSnapshot(FILE)` then applies the normal full-state parser.
Keep the unique pinned base and payload. No chains, META edits, execution option
changes, module-identity bypasses or state masks are permitted. These per-output
bounds supplement a separately enforced whole-task retained/transient cap.

`--gzip-reports` on `snapshot-verify.js` requests complete `A.json.gz`,
`C.json.gz` and `.parts.json.gz` reports. A session writes gzip directly whenever
its `--snapshot-verify-at` destination ends in `.gz`; decompression reproduces
the exact original JSON bytes, including every saved instance and Host field.
This avoids retaining a large plain report first. Report comparison, full-state
capsule checks and PNG checks are unchanged.

With an earned compatible seed exactly at `--at`, add `--reuse-from-snapshot`
to `--from-snapshot=FILE` to use that unique S directly in A/C/R. A writes
only its endpoint; it does not duplicate S. Strict session source/configuration
admission and the complete C-end and S2 comparisons still run. Reuse refuses a
different seed batch, slide options or `--expect-live`: those require a newly
observed save point. A failed earlier scope stays failed even if its completed,
SHA-authenticated save becomes a valid input to a fresh ordinary verification.

When encoded chunks themselves differ, `--delta-snapshots=RAW_BASE` instead
streams each save's ordinary encoded bytes into `zstd --patch-from` before
writing a full capsule. Use the same explicit compact output/disk bounds. All
four saves use the immutable base independently; no reference chains are made.
The session flags are `--snapshot-save-delta-base=RAW_BASE`,
`--snapshot-save-delta-max-bytes=N`, and
`--snapshot-save-delta-min-free-bytes=N`. Delta and encoded-span reference modes
are mutually exclusive. Each output is a small JSON receipt plus `.patch.zst`.
The output cap includes both; each encoder/decoder has a finite 60-second limit.

The existing exact recovery path independently decodes and compares every byte
against the paused save's encoded buffers before publishing the receipt. The
reader authenticates the raw base and patch, reconstructs all original bytes in
bounded memory, verifies their length/SHA-256 and then runs the ordinary WASNAP
parser. Base bytes are only a compression dictionary, even when their source
module differs: the decoded snapshot's original META/module/configuration and
all state remain authoritative. No metadata is rewritten. Retain the pinned
base and patch; `snapshot-phase-storage.restore(receipt, NEW_PATH, limits)` can
also recover the exact full file when actual disk headroom permits it. A small
fixture or prior delta size never proves that a future game save will fit.

Optionally add verifier `--delta-end-base=RAW_END` to use a separate dictionary
for A/C endpoints while S/S2 use `--delta-snapshots=RAW_START`. The session's
`--snapshot-save-delta-base-at=B:RAW[,B:RAW]` selects a dictionary at unique exact
save batches; a default delta base is required and sliding selectors refuse.
Only compression changes. Every save retains its original batch, source,
metadata and complete encoded bytes, regardless of dictionary choice.
