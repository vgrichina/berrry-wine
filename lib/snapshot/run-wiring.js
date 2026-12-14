'use strict';
// test/run.js's snapshot wiring, kept OUT of main()'s scope.
//
// main() is one huge async function. A closure in it that names a main()
// local moves that local from a register into main()'s context, and the
// batch loop then pays a context load/store on every touch, snapshot or not
// (the run-loop part's first version did that: +0.39% Spelunky gameplay CPU
// on the bench box). So the closures the snapshot needs live here and receive
// main()'s values as arguments; main() gains two plain locals (`snap`,
// `snapLoop`) that no closure names, and the loop hands its locals over by
// value at each top.

const codec = require('./codec');

// Input events keep the instance that owns their keyboard queue. Its memory
// and exports are restored by the WASM snapshot, not by the host graph codec.
// Preserve the reference itself, including on an already consumed event.
function runLoopInputCodec(renderer) {
  const main = () => renderer.mainWasm || renderer.wasm;
  return {
    replace: v => main() && v === main() ? { runLoopWasm: 'main' } : undefined,
    revive: token => {
      if (token.runLoopWasm !== 'main' || Object.keys(token).length !== 1 || !main())
        throw new Error('snapshot run-loop: unknown input owner token');
      return main();
    },
  };
}

// Host parts that live behind createHostImports (renderer, storage, VFS,
// audio, GPS journal, sockets).
function registerHostSnapshotParts({ snap, ctx, base, renderer }) {
  const registry = ctx.snapshot;
  // Parts are registered even in ordinary CLI runs. Main and native imports
  // must enter the scoped heap protocol together, only for an active session.
  registry.sharedHeapImportContexts = snap.active;
  if (snap.active) Object.defineProperty(ctx, 'sharedHeapOperation', {
    enumerable: true, configurable: true,
    // processSharedCtx preserves accessors. `this` is the actual main or
    // cooperative import context, whose exports follow that owned instance.
    get() {
      return (...args) => {
        const runtime = ctx.threadManager?._heapSnapshotRuntime;
        return runtime ? runtime.operation(ctx.processId, this.exports, ...args)
          : require('../thread-manager').ThreadManager.sharedHeapOperation(...args);
      };
    },
  });
  require('./host-parts').registerHostParts({ registry, ctx, host: base.host, gdi: base.gdi, renderer });
  require('../storage').registerSnapshot(registry, ctx);
  if (ctx.vfs) require('./vfs-part').registerVfsPart(registry, ctx.vfs);
  require('./audio-part').registerAudioPart(registry, ctx, { session: snap.active });
  require('./gps-part').registerGpsPart(registry, ctx, { journal: snap.active });
  require('./d3d-worker-part').registerD3dWorkerPart(registry, ctx);
  // A guest thread copies the process's wire when it is created, unless the
  // key is an accessor (lib/worker-imports.js). A restore recreates threads
  // before part `process-tree` recreates a pipe parent's hub, so in a session
  // the wire is an accessor and they see it.
  if (snap.active) {
    let wire = ctx.vlanWire;
    Object.defineProperty(ctx, 'vlanWire', { get: () => wire, set: v => { wire = v; }, enumerable: true, configurable: true });
  }
  registry.state('net', () => ctx.socketEventRecords || new Map(), {
    owner: 'lib/host-imports.js', stage: 'C', claims: ['socketEventRecords'],
    // A process tree's own pipe wire (treeInternal) is saved by part
    // `process-tree`; only a room has peers outside the snapshot.
    quiesce: () => ctx.vlanWire && !ctx.vlanWire.treeInternal
      ? require('./refusals').nonHermetic('vlan-room', 'virtual LAN wire attached (the room peers are outside the snapshot)') : null,
  });
}

