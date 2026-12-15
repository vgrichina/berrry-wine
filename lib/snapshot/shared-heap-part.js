'use strict';
// Node session participant for the authority-owned Win98 heap. The runtime
// owns the client object and the manager records; serialized claims never
// discover a connection, process or thread.
const { randomUUID } = require('node:crypto');
const codec = require('./codec');
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const check = (ok, message) => { if (!ok) fail('ESHAREDHEAP_IDENTITY', message); };
const copy = value => { const e = codec.encode(value); return codec.decode(e.json, e.blobs); };

// Authority/session tokens change on load. Digest the entire state in its
// explicit process/thread bijection, including all bytes and CS actors. This
// does not omit any allocator or synchronization field.
function logicalState(state) {
  if (!state) return null;
  const image = copy(state);
  const process = new Map(image.identities.map((p, i) => [p.process, i]));
  const actor = a => {
    const i = process.get(a.process), p = image.identities[i];
    check(p && a.session === p.session && a.processIncarnation === p.incarnation, 'digest has a foreign actor');
    const t = p.threads.findIndex(t => t.tid === a.tid && t.incarnation === a.tidIncarnation);
    check(t >= 0, 'digest has a stale TID');
    return { process: i, thread: t, tid: a.tid };
  };
  image.sections = image.sections.map(s => ({ ...s, process: process.get(s.process),
    creator: { process: process.get(s.creator.process) },
    owner: s.owner && { ...actor(s.owner), granted: s.owner.granted }, waiters: s.waiters.map(actor) }));
  image.identities = image.identities.map((p, i) => ({ process: i, threads: p.threads.map(t => t.tid) }));
  return image;
}

// Snapshot round trips mint fresh physical authority identities. Compare the
// complete envelope under the same checked bijection as the runtime digest;
// allocator fields, every backing byte and holder handles remain significant.
function logicalSnapshotState(saved) {
  if (!saved.state) return copy(saved);
  const image = copy(saved), scope = image.state.identities;
  check(scope.length === 1 && codec.digest(scope) === codec.digest(image.sourceIdentities),
    'round-trip source census differs');
  check(image.sourceGeneration === image.state.generation, 'round-trip generation differs');
  const threads = scope[0].threads;
  check(image.holders.length === threads.length &&
    new Set(threads.map(t => t.tid)).size === threads.length &&
    new Set(threads.map(t => t.incarnation)).size === threads.length &&
    new Set(image.holders.map(h => h.handle)).size === threads.length &&
    image.holders.every((h, i) => h.tid === threads[i].tid && h.incarnation === threads[i].incarnation),
  'round-trip holder census differs');
  const processActor = a => {
    const i = scope.findIndex(p => p.process === a.process), p = scope[i];
    check(p && a.session === p.session && a.processIncarnation === p.incarnation,
      'round-trip has a foreign process actor');
    return { ...a, process: i, session: i, processIncarnation: i };
  };
  const threadActor = a => {
    const mapped = processActor(a), p = scope[mapped.process];
    const i = p.threads.findIndex(t => t.tid === a.tid && t.incarnation === a.tidIncarnation);
    check(i >= 0, 'round-trip has a stale thread actor');
    return { ...mapped, tidIncarnation: i };
  };
  image.state.sections = image.state.sections.map(s => {
    check(s.process === s.creator.process, 'round-trip section creator differs');
    const creator = processActor(s.creator);
    return { ...s, process: creator.process, creator,
      owner: s.owner && threadActor(s.owner), waiters: s.waiters.map(threadActor) };
  });
  image.state.identities = scope.map((p, i) => ({ ...p, process: i, session: i, incarnation: i,
    threads: p.threads.map((t, j) => ({ ...t, incarnation: j })) }));
  image.sourceIdentities = copy(image.state.identities);
  image.holders = image.holders.map((h, i) => ({ ...h, incarnation: i }));
  return image;
}

