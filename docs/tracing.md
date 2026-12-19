## Tracing (reach for this BEFORE editing source to add `console.log`)

Ad-hoc `console.log` / `DBG_*` env vars rot. Use the built-in flags first; extend them when they fall short.

GuestRPC's existing typed-timing diagnostic can be armed before constructing
the broker and Worker links with `GuestRpc.configureTiming({enabled:true,
capacity:256})` (capacity 1..4096). `WorkerLink.timingSnapshot()` returns its
host/Worker rings and a `publications` snapshot of the broker's shared-clock
ring; `broker.clockTimingSnapshot()` also works without a slot-0 Worker.
Configuration is captured at construction, not a live disarm/rearm command.
Each ring uses the existing 16-byte header plus 64 bytes per entry. Disabled
operation allocates no diagnostic buffers and reads no diagnostic timestamps.

`clock-publish` copies the signed i32 value from each existing `publish` clock
store and successful `serveClockAdvance` store. Input-only publication adds
no clock record. `clock-read` copies the value already loaded by the production
Worker `get_ticks` import. Records retain `atMs`, `sliceSeq`, `tickMs`, `slot`,
`endpointIdentity`, and `source` (`publish`, `explicit-advance`, `get_ticks`).
Ordinary publication describes shared block 0 with a null endpoint; an explicit
advance describes the request slot and receiving link endpoint when supplied.
No diagnostic refresh, extra tick read, guest write, message or wait is added.

Reads attempt recording only for the first `capacity` calls per Worker
endpoint lifetime, including failed recording attempts. Later reads take no
timestamp and cannot evict other records. `clockReads` reports the limit,
observed/attempted/suppressed counts and saturation at 2147483646 observed
reads (then observed/suppressed are lower bounds). This is an initial bounded
sample, not periodic coverage or an arm at a selected route boundary. Existing
wait/service/slice records can overwrite these reads; publication stores use a
separate single-writer ring with the same capacity and overwrite policy.
`dropped`, `errors` and `unavailable` still describe ring loss. A concurrent
snapshot is not a coherent cut across rings or counters. Final endpoint
snapshots require the existing Worker retirement/join; no new stop handshake
is introduced. GuestThreadHost stop fences broker recording before teardown;
its retained ring reports `retired:true`. Fresh owners allocate fresh rings.

Every clock record says `publicationCorrelation:'uncorrelated'`. Timestamps
are taken after the existing store/load, not atomically with it. Repeated
values, proximity, equal slots or an explicit advance reply never identify
which publication a read consumed. This does not observe cooperative direct
clock readers or the Node CPU-service override, certify browser publication
age, or claim Heroes III scheduling, audio or FPS behavior. See the
[implementation controls](re-notes/worker-clock-publication-bounded-diagnostics-20261203.md).

ValueProbe site addresses (`ADDR@EXPR`) are unsigned hexadecimal in
`0..ffffffff`, with optional `0x`/`0X`, case-insensitive digits, leading zeroes
and surrounding whitespace. Bare `40` means hex `0x40`. Empty addresses,
signs, fractions, trailing characters and values above `ffffffff` are rejected
before any probe slots change, including in a multi-spec rearm. Zero remains
accepted as a parked count address; it does not dispatch a guest block.
Address validation happens when `arm()` runs (at `--value-probe-from` in the
CLI), not during early CLI option preflight.

ValueProbe integer loads accept `[SELECTOR:OFFSET]` (u32),
`w[SELECTOR:OFFSET]` (u16), and `b[SELECTOR:OFFSET]` (u8). Each side accepts
the existing nested expressions and left-to-right operators. For split DX:AX,
`[edx&0xffff:eax&0xffff+0x2d]` reads a DWORD field at returned P+2d.
Selector expressions must produce a nonnull 16-bit selector; the live table
index is selector>>3, including dynamic aliases. Offset arithmetic is checked
before truncation: offset and entire scalar must fit 64KB and the exported
segment **byte size**. Base addition cannot wrap. Every byte is translated
through the existing read-only JS translator, including discontinuous mappings;
missing exports, unmapped/sentinel/out-of-buffer reads and arithmetic involving
unknowns produce `?`. Flat syntax remains available. Segmented f64 is unsupported.
These are synchronous main-instance `log_eip` observations, retained as unordered
histograms; they supply no absence evidence, callback pairing, immutable call
token, cross-instance correlation or gameplay claim. See the
[Win16 return-probe example](re-notes/win16-selector-aware-value-probe-20261203.md).

`--value-probe-records=N` opts into the first N **ordered synchronous main-instance**
ValueProbe tuples (strict decimal integer 1..256, supplied once; invalid/missing
values fail before child/bootstrap/build/guest work). It also installs the bare
`valueProbe` hook if no spec is given. Ordinary exit prints one
`[value-probe-records]` JSON snapshot; `valueProbe.report()` / `.write(file)` add
the same `recording` member. Without this option, output and histogram report
shape are unchanged. Histograms continue for all hits, including suppressed ones.

Each tuple copies `sequence` (1-based across all probes), `generation`,
`probe` (0-based within that arm), count `slot`, configured `addr`, observed
`eip`, full `spec`, and expression `values` in spec order. Values are scalar
`{status:'ok',value:number}`; `NaN` (including unreadable evaluation) becomes
`{status:'unreadable',value:null}`, and f64 infinities use `status:'non-finite'`
with a string value. No extra guest-memory reads are made for recording.
Returned snapshots are independent copies and contain no guest views/exports.
In ordered mode only, a spec is limited to 4096 characters, 32 expressions,
and 512 characters per expression; excess is rejected, never truncated.
Legacy expression grammar, including selector-aware loads, is preserved.