// The PIT on guest time, live DirectDraw present pacing in a session, and
// snapshot part `clock`:
// every guest-visible clock's state is a plain object (S3) -- batch/service
// tick state, batch epoch, service readers' run ends, PIT, CMOS, calendar
// offset, startup dilation. --real-ticks rebases on the wall clock and is
// refused (not bit-identical).
function wireClocks({ ctx, realTicks, guestClock, tickState, batchClock, startupClock, snap, dxPresent }) {
  // Live DirectDraw presents (--repaint-every and friends) are rate-limited
  // to one per --dx-present-min-ms. On host wall time, whether a pending
  // present has run by batch N+k depends on how fast the run went, and a
  // restored run is much faster than the straight one: Heroes III's VERIFY
  // held a frame layer in one run and not the other with identical memory.
  // A snapshot session paces them on the guest clock instead (a pure read,
  // no call step), and part `dx-pacing` carries the pending flag and the last
  // present time. Runs without a snapshot flag keep the wall-clock limiter.
  if (snap.active && dxPresent) {
    dxPresent.now = () => BigInt(Math.round(guestClock.publish() * 1e6));
    ctx.snapshot.register({
      id: 'dx-pacing', version: 1, owner: 'test/run.js', after: ['clock'],
      save: () => codec.encode({ dirty: dxPresent.dirty, lastAt: String(dxPresent.lastAt) }),
      restore: ({ json, blobs }) => {
        const s = codec.decode(json, blobs);
        dxPresent.dirty = s.dirty; dxPresent.lastAt = BigInt(s.lastAt);
      },
    });
  }
  // The PIT counts guest milliseconds, not host performance.now(): two runs of
  // one input script read the same counts. (ctx.pitNowMs reads 0 until here,
  // which is where the guest clock starts.)
  if (!realTicks) ctx.pitNowMs = () => guestClock.publish();
  ctx.snapshot.state('clock', () => ({
    tick: tickState, epoch: batchClock.epoch || null,
    readers: batchClock.snapshotReaders ? batchClock.snapshotReaders() : null,
    // The service rate a B:cpu-rate / control cpu-rate left in force. The
    // ledger offset and every $svc_bps are already in memory and globals;
    // the launch flag in the fingerprint is only the rate the run began at.
    // Present only once changed, so a run that never changes it saves (and
    // verifies) exactly the part it always did.
    ...(batchClock.rateChanged && batchClock.rateChanged() ? { rate: batchClock.getBlocksPerSecond() } : {}),
    pit: ctx.pitTimer.state, cmos: ctx.cmosRtc.state,
    calendar: { offsetMs: ctx.calendarClock.offsetMs }, startup: startupClock.state,
  }), {
    owner: 'test/run.js',
    quiesce: () => {
      if (realTicks) return require('./refusals').nonHermetic('real-ticks', '--real-ticks clock is wall time');
      // A loop top is outside every export.
      if (batchClock.readersIdle && !batchClock.readersIdle()) require('./refusals').invariant('service clock reader inside an export at a loop top');
      return null;
    },
    apply: (saved, live) => {
      for (const k of ['tick', 'pit', 'cmos', 'startup']) codec.assignInPlace(live[k], saved[k]);
      if (live.epoch) Object.assign(batchClock.epoch, saved.epoch);
      if (batchClock.restoreReaders) batchClock.restoreReaders(saved.readers);
      if (saved.rate && batchClock.adoptBlocksPerSecond) batchClock.adoptBlocksPerSecond(saved.rate);
      ctx.calendarClock.offsetMs = saved.calendar.offsetMs;
    },
  });
}

// A main yield whose resumption is a JS continuation (an async DLL, COM DLL
// or help-file load) is live host state, not data: refuse it and let
// --snapshot-save=B+ slide (design Q5). A cross-thread SendMessage either way
// (yield 10 outgoing, 17 incoming) is not: at a loop top its continuation is
// the 'thread-sends' records (cooperative) or nothing at all (a Worker-backend
// send to or from main is awaited inside its batch), and each batch re-polls
// it from that data (test/run.js mainExecutionSuspended).
const HOST_YIELDS = { 3: 'COM DLL load', 4: 'help file load', 5: 'LoadLibrary load' };
function hostYield(ex) {
  const y = ex.get_yield_reason ? ex.get_yield_reason() | 0 : 0;
  return HOST_YIELDS[y] ? `main yield ${y} (${HOST_YIELDS[y]}) pending, re-issued on load` : null;
}

// Snapshot part `run-loop`: the loop's own state between batches -- the input
// schedule and queues, the counters that decide when a run stops (stuck
// detector, net waits), batch size. Diagnostic tallies are not here.
// Restores over the booted process (memory, every instance's globals, every
// registered host part) and returns null when no snapshot flag is given, else
//   { start,      first batch to run (the saved batch after --snapshot-load)
//     restored,   the loop locals to assign before the loop, or null
//     top(batch, live) }  at each loop top; resolves 'stop' to end the run.
// `live` carries the loop's locals by value: { inputEvent, inputQueue,
// crossThreadMsgs, lastInputEvent, batchesRun, apiCount, netWaits, goPending,
// BATCH_SIZE, diagnosticActionSequence, <the stuck detector's nine>, control,
// exports }. `scheduledInput` is the loop's own array, edited in place.
// A restored run given a DIFFERENT --input script gets that script from batch
// N on instead of the saved queue.
const STUCK = ['prevEip', 'stuckCount', 'eipZeroReported', 'prevApiCount', 'prevRegFp', 'prevWin16Calls',
  'prevWorkerFp', 'workerStepsTotal', 'prevWorkerSteps'];
const LOOP = ['inputEvent', 'inputQueue', 'crossThreadMsgs', 'lastInputEvent', 'batchesRun', 'apiCount',
  'netWaits', 'goPending', 'BATCH_SIZE', 'diagnosticActionSequence'];