// VERIFY validates both full heap graphs with the production importer before
// accepting their logical equality. The complete mapping is evidence, never
// a set of fields to ignore. Reusing an old physical session is an error.
function compareSnapshotStates(saved, restored) {
  const left = logicalSnapshotState(saved), right = logicalSnapshotState(restored);
  if (!saved.state || !restored.state) return { equal: codec.digest(left) === codec.digest(right), mapping: [] };
  const { SharedHeap } = require('../shared-heap');
  const validate = (a, b) => {
    const target = new SharedHeap({ identities: b.state.identities });
    const bindings = a.state.identities.map((p, i) => ({ sourceProcess: p.process,
      targetProcess: b.state.identities[i].process, threads: p.threads.map((t, j) => ({
        sourceTid: t.tid, sourceIncarnation: t.incarnation,
        targetTid: b.state.identities[i].threads[j].tid,
        targetIncarnation: b.state.identities[i].threads[j].incarnation })) }));
    target.prepareImport(a.state, { sourceIdentities: a.sourceIdentities, sourceGeneration: a.sourceGeneration,
      bindings, expectedEpoch: target.epoch, expectedGeneration: target.generation, replace: false });
  };
  validate(saved, restored); validate(restored, saved);
  const old = saved.state.identities[0], fresh = restored.state.identities[0];
  check(old.threads.length === fresh.threads.length && fresh.threads.every(t =>
    old.threads.every(u => u.incarnation !== t.incarnation)), 'round-trip reused a physical thread incarnation');
  return { equal: codec.digest(left) === codec.digest(right), mapping: [{ source: copy(old), target: copy(fresh),
    holders: saved.holders.map((h, i) => ({ source: h, target: restored.holders[i] })) }] };
}