The one CLI observer retains at most N tuples **total for the process**, across
all probes and every reset/disarm/rearm. Recording begins at its first observed
armed callback, not at a particular batch; normal `--value-probe-from` controls
initial spec arming. `observed` includes later callbacks; `suppressed` is
`observed - records.length`. `arm()` and `reset()` advance the generation;
`reset()` clears the current histograms, and rearm replaces probes, but neither
clears recordings/counters nor replenishes the cap. `disarm()` retires
observation before disabling slots and retains the probes for reporting; it
does not advance the generation. Repeated disarm is a no-op. While disarmed,
reserved slot tags are consumed without register, selector or memory reads,
histogram changes, or recording budget consumption. `reset()` while disarmed
clears histograms and advances generation without reactivating observation.
Invalid rearm leaves the prior active/disarmed state and reports intact.
Retained tuples keep their original generation/spec even when a slot is reused.
The numeric tag carries only a slot, so a tag delivered after a valid rearm is
attributed to that slot's current probe: old and new deliveries cannot be
distinguished without additional provenance. Generation labels do not solve
that ambiguity. Use `valueProbe.recording()` for an
independent snapshot; file reports remain ordinary explicit writes, not streams.

The CLI retains one observer and its `log_eip` forwarding closure, exposes it
as `globalThis.valueProbe`, and writes snapshots at ordinary exit. It does not
automatically disarm or detach the closure at exit. The main WAT count loop
calls the host synchronously when the slot address matches and its probe mask
bit is set; disarm clears that mask and parks the slot. Finite authored Node
controls in `test/test-value-probe-disarm-lifetime.cjs` manually deliver tags
through the exported API and actual CLI closure to verify retirement. These
establish a public API lifetime defect and its correction, not naturally late
production delivery or original guest execution coverage. Returned report
objects were already independent copies; the defect changed subsequent
reports from the retained observer.

These are block-entry observations from the actual synchronous main `onTag`,
with no immutable call-pairing token, cooperative/Worker/child coverage, absence
proof or selected-object lifetime inference. Ordered entries alone do **not**
prove that an interior store occurred (including an unchanged-value store).
Suppression and abnormal exit before summary limit evidence further. No guest
write/call or game execution is introduced. See the
[implementation and controls](re-notes/value-probe-bounded-ordered-records-20261203.md).

For synchronous copied entry arguments in the CLI cooperative runner, use
`--trace-eip-range=LO-HI --trace-eip-detail --trace-eip-entry`
and optionally `--trace-eip-entry-action=0xea8`. Use `LO=HI` for an exact
resolved callable block entry; a single address leaves the upper bound open.
This observes emulated guest calls for emulator compatibility diagnostics.
It does not capture real-user input or invoke guest calls.

The normal exit summary emits one `[eip-entry]` JSON object with at most four
records **total**, across `main` and `coop:N`, plus `suppressed` for subsequent
in-window callbacks. Each record copies EIP, ECX, ESP, the pointer at ESP+4,
and at most 256 UTF-16 code units during that instance's `log_eip` import.
`status` is `nul`, `truncated` (no NUL in those 256 units), or `read-error`;
partial text/units and the error remain available. Optional action reads one
DWORD at ECX+offset (offset 0..0xffff), with its own value/error. Each byte
uses the instance's `guest_to_wasm`, rejecting null guest addresses, wrapping
ranges, the unmapped sentinel and out-of-buffer translations. This validates
mapped translation, not Win32 page protections or allocation/object identity.
No broad memory dump is added. Copied-entry mode replaces the ordinary EIP
lines for that run; `--trace-eip-stream` does not stream these records.

`--trace-eip-from=B` arms main and existing/future cooperative instances at B;
module-relative unresolved bounds stay disabled until LoadLibrary resolution.
Rearms and `--trace-to=B` disarming propagate through
`ThreadManager.setWasmGlobalAll`, and normal loop exit disarms all instances.
The usual trace window also gates copies. The four-record cap is process-wide
and does not reset on rearm. Existing EIP detail output is unchanged unless
`--trace-eip-entry` is supplied. Real Workers (`--threads`), child processes,
interior instructions, abnormal exits before the summary, and gameplay
coverage are unqualified. Missing samples cannot establish zero execution,
guest readiness, or an action's gameplay effect.

`node test/test-eip-entry-observer.js` exercises the actual CLI callback and
arm/rearm wiring with distinct instance banks, transient entries and same-batch
text mutation, negative controls and inherited arm/disarm. Its optional
`--real-wasm` control uses the built module and a tiny authored x86 CALL/RET
fixture; run it under normal emulator slot locking and finite native
supervision. It covers ordinary/interleaved cold/warm emission, not a game route.

For the main CLI host, `--trace-api` records the return at `log_api_exit`,
reading EAX before the caller resumes. When an entry has no `ret` metadata
(including an unknown API name), the line is `=> 0x887600ff (raw EAX; ApiName)`.
This is an unsigned register bit pattern, not an inferred HRESULT meaning.
The preceding `[API #N]` header retains the existing call identity. Integer
diagnostics during an untyped call remain `[i32]` lines and do not consume
the exit correlation. Typed return formatting and entry-snapshotted out-parameter
decoding remain on the same exit callback. No new tracing is enabled by default.

