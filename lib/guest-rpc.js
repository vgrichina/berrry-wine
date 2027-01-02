// Host-import broker: lets a guest thread run in a Worker while the host
// imports it calls keep executing on the main thread, unchanged.
//
// WHY A GENERIC BROKER AND NOT 178 HAND-WRITTEN PROXIES
// The module imports 178 host functions. Re-implementing them worker-side would
// be a rewrite of lib/host-imports.js and a second thing to keep correct. This
// marshals the call instead, so the one existing implementation runs — on the
// main thread, where the canvas, the audio graph and localStorage actually are.
//
// WHY IT IS AFFORDABLE
// Measured on Blobby, 600 batches (~120M guest steps): 57,155 host calls total,
// of which 44,930 are `log` / `log_api_exit`. The interpreter's hot loop is pure
// WASM; the host is called ~20 times per batch. So the cost of brokering is not
// per-instruction, it is per-host-call, and there are few.
//
//   log                  22465   void, POINTER arg  → must block (see below)
//   log_api_exit         22465   void, no args      → fire and forget
//   net_frame_peek        2407   returns            → round trip
//   check_input           2403   returns, dequeues  → round trip
//   get_ticks             2402   returns            → published slot, no trip
//   get_mouse_position    2400   returns            → round trip
//   get_window_rect       1278   returns            → round trip
//   everything else        <100  mixed
//
// So: one published slot (the clock), a five-entry allowlist of value-only void
// calls that may be fired and forgotten, and a real round trip for everything
// else. The tempting version of this — "void calls never block" — is WRONG, and
// the reason is worth keeping: a void import that takes a pointer is read by the
// main thread after the guest has already run on, so the buffer it points at may
// have been reused. `log(ptr, len)` is exactly that shape.
//
// LAYOUT
// One control block per guest thread, in THREAD_RPC — the last megabyte of the
// shared linear memory, declared in src/01-header.wat so nothing else can claim
// it. The earlier single block sat at 0x1F000000, which was 48MB INSIDE the
// CreateDIBSection pixel arena: a guest that allocated that much DIB would
// overwrite a worker's status word and park it forever. The WAT globals are the
// authority for these numbers now; test/test-wat-rpc-region.js pins them.
//
// Blocks are indexed by thread slot, not by tid, so slot 0 is the guest's main
// thread and slot N is the Nth CreateThread worker. Each is 64 ints (256 bytes),
// its own cache lines, so two threads' status words never share one.

