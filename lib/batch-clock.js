'use strict';

// Deterministic guest clock used by the headless batch runner. Calls within a
// batch may advance the clock, but resetting the per-batch call counter must
// never make the next GetTickCount/timeGetTime call go backwards. A small
// reversal makes unsigned Win32 timer arithmetic look almost 25 days overdue.
function createBatchClock(tickMsPerBatch, tickCallStepMs = 1) {
  const callStep = Math.max(1, Number(tickCallStepMs) || 1);
  // `pausedMs` is guest time the harness has decided elapsed OUTSIDE the batch
  // schedule -- currently only `--dx-lock-pause-ms`, which charges a primary
  // surface Lock/Flip the display's frame interval so a run can be measured
  // with presentation back-pressure. It shifts the whole clock (base AND the
  // per-batch ceiling below) by the same amount, so it can never make the
  // clock go backwards and can never break the ceiling invariant. It is 0
  // unless a flag set it, and then it costs one add per call.
  const state = { batch: 0, callsInBatch: 0, lastTick: 0, pausedMs: 0 };
  // The clock's whole mutable state is `state` plus `epoch` (snapshot part
  // `clock` saves both).
  const epoch = { batch: 0, ms: 0, step: Math.max(0, Number(tickMsPerBatch) || 0) };

  const batchTicks = () => ((epoch.ms + (state.batch - epoch.batch) * epoch.step
    + state.pausedMs) | 0) & 0x7FFFFFFF;

  const setTickMsPerBatch = value => {
    const next = Math.max(0, Number(value) || 0);
    // Rebase at the current batch before changing the slope. This preserves
    // the clock exactly at the transition instead of making a late switch
    // from (say) 200ms to 40ms jump backwards by batch * 160ms.
    epoch.ms = (Math.max(batchTicks(), state.lastTick) - state.pausedMs) | 0;
    epoch.batch = state.batch;
    epoch.step = next;
    return epoch.step;
  };

  const getTicks = () => {
    const base = batchTicks();
    let candidate = ((base + (state.callsInBatch++ * callStep)) | 0) & 0x7FFFFFFF;
    // Calls may distinguish successive probes inside a batch, but they cannot
    // manufacture more time than the batch itself represents. Without this
    // ceiling, a tight PeekMessage/GetTickCount loop can keep a periodic timer
    // permanently due and never return to the application event queue.
    if (epoch.step > 0) {
      const nextBase = (((epoch.ms + (state.batch + 1 - epoch.batch) * epoch.step
        + state.pausedMs) | 0) & 0x7FFFFFFF);
      if (nextBase > base && candidate >= nextBase) candidate = nextBase - 1;
    }
    if (candidate < state.lastTick && (state.lastTick - candidate) < 0x40000000) {
      return state.lastTick;
    }
    state.lastTick = candidate;
    return candidate;
  };

  return {
    state,
    epoch,
    batchTicks,
    getTicks,
    getTickMsPerBatch: () => epoch.step,
    setTickMsPerBatch,
  };
}