async function armRunLoop({ snap, ctx, threadManager, inputArg, scheduledInput, onRestored }) {
  if (!snap.active) return null;
  const inputCodec = ctx.renderer ? runLoopInputCodec(ctx.renderer) : undefined;
  let live = null, restored = null;
  let savedInputArg = inputArg;
  const requestedInput = onRestored ? scheduledInput.slice() : null;
  // A finite wait on a named event no other process holds is timed on the
  // guest clock and saved as data (lib/thread-manager.js waitSingle).
  if (threadManager) threadManager._guestClockNamedWaits = true;
  ctx.snapshot.register({
    id: 'run-loop', version: 1, owner: 'test/run.js', after: ['clock'],
    quiesce: () => scheduledInput.some(ev => ev.guardedTicket)
      ? require('./refusals').nonHermetic('control-lease', 'guarded input ticket pending: external control client lease / wall deadline') : null,
    live: () => hostYield(live.exports),
    save: () => {
      const state = { inputArg: onRestored ? savedInputArg : inputArg, scheduledInput };
      for (const k of LOOP) state[k] = live[k];
      state.stuck = STUCK.map(k => live[k]);
      return codec.encode(state, inputCodec);
    },
    restore: ({ json, blobs }, rctx) => {
      const s = codec.decode(json, blobs, inputCodec);
      if (onRestored || s.inputArg === inputArg) {
        scheduledInput.length = 0; scheduledInput.push(...s.scheduledInput);
        savedInputArg = s.inputArg;
      } else {
        const keep = scheduledInput.filter(ev => ev.batch >= rctx.batch);
        console.log(`[snapshot] --input differs from the saved run: ${scheduledInput.length - keep.length} ` +
          `event(s) before batch ${rctx.batch} dropped`);
        scheduledInput.length = 0; scheduledInput.push(...keep);
      }
      restored = {};
      for (const k of LOOP) restored[k] = s[k];
      STUCK.forEach((k, i) => { restored[k] = s.stuck[i]; });
    },
    digest: () => '',
    checkpoint: () => {
      const before = { scheduled: scheduledInput.slice(), savedInputArg, restored };
      return () => {
        scheduledInput.length = 0; scheduledInput.push(...before.scheduled);
        savedInputArg = before.savedInputArg; restored = before.restored;
      };
    },
  });
  const hooks = { beforeMemory: meta => {
    const before = threadManager._snapshotInstances;
    try { threadManager.snapshotCreateInstances(meta.instances); }
    catch (error) { threadManager._snapshotInstances = before; throw error; }
    return () => { threadManager._snapshotInstances = before; };
  } };
  const start = await snap.restoreAtStart(hooks);
  if (onRestored && snap.loading) {
    // Prove the actual saved queue/counters BEFORE replacing future input or
    // reapplying diagnostic policy. run-loop deliberately has an empty digest;
    // the production verifier compares its complete canonical save instead.
    live = restored;
    await onRestored({ snap, batch: start });
    if (savedInputArg !== inputArg) {
      const keep = requestedInput.filter(ev => ev.batch >= start);
      scheduledInput.length = 0; scheduledInput.push(...keep);
    }
    savedInputArg = inputArg;
  }
  let tops = 0;
  const loop = {
    start, restored, reload: null,
    top: (batch, state) => { live = state; tops++; return snap.atLoopTop(batch); },
  };
  // --snapshot-control: the --control commands (test/run.js executeControlCommand).
  // A save is a request the next quiet loop top takes. A load is restore over
  // BOOT, so it is admitted only while the loop is parked at its first top
  // (--frozen) with no guest batch run; the loop then continues at the saved
  // batch with the restored loop locals (loop.reload, read by run.js).
  if (snap.controlled) {
    ctx.snapshotControl = {
      save: path => {
        const s = snap.requestSave(path);
        return { queued: true, path, at: 'next quiet loop top' , index: snap.saves.indexOf(s) };
      },
      load: async path => {
        if (typeof path !== 'string' || !path) throw new Error('snapshot-load needs a path');
        if (snap.loading || loop.reload) throw new Error('snapshot-load: this run already restored a snapshot');
        if (tops !== 1) throw new Error('snapshot-load restores over boot: start the run --frozen and load before the first step');
        restored = null;
        const batch = await snap.restoreFrom(path, hooks);
        loop.reload = { start: batch, restored };
        return { loaded: path, batch };
      },
      status: () => snap.saves.map(s => ({ path: s.path, control: !!s.control, done: s.done,
        batch: s.savedAt === undefined ? null : s.savedAt, lastRefusal: s.lastReason })),
    };
  }
  return loop;
}

module.exports = { registerHostSnapshotParts, wireClocks, armRunLoop, runLoopInputCodec };