function createHeapParticipant(manager, access) {
  let processIncarnation = randomUUID(), births = new Map(), started = false, client, session;
  let cached = null, pending = null, nativeEnabled = false;
  const records = (m = manager) => {
    const rows = [{ handle: null, tid: m._mainThreadState.win32Tid, state: m._mainThreadState }];
    const seen = new Set();
    for (const [handle, t] of [...m.threads, ...(m._pendingThreads || []).map(t => [t.handle, t])]) {
      if (seen.has(handle) || t.isMain) continue;
      seen.add(handle);
      rows.push({ handle, tid: t.tid + 1, state: t });
    }
    check(new Set(rows.map(r => r.tid)).size === rows.length, 'duplicate live manager TID');
    return rows;
  };
  const connection = () => {
    if (!client) { client = access.client(); session = client._call({ op: 'heapSession' }); }
    return client;
  };
  const identity = (rows = records(), map = births) => {
    connection();
    const processId = manager.mainInstance.exports.get_process_id();
    check(Number.isInteger(processId) && processId > 0, 'manager has no guest process identity');
    return { process: access.processKey() + ':' + processId, session, incarnation: processIncarnation,
      threads: rows.map(r => {
        if (!map.has(r.handle)) map.set(r.handle, randomUUID());
        return { tid: r.tid, incarnation: map.get(r.handle) };
      }) };
  };
  let registered = '';
  const registerIdentity = p => {
    const next = JSON.stringify(p);
    if (registered !== next) { connection()._call({ op: 'heapRegister', identity: p }); registered = next; }
  };
  const exportNow = async () => {
    connection();
    const owner = access.owner();
    // An inherited authority is external to this owner. There is deliberately
    // no fabricated named-event refusal here; policy is separate from safety.
    if (!owner) {
      if (started || client._call({ op: 'heapPresence' })) fail('ESHAREDHEAP_EXTERNAL', 'No owned authority for heap snapshot');
      return null;
    }
    if (started) registerIdentity(identity());
    return owner.control({ op: 'export', sessions: started ? [session] : [] });
  };
  const issue = (pid, tid, action, a, b, c, d, retirement = false) => {
    check(pid === manager.mainInstance.exports.get_process_id(), 'heap caller process differs from manager');
    // Every import context follows its actual instance, including scheduler
    // polls outside a guest slice. A CS argument cannot select another actor.
    if (retirement && action === 27 && (b >>> 0) !== tid) {
      const retiring = records().find(r => r.tid === (b >>> 0));
      check(retiring?.state.state === 'exited' && retiring.state._exitCleanup?.running,
        'retirement target is not in the manager lifecycle transition');
      tid = retiring.tid;
    }
    if (action >= 20 && action <= 27) check((b >>> 0) === tid, 'CS TID differs from its owned import instance');
    check(records().some(r => r.tid === tid), 'heap caller is absent from manager lifecycle');
    // Validate the issuing actor before opening/registering the authority or
    // changing any owner/heap bytes. Unused retirement must remain a no-op.
    if (action === 27 && !started && !connection()._call({ op: 'heapPresence' })) return { value: 0, error: 0 };
    const p = identity();
    const thread = p.threads.find(t => t.tid === tid);
    check(thread, 'heap caller is absent from manager lifecycle');
    registerIdentity(p);
    started = true;
    return connection()._call({ op: 'sharedHeap', action: action >>> 0, a: a >>> 0, b: b >>> 0,
      c: c >>> 0, d: d >>> 0, actor: thread });
  };
  const operation = (pid, actorExports, action, a, b, c, d) =>
    issue(pid, actorExports?.get_current_thread_id(), action, a, b, c, d, true);
  const nativeOperation = (link, endpoint, action, a, b, c, d) => {
    const backend = manager.workerBackend, slot = link.slot;
    check(backend && !backend._stopped && !link._stopped && !link._stopping && !link._transportFailure,
      'native heap Worker retired');
    const row = records().find(r => r.state.link === link ||
      backend._startingLinks.has(link) && manager._pendingThreads.includes(r.state) &&
        backend.slotTid.get(slot) === r.state.tid);
    check(row && (backend.threadLinks.get(slot) === link || backend._startingLinks.has(link)),
      'native heap Worker is outside manager ownership');
    const actor = link._heapImportContext.read(action, endpoint);
    check(actor.tid === row.tid, 'native heap current TID differs from owned manager record');
    const RPC = require('../guest-rpc'), writers = RPC.writerSessionView(manager.memory), W = RPC.WRITER;
    const base = require('../region-map.generated').BASE.WRITER_SESSION;
    const index = (actor.row - base) / 4;
    const custody = Number.isInteger(index) && index >= W.ROW && index < W.RECORD
      ? Atomics.load(writers, index + 3) : 0;
    check(actor.base === base && Number.isInteger(index) && index >= W.ROW && index < W.RECORD &&
      (index - W.ROW) % W.ROW_WORDS === 0 && actor.cpu > 0 &&
      Atomics.load(writers, index) === actor.cpu && Atomics.load(writers, index + 1) === endpoint &&
      (custody === 2 || custody === 6) && Atomics.load(writers, index + 4) === slot,
      'native heap physical CPU registration differs from owned endpoint');
    return issue(actor.pid, actor.tid, action, a, b, c, d);
  };
  function register(registry) {
    nativeEnabled = registry.sharedHeapImportContexts === true;
    registry.register({ id: 'shared-heap', version: 1, after: ['threads'], owner: 'lib/snapshot/shared-heap-part.js',
      settle: async () => { cached = await exportNow(); },
      save: () => codec.encode({ state: cached, sourceGeneration: cached?.generation ?? null,
        sourceIdentities: cached ? copy(cached.identities) : [], holders: cached ? records().map(r =>
        ({ handle: r.handle, tid: r.tid, incarnation: births.get(r.handle) })) : [] }),
      digest: () => codec.digest(logicalState(pending ? pending.image : cached)),
      restore: () => {}, // The isolated authority candidate is a transaction participant.
      needsTransaction: chunk => !!codec.decode(chunk.json, chunk.blobs).state,
      prepareRestore: async (chunk, ctx) => {
        const saved = codec.decode(chunk.json, chunk.blobs);
        if (!saved.state) return null;
        check(!(ctx.meta.tree || []).length,
          'Heap restore needs cooperative single-process identity preparation; Worker/tree adoption is not implemented');
        const before = { births: new Map(births), cached, started, registered };
        connection();
        const owner = access.owner();
        check(owner, 'Heap restore cannot replace an external authority');
        const threadsChunk = ctx.host.find(p => p.id === 'threads');
        const imported = codec.decode(threadsChunk.json, threadsChunk.blobs, { classes: { ThreadManager: manager.constructor } });
        const rows = records(imported);
        const native = ctx.meta.workers?.workers || [];
        if (ctx.meta.workers) {
          // Bounded owned process: main TID1 plus native TID2, optionally TID3.
          // Each descriptor names exactly one prepared scheduler record. Slot
          // uniqueness alone cannot reject duplicated or crossed logical TIDs.
          check(nativeEnabled && manager.workerBackend && (native.length === 1 || native.length === 2) &&
            rows.length === native.length + 1 && rows[0].tid === 1 &&
            rows.slice(1).every((row, i) => row.tid === i + 2 && row.state.state === 'active') &&
            native.every((w, i) => {
              const row = rows.find(r => r.tid === w.tid + 1);
              return row && row.handle !== null && row.state.tid === w.tid &&
                imported._slotToHandle.get(w.slot) === row.handle &&
                native.findIndex(other => other.tid === w.tid) === i &&
                native.findIndex(other => other.slot === w.slot) === i;
            }) &&
            ctx.meta.instances.length === 1 && ctx.meta.instances[0].kind === 'main',
          'Heap native restore needs a bijection for owned native TID2/TID3 descriptors');
        }
        check(saved.state.identities.length === 1 && rows.length === saved.holders.length, 'incomplete process/thread census');
        check(rows.every((r, i) => r.handle === saved.holders[i].handle && r.tid === saved.holders[i].tid), 'saved holders differ from prepared manager graph');
        const source = saved.state.identities[0];
        check(source.threads.length === rows.length && source.threads.every((t, i) =>
          t.tid === saved.holders[i].tid && t.incarnation === saved.holders[i].incarnation), 'source incarnation graph differs');
        const coop = ctx.meta.instances.filter(r => r.kind === 'coop').map(r => r.tid);
        check(coop.every(tid => rows.some(r => r.handle !== null && r.tid === tid + 1)), 'instance is outside the prepared thread graph');
        const nextBirths = new Map(rows.map(r => [r.handle, randomUUID()]));
        const fresh = identity(rows, nextBirths);
        // Register only the actual boot graph. New thread incarnations belong
        // to the isolated candidate until the authority commits both together.
        registerIdentity(identity());
        const undoRegistration = () => {
          if (before.registered) connection()._call({ op: 'heapRegister', identity: JSON.parse(before.registered) });
          else connection()._call({ op: 'heapUnregister' });
          births = before.births; cached = before.cached; started = before.started; registered = before.registered;
        };
        let id;
        try {
          id = await owner.control({ op: 'prepare', sessions: [session], state: saved.state, replace: true,
            targetIdentities: [fresh],
            sourceIdentities: saved.sourceIdentities, sourceGeneration: saved.sourceGeneration,
            bindings: [{ sourceProcess: source.process, targetProcess: fresh.process,
              threads: source.threads.map((t, i) => ({ sourceTid: t.tid, sourceIncarnation: t.incarnation,
                targetTid: fresh.threads[i].tid, targetIncarnation: fresh.threads[i].incarnation })) }] });
          const image = await owner.control({ op: 'candidate', id });
          pending = { id, image };
        } catch (error) {
          if (id) await owner.control({ op: 'abort', id });
          undoRegistration();
          throw error;
        }
        return {
          commit: async () => {
            check(records().every((r, i) => r.handle === rows[i]?.handle && r.tid === rows[i]?.tid) && records().length === rows.length,
              'restored manager differs from prepared identities');
            for (const w of native) {
              const row = records().find(r => r.tid === w.tid + 1);
              const backend = manager.workerBackend, link = backend.threadLinks.get(w.slot);
              check(row?.state.link === link && backend.slotTid.get(w.slot) === w.tid && link?._heapImportContext &&
                !link._stopped && !link._stopping && !link._transportFailure,
              'heap native adoption is outside restored manager ownership');
              // Ask only the newly owned physical link. Serialized identities
              // and optional callExport fields cannot authenticate an actor.
              const ex = await link.readExports(['get_current_thread_id', 'get_process_id',
                'writer_cpu_id', 'writer_cpu_row', 'writer_session_base']);
              const RPC = require('../guest-rpc'), view = RPC.writerSessionView(manager.memory), W = RPC.WRITER;
              const base = require('../region-map.generated').BASE.WRITER_SESSION;
              const at = (ex.writer_cpu_row - base) / 4;
              check(ex.get_current_thread_id === row.tid && ex.get_process_id === manager.mainInstance.exports.get_process_id() &&
                ex.writer_session_base === base && Number.isInteger(at) && at >= W.ROW && at < W.RECORD &&
                (at - W.ROW) % W.ROW_WORDS === 0 && ex.writer_cpu_id > 0 &&
                Atomics.load(view, at) === ex.writer_cpu_id && Atomics.load(view, at + 1) === link.endpointIdentity &&
                Atomics.load(view, at + 3) === 2 && Atomics.load(view, at + 4) === w.slot,
              'heap native adopted instance differs from its new physical registration');
            }
            await owner.control({ op: 'commit', id });
            births = nextBirths; cached = pending.image; started = true; registered = JSON.stringify(fresh);
          },
          rollback: async () => {
            await owner.control({ op: 'abort', id });
            undoRegistration(); pending = null;
          },
          finish: async () => { await owner.control({ op: 'finish', id }); pending = null; },
        };
      },
    });
  }
  return { operation, nativeOperation, register, get nativeEnabled() { return nativeEnabled; } };
}
module.exports = { createHeapParticipant, logicalState, logicalSnapshotState, compareSnapshotStates };