`node test/test-api-exit-observer.js` exercises the production callback wiring
with stubbed guest exports, without starting a guest or compiling a module.

`--trace-callback-lifecycle` enables the CLI cooperative waveOut lifecycle ring
(128 records, at most 32 retained owner instances). At process exit it emits one
`[callback-lifecycle]` JSON snapshot, including overwritten count and pending
identities. It is off by default and does not honor the API trace window.
Admissions carry owner/thread, immutable registration, header, submission,
instance-local WAT token, queue lengths, and available saved/current EIP, ESP
and wait context. `returned` requires the matching WAT marker written by
`wave_callback_restore_wait`, called after register restoration in the validated
`mm_callback_finish` continuation. A successful JS fire call proves admission
only. Missing exports/tokens or unmatched markers remain explicitly incomplete;
pending callbacks at exit do not prove deadlock. Rebuild the module for the WAT
marker; an older module can report admission but cannot report guest completion.

The same ring records actual ThreadManager semaphore releases (including failures),
parked grants, grant consumption and ordinary count acquisition. Release IDs link
grants to their release; ordinary count acquisition has no inferred release ID.
Cooperative release context includes the active callback token when available;
real-worker broker callers have unknown owner/context. Multiple-object waits and
browser owner-offer delivery are outside this diagnostic's lifecycle coverage.
The ring is finite, so absent records after overwriting do not prove noncompletion.
`node test/test-callback-lifecycle-trace.js` tests production components and extracted
WAT functions with synthetic continuation helpers, without running a guest.

