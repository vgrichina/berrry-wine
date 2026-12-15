'use strict';

// Node-only synchronous event provider. State lives exclusively in the server
// worker; client workers transport requests while their callers are blocked.
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const CAPACITY = 16384;
const MAX_WAITS = 4096; // Pending AND retained terminal results, across sessions.
const SESSION_WAITS = 256;
const MAX_FINITE_MS = 0xfffffffe; // INFINITE (0xffffffff) is not supported.
// Includes failed constructors: their caller has no object to join. Existing
// synchronous callers may ignore shutdown's result; the CLI retirement barrier
// still owns the actual termination, including a rejected termination.
const retirements = new Set();
function retainRetirement(promise) {
  retirements.add(promise);
  promise.then(() => retirements.delete(promise), () => {});
  return promise;
}
async function settleRetirements() {
  const results = await Promise.allSettled([...retirements]);
  const errors = results.filter(r => r.status === 'rejected').map(r => r.reason);
  if (errors.length) throw new AggregateError(errors, 'Named event Worker retirement failed');
}

function fault(code, message = code) { return Object.assign(new Error(message), { code }); }
// Qualified caller-clock scope, not a portable Node epoch assumption. The
// audited Node/libuv pair reads Linux CLOCK_MONOTONIC without a process offset.
// See docs/reviews/named-event-caller-deadline-20261020.md. Other runtimes retain
// the authority-stamped API and explicitly fail the opt-in caller-entry API.
//
// The audit was of Node 24.18.1 / libuv 1.52.1, and the gate used to be that
// exact pair. That made every later 24.x patch release (CI's `node-version:
// 24`, this repo's darwin laptops on 24.21) unqualified, and the CLI's finite
// cross-process named wait -- which requires a caller entry -- threw
// ECLOCKSCOPE on all of them. What the audit relies on is unchanged across
// the 24 line: process.hrtime.bigint() returns the raw uv_hrtime() with no
// process-start subtraction, and libuv's precise hrtime is the system
// monotonic clock -- CLOCK_MONOTONIC on Linux (per time namespace), the
// boot-relative mach timebase on macOS (one per boot; macOS has no time
// namespaces). So the gate is now the audited major line from the audited
// release on, and a new major or libuv major still needs a fresh review.
// Why the floor is 24.18.1 and not 24.0.0: releases before the audited one
// were never source-reviewed, so they stay refused rather than assumed. The
// original exact pin (32876c259) was audit scope, not a measured difference:
// that review records no clock behaviour that changes within 24.x.
// test-named-event-caller-deadline.js (scope mode) pins both sides: later
// 24.x admitted; older 24.x, other majors and libuv below 1.52.1 refused.
function qualifiedRuntime() {
  const node = /^(\d+)\.(\d+)\.(\d+)$/.exec(process.versions.node || '');
  const uv = /^(\d+)\.(\d+)\.(\d+)$/.exec(process.versions.uv || '');
  if (!node || !uv) return false;
  const [nMaj, nMin, nPatch] = node.slice(1).map(Number);
  const [uMaj, uMin, uPatch] = uv.slice(1).map(Number);
  return nMaj === 24 && (nMin > 18 || (nMin === 18 && nPatch >= 1)) &&
    uMaj === 1 && (uMin > 52 || (uMin === 52 && uPatch >= 1));
}
let darwinBootSession;
function callerClockDomain() {
  if (!qualifiedRuntime()) throw fault('ECLOCKSCOPE');
  if (process.platform === 'darwin') {
    try {
      darwinBootSession ||= require('node:child_process').execFileSync('/usr/sbin/sysctl',
        ['-n', 'kern.bootsessionuuid'], { encoding: 'utf8', timeout: 5000 }).trim();
    } catch { throw fault('ECLOCKSCOPE'); }
    if (!/^[0-9A-Fa-f-]{36}$/.test(darwinBootSession)) throw fault('ECLOCKSCOPE');
    return `darwin-monotonic:${darwinBootSession}`;
  }
  if (process.platform !== 'linux') throw fault('ECLOCKSCOPE');
  try {
    const boot = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
    const namespace = fs.readlinkSync('/proc/thread-self/ns/time');
    if (!/^[0-9a-f-]{36}$/.test(boot) || !/^time:\[\d+\]$/.test(namespace)) throw fault('ECLOCKSCOPE');
    return `linux-monotonic:${boot}:${namespace}`;
  } catch { throw fault('ECLOCKSCOPE'); }
}
function finish(buffer, value) {
  const bytes = Buffer.from(JSON.stringify(value));
  const words = new Int32Array(buffer, 0, 2);
  new Uint8Array(buffer, 8).set(bytes);
  Atomics.store(words, 1, bytes.length);
  Atomics.store(words, 0, 1);
  Atomics.notify(words, 0);
}
function receive(buffer, timeoutMs) {
  const words = new Int32Array(buffer, 0, 2);
  if (Atomics.wait(words, 0, 0, timeoutMs) === 'timed-out') {
    throw fault('ETIMEDOUT', 'Authority deadline exceeded; operation outcome unknown; client is unusable');
  }
  const result = JSON.parse(Buffer.from(buffer, 8, Atomics.load(words, 1)).toString());
  if (result.error) throw fault(result.error);
  return result.value;
}
function deadline(value) {
  if (!Number.isInteger(value) || value < 1 || value > 60000) throw fault('EINVAL', 'timeoutMs must be 1..60000');
  return value;
}
function frames(socket, callback) {
  let pending = '';
  socket.setEncoding('utf8');
  socket.on('data', chunk => {
    pending += chunk;
    if (Buffer.byteLength(pending) > CAPACITY) return socket.destroy();
    let end;
    while ((end = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, end); pending = pending.slice(end + 1);
      try { callback(JSON.parse(line)); } catch { socket.destroy(); return; }
    }
  });
}