// Aggregate virtual CPU, independent of host concurrency and slice budgets.
// One block costs 1000/blocksPerSecond ms. This is an abstract service model,
// not an x86 frequency estimate (blocks contain varying instruction counts).
// Shared integer totals retain fractional milliseconds across every partition.
//
// The ledger (+0 blocks, +8 paused ms, +16 active instances) starts in a
// private buffer and moves into guest memory's $SERVICE_CLOCK region with
// bindMemory() before the first instance. Instances there flush their own
// blocks through svc_flush, and an instance that is the clock's only one on
// the stack answers GetTickCount/timeGetTime/QPC in WAT without crossing
// (13-exports.wat $host_get_ticks). A Worker thread's clock passes the same
// memory and offset as `shared`/`byteOffset`; it flushes the same way but
// never answers in WAT (it does not own the active count).
function createServiceClock(blocksPerSecond = 5000, shared = null, byteOffset = 0) {
  if (!Number.isSafeInteger(blocksPerSecond) || blocksPerSecond <= 0)
    throw new Error('CPU blocks per second must be a positive safe integer');
  let buffer = shared || new SharedArrayBuffer(24);
  let totals = new BigInt64Array(buffer, byteOffset, 2);
  let inMemory = !!shared && byteOffset > 0;
  let active = null, watTicks = false, watAllowed = false;
  const readers = [];
  const service = { blocksPerSecond, buffer, byteOffset, launchBlocksPerSecond: blocksPerSecond };
  // Move the ledger into guest memory. Only the cooperative (main) clock
  // calls this; it alone keeps the active count WAT checks.
  const bindMemory = (memoryBuffer, offset, { wat = true } = {}) => {
    if (readers.length) throw new Error('service clock: bindMemory after an instance joined');
    const next = new BigInt64Array(memoryBuffer, offset, 2);
    Atomics.store(next, 0, Atomics.load(totals, 0));
    Atomics.store(next, 1, Atomics.load(totals, 1));
    buffer = memoryBuffer; byteOffset = offset; totals = next; inMemory = true;
    active = new Int32Array(memoryBuffer, offset + 16, 1);
    Atomics.store(active, 0, 0);
    watAllowed = !!wat;
    watTicks = watAllowed && blocksPerSecond <= 0x7fffffff;
    service.buffer = buffer; service.byteOffset = byteOffset;
  };
  // An instance retires blocks only while one of its exports is running, and
  // every export call through the facade below syncs that instance on the way
  // out. So a reader with no export on the stack (depth 0) has not moved since
  // it was last read, and reading it again is a host->wasm crossing that
  // returns the same number. Reading only the active readers is exact; it took
  // a parked or exited thread instance's get_blocks_now off every import.
  const readOne = reader => {
    // svc_flush adds the delta to the ledger itself and returns blocks_now.
    if (reader.flush) { reader.last = reader.flush() >>> 0; return; }
    const next = reader.read() >>> 0;
    const delta = (next - reader.last) >>> 0;
    reader.last = next;
    if (delta) Atomics.add(totals, 0, BigInt(delta));
  };
  const sync = () => {
    for (const reader of readers) if (reader.depth) readOne(reader);
  };
  const state = { batch: 0, callsInBatch: 0, lastTick: 0 };
  Object.defineProperty(state, 'pausedMs', {
    enumerable: true,
    get: () => Number(Atomics.load(totals, 1)),
    set: value => { Atomics.store(totals, 1, BigInt(Math.floor(value))); },
  });
  const batchTicks = () => {
    sync();
    return Number((Atomics.load(totals, 0) * 1000n / BigInt(blocksPerSecond)
      + Atomics.load(totals, 1)) & 0x7fffffffn);
  };
  const getTicks = () => (state.lastTick = batchTicks());
  const wrapInstance = instance => {
    const native = instance.exports;
    if (!native.get_blocks_now) throw new Error('CPU service requires get_blocks_now');
    const flush = inMemory && native.svc_flush && native.svc_attach ? native.svc_flush : null;
    const reader = { read: native.get_blocks_now, flush, attach: flush ? native.svc_attach : null,
      last: (flush ? native.svc_attach(watTicks ? blocksPerSecond : 0) : native.get_blocks_now()) >>> 0,
      runEndMs: batchTicks(), depth: 0 };
    readers.push(reader);
    // Export facades also cover nested loader/callback execution, not merely
    // ordinary scheduler runs. Never replace the native counter reader.
    // At depth 0 reader.last IS the instance's current count (it was read on
    // the last exit), so only a nested call has to read it on entry.
    const exports = {};
    for (const [name, value] of Object.entries(native)) exports[name] =
      typeof value === 'function' && name !== 'get_blocks_now' ? (...args) => {
        if (reader.depth) readOne(reader);
        else if (active) Atomics.add(active, 0, 1);
        const before = reader.last;
        reader.depth++;
        try { return value(...args); } finally {
          sync();
          if (--reader.depth === 0 && active) Atomics.sub(active, 0, 1);
          if (reader.last !== before) reader.runEndMs = batchTicks();
        }
      } : value;
    // Persist execution-boundary time across later diagnostics and sibling work.
    exports.get_service_run_end_ms = () => reader.runEndMs;
    return { exports };
  };
  const wrapImports = host => {
    for (const [name, fn] of Object.entries(host)) {
      // get_ticks reads this clock, and every read syncs first (batchTicks),
      // so a second sync around it is one more get_blocks_now per call.
      if (typeof fn !== 'function' || name === 'get_ticks') continue;
      host[name] = (...args) => { sync(); return fn(...args); };
    }
  };
  // Snapshot: a reader's `last` is derived (the instance's own block counter,
  // restored with its globals); only each reader's runEndMs is saved.
  const snapshotReaders = () => readers.map(r => r.runEndMs);
  const restoreReaders = runEnds => {
    if (runEnds.length !== readers.length)
      throw new Error(`service clock: ${readers.length} readers here, ${runEnds.length} saved`);
    readers.forEach((r, i) => { r.runEndMs = runEnds[i]; r.last = r.read() >>> 0; r.depth = 0; });
  };
  const readersIdle = () => readers.every(r => r.depth === 0);
  // Re-price a block mid-run without moving the clock. The rate is the CPU the
  // guest believes it has, and one rate rarely fits a whole run: a cheap boot
  // wants a slow CPU (every timed wait costs fewer blocks), but real-time work
  // that is paid per guest second -- a software audio mixer -- needs a fast
  // one. GTA III at 200000 blocks/s spends ~2M blocks of Miles mixing and
  // reverb per guest second in an alley, more than the whole modeled CPU, so
  // the audio service holds Miles' lock and the game gets a frame every few
  // dozen guest seconds (docs/re-notes/gta3.md). Changing the rate keeps the
  // current millisecond exactly: the paused-ms offset absorbs the difference
  // between the old and new block prices (it may go negative on a slow-down;
  // every reader adds it as signed i64). Each WAT reader re-attaches so its
  // $svc_bps matches. Only at a loop top, never under an export.
  const setBlocksPerSecond = next => {
    if (!Number.isSafeInteger(next) || next <= 0)
      throw new Error('CPU blocks per second must be a positive safe integer');
    if (!readersIdle()) throw new Error('service clock: rate change inside an export');
    if (next === blocksPerSecond) return next;
    sync();
    const blocks = Atomics.load(totals, 0);
    const now = blocks * 1000n / BigInt(blocksPerSecond) + Atomics.load(totals, 1);
    Atomics.store(totals, 1, now - blocks * 1000n / BigInt(next));
    adoptBlocksPerSecond(next);
    return next;
  };
  // Snapshot restore: the ledger (memory) and every instance's $svc_bps
  // (globals) already carry the saved rate and its offset, so only the JS side
  // takes the rate; re-attaching a reader just rewrites the same $svc_bps.
  const adoptBlocksPerSecond = next => {
    if (!Number.isSafeInteger(next) || next <= 0)
      throw new Error('CPU blocks per second must be a positive safe integer');
    blocksPerSecond = next; service.blocksPerSecond = next;
    watTicks = watAllowed && next <= 0x7fffffff;
    for (const r of readers) if (r.attach) r.last = r.attach(watTicks ? next : 0) >>> 0;
    return next;
  };
  return { state, batchTicks, getTicks, sync, wrapInstance, wrapImports,
    snapshotReaders, restoreReaders, readersIdle,
    getBlocksPerSecond: () => blocksPerSecond, setBlocksPerSecond, adoptBlocksPerSecond,
    rateChanged: () => blocksPerSecond !== service.launchBlocksPerSecond,
    retiredBlocks: () => { sync(); return Atomics.load(totals, 0); },
    service, bindMemory,
    getTickMsPerBatch: () => 0,
    setTickMsPerBatch: () => { throw new Error('Select --clock=batch to change batch tick size'); },
    advanceIdle: ms => { if (ms > 0) Atomics.add(totals, 1, BigInt(Math.ceil(ms))); },
  };
}

module.exports = { createBatchClock, createServiceClock };