| Flag | What it prints |
|---|---|
| `--trace-api` (`=Name1,Name2`) | Every Win32 API call with args + return; with `=NAMES` filter, only those APIs. Args/returns are typed via `args:[{name,type[,out:true]}]` / `ret` fields in `src/api_table.json` (LPCSTR, HWND, LPMSG, flags:WS, etc.) — untyped entries fall back to an `nargs`-sized hex dump (or 6 dwords if `nargs` is unknown). Args flagged `out:true` are decoded **after** the handler runs (e.g. `LoadStringA buf=`, `GetMessageA msg=`) on a separate `out:` line. |
| `--trace-api-dedup` | Collapse N consecutive identical API trace lines into a `(xN)` summary. |
| `--trace-from=N` / `--trace-to=N` | Confine **every** trace category to a window of batches. Without it a bug that only appears at batch 100,000 cannot be traced at all: the flags themselves are affordable, but writing their output for the 100,000 batches of boot before the question is blocking I/O on the guest's own thread — the same effect `--quiet-api` exists for, and on a long route it is the difference between a run finishing and a run hitting its deadline. Setup and the exit summary are never windowed; only per-batch output is. `--trace-dx` additionally *skips* its formatters outside the window rather than only dropping their output, because those scan 64KB of DIB per Lock/Unlock/Present. |
| `--trace-stack[=DEPTH\|=Name1,Name2\|=Name:DEPTH,...]` | Walk EBP frame chain on each matched API call (default depth 12). `=N` overrides default depth for all; `=Name1,Name2` limits to those APIs; `=Name:N` sets per-API depth. Add `--trace-stack-scan` for code built without frame pointers, where the EBP walk prints garbage like `frames=[0x0003ffff]`: it lists the stack dwords that point just after a `call` instead (`+off:0xVA*R` direct, `*i` indirect). A stale return address in a dead slot matches too, so trust the innermost few and confirm with `--count` — that is how NFS II's T2 game step was found. |
| `--trace-gdi` | Every wrapped GDI primitive: CreateBitmap, BitBlt, StretchBlt, FillRect, DrawEdge, DrawText, TextOut, Rectangle, Ellipse, Polygon, MoveTo/LineTo, Arc, SetPixel, SetTextColor, SetBkColor, SetBkMode, SelectObject, DeleteObject, DeleteDC, GetClipBox, LoadBitmap, CreateSolidBrush, GetObject, PatBlt |
| `--trace-dc` | Every `_getDrawTarget` resolution: hdc → resolved hwnd, top-level hwnd, canvas ox/oy, canvas size. Logs NO_CANVAS when resolution fails. Use when a draw call fires but nothing appears — shows which surface each DC lands on. |
| `--trace-ctrl` | Every WAT-native control paint: `[ctrl] paint hwnd=0x… Button at 254,422 75x24 vis=1`, in dispatch order, with the *screen* rect and the effective-visibility bit. **Reach for this first on "these pixels should not be there".** GDI rasterizes inside WAT now, so `--trace-gdi` sees only surface binds and cannot say who drew what; this can. Two entries for one hwnd at different origins = a control repainted after a move and nothing erased the old rect (children own no surface). `vis=0` = a paint that leaked through while the control or an ancestor was hidden — those pixels are a ghost nothing will clean up. |
| `--trace-input` | Which routing branch in `lib/renderer-input.js` consumed each mouse event: the candidate window list for a down, the child it resolved to, and every early return that dropped one (`DROPPED: outside modal …`). **Reach for this first on "the click does nothing".** A swallowed click makes no API call at all, so `--trace-api` shows a healthy message pump and nothing else, and the down and up paths gate differently — a control can accept a press and never see the release. This names the branch that ate it. |
| `--trace-reg` | Every registry op (open/query/create/set/enum/close) with key path, value name, and result ("found"/"not found"/actual data). Use to discover which keys an app probes when storage returns empty. |
| `--trace-fs` | Every VFS op: CreateFile (with decoded access/creation + handle/FAIL), GetFileAttributes, FindFirstFile, FindNextFile — each with path and hit/miss result. Use to see which files an app looks for but can't find in the VFS. |
| `--dx-surfaces` | At exit, one line per live DirectDraw surface: slot, size, bpp, pitch, caps flags, DIB address, the palette actually bound to *that* surface, and a sampled colour count. Reach for this when a DX app "renders nothing": it tells a primary that was never written (`nonZero=0`) apart from an offscreen texture that has content, and it names the slot the `--png=` capture picked. |
| `--gl-census` | At exit, every GL entry point this run actually issued, with a call count, plus whether the WAT fixed-function mirror (`src/09a8f-gl-matrix.wat`) stayed trusted. **This is how "is app X covered" stops being a guess.** **No GL family latches UNTRUSTED any more** — `gluPerspective`/`gluLookAt`/`gluOrtho2D`, then `glPushAttrib`/`glPopAttrib`, all grew mirrors, so the list of unmirrored families prints `none` by construction and the latch is the reading that can still move. It does still move: the attribute stack is capped at GL's required minimum of 16 and a deeper push latches, because a dropped push leaves every later pop restoring the wrong nesting level. A run whose latch is `clear` licenses a consumer to lower draws from the WAT state *for that app*, and nothing more. Two independent readings are printed together — what JS saw called, and what the WAT observer noticed — because a disagreement between them is itself the finding. The counters are load-immune, so this is readable on a box far too busy for any timing number. Needs `--headless-gl` on the CLI. |
| `--trace-net` | Every `vln/1` frame on the virtual LAN wire, decoded: `-> SYN 10.0.0.2:49152 -> 10.0.0.1:8035`. The room is `10.0.0.0/24` and addresses are seats — the host is always `10.0.0.1`, which `inet_addr` also accepts written `10.1`. Pair with `--vlan-ip=A.B.C.D` (this process's room address) and `--vlan-wire` (join the segment offered by the parent process over child IPC). |
| `--trace-host=fn1,fn2` | Generic wrap of any host import by name — logs raw args + return. Use when no category fits yet. Example: `--trace-host=gdi_draw_edge,wnd_set_state_ptr` |
| `--trace-vm-rejections[=N]` | Prints the first N (default and max 16) sparse `VirtualAlloc` commits the VM map refused, with the branch: `[vm-rejection] guest=… size=… branch=K (why)` — split minimum exhausted, larger than the maximum backing extent, map record table full, page publication refused. Use it when an app reports out of memory but `[heap] OOM` never printed. |
| `--api-thread-census` | At exit, which **guest thread** issued which graphics calls (`lib/api-thread-census.js`). Per thread: call counts by family (d3d9, d3d8, ddraw/D3DIM, glide, gl incl. wgl*/SwapBuffers, sync, other) and the top non-`other` names. Then: consecutive graphics calls on different threads; frames (delimited by `*_Present`/`*_Flip`/`SwapBuffers`/`grBufferSwap`) holding graphics calls from more than one thread, and calls/frame per thread; COM objects (keyed by `this`) touched by more than one thread, with each thread's methods, which separates "a loader thread fills a texture the main thread binds" from "two threads drive one device"; and Lock spans — unlocked by a thread other than the locker, or another thread made any API call while the lock was open. Covers the main instance and every cooperative guest-thread instance (not `--threads` Workers). Interleaving is only as fine as the scheduler: cooperative threads switch between batches, so a Lock/Unlock pair inside one batch cannot see another thread. Honours `--trace-from`/`--trace-to`; forces the API log on, so expect `--trace-api-counts`-like overhead. Used for the GPU stream v2 threading survey (`scratch/runs/20261114-gpu-thread-survey/`). |
| `--rpc-census` | With `--threads`: per-thread histogram of the host imports each guest thread went out to the main thread for. **This is the throughput question in worker mode** — a blocking import costs that thread a `postMessage` plus an `Atomics.wait`, so it stops until the main thread takes a turn — and `--host-census` cannot answer it, because it wraps the main thread's table and never sees a worker's calls. It is what found Winamp's decode thread spending 9,909 round trips on `math_pow` and 10,378 on the API-name `log`. Each Worker thread also prints its top blocking waits as `name Nx/ms` (Worker-side, what the call cost the guest thread); in a browser, `?rpc-census` plus `tools/rpc-waits-report.js` gives the same per thread, main included. |
| `--host-census[=N]` | Counts every host import and prints a top-12 histogram (plus the top single-int argument values, so `log_i32(0xca00f10f)=9599404` names the exact marker) straight to stdout every N calls, default 1M. **Reach for this first when a run hangs or the harness dies with a JavaScript OOM.** Everything else we log is buffered and drained only *between* batches, so a batch that never returns prints nothing at all no matter how much it is doing — this is the one flag that can see inside one. It wraps the final import table, after `run.js` overrides `lib/host-imports.js`'s versions with its own logging ones — unlike `--profile-host`, which needs the names up front, wraps before those overrides, and reports at exit. |
| `--crossing-census[=FILE]` | Counts host↔wasm crossings **in both directions**: every host import the guest calls, and every export JS calls into the instance, each export attributed to the import it ran inside (`process_ctl>get_blocks_now`) or to `<js>`. Prints totals per batch and per present plus the top imports, exports and caller>export pairs, and writes the full report as JSON to FILE. `--crossing-window=FROM:TO` limits counting to those batches; `--crossing-census-time` adds inclusive ms per import (inflated by the shim itself, so use it to rank imports, not to cost them). Imports are wrapped outermost and exports on the native instance, beneath the service-clock facade, so the facade's own reads are counted. This is what found Heroes II making 133,711 export crossings per batch (10 M `get_blocks_now` from the service clock reading every thread instance on every import, plus 2.4 M `wnd_lookup_slot` from a process-desktop publish on every GetMessage); `lib/crossing-census.js`, evidence `scratch/runs/20261127-host-crossings/`. Under the default service clock, GetTickCount/timeGetTime/QPC are answered in WAT whenever one instance is on the stack, so `get_ticks` disappears from the census. `--no-wat-ticks` (and any flag that observes `get_ticks`: `--host-census`, `--trace-host`/`--profile-host` naming it, input/consumer traces) puts it back on the host. |
| `--trace` | Every decoded block's EIP |
| `--trace-eip-stream` | With `--trace-eip-range`, writes matching EIP lines immediately instead of buffering until the current batch returns. Pair with `--trace-eip-detail` to include register state, synchronous-message depth and remaining block budget when diagnosing a long nested guest call. |
| `--trace-sched[=N]` | One compact line each time the *set of thread states* changes, plus a heartbeat every N batches (default 5000). Shows main + every worker as `M:run@0xEIP  T1:sleep  T2:wait(0xHANDLE)`. Reach for this first on any "it hangs" or "it's slow" report with threads involved: a stalled system prints the same line repeatedly, a healthy one churns. Doubles as a cheap sampling profiler — `--trace-sched=50` then histogram the `M:...@0x...` addresses. |
| `--trace-spin-park` | One `[spin-park] batch B Tn +N ret=0x.. esp=0x.. value=MS` line per batch in which a guest instance's clock-spin park count moved: which thread, how many parks, and the context (return PC, ESP, millisecond) that parked last. Bounded by `--trace-from/--trace-to`. The exit `[spin-park]` total says *whether* a game parks; this says *where*, which is the question any detector change raises (did it park a wait, or a compute loop calling a clock helper?). Pair with `B:spin-park-k:N` in `--input` (the park threshold from that batch on, 0 = off, every thread) to A/B one `--snapshot-load` state with and without parks: `--spin-park-k`/`--no-spin-park` are execution flags a snapshot refuses to load across. |
| `--trace-main-scheduler` | CLI only, off by default. At the actual ordinary/worker-interleaved/cooperative-interleaved main admission gate, emits `[main-scheduler]` JSON containing the decision ID, batch, path, suspended result/reason, existing yield-reason return, existing live-thread predicate and exact sleep comparison operands. `sleepChecks` preserves both checks around an existing fast-forward; `now:null` means the no-deadline short circuit did not read time, and other nulls mean that branch did not evaluate the value. Main `run` entry and `host_check_input` entry carry the matching decision ID only while that admitted slice executes. Worker imports and host polls outside these slices are labeled separately with no main decision ID. Honors the existing `--trace-from`/`--trace-to` window without spending its budget outside that window. Invocation-owned, capped at 256 records plus one suppression notice; no clock/getter probes, wake, input consumption or scheduling changes. Independent of `--trace-input-dispatch`; entries prove host polling, not SDL consumption or gameplay readiness. |
| `--time-scale=N` | Run the guest clock N× the wall clock. Separates "the app is waiting for time to pass" from "the app is doing work": if a slow boot doesn't get faster at `--time-scale=10`, it is not timing-bound. |
| `--max-seconds=N` | Stop the batch loop after N seconds of wall clock (the timer starts at loop entry, so app load is not counted), whatever `--max-batches` says — pass a huge `--max-batches` with it. The exit line then reads `N batches in Ns (M batches/s)`, and that batch count is the throughput number. **This is the axis to benchmark on**, because cost per batch is not constant within a run: Caesar is ~0.1ms/batch through its boot and several times that once a city simulates, so a batch count picked to land near a target duration is per-app guesswork that goes stale as soon as the app gets further in the same budget. Fix the duration, compare how far each build got. |
| `--batch-stats[=FROM_BATCH]` | How many blocks each batch actually retired (p50/p90/p99, share that spent the whole budget) and a histogram of **why** each batch stopped: budget spent, EIP zero, `yield_flag`, blocking wait, debug facility. Reach for this before concluding that a region of a run is "slow per batch" — that phrasing hides two opposite causes. A low p50 with `budget spent` rare means batches keep bailing early and the host pays its per-batch cost for blocks the guest never ran; a p50 at the budget means the batches are full and the blocks themselves are expensive. On Diablo both regions came back full (mean 991 intro, 853 menu), which is what proved the 6x "slowdown" was a unit artifact and not a cliff. Pair with `--handler-hist-thread=0` to divide ops by blocks. |
| `--decode-stats[=FROM_BATCH]` | Per-batch distribution of *block decodes*, plus the guest slice's wall time beside it. Reach for this on any change to how decoded code is stored or invalidated: it is the one series that is both deterministic (identical across runs of one build, so it **is** safe to diff between builds) and pointed at the mechanism. `--frame-stats`'s load-immune `interval batches` cannot see decode cost at all — a batch is a budget of *blocks* and decoding retires none, so a batch that re-decodes a thousand blocks and one that decodes none look identical there. Read the p50, the decode-free share and the storm line, not the mean: a cache that evicts live blocks pays a steady drizzle every batch, while one-time page compilation concentrates ~95% of its work into ~5% of batches. |
| `--slice-split=B1[,B2,...]` | Cut one run into phases at those batch numbers and report each phase's total guest-slice wall time, mean ms/batch and block decodes. Reach for this when a run is several workloads and only one is the question — "how long does the *save* take" is not answerable by timing two runs with different `--max-batches`, because this box sits at load 10-40 and the two runs are then measured against different machines with both runs' noise in the subtraction. Splitting one run's own per-batch series shares the load across every phase, so the phases are comparable to each other. **Read the shares, not the seconds.** Measured on StarCraft's save route: boot+gameplay 90.9%, menu 4.3%, the save itself **4.8%** — while the same save is 10.9% of route ops and 20.0% of route block entries, a spread that is itself the finding (the save runs at 5.85 ops/block against the rest of the route's 11.98, so it is twice as block-transfer-bound and eats a large share of transfers for a small share of the clock). It turns on `--decode-stats` collection from batch 0 by itself, since a phase split over a truncated series is meaningless. |
| `--trace-loopmatch[=0xEIP]` | At **decode** time, dump every self-loop block the decoder emits (or just the one entered at `0xEIP`): entry, op count, and each `(handler index, operand)` — exactly the input the loop-idiom matcher in `src/07b-loop-match.wat` sees. Pipe the log through `node tools/loopmatch-decode.js <log> [--eip=] [--uniq]` to get handler names. Reach for this when asking "why did this loop not get lowered": the answer is a role the matcher does not recognize, and this shows which op it is. Pairs with `--loopmatch-stats` (self-loop/match/run/byte counts at exit). `LUT_RUN` is **on by default**; `--no-lut-superops` is its narrow A/B partner. `COPY_RUN` remains off because its broad corpus safety has not been re-established; opt in with `--copy-superops`. The legacy `--loop-superops` / `--no-loop-superops` switches control both families. All flags are applied separately to every guest-thread WASM instance. See §§14–16 of [docs/loop-idiom-superops-design.md](loop-idiom-superops-design.md). |
| `--trace-seh` | SEH chain operations |
| `--trace-fpu` | Every x87 exception flag as it is raised (`[fpu] raise ZE at 0x…`), and every FCLEX/FNINIT that takes them down again. The flags are **sticky** — nothing but those two instructions clears them — so a program that reads the status word sees whatever the last few thousand instructions left there, and a "Division by zero" message can be reported an arbitrary distance from the divide that set ZE. Reach for this when an app blames the FPU: zero `[fpu]` lines means the complaint is a software check, not an x87 status read. |
| `--trace-code-writes` | Why decoded blocks are being thrown away. Every guest write that retired compiled code (address, width, writer EIP), and every block retired because a newer overlapping block was published, as `retired <- publisher` pairs; the exit summary ranks both. **Reach for it when `--decode-stats` shows storms in steady gameplay.** Zero writes plus a few pairs recurring thousands of times is two entries re-decoding each other, an emulator bug, not guest SMC — that was Heroes III's 143K retirements (a load-run fold swallowing an instruction that was already a compiled entry; `$fuse_stop` in `07-decoder.wat`). For real SMC, `tools/code-drift.js <log> --pe=PATH` compares `--input=B:dump-mem:` dumps of `.text` with the PE on disk and classifies each rewritten instruction as operand-only or opcode. |
| `--fault-null[=stop\|=raise]` | Report every guest access no mapping covers — `[fault] unmapped guest access 0xADDR from eip=0xEIP` — instead of letting `$g2w` absorb it into `NULL_SENTINEL` (reads 0, writes go nowhere). `=stop` traps on the first one so the crash dump names the instruction. **`=raise` does what the hardware does**: raises `EXCEPTION_ACCESS_VIOLATION` at the faulting instruction, so the guest's own `__except` gets it and an unhandled one exits instead of running on. Reach for `=raise` when the sentinel is not merely hiding the cause but *changing the behaviour* — a circular-list walk that never reaches its start node reads 0 forever and loops without bound, which reads as a heap or a hang bug and is neither (B&W2's `0x9e17d0`). The faulting instruction still completes against the sentinel before control reaches the handler, so one register may hold garbage that real hardware would have left alone; the block it was in is abandoned, not resumed. Reach for it when a symptom appears far from its cause: a pointer that got zeroed reads as plausible data for thousands of instructions before anything notices. Expect a nonzero baseline — notepad's startup alone probes ~266 unmapped addresses legitimately, so read the *addresses and EIPs*, not the count. The check lives in the `$g2w` miss path, after every translation attempt already failed, so an off-run pays nothing. Propagated to worker instances. |
| `--break=0xADDR[,...]` / `--break-api=Name[,...]` | Pause emulator at address / API call |
| `--trace-api-mem=Name:ARG:LEN[,...]` | At every entry of API `Name`, hexdump `LEN` bytes (max 4096) at the guest pointer in stdcall argument `ARG` (0-based): `[api-mem] SetDIBColorTable arg3=0x074feef8 len=1024` followed by 16-byte rows. For buffers the guest builds on its stack just before the call (colour tables, LOGPALETTE, MSG, rects), which are gone by the next batch and so out of reach of `dump-mem`. Runtime-only, so usable on binaries whose licence forbids disassembly (Hellbender). |
| `--break-once` | Don't re-arm WASM bp after first hit. Plus prints `bp_first_caller` (sticky `dbg_prev_eip` snapshot from the very first time `$eip == $bp_addr`) — recovers the true caller when the bp lands inside a tight self-loop that would otherwise overwrite `dbg_prev_eip` with the bp address itself. |
| `--trace-at=0xADDR` (`--trace-at-dump=0xADDR:LEN[,...]`) | Sample matching main-instance EIP at each returned main run boundary, including main runs between thread slices (no interactive stop). Synchronous callbacks completed inside a run and cooperative/Worker instance entries are outside this sampler. Add `--trace-at-watch` to diff each hexdump vs previous hit (bytes marked `*`). Multi-addr `--trace-at=A,B,C` forces BATCH_SIZE=1. `--trace-at-start-batch=B` delays arming/reporting; `--trace-at-limit=N` caps records across all main run boundaries. Missing records are not absence proof. |
| `--count=0xADDR[,...]` (max 16) | Native WASM hit-counter per address. Reports `Hit counts:` summary at run end. Full speed (no BATCH_SIZE penalty). Address must be a basic-block entry (call-return landing, branch target, fn entry). Use this for "of N addrs, which fire and how often?" probes. |
| `--value-probe=ADDR@EXPR[\|EXPR][;...]` (`--value-probe-from=BATCH`, `--value-probe-out=FILE.json`) | `--count` says how often a block entry runs; this says *with what*. At each hit the EXPRs are evaluated against the registers and guest memory and the joined value is one histogram key: `0x52786c@edx` counts per node pointer, `0x52786c@[edx]` per node kind, `0x4064e8@[esp]` per caller (return address), `0x528b3c@esp>>4` per stack depth. Terms: `eax`..`edi`, `eip`, numbers, `[ ]` u32, `w[ ]` u16, `b[ ]` u8, `d[ ]` f64; ops `+ - * >> << &` left to right. Probes use the count slots after `--count`'s and arm `$dbg_any` like it (uop tier and chaining off): counts exact, timings not. A bare `--value-probe` only installs `globalThis.valueProbe` so a `--control` session can `valueProbe.arm('...')` / `.write(file)` at a chosen point — the Spelunky GML census (`docs/re-notes/spelunky-classic.md`, run `20261126-gml-re`) was taken that way. Implementation `lib/value-probe.js`. |
| `module+0xVA` syntax | `--trace-at`, `--count`, `--break` accept `module+0xORIG_VA` (e.g. `d3drm+0x647c3905`) — auto-resolved to runtime VA after DLLs load using each DLL's PE-header-declared origBase. Use module name without `.dll`/`.exe`; `exe` is also valid. Eliminates manual `+ delta` arithmetic for cross-DLL probes. |
| `--watch=0xADDR` / `--watch-byte=ADDR` / `--watch-word=ADDR` (`--watch-value=0xVAL`, `--watch-log`) | Break when memory at ADDR changes. Size: dword/byte/word. `--watch-log` logs every change without stopping into debug prompt (essential for non-interactive runs). `--watch-value` filters to a specific target value. |
| `--show-cstring=0xADDR[,...]` | On every `--trace-at` hit and debug prompt, decode 1-byte-refcount + ASCII-at-+1 CString layout. Prints `[CString@ADDR] rc=N len=M "text"` — great for MFC/Borland apps where strings are packed this way. |
| `--skip=0xADDR[,...]` | Simulate `ret` when EIP hits — step past a fn |
| `--dump=0xADDR:LEN`, `--dump-seh`, `--dump-backcanvas` | Post-run memory hexdump / SEH dump / per-window back-canvas PNGs |

**Extending:** the tracing infrastructure lives in `lib/host-imports.js` under `if (trace.has('gdi'))` — it uses a `wrap(name, fn, formatter)` helper. To add a category, duplicate that block for your category and add a matching `if (TRACE_X) traceCategories.add('x')` in `test/run.js`. The generic `--trace-host=` should cover most one-off investigations without needing a new category.


`WINE_GPS_GL_SYNC_ERRORS=1` (environment, Node/`--headless-gl`) or `globalThis.WINE_GPS_GL_SYNC_ERRORS = 1` (set in the page or render-Worker console before the executor is created) makes the WebGL GPU-stream executor (`lib/gpu-stream-webgl.js`) check `gl.getError()` around every COPY and at every PRESENT again, so a GL error fails the record that raised it. Release builds check once every 120 PRESENTs (`errorCheckInterval`) instead, because `getError` is a GPU pipeline sync whose cost is the sync, not the call count (one check per present still cost ~2% of the page in Spelunky Classic HD); GL errors are sticky, so a later check still sees them. An error found is counted in executor stats (`glErrors`, `glErrorFrames`, `lastGlError`, and `glErrorChecks` for the calls made) and warned about; out-of-memory fails the PRESENT and a lost context throws. `test/test-gpu-stream-webgl-geterror.js` holds the one-check-per-frame budget.

`--watch-stack` adds 32 stack dwords to a primary `--watch` hit, including with `--watch-log`. Use it to recover arguments and callers without stopping the guest or guessing a block-entry breakpoint. It does not change guest memory or watch filtering.

After startup or supported frozen control snapshot restore, an explicit CLI
watch is reapplied only after the snapshot session finishes restoring and
checking host digests. Its primary and extra-address baselines use restored
memory, so loading alone is not a change. `--watch-start-batch=N` stays delayed
when the restored batch is before N and arms immediately when N has passed;
`--watch-js-only` clears the restored main-instance Wasm watch and samples in JS.
This does not change snapshot contents, restore checks or refusal rules.


### Terminal consuming-transfer provenance

For an unexpected secondary-thread zero EIP, construct GuestThreadHost (Worker)
or ThreadManager (cooperative) with terminalTransferDiagnostics:true. Default
is off. This extends the existing NULL-transfer scalar record; it does not arm
set_null_diag(1/2), instruction tracing, debug guards or tier exclusion. The
Worker sliceDone reply, and the retained thread.terminalTransfer, add one
version-1 envelope only at an untrapped EIP=0/yield=0 terminal, before detach:
kind RET/JMP/CALL/other, site, sourceEip, target, preEsp/postEsp, ownerTid,
incarnation and entry. No extra clock samples, imports, guest-byte reads, stack
contents or memory region. ExitThread and traps have no envelope. This data
cannot certify a return, change an exit code or suppress a fault.

The interpreter records at the consuming threaded handler after its existing
target read. Sites 2/3/4 are RET/RET-imm/folded-POP-RET, 5 JMP, 6 CALL. The
preEsp for a folded operation is immediately before its terminating transfer,
after the folded pushes/pops. Actual source is the decoder instruction start,
associated with that exact emitted cursor (and relocated at cache publication),
never the previous block EIP. Eight instance-local cursor/source pairs overwrite
on fullness; evicted, already-cached-before-arm and unsupported tier sources
are UNKNOWN (sourceEip:null), never reconstructed from a predecessor. Unsupported
consumers yield kind:other with null preEsp/sourceEip. Target is zero because
this bounded facility exports only the zero terminal. Nonzero transfers produce
no diagnostic stream. No optimizer, cache capacity or memory-size setting changes.

The low-level exports configure_terminal_transfer(incarnation,entry) (zero
incarnation disables) and terminal_transfer_field(index) expose kind, source,
target, pre/post ESP, real TID, incarnation and entry at indices 0..7. The
host envelope obtains current owner identity even when consuming kind is unknown.
Arming clears proof and cursor pairs; init_thread and host set_eip invalidate
old proof. Active faults and SEH redirects cannot leave consuming proof. The
new state is 88 bytes of mutable globals per instance, covered by the existing
gexport snapshot machinery. Worker adoption rebinds the endpoint identity and
clears old cursor/proof state; resumed warm sources may therefore be UNKNOWN.
There is no shared-memory/global ownership or registered-layout change.

Run node test/test-terminal-transfer-provenance.js. It exercises authored x86
through production cooperative and actual Worker paths, identical legacy
RET/JMP signatures but different exact consumers, ordinary DWORD returns,
RET-imm, folded RET, CALL, ExitThread, fault exits and detach/stack reclamation.
Additional real initialized TIDs 1..16 cover owner rejoin, stack reuse, warm
cache, host-zero injection, opt-out and scalar snapshot restoration. A native
production diagnostic closure covers active-fault/SEH guards and bounded-map
eviction/relocation. These guards are not a Windows exception-semantics oracle.

The fixture also holds all fifteen secondary slots and verifies real owners
2..16 on each backend through production suspend/resume and retirement.

## Bounded selected USER messages in the CPU Worker

Native causal ABI 1 still defaults to all events. For a finite diagnostic of one
exact emulated HWND/message, create
`configuration(capacity, 'selected-message')` from
`lib/native-user-causal-observer.js`, pass it as `nativeUserCausal` at Worker init,
then send the ordinary owner-scoped arm command with the single-use 64-bit nonce
and `selector:{hwnd,message}`. The actual HWND can be obtained before arming.
Selected extension ABI 1 is mandatory; unsupported or mismatched modules reject
arm. The fixed 30-second deadline and cancel/retire/reinit fences still apply.

Polling events and JS import wrappers are counted as omitted before native/SAB
capacity checks. Completed actual Get/Peek MSG copies link to x86 Dispatch and
nested SendMessage callback entry/return, with immutable transaction/parent IDs
and actual guest return DWORDs. Capacity, context or counter failure freezes the
trace with explicit overflow. Snapshots retain mode, selector, omission counts,
relevant overflow and uncaptured context. An absent filtered record never proves
nonexecution, and a trace row never proves input consumption. Non-x86 routes,
redirected retrievals and older returned MSG context are not complete history.
The full schema and focused authored test are documented in
[the 5508 implementation note](re-notes/native-user-selected-message-mode-5508-20261214.md).

`--trace-dll-init` copies at most 128 `[dll-init]` map/slice records per CLI
process, followed by one suppression notice. It observes the resident-byte
synchronous LoadLibrary service, including its nested initializers. A map
record names the requested path and mapped entry; each returned initializer
slice copies registers immediately before and after the run, halt/yield, the
existing retired-block ledger and
any already-recorded host service-clock run-end time. It does not call a
clock, change a budget, or admit another resume. Registers
belong to that initializer's instance; records are not a guest callback return
receipt. Worker/scoped/browser loaders and startup initialization are outside
this CLI flag's coverage. Absence after suppression proves nothing.