class NamedEventClient {
  constructor(endpoint, { timeoutMs = 3000 } = {}) {
    this.timeoutMs = deadline(timeoutMs);
    this.closed = false;
    this.worker = new Worker(__filename, { workerData: { role: 'client', endpoint } });
    // A dead bridge is surfaced by the bounded synchronous deadline, even if
    // this thread cannot dispatch its error event yet.
    this.worker.on('error', () => {});
    this.worker.unref();
    try { this._call({ op: 'hello' }); }
    catch (error) { this.closed = true; this._terminate(); throw error; }
  }
  _terminate() {
    if (!this.closing) this.closing = retainRetirement(this.worker.terminate());
    return this.closing;
  }
  _call(request) {
    if (this.closed) throw fault('ECLOSED');
    const buffer = new SharedArrayBuffer(CAPACITY + 8);
    try {
      this.worker.postMessage({ request, buffer });
      return receive(buffer, this.timeoutMs);
    } catch (error) {
      if (['ETIMEDOUT', 'ECONNECTION'].includes(error.code) || !error.code) {
        this.closed = true;
        this._terminate();
      }
      throw error;
    }
  }
  create(name, manualReset = false, initialState = false) {
    return this._call({ op: 'create', name, manualReset, initialState });
  }
  open(name) { return this._call({ op: 'open', name }); }
  set(handle) { return this._call({ op: 'set', handle }); }
  // Read-only: {manual, signaled, refs} (snapshot save; never changes state).
  peek(handle) { return this._call({ op: 'peek', handle }); }
  reset(handle) { return this._call({ op: 'reset', handle }); }
  acquire(handle) { return this._call({ op: 'acquire', handle }); }
  // Without options, only the authority interprets the stamp and its observation
  // starts the budget. Do not substitute a local performance.now()/hrtime epoch.
  // Opt-in starts at this method's first clock read, BEFORE transport. Stable
  // same-boot/time-namespace trusted local peers only. This does not register a
  // waiter: Set/Reset before registerWait's authority turn is not reserved.
  // The finite budget limits eligibility, not RPC return latency. A predeadline
  // assignment remains successful when its reply is observed after deadline.
  waitClock({ callerEntry = false } = {}) {
    const entry = process.hrtime.bigint();
    const callerClock = callerEntry ? { domain: callerClockDomain(), tick: entry.toString() } : undefined;
    const stamp = this._call({ op: 'waitClock', callerClock });
    // Old authorities ignore unknown request fields. Require acknowledgment,
    // never silently accept their later authority-entry timestamp as ours.
    if (callerEntry && (stamp?.callerClock?.domain !== callerClock.domain ||
        stamp?.callerClock?.tick !== callerClock.tick)) throw fault('ECLOCKSCOPE');
    return stamp;
  }
  // Validate an already captured host-entry sample; never sample again here.
  validateWaitClock(callerClock) {
    if (!callerClock || callerClock.domain !== callerClockDomain()) throw fault('ECLOCKSCOPE');
    if (typeof callerClock.tick !== 'string' || !/^[0-9]{1,24}$/.test(callerClock.tick)) throw fault('EINVAL');
    const stamp = this._call({ op: 'waitClock', callerClock });
    // Old authorities ignore unknown request fields. Require acknowledgment,
    // never silently accept their later authority-entry timestamp as ours.
    if ((stamp?.callerClock?.domain !== callerClock.domain ||
        stamp?.callerClock?.tick !== callerClock.tick)) throw fault('ECLOCKSCOPE');
    return stamp;
  }
  registerWait(handle, timeoutMs, clock) {
    return this._call({ op: 'registerWait', handle, timeoutMs, clock });
  }
  waitStatus(waitId) { return this._call({ op: 'waitStatus', waitId }); }
  cancelWait(waitId) { return this._call({ op: 'cancelWait', waitId }); }
  forgetWait(waitId) { return this._call({ op: 'forgetWait', waitId }); }
  close(handle) { return this._call({ op: 'close', handle }); }
  shutdown() {
    if (this.closed) return this._terminate();
    try { this._call({ op: 'shutdown' }); }
    finally { this.closed = true; this._terminate(); }
    return this.closing;
  }
}