(function (root) {
  'use strict';

  // Single-writer diagnostic rings, separate from guest/RPC memory. No clock
  // reads, messages or allocation on the unarmed path. A snapshot is evidence
  // of JS boundaries only, never a scheduling/progress authority.
  const timingKinds = ['', 'wait-enter', 'wait-return', 'wait-error', 'import-enter',
    'import-return', 'import-error', 'slice-post', 'slice-enter', 'slice-exit',
    'message-receive', 'slice-reply', 'slice-error', 'wait-post',
    'service-enter', 'service-return', 'service-error', 'clock-publish', 'clock-read'];
  const timingTypes = ['', 'rpc', 'glBatch', 'advanceGuestTime', 'slice', 'sliceDone'];
  let timingOptions = null;
  function configureTiming(options) {
    timingOptions = options?.enabled === true ? { capacity: options.capacity ?? 256 } : null;
  }
  function createTimingRecorder(options) {
    if (!options) return null;
    const capacity = options.capacity ?? 256;
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 4096) throw new RangeError('timing capacity');
    const buffer = options.buffer || new SharedArrayBuffer(16 + capacity * 64);
    if (!(buffer instanceof SharedArrayBuffer) || buffer.byteLength !== 16 + capacity * 64)
      throw new TypeError('timing buffer');
    const words = new Int32Array(buffer), floats = new Float64Array(buffer);
    // detail/a/b: wait enter = RPC function ID (GL/clock use -1);
    // wait return = status/result; import = function ID/arg0 or result;
    // slice = EIP/requested or retired blocks/yield. IDs match real message
    // wait IDs or command seq; sliceSeq binds nested waits to their slice.
    // service = actual synchronous MIDI function entry/return/throw only:
    // id is the host entry sequence (record returns it), detail is function ID,
    // a/b are actual served slot/reported wait ID. The spare f64 holds the
    // transport's endpoint identity without truncating its safe-integer range.
    // Reported wait IDs have no immutable active-request binding here.
    return { buffer, capacity, scope: 0,
      // First capacity reads per endpoint lifetime, not a periodic sample.
      // Counters saturate rather than wrapping. Suppressed reads take no
      // timestamp and cannot evict wait/service records from the shared ring.
      clockRead(tick, slot, endpointIdentity) {
        const observed = Atomics.load(words, 2);
        if (observed < 0x7ffffffe) Atomics.store(words, 2, observed + 1);
        const attempted = Atomics.load(words, 3);
        if (attempted >= capacity) return;
        Atomics.store(words, 3, attempted + 1);
        this.record('clock-read', '', 0, tick, slot, 0, 0, endpointIdentity);
      },
      record(kind, type, id = 0, detail = 0, a = 0, b = 0, durationMs = 0, endpointIdentity = 0) {
        try {
          const seq = Atomics.load(words, 0) + 1;
          if (seq > 0x7ffffffe) { Atomics.add(words, 1, 1); return 0; }
          const at = 4 + ((seq - 1) % capacity) * 16;
          Atomics.store(words, at, 0);
          floats[(at + 2) / 2] = performance.timeOrigin + performance.now();
          words[at + 4] = timingKinds.indexOf(kind); words[at + 5] = timingTypes.indexOf(type);
          // A service invocation is identified by its host entry sequence,
          // independently of any Worker-supplied wait metadata.
          words[at + 6] = kind === 'service-enter' ? seq : id;
          words[at + 7] = detail; words[at + 8] = a; words[at + 9] = b;
          floats[(at + 10) / 2] = durationMs;
          words[at + 12] = this.scope;
          floats[(at + 14) / 2] = endpointIdentity;
          Atomics.store(words, at, seq); Atomics.store(words, 0, seq);
          return seq;
        } catch (_) { Atomics.add(words, 1, 1); return 0; }
      },
      snapshot() {
        const sequence = Atomics.load(words, 0), records = []; let unavailable = 0;
        const readsAttempted = Atomics.load(words, 3), readsObserved = Atomics.load(words, 2);
        for (let seq = Math.max(1, sequence - capacity + 1); seq <= sequence; seq++) {
          const at = 4 + ((seq - 1) % capacity) * 16;
          if (Atomics.load(words, at) !== seq) { unavailable++; continue; }
          const r = { sequence: seq, atMs: floats[(at + 2) / 2], kind: timingKinds[words[at + 4]],
            type: timingTypes[words[at + 5]], id: words[at + 6], detail: words[at + 7], a: words[at + 8], b: words[at + 9],
            durationMs: floats[(at + 10) / 2], sliceSeq: words[at + 12] };
          if (['slice-enter', 'slice-exit', 'slice-reply'].includes(r.kind)) r.detail >>>= 0;
          if (r.kind?.startsWith('service-')) {
            r.slot = r.a; r.endpointIdentity = floats[(at + 14) / 2];
            r.reportedWaitId = r.b || null;
            r.waitCorrelation = 'uncorrelated';
          }
          if (r.kind === 'clock-publish' || r.kind === 'clock-read') {
            r.tickMs = r.detail; r.slot = r.a;
            r.endpointIdentity = floats[(at + 14) / 2] || null;
            r.source = r.kind === 'clock-read' ? 'get_ticks'
              : r.b === 1 ? 'explicit-advance' : 'publish';
            r.publicationCorrelation = 'uncorrelated';
          }
          if (Atomics.load(words, at) !== seq) { unavailable++; continue; }
          records.push(r);
        }
        return { clock: 'performance.timeOrigin+performance.now', status: 'UNKNOWN',
          reason: 'partial JS boundaries; missing/overwritten markers do not establish progress',
          sequence, dropped: Math.max(0, sequence - capacity), errors: Atomics.load(words, 1), unavailable,
          clockReads: { policy: 'first-capacity-per-endpoint', limit: capacity,
            observed: readsObserved, attempted: readsAttempted,
            suppressed: readsObserved - readsAttempted,
            saturated: readsObserved === 0x7ffffffe }, records };
      },
    };
  }

  const GLCommandStream = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./gl-command-stream') : root.GLCommandStream;
  const renderTransport = () => (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./render-worker') : root.RenderWorker;
  // The map, not a copy of it: generated from src/00-regions.wat's declarations
  // (docs/watx-region-safety-design.md §6). In the browser and in a web worker it
  // arrives as the global lib/region-map.generated.js installs.
  const Regions = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./region-map.generated') : root.RegionMap;

  const RPC_BASE = Regions.BASE.THREAD_RPC;  // byte offset in the shared memory
  // Matches $WRITER_SESSION in the shipped CPU. The armed browser stores a
  // logical CPU identity here, bound to the actual transport by watchedWriters.
  // Ordinary hosts retain endpoint identities in their rows. Arm tokens are
  // never transport leases.
  const CTRL_INTS = 64;               // per-thread control block, in i32 slots
  const RPC_STRIDE = CTRL_INTS * 4;   // 256 bytes — a whole number of cache lines
  // The last AUDIO_BLOCKS blocks are not thread slots: they hold the AudioWorklet
  // voice descriptors (lib/audio-worklet-host.js) and the voice map, so a guest
  // Worker reads a routed voice's play cursor out of shared memory instead of
  // waiting for the page to answer voice_get_pos. See AUDIO_* below.
  const AUDIO_BLOCKS = 16;
  const RPC_MAX_SLOTS = Regions.SIZE.THREAD_RPC / RPC_STRIDE - AUDIO_BLOCKS;
  const WRITER = Object.freeze({WORDS:4096, ROW:16, ROW_WORDS:8, CPUS:64, SLOTS:RPC_MAX_SLOTS, RECORD:528, RECORD_WORDS:8, CAPACITY:256});
  const writerSessionView = memory => new Int32Array(memory.buffer, Regions.BASE.WRITER_SESSION, WRITER.WORDS);
  const AUDIO_BASE = RPC_BASE + RPC_MAX_SLOTS * RPC_STRIDE;
  const AUDIO_BYTES = AUDIO_BLOCKS * RPC_STRIDE;
  // Layout inside AUDIO_BASE: AUDIO_VOICES descriptors of AUDIO_DESC_INTS ints
  // (the worklet's DESC.STRIDE), then the voice map, AUDIO_VOICES entries of
  // AUDIO_MAP_INTS: [voice id, published]. Map entry i describes descriptor i.
  const AUDIO_VOICES = 32;
  const AUDIO_DESC_INTS = 16;
  const AUDIO_DESC = { PTR: 2, LEN: 3, CURSOR: 8 };   // == audio-worklet-host.js DESC
  const AUDIO_MAP_BASE = AUDIO_BASE + AUDIO_VOICES * AUDIO_DESC_INTS * 4;
  const AUDIO_MAP_INTS = 2;
  const AUDIO_MAP = { ID: 0, LIVE: 1 };
  const I32 = n => n * 4;
  const SYNC_TABLE = Regions.BASE.SYNC_TABLE;
  const SYNC_ENTRY_INTS = 4;
  const SYNC_OBJECTS = Regions.SIZE.SYNC_TABLE / (SYNC_ENTRY_INTS * 4);
  const WAIT_OBJECT_0 = 0;
  const WAIT_TIMEOUT = 0x102;
  const INFINITE = 0xFFFFFFFF;

  const SLOT = {
    STATUS: 0,        // 0 idle, 1 request pending, 2 response ready
    FN: 1,            // import id
    ARGC: 2,
    RESULT: 3,
    TICK: 4,          // main-published guest clock (ms)
    MOUSE_X: 5,
    MOUSE_Y: 6,
    GEN: 7,           // bumped by main whenever published state changes
    INPUT_PENDING: 8, // renderer input queue depth, published by main
    INPUT_WAKE: 9,    // one-shot request for slot 0 to end its current slice
    STEP_EPOCH: 10,   // bumped + notified by the page when a host step's main slice is done
    MAIL: 11,         // per slot: bumped by the page on every non-slice request it posts to that Worker
    ARGS: 12,         // 16 slots (12..27)
    F64_RESULT: 32,   // 2 slots, read via Float64Array
    // Optional browser snapshots for slot zero. Words 34..37 belong to
    // WAIT_DIGEST. Neither field is an authority for a cache miss.
    SCREEN_WH: 38,
    LAST_RECT_VALID: 39,
    // Slot 0's block doubles as the published block (views().pub), so these
    // live past its RPC words. WAT reads INPUT_PENDING (32) and INPUT_WAKE (36).
    KEYS: 40,         // 8 slots (40..47): live key-down bitmap, bit vKey
    KEYS_VALID: 48,   // 1 once the page has published KEYS at all
    MOUSE_VALID: 49,  // 1 once the page has published MOUSE_X/Y at all
    // Written by guest threads, not the page (opts.dxTraceLocal): DirectDraw
    // Unlocks since start, and how many surfaces some thread holds locked.
    DX_DIRTY: 50,
    DX_LOCKS: 51,
    // Bumped by the page when a gdi_surface_* call a Worker sent without
    // waiting (see dxSurfaceMemo) failed after all; the Worker drops its memo.
    DX_SURF_EPOCH: 52,
    WAIT_VERSION: 53, // broker capability; qualified Node entry protocol v1
    WAIT_SEQUENCE: 54, // Worker publishes invocation; no wrap/reuse
    WAIT_ACK: 55, // broker's last accepted invocation (persists across reuse)
    WAIT_RESERVED: 56, // sequence owning a parked authority reservation
    // Written by the slot's own Worker: the GpsRing it is blocked on in a
    // doorbell SYNC wait (lib/gpu-stream-doorbell.js), else 0. That wait goes
    // straight to the render Worker, so the page has no request to see.
    RENDER_WAIT: 57,
    // Published block only: open MIDI stream handles, written by the page
    // after each midi_* import. Zero lets a Worker skip midi_stream_service.
    MIDI_STREAMS: 58,
    // Published block only: the virtual LAN wire's inbox as the page sees it
    // (lib/host-imports.js netPublish). VALID is 1 while the page holds an
    // arrival subscription to the current wire and keeps DEPTH current;
    // COMMITS counts consumptions guest Workers made without a round trip,
    // APPLIED how many of those the page has shifted off its inbox.
    NET_DEPTH: 59,
    NET_COMMITS: 60,
    NET_APPLIED: 61,
    NET_VALID: 62,
    // Published block only: the registry/INI store write generation
    // (lib/storage.js registryAttachShared), bumped by every store write
    // before it returns. 0 = not published. A Worker answers a repeated
    // reg_open_key of a missing key locally while this has not moved.
    REG_GEN: 63,
  };
  // A Worker that has answered "empty" from NET_DEPTH this long asks the page
  // anyway: a wire swapped without a republish costs latency, never frames.
  const NET_ASK_EVERY_MS = 250;
  // --rpc-census wait table: imports whose behaviour is chosen by one
  // argument (get_window_info's property index) are keyed by it as well.
  const WAIT_KEY_ARG = { get_window_info: 1, di_keyboard_buffer: 1 };

  const WAIT_VERSION = 1;
  // Previously unused words, disjoint from ARGS, f64, published input/audio.
  const WAIT_DIGEST = [28, 29, 30, 31, 34, 35, 36, 37];
  function waitDigest(entry) {
    const bytes = require('node:crypto').createHash('sha256').update(JSON.stringify([
      entry.version, entry.sequence, entry.slot, entry.handle, entry.timeout,
      entry.clock?.tick, entry.clock?.domain, entry.error,
    ])).digest();
    return Array.from({ length: 8 }, (_, i) => bytes.readInt32LE(i * 4));
  }
  const NODE_WAIT_CLOCK = typeof process !== 'undefined' && !!process.versions?.node;
  // The first operation is the sample, before domain lookup or transport.
  // Unsupported clocks travel as an explicit error, ignored by nonnamed paths.
  function captureWaitEntry() {
    const tick = process.hrtime.bigint().toString();
    try {
      return { version: WAIT_VERSION, clock: {
        tick, domain: require('./named-event-authority').callerClockDomain(),
      } };
    } catch (error) { return { version: WAIT_VERSION, error: error.code || 'ECLOCKSCOPE' }; }
  }

  // STATUS_ERR: the import threw on the main thread. In-process, that throw
  // unwinds out of the guest and stops the run; a worker that read 0 instead
  // carried on as if the call had merely failed (NFS II's installer saw a
  // TypeError in the VFS as an ordinary CreateFile failure). The worker
  // rethrows on it, so both modes stop at the same place.
  const STATUS_IDLE = 0, STATUS_REQ = 1, STATUS_RESP = 2, STATUS_ERR = 3;

  // Void imports whose arguments are values, never pointers into guest memory,
  // so the main thread can run them at its leisure. Everything else blocks —
  // see the note in createWorkerImports. Verified against src/01-header.wat and
  // the implementations in lib/host-imports.js.
  const ASYNC_SAFE = new Set([
    'log_i32',            // (val) — the value IS the message
    'log_eip',            // (eip)
    'log_api_exit',       // ()
    'set_cursor',         // (cursor id)
    'set_mouse_position', // (x, y)
    'paint_begin',        // (hwnd) — ordered compositor transaction marker
    'paint_end',          // (hwnd) — ordered compositor transaction marker
    // Diagnostic records contain only scalar snapshots, including the packed
    // class/reason/visibility fields. No return value or guest-memory reads.
    // Keep trace order through the existing batch flush before the next RPC.
    'ctrl_paint_trace',
    'ctrl_sb_trace',
    // (kind, slot, a, b, c) — values only. D3DIM calls this several hundred
    // times per frame, while the ordinary host implementation only records
    // kind 5's presented surface slot. Worker messages retain FIFO order, so
    // that record still reaches the browser before the following synchronous
    // present import without parking the guest for every trace point.
    'dx_trace',
    // (ptr, len) — the exception to the pointer rule above, and it is checked
    // rather than assumed. All three callers are in $win32_dispatch: the name
    // inside the PE's import table, the fixed 0x2E0 placeholder for a resolved
    // ordinal, and the 0x2D0 scratch buffer for an unimplemented API. The first
    // two are immutable for the life of the process; the third is followed
    // immediately by $crash_unimplemented, so that thread issues no further
    // dispatch that could overwrite it before the message is read.
    //
    // Worth the check: this is called twice per Win32 API dispatch, and it was
    // 10,378 blocking round trips — half of everything Winamp's decode thread
    // did — for two lines that --quiet-api then threw away.
    'log',
    // (voice id, level) — DirectSound volume/pan. VoiceManager.setGain/setPan
    // store the value on the voice (and its Web Audio node) and read neither
    // guest memory nor the guest clock, and no import returns them: the guest
    // keeps its own copy for GetVolume/GetPan. Every later blocking call from
    // this thread flushes the batch first, so the page applies them in the
    // same order relative to everything the guest can observe. Cave Story's
    // sound thread sets a volume on every effect it starts, ~40 a second,
    // each a full page round trip (worker-sync-rpc-census-20261215.md).
    // voice_set_freq stays blocking: it re-bases the guest-clock play cursor
    // at the moment it runs, which voice_get_pos/voice_is_playing observe.
    'voice_set_volume_db',
    'voice_set_volume_linear',
    'voice_set_pan',
  ]);

  // Pure functions of their arguments. They touch no guest memory, no renderer
  // and no main-thread state, so a worker computes them itself instead of
  // stopping until the main thread takes a turn — the same idea as the
  // published clock, minus the publishing. lib/host-imports.js implements these
  // as the bare Math functions, so the answers are identical, not approximate.
  //
  // This is not a micro-optimisation: Winamp's MP3 decoder called math_pow
  // 9,909 times in one 1200-batch run, each one a postMessage and an
  // Atomics.wait, and that was half of everything that thread did.
  const PURE_MATH = {
    math_sin: Math.sin,
    math_cos: Math.cos,
    math_tan: Math.tan,
    math_atan2: Math.atan2,
    math_log2: Math.log2,
    math_pow: Math.pow,
    math_pow2: x => 2 ** x,
  };

  function blockBase(slot) {
    const s = slot | 0;
    if (s < 0 || s >= RPC_MAX_SLOTS) throw new Error(`rpc slot ${slot} out of range`);
    return RPC_BASE + s * RPC_STRIDE;
  }

  // Each thread gets `i32`/`f64` over its OWN block for the request handshake,
  // and `pub` over block 0 for the state the main thread publishes once for
  // everybody (clock, mouse, input depth). Publishing per-thread would mean N
  // writes per 4ms tick and N clocks that could disagree.
  function views(memory, slot) {
    const base = blockBase(slot || 0);
    return {
      i32: new Int32Array(memory.buffer, base, CTRL_INTS),
      f64: new Float64Array(memory.buffer, base + I32(SLOT.F64_RESULT), 2),
      pub: new Int32Array(memory.buffer, RPC_BASE, CTRL_INTS),
    };
  }

  // Read the main thread's published input-queue depth. The guest's
  // message-wait resume needs it, and an RPC per poll would round-trip on every
  // idle spin — the one place where a published snapshot is both cheap and
  // harmless, since a stale "no input" only costs one more spin.
  function readInputPending(memory) {
    return Atomics.load(views(memory, 0).pub, SLOT.INPUT_PENDING) | 0;
  }

  // A recursive synchronous WndProc runs inside the current interpreter call.
  // Returning the emulator's 0xFFFF yield sentinel from a wait at that point
  // abandons the recursive frame, so the instruction after the wait can never
  // run. A real Worker can instead park here: the browser thread remains free
  // to broker SetEvent/ReleaseSemaphore from another guest Worker, and those
  // operations wake this shared state directly.
  //
  // `null` means at least one handle is not an event/semaphore in the shared
  // table. The caller then uses the ordinary broker path so thread/process
  // handles retain ThreadManager's existing semantics.
  // Observer budgets belong to host diagnostics, never the guest. Reusing an
  // observer cannot reset its lifetime cap. No payload or clock sample is
  // evaluated without a live, explicitly bounded observer.
  const sharedWaitDiagnosticBudgets = new WeakMap();
  function waitSharedSyncObjects(memory, handles, waitAll, timeout, diagnostic, deadline) {
    if (!memory || !(memory.buffer instanceof SharedArrayBuffer)) return null;
    if (!Array.isArray(handles) || handles.length === 0) return 0xFFFFFFFF;
    const sync = new Int32Array(
      memory.buffer, SYNC_TABLE, SYNC_OBJECTS * SYNC_ENTRY_INTS);
    const wanted = handles.map(handle => handle >>> 0);
    // CLI authority proxies deliberately contain no mirrored signal. This
    // Worker-local nested path cannot synchronously run the owning broker;
    // reject the entire set before consuming any local member.
    for (let idx = 0; idx < SYNC_OBJECTS; idx++) {
      const base = idx * SYNC_ENTRY_INTS;
      if ([4, 5].includes(Atomics.load(sync, base + 1)) &&
          wanted.includes(Atomics.load(sync, base) >>> 0)) return 0xFFFFFFFF;
    }
    const timeoutMs = timeout >>> 0;
    if (deadline === undefined)
      deadline = timeoutMs === INFINITE ? Infinity : Date.now() + timeoutMs;
    let budget = null;
    if (diagnostic && typeof diagnostic.observe === 'function' &&
        Number.isInteger(diagnostic.maxRecords) && diagnostic.maxRecords > 0 &&
        diagnostic.maxRecords <= 256) {
      budget = sharedWaitDiagnosticBudgets.get(diagnostic);
      if (!budget) {
        budget = { remaining: diagnostic.maxRecords };
        sharedWaitDiagnosticBudgets.set(diagnostic, budget);
      }
    }
    const observe = (kind, handle, consumed, now, result) => {
      if (!budget || budget.remaining <= 0) return;
      budget.remaining--;
      // Only scalar snapshots and a frozen handle copy cross this boundary.
      // The callback's result/exception cannot change wait control flow.
      try { diagnostic.observe(Object.freeze({ kind, deadline, now,
        handles: Object.freeze(wanted.slice()), waitAll: !!waitAll, timeout: timeoutMs,
        handle, consumed, result })); } catch (_) {}
    };
    if (budget && budget.remaining > 0)
      observe('deadline', null, null, deadline === Infinity ? null : deadline - timeoutMs, null);

    const resolve = handle => {
      for (let idx = 0; idx < SYNC_OBJECTS; idx++) {
        const base = idx * SYNC_ENTRY_INTS;
        if ((Atomics.load(sync, base) >>> 0) !== handle) continue;
        const type = Atomics.load(sync, base + 1);
        if (type !== 1 && type !== 2) return null;
        // Named tree semaphores publish an identity with count/max both zero;
        // their actual count belongs to ThreadManager's broker namespace.
        // A local semaphore always has a positive maximum. Fall back before
        // consuming any member of a mixed wait set, just as for other handles
        // whose synchronization state is not in this shared table.
        if (type === 2 && Atomics.load(sync, base + 3) === 0) return null;
        return { base, type };
      }
      return null;
    };
    const resolveAll = () => {
      const objects = wanted.map(resolve);
      return objects.every(Boolean) ? objects : null;
    };
    const ready = object => Atomics.load(sync, object.base + 2) > 0;
    const consume = object => {
      const state = object.base + 2;
      if (object.type === 1) {
        if (Atomics.load(sync, object.base + 3)) return ready(object);
        return Atomics.compareExchange(sync, state, 1, 0) === 1;
      }
      while (true) {
        const count = Atomics.load(sync, state);
        if (count <= 0) return false;
        if (Atomics.compareExchange(sync, state, count, count - 1) === count) return true;
      }
    };
    const restore = object => {
      const state = object.base + 2;
      if (object.type === 1) {
        if (!Atomics.load(sync, object.base + 3)) Atomics.store(sync, state, 1);
      } else {
        Atomics.add(sync, state, 1);
      }
      Atomics.notify(sync, state);
    };

    while (true) {
      const objects = resolveAll();
      if (!objects) return null;

      if (waitAll) {
        if (objects.every(ready)) {
          const consumed = [];
          let complete = true;
          for (const object of objects) {
            // Manual-reset events are observed but never consumed.
            if (object.type === 1 && Atomics.load(sync, object.base + 3)) continue;
            if (!consume(object)) { complete = false; break; }
            consumed.push(object);
          }
          if (complete) {
            if (budget && budget.remaining > 0)
              observe('consume', null, true, Date.now(), WAIT_OBJECT_0);
            return WAIT_OBJECT_0;
          }
          // Another waiter won a race between the readiness and consume
          // passes. Put back only the tokens this attempt took and retry.
          for (const object of consumed) restore(object);
        }
        if (budget && budget.remaining > 0)
          observe('consume', null, false, Date.now(), null);
      } else {
        for (let i = 0; i < objects.length; i++) {
          const consumed = consume(objects[i]);
          if (budget && budget.remaining > 0)
            observe('consume', wanted[i], consumed, Date.now(), consumed ? WAIT_OBJECT_0 + i : null);
          if (consumed) return WAIT_OBJECT_0 + i;
        }
      }

      if (timeoutMs === 0) {
        if (budget && budget.remaining > 0)
          observe('expiry', null, false, null, WAIT_TIMEOUT);
        return WAIT_TIMEOUT;
      }
      const now = Date.now();
      const remaining = deadline - now;
      if (budget && budget.remaining > 0)
        observe('expiry', null, false, now, remaining <= 0 ? WAIT_TIMEOUT : null);
      if (remaining <= 0) return WAIT_TIMEOUT;
      // A wait-any can be woken by an object other than the one selected here.
      // Bound the sleep so it notices that signal without busy-spinning.
      const sleeper = objects.find(object => !ready(object)) || objects[0];
      const state = sleeper.base + 2;
      const observed = Atomics.load(sync, state);
      Atomics.wait(sync, state, observed, Math.min(10, remaining));
    }
  }

  // ---- worker side ---------------------------------------------------------

  // Builds the import object a worker-hosted instance is instantiated with.
  // `post` sends a message to the main thread; `sigs` is
  // lib/host-import-sigs.generated.json.
  // `opts.slot` selects this thread's control block (0 = the guest's main
  // thread). Every message this side posts carries the slot, so the main thread
  // knows which block to serve without keeping a worker→slot map of its own.
  function createWorkerImports(memory, sigs, rawPost, opts) {
    opts = opts || {};
    const timing = opts.timing || null;
    const slot = (opts.slot || 0) | 0;
    const v = views(memory, slot);
    const names = Object.keys(sigs).sort();          // stable ids both sides
    const host = {};
    // Local owning reads must precede log suppression/brokering. Owning only,
    // default off; never trust a main-thread snapshot of a running Worker.
    const quake2LoadObservation = opts.quake2LoadObservation === true
      ? (typeof require === 'function' ? require('../tools/quake2-owning-load-witness.cjs').attach({
        getExports: opts.getExports, getMemory: () => memory.buffer,
        nativeWrites: opts.quake2NativeWriteObservation === true,
      }) : opts.quake2OwningObserver || (()=>{throw Error('verified owning Quake II binding required');})()) : null;
    if (quake2LoadObservation) opts.onQuake2LoadObservation?.(quake2LoadObservation.snapshot, quake2LoadObservation);
    let waitEntry;
    let namedWaitSequence = 0;
    // waitMs: wall time this thread sat in Atomics.wait for a page answer
    // (blocking imports, GL batches, clock advances). With the slice's own ms
    // and gps.syncWaitMs it splits a Worker's slice into guest work and
    // waits, in any engine (tools/web-hold.js reads it; no profiler needed).
    const stats = { sync: 0, async: 0, local: 0, waitMs: 0 };
    // opts.waitByName (--rpc-census / ?rpc-census): per import, [blocking
    // calls, ms waited]. The page's broker counts what it served; only this
    // side knows what each one cost the guest thread.
    if (opts.waitByName) stats.byName = {};
    // Fire-and-forget calls ride to the main thread in batches. One
    // postMessage each was the whole cost of an async import: DX-Ball issues
    // ~8.5K dx_trace/s, and every one was a structured clone plus a task on
    // the page's thread. Order is kept by flushing before anything else this
    // thread posts (the blocking RPC below all go through `post`, the worker
    // flushes before its own messages via flushAsync), and a batch never
    // sits longer than ASYNC_BATCH_MS or grows past ASYNC_BATCH_MAX calls.
    const ASYNC_BATCH_MAX = 256;
    const ASYNC_BATCH_MS = 4;
    const nowMs = typeof performance !== 'undefined' && performance.now
      ? () => performance.now() : () => Date.now();
    let asyncQueue = [];
    let asyncQueueAt = 0;
    // After two identical empty polls, the main Worker can test the
    // published depth itself. Do not carry this across another page effect,
    // slice boundary, presentation cut or event metadata lifetime.
    let quietOwner = null;
    const revokeQuiet = () => {
      if (quietOwner) {
        quietOwner.set_input_poll_quiet(0);
        quietOwner = null;
      }
    };
    const flushAsync = () => {
      revokeQuiet();
      if (asyncQueue.length === 0) return;
      const list = asyncQueue;
      asyncQueue = [];
      rawPost({ t: 'calls', slot, list });
    };
    const post = msg => {
      flushAsync();
      if (msg.timingId) timing?.record('wait-post', msg.t, msg.timingId);
      rawPost(msg);
    };
    const postAsync = (id, args) => {
      revokeQuiet();
      stats.async++;
      if (asyncQueue.length === 0) asyncQueueAt = nowMs();
      asyncQueue.push(id, args);
      if (asyncQueue.length >= ASYNC_BATCH_MAX * 2 ||
          nowMs() - asyncQueueAt >= ASYNC_BATCH_MS) flushAsync();
    };
    // Input polling state for the fast paths below. `inputEventOpen`: this
    // thread's last check_input took an event, so the main side still holds it
    // as the active event and the next empty poll must go there to clear it.
    // `inputCacheGen`: the SLOT.GEN the cached mouse/key answers were read at.
    let inputEventOpen = false;
    // A frame this thread presented that the page cannot publish until the
    // slice it was drawn in ends: the page composites only between slices.
    // The guest's next EMPTY input poll is the end of that frame's work (it
    // is back in its message loop with nothing to do), so the slice ends
    // there and the frame is on screen within a display frame instead of
    // waiting out the rest of a ~12 ms slice. Heroes III's software cursor
    // is redrawn on a 33 ms timer and presented through the primary; this
    // was the largest movable share of its pointer-to-screen latency.
    // opts.endSlice is the Worker's run() cut (WAT end_run_slice).
    let presentOwed = false;
    let presentCutAt = -Infinity;
    const PRESENT_CUT_MIN_MS = 16;
    // Armed browser sessions pace display cuts on the published guest clock.
    // This phase survives a fresh physical Worker along with its owed frame.
    const presentationNow = opts.snapshotClock ? () => Atomics.load(v.pub, SLOT.TICK) : nowMs;
    const notePresent = () => {
      revokeQuiet();
      if (opts.endSlice) presentOwed = true;
    };
    const cutAfterPresent = () => {
      if (!presentOwed) return;
      const now = presentationNow();
      // At most one cut per display frame: a guest presenting faster than
      // that has a frame waiting at every boundary anyway, and ending more
      // of its slices would only add rendezvous.
      if (now - presentCutAt < PRESENT_CUT_MIN_MS) return;
      presentOwed = false;
      presentCutAt = now;
      opts.endSlice();
    };
    let browserInputProtocol = null, browserInputSampleAt = -Infinity;
    let browserWaitSampleAt = -Infinity;
    // The page's idle WASM instance cannot observe the running actor's USER
    // globals. Sample them here, on that actor, while the native import is
    // on its stack. Extra words are transport metadata, never guest arguments.
    const nativeInputContext = () => {
      const e = opts.getExports?.();
      if (!e) return [];
      let hwnd=e.get_main_hwnd()>>>0;
      const focus=e.get_focus_hwnd()>>>0, tid=e.get_current_thread_id();
      const capture=(e.get_authoritative_capture_hwnd || e.get_capture_hwnd)()>>>0;
      // Shared capture can belong to a different USER thread. Its background
      // message wait is not an observation of the capturing actor's scene.
      // Publishing that mixed context would replace a genuine owner sample
      // (and invalidate its binding). Omit metadata only; the native call and
      // its input routing still run normally. No retained sample is renewed.
      if (capture && e.get_window_thread(capture)!==tid) return [];
      // main_hwnd is a first-window convenience latch, not USER focus. A game
      // can hide its console after creating and focusing a separate viewport.
      // Observe that native viewport only when it is a live, visible, unowned
      // top-level on this same actor and the old main is live but hidden.
      // Never promote a window, change focus, or renew an earlier observation.
      if (hwnd!==focus && e.wnd_lookup_live?.(hwnd) && e.wnd_lookup_live?.(focus) &&
          typeof e.wnd_get_style_export==='function' &&
          !(e.wnd_get_style_export(hwnd)&0x10000000) &&
          (e.wnd_get_style_export(focus)&0x50000000)===0x10000000 &&
          e.wnd_get_parent?.(focus)===0 && e.wnd_get_owner?.(focus)===0 &&
          e.get_window_thread(hwnd)===tid && e.get_window_thread(focus)===tid) hwnd=focus;
      const generation=h=>BigInt(e.wnd_lookup_generation(h));
      const mainGen=generation(hwnd), focusGen=generation(focus);
      if (!hwnd || e.get_window_thread(hwnd)!==e.get_current_thread_id()) return [];
      return [e.get_current_thread_id(),e.get_process_id(),hwnd,focus,
        e.modal_dialog_hwnd(),capture,Number(mainGen&0xffffffffn),Number(mainGen>>32n),
        Number(focusGen&0xffffffffn),Number(focusGen>>32n)];
    };
    let inputCacheGen = -1;
    let lastRectKey = 0;
    let mouseCache = 0, mouseCacheValid = false, mouseSetPending = false;
    const keyCache = new Int32Array(256);
    const keyCacheValid = new Uint8Array(256);
    const inputCacheCurrent = () => {
      const gen = Atomics.load(v.pub, SLOT.GEN);
      if (gen === inputCacheGen) return true;
      inputCacheGen = gen;
      mouseCacheValid = false;
      keyCacheValid.fill(0);
      // The browser checks the most recent top-level rect before each
      // publication. Only a new synchronous reply can re-arm it. Never
      // revive an answer discarded by a blocking import, even if the
      // published values still match. Client sizes remain generation-local.
      if (slot === 0 && rectCache.size) {
        const screen = rectCache.get('screen');
        const rect = rectCache.get(lastRectKey);
        rectCache.clear();
        if (screen && screen === Atomics.load(v.pub, SLOT.SCREEN_WH)) rectCache.set('screen', screen);
        if (rect && Atomics.load(v.pub, SLOT.LAST_RECT_VALID)) rectCache.set(lastRectKey, rect);
      } else rectCache.clear();
      return false;
    };
    // get_window_rect answers, hwnd -> [l, t, r, b] (plus the client-size and
    // screen-size answers under string keys), under the same GEN rule,
    // and also dropped by any other blocking import this thread makes: that
    // is the only way the guest itself can move or size a window (none of
    // the fire-and-forget imports touch geometry).
    const rectCache = new Map();
    // get_thread_locale answers by tid (see the fast path below).
    let threadLocales = null;
    // DirectDraw present path (src/09a8 $dx_present): every presented frame
    // makes three blocking calls — gdi_surface_create through $gdi_dx_dc_bind,
    // then attach and upload — ~110 round trips a second each in DX-Ball and
    // StarCraft, and all three answer 1 for the same surface every frame. With
    // opts.dxTraceLocal a DirectDraw surface id (0x200000..0x2FFFFF) whose
    // call already succeeded with the same arguments is sent in the async batch
    // and answered 1 here. The call still runs on the page, in order. Create is
    // keyed without its bits pointer: Flip exchanges it every frame, and the
    // page's reuse path accepts any pointer for a DirectDraw surface.
    const dxSurfaceMemo = new Map();   // surface id -> { name: argument key }
    let owedPresentRequest = null;
    let dxSurfaceEpoch = 0;
    const dxSurfaceMemoFor = sid => {
      const epoch = Atomics.load(v.pub, SLOT.DX_SURF_EPOCH) | 0;
      if (epoch !== dxSurfaceEpoch) { dxSurfaceMemo.clear(); dxSurfaceEpoch = epoch; }
      let memo = dxSurfaceMemo.get(sid);
      if (!memo) { memo = {}; dxSurfaceMemo.set(sid, memo); }
      return memo;
    };

    if (sigs.gpu_gl_call && !GLCommandStream) {
      throw new Error('gpu_gl_call requires the native GL command transport');
    }

    const publication = opts.renderPublication
      ? new (renderTransport().PublicationQueue)(opts.renderPublication) : null;
    const notifyPublication = () => post({t:'renderPublished',slot});
    let timingSequence = 0;
    const waitForResponse = (message, fenceRender = true) => {
      // Graphics-dependent host actions (GDI, context switches and borrowed
      // readbacks) must admit prior publications. Independent USER input
      // keep transport failure checks but need not wait for rendering.
      if(fenceRender)publication?.fence(notifyPublication);
      else publication?.check();
      const timingId = timing ? ++timingSequence : 0;
      if (timing) {
        message.timingId = timingId;
        message.timingEndpoint = opts.endpointIdentity;
        timing.record('wait-enter', message.t, timingId, message.t === 'rpc' ? v.i32[SLOT.FN] : -1);
      }
      Atomics.store(v.i32, SLOT.STATUS, STATUS_REQ);
      const waitT0 = performance.now();
      try { post(message); }
      catch (err) { Atomics.store(v.i32, SLOT.STATUS, STATUS_IDLE); timing?.record('wait-error', message.t, timingId); throw err; }
      while (Atomics.load(v.i32, SLOT.STATUS) === STATUS_REQ) {
        Atomics.wait(v.i32, SLOT.STATUS, STATUS_REQ, 1000);
      }
      const waited = performance.now() - waitT0;
      stats.waitMs += waited;
      if (stats.byName) {
        let k = message.t === 'rpc' ? names[v.i32[SLOT.FN]] : message.t;
        // Selector-style imports are split by their selector argument.
        if (WAIT_KEY_ARG[k] !== undefined) k += '/' + v.i32[SLOT.ARGS + WAIT_KEY_ARG[k]];
        const e = stats.byName[k] || (stats.byName[k] = [0, 0]);
        e[0]++; e[1] += waited;
      }
      const status = Atomics.load(v.i32, SLOT.STATUS);
      const out = v.i32[SLOT.RESULT];
      Atomics.store(v.i32, SLOT.STATUS, STATUS_IDLE);
      timing?.record(status === STATUS_ERR ? 'wait-error' : 'wait-return', message.t, timingId, status, out);
      if (status === STATUS_ERR) {
        const what = message.t === 'rpc' ? names[v.i32[SLOT.FN]] : message.t;
        throw new Error(`host import ${what} threw on the main thread (its stack is in the main-thread log)`);
      }
      return out;
    };

    // Synchronous loader code cannot hand a host callback across postMessage,
    // but it still has to make Sleep visible to GetTickCount before DllMain
    // resumes. Reuse the worker's blocking control slot for a small data-only
    // clock request. The main side updates its authoritative guest clock and
    // publishes the resulting value before waking this Worker.
    const advanceGuestTime = ms => {
      const requested = Number(ms);
      const delta = Number.isFinite(requested)
        ? Math.min(0x7FFFFFFF, Math.max(0, Math.floor(requested))) : 0;
      if (!delta) return Atomics.load(v.pub, SLOT.TICK) | 0;
      return waitForResponse({ t: 'advanceGuestTime', slot, ms: delta });
    };

    const brokerCall = (id, args, returnsF64, fenceRender = true, inputWitness) => {
      stats.sync++;
      const n = Math.min(args.length, 16);
      for (let i = 0; i < n; i++) v.i32[SLOT.ARGS + i] = args[i] | 0;
      v.i32[SLOT.FN] = id;
      v.i32[SLOT.ARGC] = n;
      const i32Result = waitForResponse({ t: 'rpc', slot, waitEntry, inputWitness }, fenceRender);
      if (waitEntry && Atomics.load(v.i32, SLOT.WAIT_ACK) !== waitEntry.sequence) {
        throw new Error('EWAITPROTOCOL: broker did not acknowledge entry invocation');
      }
      return returnsF64 ? v.f64[0] : i32Result;
    };

    let inputWitnessSequence = 0;
    names.forEach((name, id) => {
      const sig = sigs[name];
      const returnsValue = sig.results.length > 0;
      const returnsF64 = sig.results[0] === 'f64';

      if (name === 'crash_unimplemented' && opts.getExports) {
        host[name] = (...args) => brokerCall(id,
          [...args, opts.getExports().get_ord_api_id?.() ?? -1], false);
        return;
      }

      if (name==='input_validate' || name==='input_consumed' || name==='di_mouse_receipt') {
        host[name]=(...args)=>{
          // DI polls may precede the first USER poll. Negotiate on the owning
          // instance as well, so this route cannot depend on USER dequeue.
          if(name==='di_mouse_receipt' && browserInputProtocol===null)
            browserInputProtocol=!!opts.getExports && names.includes('input_validate') &&
              brokerCall(names.indexOf('input_validate'),[0],false,false)===0x424e49;
          const metadata=browserInputProtocol ? nativeInputContext() : [];
          if(browserInputProtocol && name==='input_consumed')
            metadata.push(opts.guestToWasm ? opts.guestToWasm(args[2]) : opts.getExports().guest_to_wasm(args[2]));
          if(browserInputProtocol && name==='di_mouse_receipt')
            metadata.push(args[4] ? (opts.guestToWasm ? opts.guestToWasm(args[4]) : opts.getExports().guest_to_wasm(args[4])) : 0);
          let inputWitness;
          if(browserInputProtocol && name==='input_consumed' && [6,7].includes(args[3])) {
            // Copy on the actual CPU's native import stack, before parking it.
            // These i64s cannot fit the sixteen i32 argument slots. The RPC
            // attachment is data only: it does not authorize a browser ACK.
            const e=opts.getExports();
            if(typeof e.native_dialog_input_fence_word!=='function' ||
                inputWitnessSequence===Number.MAX_SAFE_INTEGER)return 0;
            const words=Array.from({length:32},(_,i)=>e.native_dialog_input_fence_word(i));
            inputWitness={version:1,sequence:++inputWitnessSequence,slot,endpointIdentity:opts.endpointIdentity,
              token:args[0]>>>0,threadId:args[1]>>>0,ptr:args[2]>>>0,
              kind:args[3],remove:args[4],words};
          }
          return brokerCall(id,[...args,...metadata],false,false,inputWitness);
        };
        return;
      }

      if(name==='gpu_stream_kick'&&publication){
        // The records already sit in the shared ring. An ASYNC kick only
        // publishes the (ring, mode) pair; SYNC/CLOSE wait in the broker.
        // Once the render Worker listens on the ring's doorbell
        // (GpsRing.consumer, lib/gpu-stream-doorbell.js), this thread talks
        // to it directly: ASYNC is a notify on write_pos, SYNC a wait on
        // done_seq right here. The page sees neither. CLOSE, and every kick
        // before the doorbell is armed, still goes through the page bridge.
        const Doorbell=typeof self!=='undefined'&&self.GpuStreamDoorbell
          ||(typeof require==='function'?require('./gpu-stream-doorbell'):null);
        const gps=stats.gps={doorbells:0,syncs:0,syncWaitMs:0,maxSyncWaitMs:0,viaPage:0};
        host[name]=(ring,mode)=>{
          if(Doorbell&&(mode|0)!==2){
            const i32=Doorbell.view(memory.buffer,ring);
            if(Doorbell.armed(i32,ring)){
              if((mode|0)===0){Doorbell.ring(i32,ring);gps.doorbells++;return 1;}
              Atomics.store(v.i32,SLOT.RENDER_WAIT,ring|0);
              let r;
              try{r=Doorbell.waitDrained(i32,ring);}
              finally{Atomics.store(v.i32,SLOT.RENDER_WAIT,0);}
              if(r.drained){
                gps.syncs++;gps.syncWaitMs+=r.ms;if(r.ms>gps.maxSyncWaitMs)gps.maxSyncWaitMs=r.ms;
                return 1;
              }
            }
          }
          gps.viaPage++;
          if((mode|0)===0){
            publication.publish(2,slot,new Uint8Array(new Int32Array([ring|0,0]).buffer),notifyPublication);
            stats.async++;return 1;
          }
          return brokerCall(id,[ring,mode],false);
        };
        return;
      }

      if (name === 'service_load_library' && typeof opts.getExports === 'function') {
        // A nested USER send cannot return to the async slice pump. Its
        // FreeLibrary continuation belongs to this CPU, whereas the page's
        // idle instance deliberately refuses to service a Worker yield.
        // Keep loads requiring file I/O on their existing async path.
        host[name] = () => {
          stats.local++;
          const ex = opts.getExports();
          if (ex.get_yield_reason() !== 5 || ex.get_loadlib_name() !== 0) return 0;
          const boot = typeof require === 'function' ? require('./process-boot') : root.processBoot;
          return boot.serviceLoadLibraryYieldSync({
            exports: ex, memoryBuffer: memory.buffer,
            onUnloaded: record => post({ t: 'dllRetired', record, slot }),
            // A detach callback needing new bytes must remain pending or
            // fail its completion check; never report those bytes missing.
            findDllSync: () => Promise.resolve(null),
          }) ? 1 : 0;
        };
        return;
      }

      if (name === 'gpu_gl_call') {
        host[name] = (opcode, stackWa, aux) => {
          stats.local++;
          if ((opcode | 0) === 0x30018) {
            // This import table runs on a guest Worker. Never broker this
            // wait: the lock holder may itself need the page to serve RPC.
            const at=stackWa>>>0;
            if((at&3)||at>memory.buffer.byteLength-4||aux!==1)
              throw new Error('invalid D3D state wait');
            publication?.check();
            Atomics.wait(new Int32Array(memory.buffer,at,1),0,1,1000);
            publication?.check();
            return 1; // retry the native CAS, including timeout/spurious wake
          }
          // GDI cannot touch shared window bits until the published GL front
          // has been materialized by its renderer owner.
          if ((opcode | 0) === 0x10002) return brokerCall(id, [opcode, stackWa, aux], false);
          if (opcode === 0x20008 || opcode === 0x20009) {
            // Native synchronous Flip boundaries run locally, before any
            // broker parking, and never become queued render commands.
            try { return opts.synchronousFlipBoundary?.(opcode, stackWa, aux) | 0; }
            catch (_) { opts.invalidateSynchronousFlip?.(); return 0; }
          }
          // 0x20005/0x20006 queue a software-OpenGL draw or texture upload to
          // an attached render consumer (the shared render owner's 'legacy'
          // endpoint or a dedicated d3d-render-worker) and 0x20001 fences
          // them. Without a consumer they report "not queued" (0) and WAT
          // renders synchronously. D3DIM never leaves WAT
          // (src/09abg-d3dim-gps.wat): its old software protocol (0x20000
          // draw, 0x20002 ready, 0x20003 flip, 0x20004 clear) is retired, so
          // reaching here is a bug.
          if ((opcode | 0) === 0x20000 || ((opcode | 0) >= 0x20002 && (opcode | 0) <= 0x20004))
            throw new RangeError(`retired D3DIM host opcode 0x${(opcode >>> 0).toString(16)}; D3DIM is the GPU stream producer`);
          if ((opcode | 0) === 0x20001 || (opcode | 0) === 0x20005 || (opcode | 0) === 0x20006) {
            if (!opts.d3dCommands) return 0;
            const d3dResult = opts.d3dCommands.call(opcode, stackWa, aux);
            return d3dResult > 0 ? d3dResult | 0 : 0;
          }
          // The only GL stream flush that leaves WAT is the instance's
          // 0x10008 WGL-mode query (src/09a8cw-gl-wgl.wat); the page answers
          // it from the shared memory the record sits in.
          if ((opcode | 0) === GLCommandStream.WAT_STREAM_FLUSH_OPCODE) {
            stats.sync++;
            return waitForResponse({ t: 'glBatch', slot, memoryOffset: stackWa >>> 0, bytes: aux >>> 0 });
          }
          throw new RangeError(`unexpected direct OpenGL worker call opcode ${opcode | 0}; WAT encoder required`);
        };
        return;
      }

      // Every Win32/COM dispatch is bracketed by entry/exit logging hooks, and
      // resolved ordinals add log_i32. In a normal browser run the receiving
      // handlers are no-ops, so posting each hook individually only floods the
      // main event loop. `forwardGuestLogs` is the wire-level opt-in set by
      // verbose/API/diagnostic trace sessions. Accept the old OpenGL-era name
      // for callers from a cached page, but new code no longer describes the
      // complete guest diagnostic channel as GL-specific.
      const forwardGuestLogs = opts.forwardGuestLogs === undefined
        ? !!opts.forwardGlLogs : !!opts.forwardGuestLogs;
      if (name === 'log_block' && forwardGuestLogs && !quake2LoadObservation) {
        const observation=writerSessionView(memory);
        host[name]=(...args)=>{
          if(Atomics.load(observation,1) && Atomics.load(observation,2))return;
          if(rectCache.size)rectCache.clear();
          return brokerCall(id,args,returnsF64);
        };
        return;
      }
      if (name === 'log_block' && quake2LoadObservation) {
        host[name] = quake2LoadObservation.block;
        return;
      }
      if (!forwardGuestLogs &&
          (name === 'log' || name === 'log_i32' || name === 'log_api_exit' || name === 'log_block')) {
        host[name] = () => { stats.local++; };
        return;
      }

      // --- local fast paths. Each reads state the main thread publishes, so
      // the guest never waits for a main-thread turn to learn the time, where
      // the pointer is, or whether a key was pressed.
      if (name === 'get_ticks') {
        host[name] = () => {
          stats.local++;
          const tick = Atomics.load(v.pub, SLOT.TICK);
          if (timing) timing.clockRead(tick, slot, opts.endpointIdentity);
          return tick;
        };
        return;
      }
      // A DirectSound ring the page's AudioWorklet renders straight out of
      // shared memory (lib/audio-worklet-host.js). Its play cursor is published
      // by the worklet itself, and a refresh Unlock only rewrites a descriptor
      // the worklet already holds, so neither needs the guest to stop until
      // the page takes a turn. That wait was the whole cost: fmod's mixer
      // thread polls the cursor ~70 times a second, and each poll stood still
      // for however long the page was busy presenting or laying out.
      if (name === 'voice_get_pos' || name === 'voice_play_ring' || name === 'voice_refresh_ring') {
        const importId = id;
        let audio;
        const voices = () => (audio === undefined ? (audio = audioVoiceViews(memory)) : audio);
        host[name] = name === 'voice_get_pos'
          ? (voice) => {
              const a = voices();
              const i = a ? a.find(voice) : -1;
              if (i >= 0) {
                const len = a.len(i);
                const cursor = a.cursor(i);
                if (len > 0 && a.live(i, voice)) { stats.local++; return (cursor % len) | 0; }
              }
              return brokerCall(importId, [voice], false);
            }
          : (voice, ptr, len, startOff, loop) => {
              const args = [voice, ptr, len, startOff, loop];
              // Only the refresh (loop === 2) of a routed ring with the same
              // extent: the page's answer is a descriptor write, and the worklet
              // reads the PCM itself, so there is no pointer to go stale.
              const a = name === 'voice_refresh_ring' || (loop | 0) === 2 ? voices() : null;
              const i = a ? a.find(voice) : -1;
              if (i >= 0 && a.ptr(i) === (ptr >>> 0) && a.len(i) === (len >>> 0)) {
                // Not batched: the worklet is waiting on this descriptor, so
                // it goes now (post drains any queued calls ahead of it).
                stats.async++;
                post({ t: 'call', id: importId, args, slot });
                return 0;
              }
              return brokerCall(importId, args, false);
            };
        return;
      }
      // A thread's locale is fixed at creation and changed only by that same
      // thread's SetThreadLocale (ThreadManager.setThreadLocale resolves the
      // caller's own record), and every call from a thread comes through its
      // own Worker. So the first answer for a tid holds until this Worker
      // sets it. Delphi's GetLocaleInfo wrappers ask ~900 times a second
      // (Retrobattle, GM5), each a sync trip to the page.
      if (name === 'get_thread_locale' || name === 'set_thread_locale') {
        const importId = id;
        const locales = threadLocales || (threadLocales = new Map());
        host[name] = name === 'get_thread_locale'
          ? (tid) => {
              const known = locales.get(tid | 0);
              if (known !== undefined) { stats.local++; return known; }
              const r = brokerCall(importId, [tid], false) | 0;
              if (r) locales.set(tid | 0, r);
              return r;
            }
          : (locale, tid) => {
              locales.delete(tid | 0);
              return brokerCall(importId, [locale, tid], false);
            };
        return;
      }
      // reg_open_key of a predefined root that the page answered "missing"
      // (0) is answered 0 here until SLOT.REG_GEN moves. Every registry/INI
      // store write, from any thread or the page, stores a new generation
      // before it returns (lib/storage.js), and a miss has no side effect on
      // the page, so the answer is the page's. Delphi's GetLocaleInfo reaches
      // $locale_read_override, which opens the absent HKCU\Control
      // Panel\International on every decimal/thousands-separator query:
      // ~600 sync calls a second in Retrobattle (GM5). Found keys return a
      // fresh handle and always go to the page.
      if (name === 'reg_open_key') {
        const importId = id;
        const regMissing = new Set();
        let missingGen = 0;
        const REG_KEY_MAX = 260;   // lib/storage.js readStr's default length
        const subKeyId = (hKey, wa, wide) => {
          const buf = memory.buffer, at = wa >>> 0;
          let out = (wide ? 'W' : 'A') + (hKey >>> 0).toString(16) + ':';
          if (wide) {
            const u16 = new Uint16Array(buf, 0, buf.byteLength >>> 1);
            if (at & 1) return null;
            for (let i = 0, p = at >>> 1; i < REG_KEY_MAX; i++, p++) {
              if (p >= u16.length) return null;
              const c = u16[p];
              if (!c) break;
              out += String.fromCharCode(c);
            }
          } else {
            const u8 = new Uint8Array(buf);
            for (let i = 0, p = at; i < REG_KEY_MAX; i++, p++) {
              if (p >= u8.length) return null;
              const c = u8[p];
              if (!c) break;
              out += String.fromCharCode(c);
            }
          }
          return out;
        };
        host[name] = (hKey, subKeyWA, isWide) => {
          const gen = Atomics.load(v.pub, SLOT.REG_GEN) | 0;
          const root = (hKey >>> 0) >= 0x80000000 && (hKey >>> 0) <= 0x80000006;
          const key = gen && root ? subKeyId(hKey, subKeyWA, isWide) : null;
          if (key !== null) {
            if (gen !== missingGen) { regMissing.clear(); missingGen = gen; }
            if (regMissing.has(key)) { stats.local++; return 0; }
          }
          const r = brokerCall(importId, [hKey, subKeyWA, isWide], false);
          if (key !== null && r === 0 && (Atomics.load(v.pub, SLOT.REG_GEN) | 0) === gen) {
            if (regMissing.size >= 256) regMissing.clear();
            regMissing.add(key);
          }
          return r;
        };
        return;
      }
      if (PURE_MATH[name]) {
        const fn = PURE_MATH[name];
        host[name] = (...args) => { stats.local++; return fn(...args); };
        return;
      }
      // The page's implementation is a constant (opts.constantImports, built
      // by GuestThreadHost from functions marked `constantResult`): the
      // unarmed check_input_token, asked after every PeekMessage poll --
      // ~4,700 round trips a second in an idle Heroes II map.
      if (opts.constantImports && Object.prototype.hasOwnProperty.call(opts.constantImports, name) &&
          returnsValue && !returnsF64) {
        const value = opts.constantImports[name] | 0;
        host[name] = () => { stats.local++; return value; };
        return;
      }
      // An ARMED host (host.js / test/run.js guarded input) replaces the
      // constant above with token(this slot's event), and every armed guard
      // answers token(null) with 0 (browser-native-input, cli-guarded-input).
      // A slot's event is the one its last check_input round trip took, and
      // inputEventOpen is exactly "that round trip took one" -- so with none
      // open the answer is 0 without asking. Each PeekMessage poll asks right
      // after check_input: ~860K blocking round trips while Heroes III walked a
      // hero (scratch/runs/20261207-h3-midi-skip), each also emptying rectCache.
      if (name === 'check_input_token' && returnsValue && !returnsF64) {
        host[name] = () => {
          if (!inputEventOpen) { stats.local++; return 0; }
          if (rectCache.size) rectCache.clear();
          return brokerCall(id, [], false);
        };
        return;
      }
      // input_pump_idle(thread, hwnd, min, max): void, scalar, and idempotent on the page
      // (renderer nativeInputPumpIdle only sets flags on this thread's
      // windows and pending pointer moves). Those flags are read only when
      // the page dequeues input, i.e. inside a check_input round trip, and
      // every blocking call flushes this queue first -- so the page sees the
      // same state at every point it looks. Consecutive identical calls in
      // one batch collapse to one: Heroes II's idle PeekMessage loop made
      // ~4,700 blocking ones a second.
      if (name === 'input_pump_idle' && !returnsValue) {
        host[name] = (...args) => {
          const n = asyncQueue.length;
          if (n >= 2 && asyncQueue[n - 2] === id &&
              args.length === asyncQueue[n - 1].length &&
              args.every((v, i) => v === asyncQueue[n - 1][i])) {
            stats.local++;
            if (slot === 0 && args.length === 4 && args[0] === 1 &&
                !(args[1] | args[2] | args[3]) && !inputEventOpen &&
                !presentOwed && browserInputProtocol === false && !opts.snapshotClock &&
                !Atomics.load(v.pub, SLOT.INPUT_PENDING)) {
              const ex = opts.getExports?.();
              if (ex?.set_input_poll_quiet && ex.memory === memory) {
                // Publish the first acknowledgement now. No queued call
                // should need a later JS poll to enforce its 4 ms bound.
                flushAsync();
                quietOwner = ex;
                ex.set_input_poll_quiet(2);
                return;
              }
            }
            // Still bound the queued call's age, as postAsync would.
            if (nowMs() - asyncQueueAt >= ASYNC_BATCH_MS) flushAsync();
            return;
          }
          postAsync(id, args);
        };
        return;
      }
      if ((name === 'wait_single' || name === 'wait_multiple') &&
          typeof opts.getSyncMsgDepth === 'function') {
        host[name] = (...args) => {
          let depth = 0;
          try { depth = opts.getSyncMsgDepth() | 0; } catch (_) {}
          if (depth > 0) {
            let handles = null;
            let waitAll = false;
            let timeout = 0;
            if (name === 'wait_single') {
              handles = [args[0] >>> 0];
              timeout = args[1] >>> 0;
            } else {
              const count = args[0] >>> 0;
              const handlesWa = args[1] >>> 0;
              waitAll = !!args[2];
              timeout = args[3] >>> 0;
              if (count > 0 && count <= 64 && handlesWa + count * 4 <= memory.buffer.byteLength) {
                const mem = new Uint32Array(memory.buffer, handlesWa, count);
                handles = Array.from(mem, handle => handle >>> 0);
              }
            }
            if (handles) {
              // A secondary guest Worker may have finished its current slice
              // just before this thread queued the work it is waiting for. Let
              // the browser scheduler keep issuing those slices while this
              // Worker is parked; the matching end is posted before the outer
              // slice reply on the same message channel.
              if (slot === 0) post({ t: 'nestedWaitBegin', slot });
              else flushAsync();
              try {
                const deadline = timeout === INFINITE ? Infinity : Date.now() + timeout;
                const result = waitSharedSyncObjects(memory, handles, waitAll, timeout, opts.sharedWaitDiagnostic, deadline);
                if (result !== null) { stats.local++; return result; }
                // Thread/process handles have no signal in the shared table.
                // Keep this recursive frame parked while the existing pump
                // runs siblings, and ask the owning broker for ready-now
                // acquisitions. A blocking broker wait returns 0xFFFF, which
                // would unwind the native synchronous WndProc instead.
                const poll = args.slice();
                poll[name === 'wait_single' ? 1 : 3] = 0;
                while (true) {
                  const ready = brokerCall(id, poll, returnsF64);
                  if ((ready >>> 0) === 0xFFFF) throw new Error('Nested zero-time wait yielded');
                  if ((ready >>> 0) !== WAIT_TIMEOUT) return ready;
                  const remaining = deadline - Date.now();
                  if (remaining <= 0) return WAIT_TIMEOUT;
                  Atomics.wait(v.i32, SLOT.STATUS, STATUS_IDLE, Math.min(10, remaining));
                }
              } finally {
                if (slot === 0) post({ t: 'nestedWaitEnd', slot });
              }
            }
          }
          return brokerCall(id, args, returnsF64);
        };
        return;
      }
      // Input polling. These used to take the round trip unconditionally, on
      // a Blobby census of ~4 calls a batch. A game polling from its own loop
      // is a different animal: measured 2026-09-23 on ascii.dev, Diablo made
      // ~52K check_input + ~15K get_mouse_position round trips a second and
      // RCT ~8K get_key_down_state, each one parking the guest until the page
      // took a turn — Worker mode 11-17% slower than cooperative on both.
      //
      // Nothing here reads a published snapshot of the answers themselves:
      // renderer-input's answers depend on the event being dispatched
      // (`_activeInputEvent`), and check_input dequeues. Instead:
      //
      //  check_input answers "no input" locally only when the published queue
      //  depth is 0 AND this thread holds no open event. Every enqueue
      //  publishes the depth (renderer _wakeMessageWait/_publishInputQueueDepth),
      //  so a stale 0 is at worst one publish late. The first empty poll after
      //  an event still goes to the main side, because that call is what
      //  clears the active event there.
      //
      //  get_key_down_state reads the published key bitmap when no event is
      //  open (see below).
      //
      //  get_mouse_position / get_key_down_state are cached per SLOT.GEN. The
      //  main side bumps GEN on every publish — input arriving and the 4ms
      //  clock tick — and a check_input round trip drops the cache, since
      //  taking or clearing an event changes what both return.
      if (name === 'check_input') {
        host[name] = () => {
          revokeQuiet();
          if (browserInputProtocol===null) browserInputProtocol=!!opts.getExports && names.includes('input_validate') &&
            brokerCall(names.indexOf('input_validate'),[0],false,false)===0x424e49;
          const sample=browserInputProtocol && nowMs()-browserInputSampleAt>=100;
          if (!sample && !inputEventOpen && Atomics.load(v.pub, SLOT.INPUT_PENDING) === 0) {
            stats.local++;
            cutAfterPresent();
            return 0;
          }
          // USER state does not consume GPU publications. post() still flushes
          // preceding UI calls, and the broker validates the owning context.
          const r = brokerCall(id, browserInputProtocol ? nativeInputContext() : [], false, false);
          if (sample) browserInputSampleAt=nowMs();
          inputEventOpen = r !== 0;
          inputCacheGen = -1;
          mouseCacheValid = false;
          keyCacheValid.fill(0);
          return r;
        };
        return;
      }
      if (name === 'get_mouse_position') {
        host[name] = () => {
          // With no event open the main side answers from the renderer's
          // live pointer, which it publishes on every pointer move
          // (renderer _setMousePoint). A set_mouse_position this thread
          // issued rides the async batch, so the first read after one takes
          // the round trip, which flushes that batch ahead of itself.
          if (!inputEventOpen && !mouseSetPending &&
              Atomics.load(v.pub, SLOT.MOUSE_VALID) === 1) {
            stats.local++;
            return (((Atomics.load(v.pub, SLOT.MOUSE_Y) & 0xFFFF) << 16) |
              (Atomics.load(v.pub, SLOT.MOUSE_X) & 0xFFFF));
          }
          mouseSetPending = false;
          if (inputCacheCurrent() && mouseCacheValid) { stats.local++; return mouseCache; }
          // Pointer state does not consume rendered pixels. post() still
          // flushes preceding cursor warps in FIFO order, so clipping and
          // active-event semantics remain authoritative on the page.
          mouseCache = brokerCall(id, [], false, false);
          mouseCacheValid = true;
          return mouseCache;
        };
        return;
      }
      // A top-level rect lives in the page's renderer, and WAT asks for it on
      // every DC bind and client-to-screen conversion: Blobby 2.6K round trips
      // a second, ~53 per frame, for a rect that changed none of those times.
      if (name === 'get_window_rect') {
        host[name] = (hwnd, rectPtr) => {
          const key = hwnd >>> 0;
          inputCacheCurrent();
          let rect = rectCache.get(key);
          if (rect) {
            stats.local++;
          } else {
            brokerCall(id, [hwnd, rectPtr], false);
            const dv = new DataView(memory.buffer);
            rect = [dv.getInt32(rectPtr, true), dv.getInt32(rectPtr + 4, true),
              dv.getInt32(rectPtr + 8, true), dv.getInt32(rectPtr + 12, true)];
            lastRectKey = key;
            rectCache.set(key, rect);
            return;
          }
          const dv = new DataView(memory.buffer);
          dv.setInt32(rectPtr, rect[0], true);
          dv.setInt32(rectPtr + 4, rect[1], true);
          dv.setInt32(rectPtr + 8, rect[2], true);
          dv.setInt32(rectPtr + 12, rect[3], true);
        };
        return;
      }
      // The two other geometry reads, same cache and same rule (string keys,
      // so they cannot collide with get_window_rect's numeric hwnd keys).
      // Top-level client size (no recorded client rect: GetClientRect, DC
      // sizing) and the screen size (GetSystemMetrics, the D3D/DDraw paths)
      // are re-asked constantly: Spelunky Classic made four of each per D3D
      // present, all the same answer, each one a full page round trip.
      if (name === 'get_window_client_size' || name === 'get_screen_size') {
        const tag = name === 'get_screen_size' ? 'screen' : 'client:';
        host[name] = (...args) => {
          let key = tag;
          if (tag !== 'screen') {
            // The page answers from WAT's recorded client rect first. That
            // table is shared memory WAT itself rewrites (WM_NCCALCSIZE) with
            // no host call, so read it here, uncached, exactly as the page
            // would; only the renderer-geometry fallback is cached.
            const e = opts.getExports?.();
            // Live in this instance's USER table only: the CLI process
            // desktop answers another process's hwnd from its directory.
            const packed = e && e.get_client_rect_wh && e.wnd_lookup_live?.(args[0])
              ? e.get_client_rect_wh(args[0]) | 0 : 0;
            if (packed) { stats.local++; return packed; }
            key = tag + (args[0] >>> 0);
          }
          inputCacheCurrent();
          let r = rectCache.get(key);
          if (r !== undefined) { stats.local++; return r; }
          r = brokerCall(id, args, false);
          rectCache.set(key, r);
          return r;
        };
        return;
      }
      if (name === 'net_frame_peek') {
        // The wire's inbox lives on the page. $vsock_pump peeks it on every
        // socket call and every Get/PeekMessage, so a game thread asked an
        // empty inbox ~14 times per frame it actually received: 140K of the
        // 163K round trips a Blobby host's game thread made in a match
        // (scratch/runs/20261209-vlanperf-blobby-census-before). The page
        // publishes the inbox depth (NET_*, lib/host-imports.js netPublish)
        // on every arrival and every consumption, so an empty inbox is
        // answered here. A frame that lands just after this read is seen by
        // the next pump, exactly as if it had arrived a moment later. A
        // nonzero depth still asks the page, which owns the bytes.
        let lastAsked = nowMs();
        host[name] = (bufPtr, cap) => {
          if (Atomics.load(v.pub, SLOT.NET_VALID) === 1) {
            // DEPTH before APPLIED: the page stores APPLIED first, so a fresh
            // DEPTH is never paired with a stale APPLIED (that would undercount).
            const depth = Atomics.load(v.pub, SLOT.NET_DEPTH);
            const unapplied = (Atomics.load(v.pub, SLOT.NET_COMMITS) - Atomics.load(v.pub, SLOT.NET_APPLIED)) | 0;
            // Bounded staleness if the page ever swaps the wire without
            // republishing: ask anyway a few times a second.
            if (depth - unapplied <= 0 && nowMs() - lastAsked < NET_ASK_EVERY_MS) { stats.local++; return 0; }
          }
          lastAsked = nowMs();
          if (rectCache.size) rectCache.clear();
          return brokerCall(id, [bufPtr, cap], false, false);
        };
        return;
      }
      if (name === 'net_frame_commit') {
        // The frame was copied out by the peek that showed it, so consuming it
        // is bookkeeping: count it in shared memory and let the page shift its
        // inbox before it next serves the wire (netApplyDeferred). Every page
        // read of the inbox applies these first, so no reader, on any thread,
        // can be shown a frame already committed here.
        host[name] = () => {
          if (Atomics.load(v.pub, SLOT.NET_VALID) === 1) {
            Atomics.add(v.pub, SLOT.NET_COMMITS, 1);
            stats.local++;
            return;
          }
          brokerCall(id, [], false, false);
        };
        return;
      }
      if (name === 'net_frame_send') {
        // A datagram (vln/1 UDP or ICMP) or a DirectPlay frame is allowed to
        // be lost, so its sender need not wait for the page's verdict: the
        // bytes are copied now and posted at once, unbatched, and the thread
        // runs on. A refused one is the network dropping a packet, which
        // $dpn_send already treats it as and a UDP sendto may. A stream frame
        // keeps its round trip: TCP's send window counts on every DATA frame
        // arriving, and only a refusal can make its sender wait.
        host[name] = (framePtr, len) => {
          if (len >= 28 && Atomics.load(v.pub, SLOT.NET_VALID) === 1) {
            const dv = new DataView(memory.buffer, framePtr, 8);
            const magic = dv.getUint32(0, true), type = dv.getUint32(4, true);
            if (magic === 0x314C5044 || (magic === 0x314E4C56 && (type === 6 || type === 9))) {
              postAsync(id, [new Uint8Array(memory.buffer, framePtr, len).slice()]);
              flushAsync();
              return 1;
            }
          }
          if (rectCache.size) rectCache.clear();
          return brokerCall(id, [framePtr, len], false, false);
        };
        return;
      }
      if (name === 'get_async_key_state') {
        // Key state is authoritative on the page and consumes no rendered
        // pixels. Keep publication health checks without waiting on the GPU.
        host[name] = vKey => brokerCall(id, [vKey], false, false);
        return;
      }
      if (name === 'get_key_down_state') {
        host[name] = (vKey) => {
          const key = vKey & 0xFF;
          // With no event open, the main side answers from the live key table
          // (host-window _keyDownState), which the page publishes as a bitmap
          // at every step and every queued input — the same freshness a
          // cooperative step sees. RCT sweeps ~170 keys once each per frame,
          // so a per-GEN cache never hits there; this does.
          if (!inputEventOpen && Atomics.load(v.pub, SLOT.KEYS_VALID) === 1) {
            stats.local++;
            return (Atomics.load(v.pub, SLOT.KEYS + (key >>> 5)) & (1 << (key & 31))) !== 0
              ? 0x8000 : 0;
          }
          if (inputCacheCurrent() && keyCacheValid[key]) { stats.local++; return keyCache[key]; }
          keyCache[key] = brokerCall(id, [vKey], false, false);
          keyCacheValid[key] = 1;
          return keyCache[key];
        };
        return;
      }

      // Fire-and-forget looked free and is not: a void import that takes a
      // POINTER is read by the main thread after the guest has already run on,
      // and by then the guest may have reused the buffer. `log(ptr, len)` is
      // that shape and is called twice per Win32 API dispatch, so the version
      // of this that skips the round trip for every void import would print
      // whatever happened to be in the buffer later.
      //
      // Nothing in an i32 signature says which arguments are pointers, so the
      // safe default is to block, and only calls known to pass values may skip
      // the round trip. This list is short and deliberate; adding to it
      // requires checking that the import reads no guest memory.
      // dx_trace fires on every Lock, Unlock, Blt and palette write — DX-Ball
      // ~8.2K a second — and a normal page wants three things from it: which
      // surface slots are live, whether a lock is held, and when a frame was
      // finished (host.js's wrapper and lib/host-imports.js). With
      // opts.dxTraceLocal the lock depth and the unlock count move to shared
      // memory (DX_LOCKS, DX_DIRTY, read by broker.dxState()), and only the
      // records the page cannot derive are forwarded: present/Flip, surface
      // allocation and release, and the first sighting of each slot. Lock and
      // Unlock sightings travel as kind 13, which notes the slot and nothing
      // else, so the page's own lock-depth map never sees a half pair.
      // Anything that prints the trace (--trace-dx) leaves this off.
      if (name === 'dx_trace' && opts.dxTraceLocal) {
        const seenSlots = new Set();
        const lockDepth = new Map();
        const firstSighting = slotId => {
          slotId >>>= 0;
          if (seenSlots.has(slotId)) return false;
          seenSlots.add(slotId);
          return true;
        };
        host[name] = (kind, slotId, a, b, c, request = null) => {
          kind |= 0;
          slotId >>>= 0;
          if (kind === 1 || kind === 2) {
            const depth = lockDepth.get(slotId) | 0;
            if (kind === 1) {
              lockDepth.set(slotId, depth + 1);
              if (depth === 0) Atomics.add(v.pub, SLOT.DX_LOCKS, 1);
            } else {
              if (depth > 1) lockDepth.set(slotId, depth - 1);
              else if (depth === 1) {
                lockDepth.delete(slotId);
                Atomics.sub(v.pub, SLOT.DX_LOCKS, 1);
              }
              Atomics.add(v.pub, SLOT.DX_DIRTY, 1);
            }
            if (firstSighting(slotId)) postAsync(id, [13, slotId, 0, 0, 0]);
            return;
          }
          if (kind === 22) {
            seenSlots.delete(slotId);
            dxSurfaceMemo.delete((0x200000 + slotId) >>> 0);
          }
          let forward = kind === 5 || kind === 6 || kind === 21 || kind === 22 || kind === 30;
          if (kind === 3 || kind === 5 || kind === 6 || (kind >= 11 && kind <= 14)) {
            if (firstSighting(slotId)) forward = true;
          }
          if (kind === 3 || kind === 6 || kind === 11 || kind === 12 || kind === 14) {
            if (firstSighting(a)) forward = true;
          }
          if (kind === 5 || kind === 6) notePresent();
          if (forward) postAsync(id, kind === 5
            ? [kind, slotId, a, b, c, request] : [kind, slotId, a, b, c]);
        };
        return;
      }
      // Every WAT caller of gdi_surface_upload drops its result: an upload
      // only marks a rect of an already-attached surface dirty, and nothing
      // in the guest can act on the answer. So it never needs to stop the
      // thread, whatever the surface. Blobby's GDI game thread uploads ~735
      // times a second, and each blocking one also emptied rectCache.
      if (name === 'gdi_surface_upload') {
        host[name] = (...args) => {
          // A scalar snapshot taken in the issuing guest thread. The page
          // must never look up a later request when this async upload arrives.
          const request = owedPresentRequest?.slot === ((args[0] >>> 0) - 0x200000)
            ? owedPresentRequest : null;
          notePresent();
          postAsync(id, [...args, request]); return 1;
        };
        return;
      }
      if (opts.dxTraceLocal && (name === 'gdi_surface_create' ||
          name === 'gdi_surface_attach')) {
        const isCreate = name === 'gdi_surface_create';
        host[name] = (...args) => {
          const sid = args[0] >>> 0;
          if (sid < 0x200000 || sid >= 0x300000) {
            if (rectCache.size) rectCache.clear();
            return brokerCall(id, args, false);
          }
          const memo = dxSurfaceMemoFor(sid);
          const key = isCreate
            ? args.slice(0, 4).concat(args.slice(5)).join(',')
            : args.join(',');
          if (memo[name] === key) {
            postAsync(id, args);
            return 1;
          }
          const r = brokerCall(id, args, false);
          memo[name] = r === 1 ? key : undefined;
          return r;
        };
        return;
      }
      if (opts.dxTraceLocal && name === 'gdi_surface_delete') {
        host[name] = (...args) => {
          dxSurfaceMemo.delete(args[0] >>> 0);
          if (rectCache.size) rectCache.clear();
          return brokerCall(id, args, false);
        };
        return;
      }
      if (name === 'set_mouse_position') {
        host[name] = (...args) => { mouseSetPending = true; mouseCacheValid = false; postAsync(id, args); };
        return;
      }
      if (name === 'publish_clip_cursor') {
        // Complete USER publication before returning, without GPU admission.
        host[name] = (...args) => { brokerCall(id, args, false, false); };
        return;
      }
      if (!returnsValue && ASYNC_SAFE.has(name)) {
        host[name] = (...args) => { postAsync(id, args); };
        return;
      }
      if (name === 'midi_stream_service') {
        // Keep every call blocking: the host service has a bounded event loop,
        // so another call at the same time can advance due events/completions.
        // Sibling callers can also queue work without changing this clock.
        // Keep rectCache: service queues notifications without moving windows.
        // The page publishes 1 + its open stream count in MIDI_STREAMS after
        // every midi_* import and every publish(); 1 means none is open, so
        // there is nothing to service (0 = not yet published: ask). Heroes III
        // calls timeGetTime, and so this, ~0.5M times a minute with no stream
        // (scratch/runs/20261207-h3-midi-skip).
        host[name] = now => {
          if (Atomics.load(v.i32, SLOT.MIDI_STREAMS) === 1) { stats.local++; return; }
          now >>>= 0;
          brokerCall(id, [now], false);
        };
        return;
      }

      host[name] = (...args) => {
        // Block until the main thread answers. Legal in a worker, and it is
        // exactly the semantics the guest expects: the instruction that made
        // this call has not retired yet.
        if (rectCache.size) rectCache.clear();
        return brokerCall(id, args, returnsF64);
      };
    });

    if (host.dx_trace) {
      const forwardDxTrace = host.dx_trace;
      host.dx_trace = (kind, surfaceSlot, a, b, c) => {
        if ((kind | 0) === 31) {
          owedPresentRequest = c === 1 && (a >>> 0) && (b >>> 0)
            ? { workerSlot: slot, slot: surfaceSlot >>> 0, descriptor: a >>> 0, serial: b >>> 0 }
            : null;
          return;
        }
        const args = [kind, surfaceSlot, a, b, c];
        if ((kind | 0) === 5) args.push(
          owedPresentRequest?.slot === (surfaceSlot >>> 0) ? owedPresentRequest : null);
        return forwardDxTrace(...args);
      };
    }

    if (NODE_WAIT_CLOCK && host.wait_single) {
      const waitSingle = host.wait_single;
      host.wait_single = (handle, timeout) => {
        // Nested waits keep their frame and deadline inside the Worker. Their
        // broker calls are zero-time polls, so no finite-wait reservation is
        // issued or carried across those separate acquisitions.
        let depth = 0;
        try { depth = opts.getSyncMsgDepth?.() | 0; } catch (_) {}
        if (depth > 0) return waitSingle(handle, timeout);
        // Polls and INFINITE waits carry no entry (the broker samples its own
        // for INFINITE), so they skip the sample and its procfs domain read.
        // A finite wait still samples before anything else it does.
        if (!(timeout >>> 0) || (timeout >>> 0) === INFINITE) return waitSingle(handle, timeout);
        const entry = captureWaitEntry();
        if (Atomics.load(v.i32, SLOT.WAIT_VERSION) !== WAIT_VERSION) {
          throw new Error('EWAITPROTOCOL: incompatible broker');
        }
        const sequence = Atomics.load(v.i32, SLOT.WAIT_SEQUENCE) + 1;
        if (sequence > 0x7fffffff || waitEntry) throw new Error('EWAITPROTOCOL: invocation exhausted or nested');
        waitEntry = { ...entry, sequence, slot, handle: handle >>> 0, timeout: timeout >>> 0 };
        waitDigest(waitEntry).forEach((word, i) => { v.i32[WAIT_DIGEST[i]] = word; });
        Atomics.store(v.i32, SLOT.WAIT_SEQUENCE, sequence);
        try {
          const result = waitSingle(handle, timeout);
          if ((result >>> 0) === 65535 && Atomics.load(v.i32, SLOT.WAIT_RESERVED) === sequence) namedWaitSequence = sequence;
          return result;
        } finally { waitEntry = undefined; }
      };
    }

    // A forwarded API-name log also carries the call's stack, read here at
    // call time: ESP, the return address and the first eight argument
    // dwords. The page formats --trace-api arguments from these. It used to
    // read ESP from its own instance, which runs no guest code in Threads
    // mode, so every argument printed as 0 (seen on Age of Wonders II), and
    // `log` is batched, so by the time the page sees it the stack has moved.
    const forwardsLogs = opts.forwardGuestLogs === undefined
      ? !!opts.forwardGlLogs : !!opts.forwardGuestLogs;
    if (forwardsLogs && typeof host.log === 'function' && opts.getExports) {
      const forwardLog = host.log;
      host.log = (ptr, len) => {
        let e = null;
        try { e = opts.getExports(); } catch (_) { e = null; }
        if (!e || !e.get_esp || !e.guest_read32) return forwardLog(ptr, len);
        const esp = e.get_esp() >>> 0;
        const words = [esp, e.guest_read32(esp) >>> 0];
        for (let i = 0; i < 8; i++) words.push(e.guest_read32((esp + 4 + i * 4) >>> 0) >>> 0);
        return forwardLog(ptr, len, ...words);
      };
    }

    if (timing) for (const name of ['gpu_gl_call', 'check_input', 'net_frame_peek']) {
      const original = host[name];
      if (typeof original !== 'function') continue;
      const id = names.indexOf(name);
      host[name] = function(...args) {
        timing.record('import-enter', 'rpc', 0, id, args[0] || 0);
        try {
          const result = Reflect.apply(original, this, args);
          timing.record('import-return', 'rpc', 0, id, result); return result;
        } catch (error) { timing.record('import-error', 'rpc', 0, id); throw error; }
      };
    }
    return {
      imports: { host: Object.assign({ memory }, host) },
      names, stats, advanceGuestTime, flushAsync,
      snapshotState() {
        return opts.snapshotClock ? { inputEventOpen, presentOwed,
          presentCutAt: Number.isFinite(presentCutAt) ? presentCutAt : null } : null;
      },
      snapshotAdopt(saved) {
        if (!saved) return;
        if (!opts.snapshotClock || typeof saved.inputEventOpen !== 'boolean' ||
            typeof saved.presentOwed !== 'boolean' ||
            !(saved.presentCutAt === null || Number.isFinite(saved.presentCutAt)))
          throw Error('snapshot RPC input/presentation state mismatch');
        inputEventOpen = saved.inputEventOpen;
        presentOwed = saved.presentOwed;
        presentCutAt = saved.presentCutAt === null ? -Infinity : saved.presentCutAt;
        inputCacheGen = -1; mouseCacheValid = false; keyCacheValid.fill(0); rectCache.clear();
      },
      // GetMessage can remain parked indefinitely while its owning native
      // USER actor still services has_pending_message. Observe that existing
      // call without polling/dequeuing input or waking the native wait. The
      // reserved negative token is metadata only, sent on the ordinary async
      // transport; its producer clocks survive page/render servicing delays.
      sampleNativeMessageWait() {
        if (!browserInputProtocol || nowMs()-browserWaitSampleAt<100) return;
        const values=nativeInputContext();
        if (values.length!==10 || opts.getExports().get_yield_reason()!==7 ||
            !Number.isSafeInteger(opts.endpointIdentity)) return;
        browserWaitSampleAt=nowMs();
        postAsync(names.indexOf('input_validate'),[-1,...values,Date.now(),
          performance.timeOrigin+performance.now(),opts.endpointIdentity]);
      },
      fencePublications: () => publication?.fence(notifyPublication),
      getNamedWaitSequence: () => namedWaitSequence,
      consumeNamedWait: sequence => {
        if (!namedWaitSequence || sequence !== namedWaitSequence) return false;
        namedWaitSequence = 0;
        return true;
      },
    };
  }

  // ---- main side ----------------------------------------------------------

  // Services requests from the worker against the real host import table.
  function createMainBroker(memory, hostImports, sigs, opts) {
    opts = opts || {};
    // One page-side writer for all shared-clock stores. Ordinary publications
    // have no Worker endpoint; explicit advances carry the receiving link's
    // identity. Never read the guest clock again to manufacture a sample.
    const clockTimingOptions = opts.typedTiming === false ? null : opts.typedTiming || timingOptions;
    const clockTiming = clockTimingOptions
      ? createTimingRecorder({ capacity: clockTimingOptions.capacity }) : null;
    let clockTimingRetired = false;
    const writers = writerSessionView(memory), watchedWriters = new Map();
    const detachWriter = (slot, worker, terminated=false) => {
      if (!Number.isInteger(slot) || slot < 0 || slot >= WRITER.SLOTS) return;
      if (!worker) inputEvents.delete(slot);
      for(const [transport,entry] of watchedWriters) {
        if(entry.slot!==slot || worker && transport!==worker)continue;
        inputEvents.delete(slot);
        entry.retired=true;
        if (Atomics.load(writers, 1)) Atomics.compareExchange(writers, 2, 0, 4);
        if(entry.row!==null && Atomics.load(writers,entry.row)===entry.cpu) {
          // A retirement request is not termination. Retain the CPU identity
          // until actual exit, so another session cannot omit a dying writer.
          Atomics.store(writers,entry.row+3,0);
          if(terminated) {
            Atomics.compareExchange(writers,3,entry.cpu,0);
            for(let j=WRITER.ROW_WORDS-1;j>=0;j--)Atomics.store(writers,entry.row+j,0);
          }
        }
        if(terminated)watchedWriters.delete(transport);
      }
    };
    const pub = views(memory, 0).pub;
    // Only the browser's main guest can opt in. Compare the actual reply
    // bytes with the same top-level geometry used by host-window.js.
    // Child coordinates, absent windows and custom replies stay uncached
    // across publications. A mismatch is sticky until another broker read.
    let geometryRenderer = null, lastRect = null;
    const rectMatches = () => {
      const win = geometryRenderer?.windows?.[lastRect.hwnd];
      return win && !win.isChild && (win.x | 0) === lastRect.x && (win.y | 0) === lastRect.y &&
        ((lastRect.x + (win.w | 0)) | 0) === lastRect.right &&
        ((lastRect.y + (win.h | 0)) | 0) === lastRect.bottom;
    };
    Atomics.store(pub, SLOT.SCREEN_WH, 0);
    Atomics.store(pub, SLOT.LAST_RECT_VALID, 0);
    if (NODE_WAIT_CLOCK) {
      for (let slot = 0; slot < RPC_MAX_SLOTS; slot++) {
        Atomics.store(views(memory, slot).i32, SLOT.WAIT_VERSION, WAIT_VERSION);
      }
    }
    // One view per slot, made on demand. Which slot a request belongs to comes
    // from the message, so N threads share one broker and one import table.
    const blocks = new Map();
    const block = slot => {
      const s = (slot || 0) | 0;
      if (!blocks.has(s)) blocks.set(s, views(memory, s));
      return blocks.get(s);
    };
    const names = Object.keys(sigs).sort();
    let served = 0, missing = new Set();

    // `hostImports` is either one table every slot shares — the browser, where
    // createHostImports builds exactly one — or a function slot => table, which
    // is what the CLI needs: test/run.js builds a per-thread table so each
    // thread's log lines carry its own tid. Resolved once per slot and cached,
    // because building one is not free.
    const tables = new Map();
    // The wire's inbox depth for Workers (SLOT.NET_*). Each table that
    // implements the wire gets the shared words; the page keeps them current.
    const netWords = { DEPTH: SLOT.NET_DEPTH, COMMITS: SLOT.NET_COMMITS,
      APPLIED: SLOT.NET_APPLIED, VALID: SLOT.NET_VALID };
    const netTables = new Set();
    // Tables that publish the store write generation (SLOT.REG_GEN). publish()
    // re-asserts it: the word is guest memory, and a restore rewrites it.
    const regTables = new Set();
    const attachNet = table => {
      if (table && typeof table.registryAttachShared === 'function' && !regTables.has(table)) {
        regTables.add(table);
        table.registryAttachShared(pub, SLOT.REG_GEN);
      }
      if (!table || typeof table.vlanAttachShared !== 'function' || netTables.has(table)) return;
      netTables.add(table);
      table.vlanAttachShared(pub, netWords);
    };
    const tableFor = (slot) => {
      if (typeof hostImports !== 'function') return hostImports;
      const s = (slot || 0) | 0;
      if (!tables.has(s)) { tables.set(s, hostImports(s) || {}); attachNet(tables.get(s)); }
      return tables.get(s);
    };
    if (typeof hostImports !== 'function') attachNet(hostImports);
    const publication=opts.renderPublication
      ?new (renderTransport().PublicationQueue)(opts.renderPublication):null;
    const drainPublications=()=>publication?.drain(async group=>{
      if(group.api===3){
        if(!opts.onRenderPublication)throw new Error('missing D3D publication consumer');
        return opts.onRenderPublication(group);
      }
      if(group.api===2){
        const fn=tableFor(group.owner).gpu_stream_kick;
        if(typeof fn!=='function')throw new Error('missing GPU stream kick consumer');
        // Each packet is one ASYNC kick: {ring i32, mode i32}. Kicks of one
        // ring keep their order; a drain executes everything published.
        for(const packet of group.packets){
          if(packet.byteLength!==8)throw new Error('malformed GPU stream kick publication');
          const v=new DataView(packet.buffer,packet.byteOffset,8);
          await fn(v.getInt32(0,true),v.getInt32(4,true));
        }
        return;
      }
      throw new Error('unknown render publication API '+group.api);
    });

    // Per-slot call histogram. A blocking import in worker mode is a postMessage
    // plus an Atomics.wait — the guest thread stops until the main thread takes
    // a turn — so "which import is this thread waiting on, and how often" is the
    // first question about worker throughput, and counting it here is the only
    // place that can answer it per thread. --host-census wraps the main
    // thread's table and cannot see a worker's calls at all.
    const byName = opts.countCalls ? new Map() : null;
    const INPUT_EVENT_READS = new Set(['check_input_token', 'check_input_lparam', 'check_input_wparam', 'check_input_extra_info', 'check_input_hwnd',
      'get_mouse_position', 'get_mouse_buttons']);
    const inputEvents = new Map();   // slot -> the host's saved input event
    const comPending = new Map();    // slot -> the COM server name its activation needs
    const pending = new Set();
    const inputWitnessSequences = new Map();
    // A render request can finish on another Worker. Keep only its guest
    // caller parked; never block the browser owner while awaiting completion.
    // Slot generations (issue #43): GuestThreadHost reuses the RPC slot of a
    // fully retired thread. An answer still in flight for the old occupant
    // (an async import that settles after its Worker was terminated) carries
    // the generation it was accepted under and is dropped, never written into
    // the new occupant's block.
    const slotGenerations = new Map();
    const generationOf = slot => slotGenerations.get((slot || 0) | 0) || 0;
    const respond = (slot, name, result, threw) => {
      const v = block(slot);
      const generation = generationOf(slot);
      const finish = (value, failed) => {
        if (generationOf(slot) !== generation) return;
        if (typeof value === 'number' && !Number.isInteger(value)) v.f64[0] = value;
        v.i32[SLOT.RESULT] = value | 0;
        served++;
        pending.delete(slot);
        Atomics.store(v.i32, SLOT.STATUS, failed ? STATUS_ERR : STATUS_RESP);
        Atomics.notify(v.i32, SLOT.STATUS);
      };
      if (result && typeof result.then === 'function') {
        pending.add(slot);
        Promise.resolve(result).then(finish, error => {
          // Settle before entering user code: a throwing or reentrant error
          // observer must not keep this caller parked or invoke it again.
          finish(0, true);
          if (opts.onError) opts.onError(name, error);
        });
      } else finish(result, threw);
    };
    // MIDI_STREAMS in each slot's own block: 0 = never published (the Worker
    // must ask the page), else 1 + the open stream count of the host table
    // that slot calls. A table shared by several slots updates all of them.
    const midiSeen = new Map(), midiLast = new Map();
    const noteMidiStreams = (s, table) => {
      if (typeof table.midiStreamsOpen !== 'function') return;
      const n = table.midiStreamsOpen() | 0;
      if (s >= 0 && !midiSeen.has(s)) {
        midiSeen.set(s, table);
        Atomics.store(block(s).i32, SLOT.MIDI_STREAMS, n + 1);
      }
      if (midiLast.get(table) === n) return;
      midiLast.set(table, n);
      for (const [k, t] of midiSeen) if (t === table) Atomics.store(block(k).i32, SLOT.MIDI_STREAMS, n + 1);
    };
    const invoke = (id, args, slot, batched, serviceTiming, endpointIdentity) => {
      const name = names[id];
      if(name==='log_block' && Atomics.load(writers,1) && Atomics.load(writers,2))return 0;
      if (Atomics.load(writers,1) &&
          !['log_block','log_eip','log_i32','log','log_api_exit'].includes(name))
        Atomics.compareExchange(writers,2,0,3);
      if (byName) {
        // Batched calls are keyed apart: they cost the guest no round trip.
        const key = `${slot | 0}:${name}${batched ? '~async' : ''}`;
        byName.set(key, (byName.get(key) || 0) + 1);
      }
      const table = tableFor(slot);
      if (name === 'shared_heap' && opts.sharedHeapImport) {
        const bound = opts.sharedHeapImport(slot, endpointIdentity, ...args);
        if (bound) return bound.value;
      }

      // A datagram the Worker sent without waiting (createWorkerImports
      // net_frame_send): the bytes travel in the message, not by pointer.
      if (name === 'net_frame_send' && batched && args.length === 1 && ArrayBuffer.isView(args[0])) {
        if (typeof table.vlanSendBytes !== 'function') { missing.add('vlanSendBytes'); return 0; }
        return table.vlanSendBytes(args[0]);
      }
      const original = table[name];
      if (typeof original !== 'function') { missing.add(name); return 0; }
      const fn = table.browserInputScope
        ? (...values)=>table.browserInputScope.withActor(slot,name,()=>original(...values)) : original;
      const s = (slot || 0) | 0;
      if (!midiSeen.has(s)) noteMidiStreams(s, table);
      // Any MIDI call can open or close a stream: republish the count before
      // the caller is released, so no Worker reads a stale "none open".
      if (name.startsWith('midi_') && !(name === 'midi_stream_service' && serviceTiming)) {
        try { return fn(...args); } finally { noteMidiStreams(s, table); }
      }
      // The host keeps ONE current input event for every thread, and a
      // thread asks for its lParam/wParam/hwnd in separate calls after the
      // check_input that took it. Another slot's poll can replace or clear
      // the event in between, so remember each slot's own and swap it in
      // for those reads (host.js `inputEventScope`).
      // The same shape for COM activation: com_create_instance sets ONE pending
      // in-proc server name, and the thread reads it back with a separate
      // com_get_pending_dll (lib/storage.js `comPendingScope`).
      const com = table.comPendingScope;
      if (com && (name === 'com_create_instance' || name === 'com_get_pending_dll')) {
        const s = (slot || 0) | 0;
        if (name === 'com_create_instance') {
          const r = fn(...args);
          comPending.set(s, com.save());
          return r;
        }
        const outer = com.save();
        com.restore(comPending.has(s) ? comPending.get(s) : null);
        try { return fn(...args); } finally { com.restore(outer); }
      }
      const scope = table.inputEventScope;
      if (scope) {
        const s = (slot || 0) | 0;
        if (name === 'check_input') {
          // A throwing poll must not leave the previous event attached to
          // this slot. An empty poll saves the host's cleared scope as well,
          // so later sibling delivery cannot bleed into follow-up reads.
          inputEvents.delete(s);
          const r = fn(...args);
          inputEvents.set(s, scope.save());
          return r;
        }
        if (INPUT_EVENT_READS.has(name) && inputEvents.has(s)) {
          const outer = scope.save();
          scope.restore(inputEvents.get(s));
          try { return fn(...args); } finally { scope.restore(outer); }
        }
      }
      if (name === 'midi_stream_service' && serviceTiming) {
        const { recorder, reportedWaitId } = serviceTiming;
        const serviceId = recorder.record('service-enter', 'rpc', 0, id, slot, reportedWaitId, 0, endpointIdentity);
        try {
          const result = fn(...args);
          recorder.record('service-return', 'rpc', serviceId, id, slot, reportedWaitId, 0, endpointIdentity);
          return result;
        } catch (error) {
          recorder.record('service-error', 'rpc', serviceId, id, slot, reportedWaitId, 0, endpointIdentity);
          throw error;
        } finally {
          noteMidiStreams(s, table);
        }
      }
      return fn(...args);
    };

    return {
      names,
      detachWriter,
      slotGeneration: generationOf,
      // Called by GuestThreadHost only after the slot's Worker is terminated
      // and its writer detached. Bumps the generation (stale answers drop),
      // forgets every per-slot cache, and returns the block's request words to
      // idle. WAIT_SEQUENCE / WAIT_ACK stay: they are monotonic across reuse.
      retireSlot(slot) {
        const s = slot | 0;
        if (s <= 0 || s >= RPC_MAX_SLOTS) throw new Error(`rpc slot ${slot} cannot be retired`);
        const generation = generationOf(s) + 1;
        slotGenerations.set(s, generation);
        pending.delete(s);
        inputEvents.delete(s);
        comPending.delete(s);
        midiSeen.delete(s);
        if (tables.has(s) && tables.get(s) !== hostImports) regTables.delete(tables.get(s));
        tables.delete(s);
        for (const key of [...inputWitnessSequences.keys()]) if (key.startsWith(s + ':')) inputWitnessSequences.delete(key);
        const v = block(s);
        for (const word of [SLOT.FN, SLOT.ARGC, SLOT.RESULT, SLOT.RENDER_WAIT, SLOT.WAIT_RESERVED, SLOT.MIDI_STREAMS])
          Atomics.store(v.i32, word, 0);
        Atomics.store(v.i32, SLOT.STATUS, STATUS_IDLE);
        return generation;
      },
      // True while `slot`'s Worker is parked on the rendering side rather
      // than running: this page owes it the answer to a host import it
      // accepted and is still completing asynchronously (a GL batch or GPU
      // stream kick replaying on the render Worker), or it is in a GPU stream
      // doorbell SYNC wait on the render Worker itself. Either wait has its
      // own failure path; the Worker cannot be the party that is late.
      awaitingHost: slot => pending.has((slot || 0) | 0) ||
        Atomics.load(block(slot).i32, SLOT.RENDER_WAIT) !== 0,
      watchWriter(worker, slot, endpointIdentity) {
        if (watchedWriters.has(worker) || !worker || slot < 0 || slot >= WRITER.SLOTS)
          throw Error('writer transport already owned or invalid slot');
        const entry={slot,row:null,cpu:null,endpointIdentity,retired:false};watchedWriters.set(worker,entry);
        const registered = msg => {
          if (msg.t !== 'writerRegistered' || !watchedWriters.has(worker)) return;
          const row=msg.row;
          if(!Number.isInteger(row)||row<WRITER.ROW||row>=WRITER.RECORD||
              (row-WRITER.ROW)%WRITER.ROW_WORDS!==0){detachWriter(slot,worker);return;}
          if (msg.slot !== slot || Atomics.load(writers,row+4)!==slot || Atomics.load(writers,row) !== msg.cpu ||
              Atomics.load(writers,row+1) !== msg.identity ||
              opts.logicalWriterRegistry && (!Number.isSafeInteger(endpointIdentity) ||
                msg.endpointIdentity !== endpointIdentity || msg.identity !== msg.cpu) ||
              typeof worker.threadId === 'number' && worker.threadId !== msg.transport) {
            detachWriter(slot,worker); return;
          }
          entry.row=row;entry.cpu=msg.cpu;
          if(entry.retired){Atomics.store(writers,row+3,0);return;}
          Atomics.or(writers,row+3,2); // custody; the CPU has already published its identity
          Atomics.and(writers,row+3,~1);
        };
        if (typeof worker.on === 'function') {
          worker.on('message',registered);
          worker.on('exit',()=>detachWriter(slot,worker,true));
          worker.on('error',()=>detachWriter(slot,worker));
          worker.on('messageerror',()=>detachWriter(slot,worker));
        } else {
          worker.addEventListener('message',event=>registered(event.data || {}));
          worker.addEventListener('error',()=>detachWriter(slot,worker));
          worker.addEventListener('messageerror',()=>detachWriter(slot,worker));
        }
      },
      writerBindings: () => [...watchedWriters.values()].map(entry => ({
        slot: entry.slot, row: entry.row, cpu: entry.cpu,
        identity: entry.row === null ? null : Atomics.load(writers, entry.row + 1),
        endpointIdentity: entry.endpointIdentity, retired: entry.retired,
      })),
      drainPublications,
      // A blocking request: read it out of the control block, run the real
      // import, publish the answer, wake the worker.
      serveRpc(slot, waitEntry, inputWitness, endpointIdentity, serviceTiming) {
        slot = (slot || 0) | 0;
        const v = block(slot);
        if (pending.has(slot) || Atomics.load(v.i32, SLOT.STATUS) !== STATUS_REQ) return false;
        const id = v.i32[SLOT.FN];
        const argc = v.i32[SLOT.ARGC];
        const args = new Array(argc);
        for (let i = 0; i < argc; i++) args[i] = v.i32[SLOT.ARGS + i];
        let result = 0, threw = false, error;
        try {
          if(names[id]==='input_consumed' && sigs.input_consumed.params.length===5 &&
              [6,7].includes(args[3]) && (argc!==5 || inputWitness!==undefined)) {
            // No cached/shared observer fallback. Missing, stale or mismatched
            // attachments refuse the import without calling its consumer.
            const w=inputWitness, f=w?.words, owner=`${slot}:${endpointIdentity}`;
            const valid=argc===16 && w?.version===1 && w.slot===slot &&
              Number.isSafeInteger(endpointIdentity) && endpointIdentity>0 && w.endpointIdentity===endpointIdentity &&
              Number.isSafeInteger(w.sequence) && w.sequence>(inputWitnessSequences.get(owner)||0) &&
              w.token===(args[0]>>>0) && w.threadId===(args[1]>>>0) &&
              w.ptr===(args[2]>>>0) && w.kind===args[3] && w.remove===args[4] && w.remove===1 &&
              Array.isArray(f) && f.length===32 &&
              f.every(n=>typeof n==='bigint' && n>=0n && n<=0xffffffffffffffffn) &&
              f[0]===BigInt(w.kind===6?1:2) && f[1]===BigInt(w.token) &&
              f[2]===BigInt(w.ptr) && f[3]===BigInt(w.threadId) && f[3]===BigInt(args[5]>>>0) &&
              f[4]===BigInt(args[6]>>>0) && f[27]===0x44494e50n;
            if(!valid){respond(slot,names[id],0,false);return true;}
            inputWitnessSequences.set(owner,w.sequence);
            // Contract: one immutable attachment after the original 16 args.
            // Root/control HWNDs and generations remain separate in words
            // 5/6 and 9/10. A consumer must authenticate the whole invocation,
            // actor lifetime and current renderer before acknowledging it.
            args.push(Object.freeze({...w,words:Object.freeze(f.slice())}));
          }
          if (NODE_WAIT_CLOCK && names[id] === 'wait_single' && (args[1] >>> 0) && (args[1] >>> 0) !== INFINITE) {
            const seq = Atomics.load(v.i32, SLOT.WAIT_SEQUENCE);
            const valid = waitEntry && waitEntry.version === WAIT_VERSION &&
              waitEntry.slot === slot && waitEntry.sequence === seq && seq > Atomics.load(v.i32, SLOT.WAIT_ACK) &&
              waitEntry.handle === (args[0] >>> 0) && waitEntry.timeout === (args[1] >>> 0) &&
              waitDigest(waitEntry).every((word, i) => word === v.i32[WAIT_DIGEST[i]]);
            // Even malformed/missing transport metadata must never become a
            // fresh broker sample. Nonnamed imports ignore this third argument.
            args.push(valid ? waitEntry : { error: 'EWAITPROTOCOL' });
            Atomics.store(v.i32, SLOT.WAIT_ACK, seq);
            Atomics.store(v.i32, SLOT.WAIT_RESERVED, 0);
          }
          result = invoke(id, args, slot, false, serviceTiming, endpointIdentity);
          if (geometryRenderer && slot === 0 && names[id] === 'get_window_rect') {
            const p = args[1] >>> 0;
            const dv = new DataView(memory.buffer, p, 16);
            lastRect = { hwnd: args[0] >>> 0, x: dv.getInt32(0, true), y: dv.getInt32(4, true),
              right: dv.getInt32(8, true), bottom: dv.getInt32(12, true) };
            if (!rectMatches()) lastRect = null;
            Atomics.store(pub, SLOT.LAST_RECT_VALID, lastRect ? 1 : 0);
          }
          if (args[2]?.reserved) Atomics.store(v.i32, SLOT.WAIT_RESERVED, args[2].sequence);
        } catch (err) {
          threw = true;
          error = err;
        }
        respond(slot, names[id], result, threw);
        if (threw && opts.onError) opts.onError(names[id], error);
        return true;
      },
      // Completes createWorkerImports().advanceGuestTime(). This is separate
      // from the generated host-import table: it is loader orchestration, not a
      // Win32 API, and therefore needs no WAT import or signature-table entry.
      serveClockAdvance(slot, tickMs, endpointIdentity = 0) {
        const v = block(slot);
        if (Atomics.load(v.i32, SLOT.STATUS) !== STATUS_REQ) return false;
        const tick = Number.isFinite(tickMs) ? (Math.floor(tickMs) | 0)
          : Atomics.load(pub, SLOT.TICK);
        Atomics.store(pub, SLOT.TICK, tick);
        if (clockTiming && !clockTimingRetired)
          clockTiming.record('clock-publish', 'advanceGuestTime', 0, tick, slot, 1, 0, endpointIdentity);
        v.i32[SLOT.RESULT] = tick;
        Atomics.store(v.i32, SLOT.STATUS, STATUS_RESP);
        Atomics.notify(v.i32, SLOT.STATUS);
        return true;
      },
      // One synchronous OpenGL command-stream submission. The command buffer
      // is shared with the worker and remains immutable until this response
      // wakes it, which also makes borrowed texture pixels safe without a copy.
      serveGlBatch(msg) {
        const slot = (msg.slot || 0) | 0;
        const v = block(slot);
        if (pending.has(slot) || Atomics.load(v.i32, SLOT.STATUS) !== STATUS_REQ) return false;
        if (byName) {
          const key = `${slot}:gpu_gl_batch`;
          byName.set(key, (byName.get(key) || 0) + 1);
        }
        let result = 0, threw = false, error;
        try {
          const fn = tableFor(slot).gpu_gl_batch;
          if (msg.memoryOffset === undefined) {
            throw new TypeError('OpenGL worker batch requires a shared-memory offset');
          }
          const batch = { memoryOffset: msg.memoryOffset >>> 0, bytes: msg.bytes >>> 0 };
          if (msg.timingId) batch.timing = { id: msg.timingId, endpoint: msg.timingEndpoint, slot };
          if (typeof fn === 'function') result = fn(batch, slot);
          else missing.add('gpu_gl_batch');
        } catch (err) {
          threw = true;
          error = err;
        }
        respond(slot, 'gpu_gl_batch', result, threw);
        if (threw && opts.onError) opts.onError('gpu_gl_batch', error);
        return true;
      },
      // A fire-and-forget call, arguments carried in the message itself.
      serveCall(msg) {
        let threw = false, error;
        try { invoke(msg.id, msg.args || [], msg.slot, true); } catch (err) {
          threw = true;
          error = err;
        }
        served++;
        if (threw && opts.onError) opts.onError(names[msg.id], error);
      },
      // A batch of them, flattened as id, args, id, args... (flushAsync).
      serveCalls(msg) {
        const list = msg.list || [];
        const observerErrors = [];
        for (let i = 0; i + 1 < list.length; i += 2) {
          let result, threw = false, error;
          try { result = invoke(list[i], list[i + 1] || [], msg.slot, true); } catch (err) {
            threw = true;
            error = err;
          }
          // A gdi_surface_* only travels here when the Worker predicted it
          // succeeds (dxSurfaceMemo). If it did not, have the Worker ask again.
          if (result === 0 && names[list[i]].startsWith('gdi_surface_')) {
            Atomics.add(pub, SLOT.DX_SURF_EPOCH, 1);
          }
          served++;
          if (threw && opts.onError) {
            try { opts.onError(names[list[i]], error); }
            catch (err) { observerErrors.push(err); }
          }
        }
        // Deliver every accepted entry, then preserve observer failures for
        // the caller instead of hiding them or losing sibling calls.
        if (observerErrors.length === 1) throw observerErrors[0];
        if (observerErrors.length > 1) throw new AggregateError(observerErrors, 'RPC error observers failed');
      },
      // Publish the state the worker reads locally. Cheap enough to call on
      // every slice boundary and on every input event.
      publish(state) {
        if (state.geometryRenderer !== undefined && state.geometryRenderer !== geometryRenderer) {
          geometryRenderer = state.geometryRenderer;
          lastRect = null;
          Atomics.store(pub, SLOT.LAST_RECT_VALID, 0);
          Atomics.store(pub, SLOT.SCREEN_WH, 0);
        }
        if (geometryRenderer) {
          const c = geometryRenderer.canvas;
          Atomics.store(pub, SLOT.SCREEN_WH, c ? (c.width & 65535) | (c.height << 16) : 0);
          if (lastRect && !rectMatches()) {
            lastRect = null;
            Atomics.store(pub, SLOT.LAST_RECT_VALID, 0);
          }
        }
        // A stream opened outside a midi_* call (a snapshot restore) still
        // reaches the Worker within one publish.
        for (const t of new Set(midiSeen.values())) noteMidiStreams(-1, t);
        // Picks up a wire the page swapped since the last arrival it saw,
        // and applies commits a Worker deferred while nothing else ran.
        for (const t of netTables) t.vlanRefresh();
        for (const t of regTables) t.registryAttachShared(pub, SLOT.REG_GEN);
        if (state.tickMs !== undefined) {
          const tick = state.tickMs | 0;
          Atomics.store(pub, SLOT.TICK, tick);
          if (clockTiming && !clockTimingRetired)
            clockTiming.record('clock-publish', '', 0, tick, 0);
        }
        if (state.mouseX !== undefined) Atomics.store(pub, SLOT.MOUSE_X, state.mouseX | 0);
        if (state.mouseY !== undefined) Atomics.store(pub, SLOT.MOUSE_Y, state.mouseY | 0);
        if (state.mouseX !== undefined && state.mouseY !== undefined) {
          Atomics.store(pub, SLOT.MOUSE_VALID, 1);
        }
        if (state.inputPending !== undefined) Atomics.store(pub, SLOT.INPUT_PENDING, state.inputPending | 0);
        if (state.inputWake) Atomics.store(pub, SLOT.INPUT_WAKE, 1);
        if (state.keys && state.keys.length >= 8) {
          for (let i = 0; i < 8; i++) Atomics.store(pub, SLOT.KEYS + i, state.keys[i] | 0);
          Atomics.store(pub, SLOT.KEYS_VALID, 1);
        }
        Atomics.add(pub, SLOT.GEN, 1);
      },
      // The page attached, replaced or dropped the wire (WineAssembly.joinVlan).
      refreshNet() { for (const t of netTables) t.vlanRefresh(); },
      clockTimingSnapshot() {
        return clockTiming ? { enabled: true, retired: clockTimingRetired,
          ...clockTiming.snapshot() } : { enabled: false, status: 'UNKNOWN', reason: 'not armed' };
      },
      retireClockTiming() { clockTimingRetired = true; },
      // The shared DirectDraw state guest threads keep under
      // opts.dxTraceLocal: `dirty` counts Unlocks, `locks` is how many
      // surfaces are held locked right now.
      dxState() {
        return {
          dirty: Atomics.load(pub, SLOT.DX_DIRTY) | 0,
          locks: Atomics.load(pub, SLOT.DX_LOCKS) | 0,
        };
      },
      stats() {
        return {
          served,
          missing: [...missing],
          // [{ slot, name, count }], busiest first. Empty unless countCalls.
          calls: byName
            ? [...byName.entries()]
              .map(([key, count]) => {
                const cut = key.indexOf(':');
                return { slot: +key.slice(0, cut), name: key.slice(cut + 1), count };
              })
              .sort((a, b) => b.count - a.count)
            : [],
        };
      },
    };
  }

  // The host step epoch (SLOT.STEP_EPOCH). A guest thread's Worker that yields
  // for a short Sleep keeps its slice and waits out the Sleep locally until the
  // page ends the step; without this a Sleep(5) mixer thread wakes at most once
  // per host step, however far apart those are. See guest-worker.js.
  function readStepEpoch(memory) {
    return Atomics.load(views(memory, 0).pub, SLOT.STEP_EPOCH) | 0;
  }
  function endStepEpoch(memory) {
    const pub = views(memory, 0).pub;
    Atomics.add(pub, SLOT.STEP_EPOCH, 1);
    Atomics.notify(pub, SLOT.STEP_EPOCH);
  }
  // Wait until the epoch moves off `epoch` or `ms` passes. True = the step ended.
  function waitStepEpoch(memory, epoch, ms) {
    const pub = views(memory, 0).pub;
    if ((Atomics.load(pub, SLOT.STEP_EPOCH) | 0) !== (epoch | 0)) return true;
    if (ms > 0) Atomics.wait(pub, SLOT.STEP_EPOCH, epoch | 0, ms);
    return (Atomics.load(pub, SLOT.STEP_EPOCH) | 0) !== (epoch | 0);
  }

  // A Worker parked inside its own slice (a local message wait) cannot see a
  // postMessage until it returns. The page bumps the target slot's MAIL word
  // with every request it posts there, so the wait can end early and answer.
  function bumpMail(memory, slot) {
    Atomics.add(views(memory, slot).i32, SLOT.MAIL, 1);
  }
  function readMail(memory, slot) {
    return Atomics.load(views(memory, slot).i32, SLOT.MAIL) | 0;
  }

  // A guest Worker's view of the worklet voices the page published. `find(id)`
  // returns the descriptor index of a voice the worklet is rendering right now,
  // or -1; `cursor(i)`/`ptr(i)`/`len(i)` read that descriptor. The page writes a
  // map entry's LIVE word last on publish and first on retire, so a reader that
  // sees LIVE and the id both before and after its reads saw a routed voice.
  function audioVoiceViews(memory) {
    const buffer = memory.buffer;
    if (!(buffer instanceof SharedArrayBuffer)) return null;
    const desc = new Int32Array(buffer, AUDIO_BASE, AUDIO_VOICES * AUDIO_DESC_INTS);
    const map = new Int32Array(buffer, AUDIO_MAP_BASE, AUDIO_VOICES * AUDIO_MAP_INTS);
    const live = (i, id) => Atomics.load(map, i * AUDIO_MAP_INTS + AUDIO_MAP.LIVE) === 1
      && (Atomics.load(map, i * AUDIO_MAP_INTS + AUDIO_MAP.ID) | 0) === (id | 0);
    return {
      find(id) {
        for (let i = 0; i < AUDIO_VOICES; i++) if (live(i, id)) return i;
        return -1;
      },
      live,
      cursor: i => Atomics.load(desc, i * AUDIO_DESC_INTS + AUDIO_DESC.CURSOR) >>> 0,
      ptr: i => Atomics.load(desc, i * AUDIO_DESC_INTS + AUDIO_DESC.PTR) >>> 0,
      len: i => Atomics.load(desc, i * AUDIO_DESC_INTS + AUDIO_DESC.LEN) >>> 0,
    };
  }

  // Every value the WAT stores into $yield_reason (src/01-header.wat names
  // them; test/test-yield-reasons.js re-derives this list from src/ and fails
  // when the two drift). A code missing here is one no host loop knows how to
  // resume, and a loop that meets one must stop with yieldReasonError rather
  // than spin on a guest that will never move again. 4 (help_load), 16 and
  // 20-22 are not set anywhere and so are deliberately absent.
  const YIELD_REASONS = Object.freeze({
    1: 'waiting', 2: 'exited', 3: 'com_load_dll', 5: 'load_library',
    6: 'modal_dialog', 7: 'message_wait', 8: 'net_wait', 9: 'cs_wait',
    10: 'cross_thread_send', 11: 'self_suspend', 12: 'io_wait',
    13: 'vblank_wait', 14: 'clock_spin', 15: 'peek_spin',
    17: 'incoming_send', 18: 'win16_guest_request', 19: 'win16_nested_loader',
    23: 'com_interface',
  });
  function yieldReasonName(code) {
    return Object.prototype.hasOwnProperty.call(YIELD_REASONS, code >>> 0)
      ? YIELD_REASONS[code >>> 0] : null;
  }
  function yieldReasonError(code, loop) {
    const name = yieldReasonName(code);
    const error = new Error(name
      ? `yield ${code >>> 0} (${name}) reached ${loop}, which has no host sequence for it`
      : `unknown yield ${code >>> 0} reached ${loop}: not a $yield_reason the WAT defines`);
    error.code = 'EYIELD';
    error.yieldReason = code >>> 0;
    return error;
  }

  // Diagnostic only. Wrap a private import table so broker dispatch, JS
  // callbacks and page-side helpers cannot count a second time. Publish
  // deltas on the existing slice replies, never an RPC per import.
  function instrumentGuest(imports, options) {
    const calls = Object.create(null);
    let previous = 0;
    if (options.imports) {
      const host = imports.host = { ...imports.host };
      for (const [name, fn] of Object.entries(host)) {
        if (typeof fn !== 'function') continue;
        host[name] = function(...args) {
          calls[name] = (calls[name] || 0) + 1;
          return fn.apply(this, args);
        };
      }
    }
    return {
      attach(ex) {
        if (options.uops) ex.set_uop_hist_enabled(1);
      },
      take(ex) {
        const delta = {};
        if (options.imports) {
          delta.calls = {};
          for (const name in calls) if (calls[name]) {
            delta.calls[name] = calls[name];
            calls[name] = 0;
          }
        }
        if (options.uops) {
          const total = Number(ex.uop_hist_stat(0));
          delta.uops = total >= previous ? total - previous : total;
          previous = total;
        }
        return delta;
      },
    };
  }

  const api = { instrumentGuest, configureTiming, createTimingRecorder, timingConfiguration: () => timingOptions,
                YIELD_REASONS, yieldReasonName, yieldReasonError,
                RPC_BASE, RPC_STRIDE, RPC_MAX_SLOTS, SLOT, CTRL_INTS, captureWaitEntry,
                AUDIO_BASE, AUDIO_BYTES, AUDIO_VOICES, AUDIO_DESC_INTS,
                AUDIO_MAP_BASE, AUDIO_MAP_INTS, AUDIO_MAP, audioVoiceViews,
                STATUS_IDLE, STATUS_REQ, STATUS_RESP, STATUS_ERR, readInputPending,
                readStepEpoch, endStepEpoch, waitStepEpoch, bumpMail, readMail,
                SYNC_TABLE, SYNC_OBJECTS, SYNC_ENTRY_INTS,
                blockBase, views, waitSharedSyncObjects,
                createWorkerImports, createMainBroker, WRITER, writerSessionView };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GuestRpc = api;
})(typeof self !== 'undefined' ? self : this);