class NamedEventAuthority {
  constructor({ timeoutMs = 3000 } = {}) {
    deadline(timeoutMs);
    this.directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-event-'));
    fs.chmodSync(this.directory, 0o700);
    this.endpoint = Object.freeze({ path: path.join(this.directory, 'socket'), token: randomUUID() });
    const buffer = new SharedArrayBuffer(CAPACITY + 8);
    this.worker = new Worker(__filename, { workerData: { role: 'authority', endpoint: this.endpoint, buffer } });
    this.worker.on('error', () => {});
    this.worker.unref();
    try { receive(buffer, timeoutMs); }
    catch (error) { void this.close(); throw error; }
  }
  // Private owner channel, separate from the bounded synchronous socket RPC.
  // Bulk state stays structured data; no socket/Promise is encoded in it.
  control(request, timeoutMs = 10000) {
    if (this.closing || this.controlFailed) return Promise.reject(fault('ECLOSED'));
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const cleanup = () => { clearTimeout(timer); this.worker.off('message', receive); this.worker.off('exit', exited); };
      const receive = message => {
        if (message?.id !== id) return;
        cleanup();
        if (message.error) reject(fault(message.error.code, message.error.message));
        else resolve(message.value);
      };
      const exited = () => { this.controlFailed = true; cleanup(); reject(fault('ECONNECTION')); };
      const timer = setTimeout(() => { this.controlFailed = true; cleanup(); reject(fault('ETIMEDOUT', 'Owner control outcome unknown')); }, deadline(timeoutMs));
      this.worker.on('message', receive); this.worker.once('exit', exited);
      try { this.worker.postMessage({ t: 'heap-control', id, request }); }
      catch (error) { cleanup(); reject(error); }
    });
  }
  // Await before removing an owner's namespace or starting a replacement.
  close() {
    if (!this.closing) this.closing = retainRetirement(this.worker.terminate().then(() => {
      fs.rmSync(this.directory, { recursive: true, force: true });
    }));
    return this.closing;
  }
  // Owner completion must not kill another active process's leases. Stop
  // accepting connections, drain existing sessions, then join our own Worker.
  // Explicit close() retains its transport-loss behavior for existing callers.
  retire() {
    // A pending Promise alone cannot keep Node alive. Retirement owns this
    // Worker until drain and termination settle, including external peers.
    if (!this.closing) this.worker.ref();
    if (!this.closing) this.closing = retainRetirement((async () => {
      if (this.worker.threadId === -1) throw new Error('Named event authority exited before retirement');
      await new Promise((resolve, reject) => {
        const done = message => { if (message?.t === 'drained') { cleanup(); resolve(); } };
        const failed = error => { cleanup(); reject(error); };
        const exited = code => failed(new Error(`Named event authority exited before drain (${code})`));
        const cleanup = () => { this.worker.off('message', done); this.worker.off('error', failed); this.worker.off('exit', exited); };
        this.worker.on('message', done); this.worker.once('error', failed); this.worker.once('exit', exited);
        try { this.worker.postMessage({ t: 'retire' }); } catch (error) { failed(error); }
      });
      await this.worker.terminate();
      fs.rmSync(this.directory, { recursive: true, force: true });
    })());
    return this.closing;
  }
}

function serve({ endpoint, buffer }) {
  const events = new Map();
  let sharedHeap;
  let heapScoped = false;
  const heapClients = new Map();
  let retiredHeapParticipant = false;
  let heapTransaction = null;
  let heapCensusRevision = 0;
  const external = message => { throw fault('ESHAREDHEAP_EXTERNAL', message); };
  function ownedCensus(sessions) {
    if (retiredHeapParticipant) external('A retired heap participant is outside the live ownership census');
    if (!Array.isArray(sessions) || new Set(sessions).size !== sessions.length) external('Invalid owned transport census');
    const active = [...heapClients.values()].filter(c => c.used || c.identity);
    if (active.some(c => !sessions.includes(c.session) || !c.identity || c.legacyUsed) ||
        sessions.some(s => !heapClients.has(s))) external('Heap has an unowned or unregistered participant');
    const rows = active.map(c => c.identity);
    if (!rows.length) external('Missing live heap participant');
    return rows;
  }
  parentPort.on('message', message => {
    if (message?.t !== 'heap-control') return;
    const { id, request: r } = message;
    try {
      let value;
      const { SharedHeap } = require('./shared-heap');
      if (r.op === 'export') {
        if (!sharedHeap) value = null;
        else {
          const identities = ownedCensus(r.sessions);
          value = heapScoped ? sharedHeap.exportState(identities) : sharedHeap.exportLegacyOwned(identities);
        }
      } else if (r.op === 'prepare') {
        if (heapTransaction) throw fault('EBUSY');
        const identities = ownedCensus(r.sessions);
        // Validate the OLD graph before allowing its replacement. A new
        // thread census must never relabel an old owner or waiter as owned.
        if (sharedHeap) {
          if (heapScoped) sharedHeap.exportState(identities);
          else sharedHeap.exportLegacyOwned(identities);
        }
        // Snapshot load runs after DLL initialization, which can populate the
        // owned bootstrap heap. Explicit replacement retains that heap for
        // rollback; the complete participant census and commit epoch checks
        // still apply. Other import callers retain the empty-target default.
        if (r.replace !== true && sharedHeap && (sharedHeap.top || sharedHeap.sections.size || sharedHeap.live.size || sharedHeap.free.length ||
            sharedHeap.nextSection !== 0xd6000000 || sharedHeap.bytes.some(b => b !== 0))) throw fault('ESHAREDHEAP_TARGET');
        const targets = r.targetIdentities === undefined ? identities : SharedHeap.validateIdentities(r.targetIdentities);
        if (targets.length !== identities.length || targets.some((p, i) =>
          p.process !== identities[i].process || p.session !== identities[i].session ||
          p.incarnation !== identities[i].incarnation)) throw fault('ESHAREDHEAP_IDENTITY');
        const candidate = new SharedHeap({ identities: targets });
        const token = candidate.prepareImport(r.state, { sourceIdentities: r.sourceIdentities,
          sourceGeneration: r.sourceGeneration, bindings: r.bindings,
          expectedEpoch: candidate.epoch, expectedGeneration: candidate.generation, replace: false });
        candidate.commitImport(token);
        value = randomUUID();
        heapTransaction = { id: value, candidate, previous: sharedHeap, previousScoped: heapScoped, sessions: r.sessions,
          epoch: sharedHeap?.epoch, generation: sharedHeap?.generation,
          revision: heapCensusRevision, identities, targets, installed: false };
      } else if (r.op === 'candidate') {
        if (heapTransaction?.id !== r.id) throw fault('ESHAREDHEAP_TRANSACTION');
        ownedCensus(heapTransaction.sessions);
        value = heapTransaction.candidate.exportState(heapTransaction.targets);
      } else if (r.op === 'commit') {
        if (heapTransaction?.id !== r.id || heapTransaction.installed) throw fault('ESHAREDHEAP_TRANSACTION');
        const identities = ownedCensus(heapTransaction.sessions);
        if (heapCensusRevision !== heapTransaction.revision ||
            JSON.stringify(identities) !== JSON.stringify(heapTransaction.identities) ||
            sharedHeap !== heapTransaction.previous || sharedHeap?.epoch !== heapTransaction.epoch ||
            sharedHeap?.generation !== heapTransaction.generation) throw fault('ESHAREDHEAP_STALE');
        for (const p of heapTransaction.targets) heapClients.get(p.session).identity = p;
        sharedHeap = heapTransaction.candidate; heapScoped = true; heapTransaction.installed = true; value = true;
      } else if (r.op === 'abort') {
        if (heapTransaction?.id !== r.id) throw fault('ESHAREDHEAP_TRANSACTION');
        if (heapTransaction.installed) {
          sharedHeap = heapTransaction.previous; heapScoped = heapTransaction.previousScoped;
          for (const p of heapTransaction.identities) {
            // A disconnected connection cannot be resurrected by rollback.
            const participant = heapClients.get(p.session);
            if (participant) participant.identity = p;
            else sharedHeap?.retireSections(p.process, 0, p.session);
          }
        }
        heapTransaction = null; value = true;
      } else if (r.op === 'finish') {
        if (heapTransaction?.id !== r.id || !heapTransaction.installed) throw fault('ESHAREDHEAP_TRANSACTION');
        heapTransaction = null; value = true;
      } else throw fault('EINVAL');
      parentPort.postMessage({ id, value });
    } catch (error) { parentPort.postMessage({ id, error: { code: error.code || 'EINVAL', message: error.message } }); }
  });
  const epoch = randomUUID();
  const origin = process.hrtime.bigint();
  const now = () => process.hrtime.bigint() - origin;
  const waits = new Set();
  // Terminal results hold no event/reference. Reset never visits these records.
  function settle(wait, state) {
    if (wait.state !== 'pending') return;
    wait.event.waits.delete(wait);
    wait.event = null;
    wait.state = state;
  }
  function expire(tick) {
    for (const wait of waits) {
      if (wait.state === 'pending' && tick >= wait.expires) settle(wait, 'timed-out');
    }
  }
  // Timer latency cannot authorize a late acquisition: every request also
  // expires records at its own serialization point before changing signals.
  setInterval(() => expire(now()), 100).unref();
  const server = net.createServer(socket => {
    const refs = new Map();
    const results = new Map();
    const heapSession = randomUUID();
    const heapProcesses = new Set();
    const participant = { session: heapSession, identity: null, used: false, legacyUsed: false };
    heapClients.set(heapSession, participant);
    let authenticated = false;
    let stopped = false;
    function release(handle) {
      const event = refs.get(handle);
      if (!event) throw fault('EBADHANDLE');
      for (const wait of results.values()) {
        if (wait.handle === handle) settle(wait, 'cancelled');
      }
      refs.delete(handle);
      if (--event.refs === 0) events.delete(event.name);
    }
    function cleanup() {
      heapCensusRevision++;
      for (const process of heapProcesses) sharedHeap?.retireSections(process, 0, heapSession);
      heapProcesses.clear();
      if (participant.used) retiredHeapParticipant = true;
      heapClients.delete(heapSession);
      for (const handle of refs.keys()) release(handle);
      for (const wait of results.values()) waits.delete(wait);
      results.clear();
    }
    socket.on('error', () => {});
    socket.on('close', cleanup);
    frames(socket, request => {
      let value;
      try {
        if (!request || typeof request !== 'object') throw fault('EINVAL');
        if (!authenticated) {
          if (request.token !== endpoint.token || request.op !== 'hello') throw fault('EAUTH');
          authenticated = true; value = true;
        } else {
          if (stopped) throw fault('ECLOSED');
          const tick = now();
          expire(tick);
          const { op, name, handle } = request;
          if (op === 'heapRegister') {
            if (heapTransaction) throw fault('EBUSY');
            // This declares actors for this connection only. The private owner
            // channel decides which connections belong to its process tree.
            const p = request.identity;
            if (!p || p.session !== heapSession) throw fault('ESHAREDHEAP_IDENTITY');
            require('./shared-heap').SharedHeap.validateIdentities([p]);
            if (participant.identity && (p.process !== participant.identity.process || p.incarnation !== participant.identity.incarnation)) throw fault('ESHAREDHEAP_IDENTITY');
            const before = participant.identity;
            participant.identity = p;
            try {
              if (heapScoped) sharedHeap.reconcileOwnedThreads([...heapClients.values()].filter(c => c.identity).map(c => c.identity));
            } catch (error) { participant.identity = before; throw error; }
            value = true;
            heapCensusRevision++;
          } else if (op === 'heapUnregister') {
            if (heapTransaction || heapScoped) throw fault('EBUSY');
            participant.identity = null; heapCensusRevision++; value = true;
          } else if (op === 'heapSession') {
            value = heapSession;
          } else if (op === 'heapPresence') {
            value = !!sharedHeap;
          } else if (op === 'sharedHeap') {
            if (heapTransaction) throw fault('EBUSY');
            const args = [request.action, request.a, request.b, request.c, request.d];
            if (!args.every(x => Number.isInteger(x) && x >= 0 && x <= 0xffffffff)) throw fault('EINVAL');
            // Lifecycle cleanup of an unused system heap has nothing to
            // release. Do not invent a heap/generation/actor for this no-op.
            if (request.action === 27 && !sharedHeap) value = { value: 0, error: 0 };
            else {
              if (!sharedHeap) sharedHeap = new (require('./shared-heap').SharedHeap)();
              participant.used = true;
              if (!participant.identity) participant.legacyUsed = true;
              let identity;
              if (participant.identity) {
                const p = participant.identity;
                const thread = p.threads.find(t => t.tid === request.actor?.tid && t.incarnation === request.actor?.incarnation);
                if (!thread) throw fault('ESHAREDHEAP_IDENTITY');
                identity = { process: p.process, session: p.session, processIncarnation: p.incarnation,
                  tid: thread.tid, tidIncarnation: thread.incarnation };
                heapProcesses.add(p.process);
              } else if (request.action >= 20 && request.action <= 27) {
                if (typeof request.processKey !== 'string' || !/^[0-9]+:[0-9]+$/.test(request.processKey)) throw fault('EINVAL');
                const process = request.processKey + ':' + request.d;
                heapProcesses.add(process);
                identity = { process, session: heapSession };
              }
              value = sharedHeap.call(...args, identity);
            }
          } else if (op === 'waitClock') {
            value = { epoch, tick: tick.toString() };
            if (request.callerClock !== undefined) {
              const clock = request.callerClock;
              if (!clock || clock.domain !== callerClockDomain()) throw fault('ECLOCKSCOPE');
              if (typeof clock.tick !== 'string' || !/^[0-9]{1,24}$/.test(clock.tick)) throw fault('EINVAL');
              const entry = BigInt(clock.tick) - origin;
              if (entry < 0n || entry > tick) throw fault('EINVAL');
              value = { epoch, tick: entry.toString(), callerClock: clock };
            }
          } else if (op === 'waitStatus' || op === 'cancelWait' || op === 'forgetWait') {
            const wait = results.get(request.waitId);
            if (!wait) throw fault('EBADWAIT');
            if (op === 'cancelWait') settle(wait, 'cancelled');
            if (op === 'forgetWait') {
              if (wait.state === 'pending') throw fault('EBUSY');
              results.delete(request.waitId); waits.delete(wait); value = true;
            } else value = { state: wait.state };
          } else if (op === 'create' || op === 'open') {
            if (typeof name !== 'string' || !name.length || name.includes('\0') || Buffer.byteLength(name) > 1024) throw fault('EINVAL');
            if (op === 'create' && (typeof request.manualReset !== 'boolean' || typeof request.initialState !== 'boolean')) throw fault('EINVAL');
            let event = events.get(name);
            const existed = !!event;
            if (!event && op === 'open') throw fault('ENOENT');
            if (refs.size >= 4096 || (!event && events.size >= 4096)) throw fault('ENOSPC');
            if (!event) {
              event = { name, generation: randomUUID(), manual: request.manualReset, signaled: request.initialState, refs: 0, waits: new Set() };
              events.set(name, event);
            }
            const id = randomUUID();
            refs.set(id, event); event.refs++;
            value = { handle: id, generation: event.generation, existed };
          } else if (op === 'shutdown') {
            cleanup(); stopped = true; value = true;
          } else {
            const event = refs.get(handle);
            if (!event) throw fault('EBADHANDLE');
            if (op === 'registerWait') {
              const { timeoutMs, clock } = request;
              if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_FINITE_MS ||
                  !clock || clock.epoch !== epoch || typeof clock.tick !== 'string' ||
                  !/^[0-9]{1,24}$/.test(clock.tick) || BigInt(clock.tick) > tick) throw fault('EINVAL');
              if (results.size >= SESSION_WAITS || waits.size >= MAX_WAITS) throw fault('ENOSPC');
              const waitId = randomUUID();
              const wait = { handle, event, state: 'pending', expires: BigInt(clock.tick) + BigInt(timeoutMs) * 1000000n };
              results.set(waitId, wait); waits.add(wait); event.waits.add(wait);
              if (tick >= wait.expires) settle(wait, 'timed-out');
              else if (event.signaled) {
                if (!event.manual) event.signaled = false;
                settle(wait, 'signaled');
              }
              value = { waitId, generation: event.generation, state: wait.state };
            } else if (op === 'set') {
              event.signaled = true;
              for (const wait of event.waits) {
                settle(wait, 'signaled');
                if (!event.manual) { event.signaled = false; break; }
              }
              value = true;
            }
            else if (op === 'reset') { event.signaled = false; value = true; }
            else if (op === 'peek') value = { manual: event.manual, signaled: event.signaled, refs: event.refs };
            else if (op === 'acquire') {
              value = event.signaled;
              if (value && !event.manual) event.signaled = false;
            } else if (op === 'close') { release(handle); value = true; }
            else throw fault('EINVAL');
          }
        }
        socket.write(JSON.stringify({ value }) + '\n');
      } catch (error) { socket.write(JSON.stringify({ error: error.code || 'EINVAL' }) + '\n'); }
    });
  });
  server.maxConnections = 128;
  parentPort.on('message', message => {
    if (message?.t === 'retire') server.close(() => parentPort.postMessage({ t: 'drained' }));
  });
  server.once('error', () => finish(buffer, { error: 'ECONNECTION' }));
  server.listen(endpoint.path, () => finish(buffer, { value: true }));
}

function bridge({ endpoint }) {
  let pending;
  let broken = false;
  const socket = net.createConnection(endpoint.path);
  function fail() {
    broken = true;
    if (pending) { finish(pending, { error: 'ECONNECTION' }); pending = null; }
  }
  socket.on('error', fail); socket.on('close', fail);
  frames(socket, response => {
    if (!pending) { socket.destroy(); return; }
    finish(pending, response); pending = null;
  });
  parentPort.on('message', ({ request, buffer }) => {
    if (broken) { finish(buffer, { error: 'ECONNECTION' }); return; }
    if (pending) { finish(buffer, { error: 'EBUSY' }); return; }
    pending = buffer;
    const payload = JSON.stringify({ ...request, token: endpoint.token });
    if (Buffer.byteLength(payload) > CAPACITY - 1) {
      finish(buffer, { error: 'EINVAL' }); pending = null; return;
    }
    socket.write(payload + '\n');
  });
}

if (!isMainThread && workerData?.role === 'authority') serve(workerData);
else if (!isMainThread && workerData?.role === 'client') bridge(workerData);

module.exports = { NamedEventAuthority, NamedEventClient, callerClockDomain, settleRetirements };
