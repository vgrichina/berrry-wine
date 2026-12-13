'use strict';

// Node desktop for related CLI OS processes. Only the authority owns the
// directory; bridges keep synchronous host imports independent of the guest
// event loop. Entries describe real USER rows, never shadow renderer windows.
const { Worker, isMainThread, workerData, parentPort, threadId } = require('node:worker_threads');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { OwnedComAuthority } = require('./com-owned-channel');
const { dispatchCom } = require('./com-owned-transport');
const ENV = 'WINE_PROCESS_DESKTOP';
const OBSERVE_ENV = 'WINE_PROCESS_DESKTOP_OBSERVE';
const CLAIM_ENV = 'WINE_PROCESS_DESKTOP_CLAIM';
// One identity, first error and exit slot, then a rotating phase history.
// Files are worker-local so they remain readable while main is in Atomics.wait.
const TRACE_SLOT = 4096, TRACE_HISTORY = 128, TRACE_SLOTS = TRACE_HISTORY + 3;
const OPS = ['hello', 'retire', 'publish', 'snapshot', 'poll', 'post', 'activate', 'foreground', 'foreground-query', 'com'];
function observation(directory, role, token) {
  if (!directory) return null;
  const file = path.join(directory, `desktop-${process.pid}-${threadId}-${randomUUID()}.trace`);
  const fd = fs.openSync(file, 'wx', 0o600);
  fs.ftruncateSync(fd, TRACE_SLOT * TRACE_SLOTS);
  let serial = 0, firstError = false;
  // Diagnostics must not put filesystem latency in the synchronous desktop
  // round trip. Keep at most an in-flight and a latest record per fixed slot;
  // a slow sink coalesces history instead of blocking IPC or growing a queue.
  const queued = new Map(), active = new Set(), drained = [];
  let closing = false, closed = false;
  const settle = () => {
    if (!queued.size && !active.size) for (const resolve of drained.splice(0)) resolve();
  };
  const pump = index => {
    if (active.has(index) || !queued.has(index)) return;
    const bytes = queued.get(index); queued.delete(index); active.add(index);
    const done = () => { active.delete(index); pump(index); settle(); };
    const part = offset => {
      try {
        fs.write(fd, bytes, offset, bytes.length - offset, index * TRACE_SLOT + offset, (error, n) => {
          if (error || !n) return done();
          if (offset + n < bytes.length) part(offset + n);
          else done();
        });
      } catch { done(); /* Diagnostic I/O cannot alter an operation. */ }
    };
    part(0);
  };
  const flush = () => !queued.size && !active.size ? Promise.resolve()
    : new Promise(resolve => drained.push(resolve));
  const write = (phase, fields = {}, terminal = false) => {
    try {
      if (closing || closed) return;
      if (phase === 'error' && firstError) return;
      const index = phase === 'identity' ? 0 : phase === 'error' ? 1 : phase === 'exit' ? 2
        : 3 + serial % TRACE_HISTORY;
      const record = { serial: ++serial, phase, ns: process.hrtime.bigint().toString(),
        pid: process.pid, threadId, role, ...fields };
      const bytes = Buffer.alloc(TRACE_SLOT);
      // Redact the namespace credential even if an exception contains it.
      let json = JSON.stringify(record);
      if (token) json = json.split(token).join('[redacted]');
      if (Buffer.byteLength(json) >= TRACE_SLOT - 66) {
        json = JSON.stringify({ ...record, stack: String(record.stack || '').slice(0, 1600), truncated: true });
        if (token) json = json.split(token).join('[redacted]');
      }
      if (Buffer.byteLength(json) >= TRACE_SLOT - 66) return;
      const checksum = createHash('sha256').update(json).digest('hex');
      bytes.write(json + '\n' + checksum);
      // Node's fatal/exit hooks cannot drain asynchronous work. Only those
      // terminal hooks use a synchronous reserved slot, after IPC has ceased.
      if (terminal) fs.writeSync(fd, bytes, 0, bytes.length, index * TRACE_SLOT);
      else { queued.set(index, bytes); pump(index); }
      if (phase === 'error') firstError = true;
    } catch { /* Diagnostic I/O cannot acknowledge or alter a desktop operation. */ }
  };
  let osTid = null;
  try { osTid = Number(fs.readFileSync('/proc/thread-self/stat', 'utf8').split(' ')[0]); } catch {}
  // Do not serialize execArgv/NODE_OPTIONS: either can contain credentials.
  const digest = s => createHash('sha256').update(s).digest('hex');
  const preloads = [];
  for (const name of Object.keys(require.cache)) {
    try {
      const size = fs.statSync(name).size;
      preloads.push({ path: name.slice(0, 200), size,
        sha256: size <= 1024 * 1024 ? digest(fs.readFileSync(name)) : null });
    } catch {}
    if (preloads.length === 8) break;
  }
  write('identity', { osTid, node: process.version, execArgvSha256: digest(JSON.stringify(process.execArgv)),
    nodeOptionsSha256: digest(process.env.NODE_OPTIONS || ''), preloads });
  let closePromise;
  return { write, flush, close: () => closePromise ||= (async () => {
    closing = true;
    await flush();
    closed = true;
    await new Promise(resolve => fs.close(fd, () => resolve()));
  })() };
}
function requestIdentity(request) {
  const id = request?.desktopObservation;
  if (!id || typeof id.client !== 'string' || !/^[a-f0-9-]{36}$/.test(id.client) ||
      !Number.isSafeInteger(id.seq)) return {};
  return { client: id.client, seq: id.seq, op: OPS.includes(request.op) ? request.op : 'unknown' };
}
function readProcessDesktopObservations(directory) {
  const records = [];
  for (const name of fs.readdirSync(directory).filter(n => /^desktop-.*\.trace$/.test(n))) {
    const bytes = fs.readFileSync(path.join(directory, name));
    for (let i = 0; i < Math.min(bytes.length, TRACE_SLOT * TRACE_SLOTS); i += TRACE_SLOT) {
      const [slot, checksum] = bytes.subarray(i, i + TRACE_SLOT).toString().split('\0')[0].split('\n');
      if (!slot || checksum !== createHash('sha256').update(slot).digest('hex')) continue;
      try { records.push(JSON.parse(slot)); } catch { /* concurrent/torn slot; never evidence of absence */ }
    }
  }
  return records.sort((a, b) => BigInt(a.ns) < BigInt(b.ns) ? -1 : BigInt(a.ns) > BigInt(b.ns) ? 1 : 0);
}
const CAPACITY = 1024 * 1024;
const TIMEOUT = 3000;
const WS_VISIBLE = 1 << 28;
const WS_DISABLED = 1 << 27;
const fault = code => Object.assign(new Error(`Process desktop: ${code}`), { code });
function finish(buffer, response, trace, id) {
  let bytes = Buffer.from(JSON.stringify(response));
  if (bytes.length > CAPACITY) bytes = Buffer.from('{"error":"ENOSPC"}');
  new Uint8Array(buffer, 8).set(bytes);
  const words = new Int32Array(buffer, 0, 2);
  Atomics.store(words, 1, bytes.length);
  Atomics.store(words, 0, 1);
  Atomics.notify(words, 0);
  trace?.write('shared-notification', id);
}
function receive(buffer) {
  const words = new Int32Array(buffer, 0, 2);
  const deadline = performance.now() + TIMEOUT;
  // A previous reply may store ready=1, then notify after its caller has
  // consumed it and reset ready=0 for this request. Notification alone does
  // not establish completion; recheck the predicate without extending time.
  while (Atomics.load(words, 0) === 0) {
    const remaining = deadline - performance.now();
    if (remaining <= 0 || Atomics.wait(words, 0, 0, remaining) === 'timed-out')
      throw fault('ETIMEDOUT');
  }
  const response = JSON.parse(Buffer.from(buffer, 8, Atomics.load(words, 1)).toString());
  if (response.error) throw fault(response.error);
  return response.value;
}
function frames(socket, callback) {
  let pending = '';
  socket.setEncoding('utf8');
  socket.on('data', chunk => {
    pending += chunk;
    if (Buffer.byteLength(pending) > CAPACITY) return socket.destroy();
    let at;
    while ((at = pending.indexOf('\n')) >= 0) {
      const line = pending.slice(0, at); pending = pending.slice(at + 1);
      try { callback(JSON.parse(line)); } catch { socket.destroy(); return; }
    }
  });
}

function serve({ endpoint, buffer }, trace) {
  const com = new OwnedComAuthority();
  const sessions = new Set();
  let serial = 0, order = 0, foreground = null;
  const live = row => {
    for (const s of sessions) if (!s.retired && s.id === row.session &&
      s.windows.get(row.hwnd)?.generation === row.generation) return true;
    return false;
  };
  const locate = hwnd => {
    for (const s of sessions) {
      const row = s.windows.get(hwnd >>> 0);
      if (!s.retired && row) return { s, row };
    }
    return null;
  };
  // Change signals. A client polls the authority only after it was told its
  // queue grew, and publishes its rows every poll only while another live
  // session can read them; these unsolicited frames are what tell it. They
  // carry no USER state, so a lost or late one costs latency, never a row.
  const notify = (s, frame) => {
    if (s.retired || !s.socket || s.socket.destroyed) return;
    try { s.socket.write(frame); } catch { /* a closing peer retires on 'close' */ }
  };
  const announcePeers = () => {
    let peers = 0;
    // A reserved session (snapshot process tree, op 'reserve') has no
    // process behind it until its child says hello.
    for (const s of sessions) if (!s.retired && s.socket) peers++;
    const frame = JSON.stringify({ notify: 'peers', peers }) + '\n';
    for (const s of sessions) notify(s, frame);
  };
  // Never recycle a process identity or its HWND range in a namespace. The
  // session id names a session inside this authenticated namespace (every
  // client can list them through 'snapshot'); it is not a credential, and a
  // serial makes it the same in a restored namespace.
  const sessionId = n => `session-${n}`;
  // Cross-process SendMessage: one row per sender thread, FIFO per receiver.
  // { id, from, fromTid, to, hwnd, generation, msg, wParam, lParam,
  //   state: 'queued' | 'taken' | 'done', result, lastError }
  const sends = new Map();
  let sendSerial = 0;
  const reserve = socket => {
    if (++serial > 0x7ffe) throw fault('ENOSPC');
    const s = { id: sessionId(serial), serial, processId: 996 + serial * 4, hwndBase: serial * 0x10000 + 1,
      windows: new Map(), queue: [], retired: false, socket };
    s.com = com.connect(s.id);
    return s;
  };
  // Snapshot (docs/snapshot.md, part `desktop`): the whole namespace, which
  // only the root of a process tree owns. Sessions are named by serial; the
  // namespace credential in a queued request is not state.
  const snapshotAll = self => {
    const bySerial = new Map([...sessions].map(s => [s.id, s.serial]));
    const fg = foreground && live(foreground) ? foreground : null;
    // Cross-process COM is data like the rest (OwnedComAuthority.snapshotState).
    return { serial, order, com: com.snapshotState(),
      sendSerial, sends: [...sends.values()].map(x => ({ ...x, from: x.from.serial,
        to: x.to && !x.to.retired ? x.to.serial : null })),
      foreground: fg ? { serial: bySerial.get(fg.session), hwnd: fg.hwnd } : null,
      // A retired session holds nothing and is gone once its socket closes.
      sessions: [...sessions].filter(s => !s.retired).sort((a, b) => a.serial - b.serial).map(s => ({
        serial: s.serial, self: s === self, bound: !!s.socket,
        rows: [...s.windows.values()].map(r => { const o = { ...r }; delete o.session; delete o.processId; return o; }),
        queue: s.queue.map(m => {
          const o = { ...m, session: bySerial.get(m.session) };
          delete o.token; delete o.desktopObservation; return o;
        }),
      })) };
  };
  const restoreAll = (self, state) => {
    for (const s of [...sessions]) if (s !== self) { if (!s.retired) com.disconnect(s.com); sessions.delete(s); }
    const byId = new Map();
    for (const saved of state.sessions) {
      let s;
      if (saved.self) {
        if (self.serial !== saved.serial) throw fault('EINVAL');
        s = self;
      } else {
        // Re-forked later (lib/snapshot/process-tree.js); it claims this.
        s = { id: sessionId(saved.serial), serial: saved.serial, processId: 996 + saved.serial * 4,
          hwndBase: saved.serial * 0x10000 + 1, windows: new Map(), queue: [], retired: false, socket: null };
        s.com = com.connect(s.id);
        sessions.add(s);
      }
      byId.set(saved.serial, s);
    }
    for (const saved of state.sessions) {
      const s = byId.get(saved.serial);
      s.windows = new Map(saved.rows.map(r => [r.hwnd, { ...r, session: s.id, processId: s.processId }]));
    }
    for (const saved of state.sessions) {
      byId.get(saved.serial).queue = saved.queue.map(m => ({ ...m, session: byId.get(m.session)?.id }));
    }
    if (state.com) com.restoreState(state.com);
    sends.clear(); sendSerial = state.sendSerial || 0;
    for (const x of state.sends || []) {
      const from = byId.get(x.from);
      if (from) sends.set(x.id, { ...x, from, to: x.to === null ? null : byId.get(x.to) || null });
    }
    serial = state.serial; order = state.order;
    foreground = state.foreground ? byId.get(state.foreground.serial)?.windows.get(state.foreground.hwnd) || null : null;
  };
  const server = net.createServer(socket => {
    let session;
    const retire = () => {
      if (!session) return;
      const announce = !session.retired;
      if (!session.retired) com.disconnect(session.com);
      session.retired = true; session.windows.clear(); session.queue.length = 0;
      for (const x of [...sends.values()]) {
        if (x.from === session) sends.delete(x.id);
        else if (x.to === session && x.state !== 'done') Object.assign(x, { state: 'done', result: 0, lastError: 1400 });
      }
      if (foreground && !live(foreground)) foreground = null;
      if (announce) announcePeers();
    };
    socket.on('error', () => {});
    socket.on('close', () => { retire(); sessions.delete(session); });
    frames(socket, request => {
      const id = requestIdentity(request);
      trace?.write('authority-receipt', { ...id, ...(request.op === 'poll' ?
        { limit: request.limit | 0, queueBefore: session?.queue.length ?? 0 } : {}) });
      let value;
      try {
        if (!session) {
          if (request.op !== 'hello' || request.token !== endpoint.token) throw fault('EAUTH');
          if (request.claim) {
            // A snapshot tree child takes the identity its parent reserved
            // for it (or a restored one): the same process id and HWND range
            // in every run, whatever order the children's hellos arrive in.
            session = [...sessions].find(s => s.serial === request.claim && !s.socket && !s.retired);
            if (!session) throw fault('EAUTH');
            session.socket = socket;
          } else {
            session = reserve(socket);
            sessions.add(session);
          }
          value = { processId: session.processId, hwndBase: session.hwndBase, session: session.id };
          announcePeers();
        } else if (request.op === 'reserve') {
          const reserved = reserve(null);
          sessions.add(reserved);
          value = reserved.serial;
        } else if (request.op === 'retire') { retire(); value = true; }
        else if (request.op === 'publish') {
          if (session.retired) throw fault('ECLOSED');
          if (!Array.isArray(request.rows) || request.rows.length > 4096) throw fault('EINVAL');
          const next = new Map();
          for (const input of request.rows) {
            if (!Number.isInteger(input.hwnd) || input.hwnd < session.hwndBase ||
                input.hwnd >= session.hwndBase + 0x10000 ||
                typeof input.generation !== 'string' || !/^[0-9]+$/.test(input.generation)) throw fault('EINVAL');
            const old = session.windows.get(input.hwnd);
            const row = { ...input, session: session.id, processId: session.processId,
              order: old?.generation === input.generation &&
                (request.position || old.z === input.z) ? old.order : ++order };
            next.set(row.hwnd, row);
          }
          session.windows = next;
          if (foreground && !live(foreground)) foreground = null;
          value = true;
          if (request.position) {
            // SetWindowPos changes one global insertion, not every local row
            // whose renderer rank was compacted. Keep foreign siblings in the
            // authority's existing order; apply the insertion atomically with
            // publication, without a client snapshot/read/replace race.
            const { hwnd, generation, after } = request.position;
            const target = next.get(hwnd);
            if (target && target.generation === generation && !target.parent) {
              const siblings = [...sessions].filter(s => !s.retired)
                .flatMap(s => [...s.windows.values()]).filter(r => !r.parent)
                .sort((a, b) => b.order - a.order || b.z - a.z);
              const remaining = siblings.filter(r => r !== target);
              const at = after === 0 ? 0 : after === 1 ? remaining.length
                : remaining.findIndex(r => r.hwnd === after) + 1;
              if (after !== hwnd && (after === 0 || after === 1 || at > 0)) {
                remaining.splice(at, 0, target);
                for (const row of remaining.reverse()) row.order = ++order;
              }
              // Return this process's projection, with matching renderer z
              // metadata, so its next ordinary publication is order-neutral.
              const local = [...next.values()].filter(r => !r.parent)
                .sort((a, b) => a.order - b.order);
              const base = Math.min(...local.map(r => r.z));
              value = local.map((row, i) => {
                row.z = base + i;
                return { hwnd: row.hwnd, z: row.z };
              });
            }
          }
        } else if (request.op === 'com') {
          value = dispatchCom(com, session.com, request);
        } else if (request.op === 'snapshot') {
          value = { rows: [...sessions].flatMap(s => [...s.windows.values()]),
            foreground: foreground && live(foreground) ? foreground.hwnd : 0 };
        } else if (request.op === 'foreground-query') {
          value = foreground && live(foreground) ? foreground.hwnd : 0;
        } else if (request.op === 'poll') {
          if (session.retired) value = [];
          else value = session.queue.splice(0, Math.max(0, Math.min(256, request.limit | 0)))
            .filter(message => live(message));
        } else if (request.op === 'post' || request.op === 'activate') {
          if (session.retired) throw fault('ECLOSED');
          const target = locate(request.hwnd);
          if (!target || target.row.generation !== request.generation ||
              target.row.session !== request.session) value = false;
          else if (target.s.queue.length >= 256) value = false;
          else {
            const message = { ...request, generation: target.row.generation, session: target.row.session };
            target.s.queue.push(message);
            if (request.op === 'activate') foreground = target.row;
            notify(target.s, '{"notify":"queue"}\n');
            value = true;
          }
        } else if (request.op === 'send') {
          // A sender thread parked in SendMessage asks every batch: the first
          // ask queues the request on the receiver, a later one collects it.
          const tid = request.tid | 0;
          const x = [...sends.values()].find(y => y.from === session && y.fromTid === tid);
          if (x) {
            if (x.state === 'done') { sends.delete(x.id); value = { done: true, result: x.result | 0, lastError: x.lastError | 0 }; }
            else value = { pending: true };
          } else {
            if (session.retired) throw fault('ECLOSED');
            const target = locate(request.hwnd);
            if (!target || target.row.generation !== request.generation || target.s === session)
              value = { done: true, result: 0, lastError: 1400 };
            else {
              const id = ++sendSerial;
              sends.set(id, { id, from: session, fromTid: tid, to: target.s, hwnd: request.hwnd >>> 0,
                generation: target.row.generation, msg: request.msg >>> 0, wParam: request.wParam >>> 0,
                lParam: request.lParam >>> 0, state: 'queued' });
              notify(target.s, '{"notify":"queue"}\n');
              value = { pending: true };
            }
          }
        } else if (request.op === 'send-take') {
          // The receiver's next queued send: peek names it, take claims it.
          value = null;
          for (const x of sends.values()) {
            if (x.to !== session || x.state !== 'queued') continue;
            const target = locate(x.hwnd);
            if (!target || target.s !== session || target.row.generation !== x.generation) {
              Object.assign(x, { state: 'done', result: 0, lastError: 1400 }); continue;
            }
            if (!request.peek) x.state = 'taken';
            value = { id: x.id, hwnd: x.hwnd, msg: x.msg, wParam: x.wParam, lParam: x.lParam };
            break;
          }
        } else if (request.op === 'send-reply') {
          const x = sends.get(request.id);
          value = !!(x && x.to === session && x.state === 'taken');
          if (value) Object.assign(x, { state: 'done', result: request.result | 0, lastError: request.lastError | 0 });
        } else if (request.op === 'lockstep') {
          // A snapshot session's tree: no wall-clock activation deadline.
          com.activation.timeout = Infinity;
          value = true;
        } else if (request.op === 'snapshot-all') {
          value = snapshotAll(session);
        } else if (request.op === 'snapshot-restore-all') {
          if (session.retired) throw fault('ECLOSED');
          restoreAll(session, request.state);
          value = true;
        } else if (request.op === 'foreground') {
          const target = locate(request.hwnd);
          foreground = target && target.s === session ? target.row : null;
          value = true;
        } else throw fault('EINVAL');
        trace?.write('handler-completion', { ...id, ...(request.op === 'poll' ?
          { queueAfter: session.queue.length, returned: value.length } : {}) });
        socket.write(JSON.stringify({ value }) + '\n');
        trace?.write('reply-write', id);
      } catch (error) {
        trace?.write('handler-error', { ...id, code: error.code || 'EINVAL' });
        socket.write(JSON.stringify({ error: error.code || 'EINVAL' }) + '\n');
        trace?.write('reply-write', id);
      }
    });
  });
  server.maxConnections = 128;
  server.once('error', error => {
    trace?.write('error', { code: error.code, stack: String(error.stack).slice(0, 2400) });
    finish(buffer, { error: 'ECONNECTION' }, trace, { op: 'authority-ready' });
  });
  server.listen(endpoint.path, () => {
    trace?.write('authority-listening');
    finish(buffer, { value: true }, trace, { op: 'authority-ready' });
  });
}
function bridge({ endpoint }, trace) {
  let pending, broken = false;
  const socket = net.createConnection(endpoint.path);
  const fail = error => {
    if (error instanceof Error) trace?.write('error', { code: error.code, stack: String(error.stack).slice(0, 2400) });
    trace?.write('socket-close', { code: error?.code });
    broken = true;
    if (pending) { finish(pending.buffer, { error: 'ECONNECTION' }, trace, pending.id); pending = null; }
  };
  socket.on('error', fail); socket.on('close', fail);
  // Signal words main reads without a round trip: [0] queue notifications,
  // [1] live sessions in the namespace (0 = not yet told), [2] how many
  // times [1] was announced. Counters only ever move forward.
  let signal = null, queued = 0, peers = 0, announced = 0;
  const signalNow = () => {
    if (!signal) return;
    Atomics.store(signal, 1, peers); Atomics.store(signal, 2, announced);
    Atomics.store(signal, 0, queued);
  };
  frames(socket, response => {
    if (response.notify !== undefined) {
      if (response.notify === 'peers') { peers = response.peers | 0; announced++; }
      else queued++;
      return signalNow();
    }
    if (!pending) return socket.destroy();
    trace?.write('bridge-frame-receipt', pending.id);
    finish(pending.buffer, response, trace, pending.id); pending = null;
  });
  parentPort.on('message', message => {
    if (message.signal) { signal = new Int32Array(message.signal); return signalNow(); }
    const { request, buffer } = message;
    const id = requestIdentity(request);
    trace?.write('bridge-receipt', id);
    if (broken) return finish(buffer, { error: 'ECONNECTION' }, trace, id);
    if (pending) return finish(buffer, { error: 'EBUSY' }, trace, id);
    const payload = JSON.stringify({ ...request, token: endpoint.token });
    if (Buffer.byteLength(payload) >= CAPACITY) return finish(buffer, { error: 'ENOSPC' }, trace, id);
    pending = { buffer, id }; socket.write(payload + '\n');
    trace?.write('socket-write', id);
  });
}

// Start only the transport bootstrap while the child loads its host. The
// constructor still performs the authenticated hello and owns all USER state.
// A launch-local capability prevents reuse, cancellation or endpoint swapping.
const preparedClients = new WeakMap();
function prepareClient({ endpoint = process.env[ENV] ? JSON.parse(process.env[ENV]) : null,
  observeDirectory = process.env[OBSERVE_ENV] || null } = {}) {
  if (!endpoint) return null;
  const held = { endpoint: JSON.stringify(endpoint), observeDirectory };
  held.worker = new Worker(__filename, { workerData: { role: 'desktop-client', endpoint, observeDirectory } });
  held.worker.on('error', error => { held.error = error; });
  held.worker.on('exit', () => { held.exited = true; });
  held.worker.unref();
  const ticket = { cancel() {
    if (!preparedClients.has(ticket)) return Promise.resolve();
    preparedClients.delete(ticket);
    return held.worker.terminate();
  } };
  preparedClients.set(ticket, held);
  return ticket;
}
class ProcessDesktop {
  constructor({ endpoint = process.env[ENV] ? JSON.parse(process.env[ENV]) : null,
    observeDirectory = process.env[OBSERVE_ENV] || null, preparation = null, claim: claimSerial = 0 } = {}) {
    let prepared;
    if (preparation) {
      prepared = preparedClients.get(preparation);
      if (!prepared || prepared.endpoint !== JSON.stringify(endpoint) || prepared.observeDirectory !== observeDirectory)
        throw fault('EINVAL');
      preparedClients.delete(preparation);
      if (prepared.error || prepared.exited) { void prepared.worker.terminate(); throw fault('ECONNECTION'); }
    }
    this.contexts = [];
    this.pending = [];
    this.signature = null;
    this.retired = false;
    this.buffer = new SharedArrayBuffer(CAPACITY + 8);
    this.observeDirectory = observeDirectory;
    this.observationClient = observeDirectory ? randomUUID() : null;
    this.observationSequence = 0;
    const startWorker = (role, data) => {
      const worker = role === 'desktop-client' && prepared ? prepared.worker
        : new Worker(__filename, { workerData: { role, endpoint, observeDirectory, ...data } });
      this.observer?.write('worker-created', { workerRole: role, workerThreadId: worker.threadId });
      const workerThreadId = worker.threadId;
      worker.on('error', error => this.observer?.write('error',
        { workerRole: role, workerThreadId, stack: String(error.stack).slice(0, 2400) }));
      worker.on('exit', code => this.observer?.write('worker-exit', { workerRole: role, workerThreadId, code }));
      worker.unref(); return worker;
    };
    if (!endpoint) {
      this.directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-desktop-'));
      fs.chmodSync(this.directory, 0o700);
      endpoint = { path: path.join(this.directory, 'socket'), token: randomUUID() };
      this.observer = observation(observeDirectory, 'desktop-main', endpoint.token);
      const ready = new SharedArrayBuffer(CAPACITY + 8);
      this.authority = startWorker('desktop-authority', { buffer: ready });
      try { receive(ready); }
      catch (error) {
        this.recordFailure(error, ready, { op: 'authority-ready' });
        // Construction failed before a client exists. Retire the authority
        // and its socket directory without submitting a retire request.
        this.closed = true;
        void this.close();
        throw error;
      }
    }
    if (!this.observer) this.observer = observation(observeDirectory, 'desktop-main', endpoint.token);
    this.endpoint = endpoint;
    this.worker = startWorker('desktop-client');
    // See bridge(): the client worker mirrors the authority's change frames
    // here, so poll() costs a round trip only when there is news. Posted
    // before hello, so it is installed before any frame can arrive.
    this.signal = new Int32Array(new SharedArrayBuffer(12));
    this.seenQueue = -1; this.seenPeers = -1; this.drainMore = false;
    this.worker.postMessage({ signal: this.signal.buffer });
    // A snapshot tree child claims the session its parent reserved; a
    // restored Worker COM runtime claims the session it was saved on.
    const claim = claimSerial || Number(process.env[CLAIM_ENV]) || 0;
    try { Object.assign(this, this.call(claim ? { op: 'hello', claim } : { op: 'hello' })); }
    catch (error) { void this.close(); throw error; }
  }
  call(request) {
    if (this.closed) throw fault('ECLOSED');
    const id = this.observer ? { client: this.observationClient, seq: ++this.observationSequence,
      op: OPS.includes(request.op) ? request.op : 'unknown' } : null;
    this.observer?.write('main-submission', { ...id,
      ...(request.op === 'poll' ? { limit: request.limit | 0, localPending: this.pending.length } : {}) });
    Atomics.store(new Int32Array(this.buffer, 0, 2), 0, 0);
    try {
      this.worker.postMessage({ request: id ? { ...request, desktopObservation: id } : request, buffer: this.buffer });
      const result = receive(this.buffer);
      this.observer?.write('main-return', id);
      return result;
    }
    catch (error) {
      this.recordFailure(error, this.buffer, id);
      // An unknown outcome cannot be retried over a reused response buffer.
      if (['ETIMEDOUT', 'ECONNECTION'].includes(error.code)) {
        this.closed = true; void this.worker.terminate();
      }
      throw error;
    }
  }
  recordFailure(error, buffer, id) {
    if (!this.observer) return;
    this.firstError ||= error;
    const words = new Int32Array(buffer, 0, 2);
    this.observer.write(error.code === 'ETIMEDOUT' ? 'timeout' : 'request-error',
      { ...id, code: error.code, responseWords: [Atomics.load(words, 0), Atomics.load(words, 1)] });
    this.observer.write('error', { ...id, code: error.code, stack: String(error.stack).slice(0, 2400) });
  }
  environment(base = process.env) {
    const env = { ...base, [ENV]: JSON.stringify(this.endpoint),
      ...(this.observeDirectory ? { [OBSERVE_ENV]: this.observeDirectory } : {}) };
    delete env[CLAIM_ENV]; // this process's own claim is not its children's
    return env;
  }
  // Snapshot process trees: reserve the next session for a child about to be
  // forked (it claims it through CLAIM_ENV), so identities follow spawn order.
  reserve() { return this.call({ op: 'reserve' }); }
  read(context, pointer, wide = false) {
    if (!pointer) return '';
    const memory = context.getMemory();
    const view = new DataView(memory);
    let text = '';
    for (let at = pointer >>> 0, n = 0; n < 32768 && at + (wide ? 2 : 1) <= view.byteLength; at += wide ? 2 : 1, n++) {
      const c = wide ? view.getUint16(at, true) : view.getUint8(at);
      if (!c) return text;
      text += String.fromCharCode(c);
    }
    throw fault('EINVAL');
  }
  rows() {
    const rows = new Map();
    // Cooperative thread instances share the process's memory and window
    // table, so they enumerate the same rows: walk each memory once (that is
    // 257 wnd_lookup_slot crossings plus ~10 per live window, per context).
    const walked = new Set();
    for (const { ctx } of this.contexts) {
      const e = ctx.exports || ctx.instance?.exports;
      if (!e?.wnd_lookup_slot) continue;
      const memory = ctx.getMemory?.();
      if (memory) { if (walked.has(memory)) continue; walked.add(memory); }
      const windows = ctx.renderer?.windows || {};
      for (let slot = 0; ; slot++) {
        const hwnd = e.wnd_lookup_slot(slot);
        if (hwnd === -1) break;
        if (!hwnd || !e.wnd_lookup_live(hwnd)) continue;
        const h = hwnd >>> 0, win = windows[h];
        const generation = String(e.wnd_lookup_generation(h));
        const classPtr = e.wnd_lookup_class(h);
        const builtins = ['Button', 'Edit', 'Static', 'ListBox', 'ScrollBar', 'ComboBox'];
        const className = classPtr >= 0x80 && classPtr <= 0x85 ? builtins[classPtr - 0x80]
          : this.read(ctx, classPtr, !!e.wnd_lookup_class_wide(h));
        const parent = e.wnd_get_parent(h) >>> 0;
        const style = win ? win.style >>> 0 : e.wnd_get_style_export(h) >>> 0;
        // Renderer child origins are parent-local (and may be clamped).
        // A public GetWindowRect row must instead use USER's screen geometry,
        // exactly once through the immediate parent's client origin.
        const child = !!parent && !!(style & 0x40000000);
        const x = win && !child ? win.x | 0 : e.wnd_window_screen_x?.(h) | 0;
        const y = win && !child ? win.y | 0 : e.wnd_window_screen_y?.(h) | 0;
        const w = win && !child ? win.w | 0 : e.wnd_screen_w?.(h) | 0;
        const ht = win && !child ? win.h | 0 : e.wnd_screen_h?.(h) | 0;
        rows.set(h, { hwnd: h, generation, className, title: this.read(ctx, e.wnd_lookup_title(h)),
          parent, owner: e.wnd_get_owner?.(h) >>> 0,
          // Child siblings share USER's rank scale, including controls with
          // no renderer surface. Top-level ranks belong to the compositor.
          z: parent ? e.wnd_z_get(h) : win?.zOrder ?? e.wnd_z_get(h), style,
          visible: win ? win.visible !== false : !!(style & WS_VISIBLE),
          // IsWindowVisible observes USER's own style bit, not compositor state.
          userVisible: !!(e.wnd_get_style_export(h) & WS_VISIBLE),
          // GWL_STYLE needs USER bits even before renderer frame updates.
          windowStyle: e.wnd_get_style_export(h) >>> 0,
          enabled: e.wnd_get_style_export ? !(e.wnd_get_style_export(h) & WS_DISABLED)
            : win ? win.enabled !== false : !(style & WS_DISABLED),
          // Explicit live USER bits, independent of visibility and geometry.
          minimized: !!e.wnd_is_minimized?.(h), maximized: !!e.wnd_is_maximized?.(h),
          unicode: !!e.wnd_lookup_unicode?.(h),
          controlId: e.ctrl_get_id?.(h) >>> 0,
          // Public GWL_USERDATA transports bits, never a cross-process pointer.
          userData: e.wnd_get_userdata_export?.(h) >>> 0,
          // Opaque owner module bits, never an address to translate remotely.
          hInstance: e.wnd_get_hinstance?.(h) >>> 0,
          // CS_* bits from the class record, independent of WS_* window style.
          classStyle: e.class_long_get?.(h, -26) >>> 0,
          // Opaque brush bits; no foreign GDI lookup or dereference.
          classBackground: e.class_long_get?.(h, -10) >>> 0,
          // Opaque visual handles from the class record, independent of surfaces.
          classCursor: e.class_long_get?.(h, -12) >>> 0,
          classIcon: e.class_long_get?.(h, -14) >>> 0,
          // Reservation counts from USER's class record, never extra data.
          classWindowExtra: e.class_long_get?.(h, -18) >>> 0,
          classClassExtra: e.class_long_get?.(h, -20) >>> 0,
          // Registration module can differ from this window's hInstance.
          classModule: e.class_long_get?.(h, -16) >>> 0,
          // Keep the placement coordinate space separate from screen rect.
          childXY: e.ctrl_get_xy?.(h) | 0, childWH: e.ctrl_get_wh?.(h) | 0,
          exStyle: e.wnd_get_exstyle?.(h) >>> 0,
          rect: [x, y, x + w, y + ht], client: win?.clientRect || { x, y, w, h: ht } });
      }
    }
    return [...rows.values()];
  }
  publish(position = null) {
    if (this.retired || this.closed) return;
    const rows = this.rows(), signature = JSON.stringify(rows);
    if (!position && signature === this.signature) return;
    const projection = this.call({ op: 'publish', rows, ...(position ? { position } : {}) });
    if (position && Array.isArray(projection)) {
      for (const { ctx } of this.contexts) {
        const e = ctx.exports || ctx.instance?.exports, renderer = ctx.renderer;
        for (const { hwnd, z } of projection) {
          const win = renderer?.windows[hwnd];
          if (!win || win.isChild || !e?.wnd_lookup_live(hwnd)) continue;
          win.zOrder = z;
          renderer._nextZ = Math.max(renderer._nextZ, z + 1);
          // Bottom-to-top projection retains local ranks even when the
          // insertion anchor belongs to a different process's WND table.
          e.wnd_z_set_after?.(hwnd, 0);
        }
      }
    }
    this.signature = position ? JSON.stringify(this.rows()) : signature;
  }
  // Publish only while another live session can read the rows (or the
  // session count changed since poll() last looked): this process's own
  // snapshot() publishes first anyway, so a solo session's rows are
  // unobservable. GetMessage entry calls this on every message; an
  // unconditional publish there was the whole of Heroes II's 2.4M
  // wnd_lookup_slot crossings per 100 batches.
  publishShared() {
    if (Atomics.load(this.signal, 1) === 1 && Atomics.load(this.signal, 2) === this.seenPeers) return;
    this.publish();
  }
  snapshot() { this.publish(); return this.call({ op: 'snapshot' }); }
  // Snapshot part `desktop`. The authority's owner (the root of a process
  // tree, or a lone process) saves the whole namespace: every session by
  // serial with its published rows and their order stamps, its queued
  // cross-process posts and activations, the serial and order counters and
  // the foreground. Every other process in the namespace is a child the
  // tree saves too (lib/snapshot/process-tree.js), and saves only its own
  // client state; when it is re-forked it claims its restored session.
  // Cross-process COM is in the namespace: the authority's sessions, exports,
  // leases, queued/unpolled calls, activations and its identity stream.
  registerSnapshot(registry) {
    const codec = require('./snapshot/codec');
    const owner = !!this.authority;
    const all = () => this.call({ op: 'snapshot-all' });
    registry.register({
      id: 'desktop', version: 3, owner: 'lib/process-desktop.js', after: ['renderer'],
      // A session's desktop retires only in the process's own teardown.
      quiesce: () => {
        if (this.retired || this.closed) require('./snapshot/refusals').invariant('desktop session retired at a loop top');
        return null;
      },
      // A cross-process SendMessage in flight (queued, or a delivery parked
      // in this process's WndProc) is data: the authority's send table and
      // this.incoming.
      live: () => {
        // Queued, taken, or answered but not yet collected by its sender.
        const n = owner ? (all().sends || []).length : 0;
        if (!n && !this.incoming) return null;
        return `${n} cross-process send(s) in flight` + (this.incoming ? ', 1 parked delivery' : '');
      },
      // Row text is the last *published* view of guest memory (publish()
      // runs on a host schedule outside a tree), so the digest covers row
      // identity and order, not text. Restore makes no wasm call: rows()
      // reads exports that touch globals.
      save: () => {
        const st = owner ? all() : null;
        return codec.encode({ namespace: st, signature: this.signature, pending: this.pending, incoming: this.incoming || null });
      },
      digest: () => {
        const st = owner ? all() : null;
        return codec.digest({ signature: owner ? null : this.signature, pending: this.pending, incoming: this.incoming || null,
          namespace: st && { serial: st.serial, order: st.order, foreground: st.foreground,
            // Not `bound`: a restored child claims its session after the
            // restore digests are taken.
            sends: st.sends, sendSerial: st.sendSerial,
            sessions: st.sessions.map(s => [s.serial, s.queue,
              s.rows.map(r => [r.hwnd, r.generation, r.order])]),
            // Deadlines are wall time left: not execution.
            com: st.com && JSON.stringify(st.com, (k, v) => k === 'left' ? undefined : v) } });
      },
      restore: ({ json, blobs }) => {
        const v = codec.decode(json, blobs);
        if (v.namespace) {
          if (!owner) throw new Error('snapshot desktop: saved by a namespace owner, restored into a child');
          this.call({ op: 'snapshot-restore-all', state: v.namespace });
        }
        this.signature = v.signature; this.pending = v.pending || []; this.incoming = v.incoming || null;
        // The broker now holds these rows: nothing to republish for this
        // broker's session count (a republish reads them back through exports).
        this.seenPeers = Atomics.load(this.signal, 2);
      },
    });
  }
  lookup(hwnd) { return this.snapshot().rows.find(row => row.hwnd === (hwnd >>> 0)); }
  foreign(hwnd) {
    const h = hwnd >>> 0;
    return h >= 0x10001 && (h < this.hwndBase || h >= this.hwndBase + 0x10000);
  }
  route(op, hwnd, values = {}) {
    const rows = this.snapshot().rows;
    let row = rows.find(r => r.hwnd === (hwnd >>> 0));
    if (op === 'activate') {
      const seen = new Set();
      while (row?.parent && !seen.has(row.hwnd)) {
        seen.add(row.hwnd);
        row = rows.find(r => r.hwnd === row.parent);
      }
    }
    if (!row) return 0;
    return this.call({ op, hwnd: row.hwnd, generation: row.generation, session: row.session, ...values }) ? 1 : 0;
  }
  // Cross-process SendMessage (scalar messages >= WM_USER, as the browser's
  // ProcessSendBroker). On in a snapshot tree (lockstep), or with
  // WINE_PROCESS_SENDS=1 (test/run.js --process-sends); otherwise a send to
  // a foreign window fails with ERROR_NOT_SUPPORTED, as it always has.
  processSends() { return !!this.lockstep || process.env.WINE_PROCESS_SENDS === '1'; }
  // Sender side, once per batch while a thread is parked in the send: no
  // client state -- the authority keys the request by session + thread.
  // -> { pending } | { done, result, lastError }
  sendStep({ tid, hwnd, msg, wparam, lparam }) {
    if (this.retired || this.closed) return { done: true, result: 0, lastError: 1400 };
    const row = this.lookup(hwnd);
    return this.call({ op: 'send', tid, hwnd: hwnd >>> 0, generation: row ? row.generation : '0',
      msg, wParam: wparam, lParam: lparam });
  }
  // Receiver side, at the batch loop top: deliver queued sends to the
  // window's thread at a message point, through ThreadManager's cooperative
  // send records (one plain record per frame). A send whose WndProc parks
  // (a nested send, a vblank wait) is held as this.incoming -- data, saved
  // by part desktop -- and driven again next batch.
  serviceSends(tm) {
    if (!this.processSends() || this.retired || this.closed || !tm) return;
    const finish = (incoming, result) => {
      this.incoming = null;
      this.call({ op: 'send-reply', id: incoming.id, result: result | 0 });
      const t = tm._cooperativeTargetExports(incoming.tid);
      if (t && (t.get_yield_reason() | 0) === 17 && !tm._renderSendTargets.has(t)) t.clear_yield();
    };
    if (this.incoming) {
      const r = tm._driveCooperativeSend(this.incoming.rec);
      if (tm._isCooperativeSendRecord(r)) { this.incoming.rec = r; return; }
      finish(this.incoming, r);
    }
    for (let n = 0; n < 16; n++) {
      const next = this.call({ op: 'send-take', peek: true });
      if (!next) return;
      const main = this.contexts[0] && (this.contexts[0].ctx.exports || this.contexts[0].ctx.instance?.exports);
      const tid = main && main.get_window_thread ? (main.get_window_thread(next.hwnd) | 0) || 1 : 1;
      const target = tm.backend === 'worker' ? null : tm._cooperativeTargetExports(tid);
      if (!target) {
        // No cooperative instance owns it (a Worker-backend thread): fail
        // the send explicitly rather than leave the sender parked.
        const taken = this.call({ op: 'send-take' });
        this.call({ op: 'send-reply', id: taken.id, result: 0, lastError: 50 });
        continue;
      }
      if (tm._renderSendTargets.has(target)) return;
      if (!tm._sendTargetAtMessagePoint(target)) { target.set_incoming_send_pending(1); return; }
      const taken = this.call({ op: 'send-take' });
      const r = tm._dispatchCooperativeSend(target, { hwnd: taken.hwnd, msg: taken.msg, wparam: taken.wParam,
        lparam: taken.lParam, postKind: 0 }, 0, tid);
      if (tm._isCooperativeSendRecord(r)) { this.incoming = { id: taken.id, tid, rec: r }; return; }
      finish({ id: taken.id, tid }, r);
    }
  }
  // True when the next poll() would ask the authority for messages.
  signaled() {
    return this.drainMore || Atomics.load(this.signal, 0) !== this.seenQueue;
  }
  // Called every batch and from every check_input, so it must cost nothing
  // when nothing changed. Rows are published while another live session can
  // read them (or once after the session count changes); the queue is asked
  // only after the authority said it grew. Window-changing host imports still
  // publish synchronously through attach(). force asks regardless.
  poll(force = false) {
    if (this.retired || this.closed || this.polling) return;
    const queued = Atomics.load(this.signal, 0), announced = Atomics.load(this.signal, 2);
    // lockstep (a snapshot process tree): the change signals arrive on
    // another thread at wall-clock times, so publish and ask every poll.
    const publish = this.lockstep || Atomics.load(this.signal, 1) !== 1 || announced !== this.seenPeers;
    const ask = force || this.lockstep || this.drainMore || queued !== this.seenQueue;
    if (!publish && !ask && !this.pending.length) return;
    this.polling = true;
    try {
      if (publish) { this.seenPeers = announced; this.publish(); }
      let incoming = [];
      if (ask) {
        // Read the counter before asking: a frame for a message queued after
        // this request moves it past seenQueue, so the next poll asks again.
        this.seenQueue = queued;
        const limit = 256 - this.pending.length;
        incoming = this.call({ op: 'poll', limit });
        // A full or partially filtered reply may have left messages behind
        // without a new frame; ask once more until a reply comes back empty.
        this.drainMore = limit <= 0 || incoming.length > 0;
      }
      const messages = [...this.pending, ...incoming];
      this.pending = [];
      for (const message of messages) {
        const owner = this.contexts.find(({ ctx }) => {
          const e = ctx.exports || ctx.instance?.exports;
          return e?.wnd_lookup_live?.(message.hwnd) &&
            String(e.wnd_lookup_generation(message.hwnd)) === message.generation;
        });
        if (!owner) continue;
        if (message.op === 'post') {
          const e = owner.ctx.exports || owner.ctx.instance?.exports;
          if (!e.post_message_q(message.hwnd, message.msg, message.wParam, message.lParam))
            this.pending.push(message);
        } else if (message.op === 'activate') owner.original.activate_window(message.hwnd);
      }
    } finally { this.polling = false; }
  }
  attach(ctx, host) {
    ctx.processId = this.processId;
    const original = { ...host };
    this.contexts.push({ ctx, original });
    const wrap = (name, fn) => { if (original[name]) host[name] = fn; };
    for (const name of ['create_window', 'set_window_class', 'set_window_text', 'show_window',
      'dialog_loaded', 'destroy_window', 'move_window', 'set_parent',
      'sync_window_client', 'sys_command']) {
      wrap(name, (...args) => { const result = original[name](...args); this.publish(); return result; });
    }
    wrap('set_window_zorder', (hwnd, after) => {
      const result = original.set_window_zorder(hwnd, after);
      // Child positioning and special topmost-band operations retain their
      // existing paths. Only ordinary top-level insertions use this protocol.
      const row = this.rows().find(r => r.hwnd === (hwnd >>> 0));
      if (row && !row.parent && after !== -1 && after !== -2 && after !== hwnd) {
        this.publish({ hwnd: row.hwnd, generation: row.generation, after: after >>> 0 });
      } else this.publish();
      return result;
    });
    wrap('find_window', (parent, after, classWA, titleWA, wide) => {
      parent >>>= 0; after >>>= 0;
      if (parent === 0x10000) parent = 0;
      const rows = this.snapshot().rows;
      if (parent && !rows.some(r => r.hwnd === parent)) return 0;
      const siblings = rows.filter(r => r.parent === parent).sort((a, b) =>
        (parent ? 0 : b.order - a.order) || b.z - a.z || b.hwnd - a.hwnd);
      const afterIndex = after ? siblings.findIndex(r => r.hwnd === after) : -1;
      if (after && afterIndex < 0) return 0;
      const builtin = ['button', 'edit', 'static', 'listbox', 'scrollbar', 'combobox'];
      const className = !classWA ? null : classWA >= 0x80 && classWA <= 0x85 ? builtin[classWA - 0x80]
        : this.read(ctx, classWA, !!(wide & 2)).toLowerCase();
      const title = titleWA ? this.read(ctx, titleWA, !!(wide & 1)).toLowerCase() : null;
      return siblings.slice(afterIndex + 1).find(r =>
        (className === null || r.className.toLowerCase() === className) &&
        (title === null || r.title.toLowerCase() === title))?.hwnd || 0;
    });
    wrap('get_window_info', (hwnd, prop) => {
      if (prop === 31) {
        // Invocation-owned EnumWindows list, independent of surfaces/owners.
        const roots = this.snapshot().rows.filter(row => !(row.style & 0x40000000));
        const e = ctx.exports || ctx.instance?.exports;
        const list = e.guest_alloc(16 + roots.length * 12) >>> 0;
        if (!list) return 0;
        e.guest_write32(list, roots.length);
        e.guest_write32(list + 4, 0);
        e.guest_write32(list + 8, 0);
        e.guest_write32(list + 12, 0);
        roots.forEach((row, i) => {
          const at = list + 16 + i * 12, generation = BigInt(row.generation);
          e.guest_write32(at, row.hwnd);
          e.guest_write32(at + 4, Number(generation & 0xffffffffn));
          e.guest_write32(at + 8, Number(generation >> 32n));
        });
        return list;
      }
      if (prop === 24) {
        const e = ctx.exports || ctx.instance?.exports;
        const h = e.guest_read32(hwnd) >>> 0;
        const generation = BigInt(e.guest_read32(hwnd + 4) >>> 0) |
          (BigInt(e.guest_read32(hwnd + 8) >>> 0) << 32n);
        const row = this.lookup(h);
        return row && BigInt(row.generation) === generation ? 1 : 0;
      }
      if (!this.foreign(hwnd)) return original.get_window_info(hwnd, prop);
      if (prop === 23) {
        // One publication snapshot for each mode-2 list. Revalidation reads a
        // fresh generation, so destroyed/reused numeric HWNDs are skipped.
        const snapshot = this.snapshot().rows;
        const rows = new Map(snapshot.map(row => [row.hwnd, row]));
        const parent = rows.get(hwnd >>> 0);
        if (!parent) return 0;
        const children = snapshot.filter(row => {
          let child = row.hwnd;
          if (child === (hwnd >>> 0)) return false;
          for (let depth = 0; depth < 256; depth++) {
            const current = rows.get(child);
            if (!current || !(current.style & 0x40000000) || !current.parent) return false;
            child = current.parent >>> 0;
            if (child === (hwnd >>> 0)) return true;
          }
          return false;
        });
        const e = ctx.exports || ctx.instance?.exports;
        const list = e.guest_alloc(16 + children.length * 12) >>> 0;
        if (!list) return 0;
        e.guest_write32(list, children.length);
        const writeIdentity = (at, row) => {
          const generation = BigInt(row.generation);
          e.guest_write32(at, row.hwnd);
          e.guest_write32(at + 4, Number(generation & 0xffffffffn));
          e.guest_write32(at + 8, Number(generation >> 32n));
        };
        writeIdentity(list + 4, parent);
        children.forEach((row, i) => writeIdentity(list + 16 + i * 12, row));
        return list;
      }
      if (prop === 1) {
        // One live USER snapshot for the entire parent chain. Owners do not
        // participate, and minimizing/occluding a surface does not clear WS_VISIBLE.
        const rows = new Map(this.snapshot().rows.map(r => [r.hwnd, r]));
        let current = hwnd >>> 0;
        for (let depth = 0; depth < 256; depth++) {
          const row = rows.get(current);
          if (!row || !row.userVisible) return 0;
          current = row.parent >>> 0;
          if (!current) return 1;
        }
        return 0;
      }
      if (prop >= 16 && prop <= 18) {
        // One authoritative publication snapshot for the whole ancestor query.
        // Parent and owner remain distinct; no renderer surface is required.
        const rows = new Map(this.snapshot().rows.map(r => [r.hwnd, r]));
        const target = rows.get(hwnd >>> 0);
        if (!target) return 0;
        if (prop === 16) return target.parent >>> 0;
        let walk = hwnd >>> 0, guard = 0;
        const root = () => {
          let next;
          while ((next = rows.get(walk)?.parent)) {
            walk = next >>> 0;
            if (++guard >= 256) break; // USER MAX_WINDOWS, as in the local walk.
          }
        };
        root();
        if (prop === 18) {
          let next;
          while ((next = rows.get(walk)?.owner)) {
            walk = next >>> 0; root();
            if (++guard >= 256) break;
          }
        }
        return walk;
      }
      const row = this.lookup(hwnd);
      if (!row) return 0;
      if (prop === 20) return row.userData >>> 0;
      if (prop === 21) return row.hInstance >>> 0;
      if (prop === 22) return row.classStyle >>> 0;
      if (prop === 25) return row.classBackground >>> 0;
      if (prop === 29) return row.classWindowExtra >>> 0;
      if (prop === 30) return row.classClassExtra >>> 0;
      if (prop === 32) return row.classModule >>> 0;
      if (prop === 33) return row.windowStyle >>> 0;
      if (prop === 26) return row.classCursor >>> 0;
      if (prop === 27) return row.classIcon >>> 0;
      // rows() publishes this own flag from a live USER row, never from a
      // missing HWND's default style or inherited parent input eligibility.
      if (prop === 6) return row.enabled === true ? 1 : 0;
      if (prop === 7) return row.minimized === true ? 1 : 0;
      if (prop === 8) return row.maximized === true ? 1 : 0;
      // GWL_HWNDPARENT keeps child-parent versus all top-level-owner semantics.
      if (prop === 19) return (row.parent || row.owner) >>> 0;
      // GetParent's child relation takes precedence over popup ownership;
      // an owned plain overlapped window still returns NULL.
      if (prop === 15) return (row.style & 0x40000000) ? row.parent >>> 0
        : (row.style & 0x80000000) ? row.owner >>> 0 : 0;
      if (prop === 12) return (row.style & 0x40000000) ? row.parent >>> 0 : 0;
      if (prop === 13) return row.childXY | 0;
      if (prop === 14) return row.childWH | 0;
      if (prop === 9) return row.unicode === true ? 1 : 0;
      if (prop === 11) return row.controlId >>> 0;
      if (prop === 10) return row.exStyle >>> 0;
      return [row.style, +row.visible, +row.enabled, row.processId, 1, this.processSends() ? 1 : 0][prop] || 0;
    });
    const text = (hwnd, field) => this.foreign(hwnd) ? (this.lookup(hwnd)?.[field] || '') : null;
    const writeText = (value, buffer, max) => {
      if (max <= 0) return 0;
      const bytes = new Uint8Array(ctx.getMemory()), n = Math.min(value.length, max - 1);
      for (let i = 0; i < n; i++) bytes[buffer + i] = value.charCodeAt(i) & 255;
      bytes[buffer + n] = 0; return n;
    };
    for (const [name, field] of [['get_window_text', 'title'], ['get_window_class', 'className']]) {
      wrap(name, (hwnd, buffer, max) => {
        const value = text(hwnd, field);
        return value === null ? original[name](hwnd, buffer, max) : writeText(value, buffer, max);
      });
    }
    wrap('get_window_text_length', hwnd => text(hwnd, 'title')?.length ?? original.get_window_text_length(hwnd));
    wrap('get_window_rect', (hwnd, buffer) => {
      if (!this.foreign(hwnd)) return original.get_window_rect(hwnd, buffer);
      const row = this.lookup(hwnd);
      if (row) row.rect.forEach((n, i) => new DataView(ctx.getMemory()).setInt32(buffer + i * 4, n, true));
    });
    wrap('get_window_client_size', hwnd => {
      if (!this.foreign(hwnd)) return original.get_window_client_size(hwnd);
      const row = this.lookup(hwnd);
      return row ? (row.client.w & 65535) | (row.client.h << 16) : 0;
    });
    wrap('is_child', (parent, child) => {
      if (!this.foreign(parent) && !this.foreign(child)) return original.is_child(parent, child);
      parent >>>= 0; child >>>= 0;
      if (!parent || !child || parent === child) return 0;
      // Read one authoritative snapshot; no guest callbacks or publication.
      const rows = new Map(this.snapshot().rows.map(r => [r.hwnd, r]));
      if (!rows.has(parent)) return 0;
      for (let depth = 0; depth < 256; depth++) {
        const current = rows.get(child);
        if (!current || !(current.style & 0x40000000) || !current.parent) return 0;
        child = current.parent >>> 0;
        if (child === parent) return 1;
      }
      return 0;
    });
    wrap('get_dialog_item', (parent, id) => {
      if (!this.foreign(parent)) return original.get_dialog_item(parent, id);
      const rows = this.snapshot().rows;
      const owner = rows.find(r => r.hwnd === (parent >>> 0));
      if (!owner) return 0;
      // Publication walks USER slots, and the authority retains that order.
      // Native controls need no renderer surface. Stay within the parent's
      // live process, direct child relation and complete unsigned DWORD ID.
      return rows.find(r => r.session === owner.session &&
        r.parent === (parent >>> 0) && r.controlId === (id >>> 0))?.hwnd || 0;
    });
    wrap('get_window_related', (hwnd, cmd) => {
      const rows = this.snapshot().rows;
      const row = rows.find(r => r.hwnd === (hwnd >>> 0));
      if (!row && hwnd !== 0 && (hwnd >>> 0) !== 0x10000) return 0;
      if (cmd === 4) return row?.owner || 0;
      if (cmd === 6) {
        if (!row) return 0;
        // The accepted desktop order spans local and foreign owners alike.
        // GW_ENABLEDPOPUP has no visibility predicate and searches direct
        // ownership only; disabled chains and cycles require no traversal.
        const popup = rows.filter(r => !r.parent && !(r.style & 0x40000000) &&
          r.owner === row.hwnd && r.enabled !== false)
          .sort((a, b) => b.order - a.order || b.z - a.z)[0];
        return popup?.hwnd || row.hwnd;
      }
      const parent = cmd === 5 ? (row?.hwnd || 0) : row?.parent || 0;
      const siblings = rows.filter(r => r.parent === parent)
        .sort((a, b) => (parent ? 0 : b.order - a.order) || b.z - a.z);
      if (cmd === 5 || cmd === 0) return siblings[0]?.hwnd || 0;
      if (cmd === 1) return siblings.at(-1)?.hwnd || 0;
      const at = siblings.findIndex(r => r.hwnd === (hwnd >>> 0));
      return cmd === 2 ? siblings[at + 1]?.hwnd || 0 : cmd === 3 ? siblings[at - 1]?.hwnd || 0 : 0;
    });
    wrap('post_window_message', (hwnd, msg, wParam, lParam) => {
      if (!this.foreign(hwnd)) return original.post_window_message(hwnd, msg, wParam, lParam);
      // Scalar user messages and a small set of pointer-free USER messages.
      if (msg < 0x400 && ![0, 0x10, 0x111, 0x112].includes(msg)) return 0;
      return this.route('post', hwnd, { msg: msg >>> 0, wParam: wParam >>> 0, lParam: lParam >>> 0 });
    });
    wrap('activate_window', hwnd => {
      if (this.foreign(hwnd)) return this.route('activate', hwnd);
      const result = original.activate_window(hwnd);
      this.publish();
      if (result) this.call({ op: 'foreground', hwnd: original.foreground_window() });
      return result;
    });
    // Activation and window-changing host callbacks above already publish
    // synchronously. Reading the authority's accepted foreground identity is
    // not a directory query: republishing here walked every guest window slot
    // on every GetForegroundWindow poll (and recorded those observer exports).
    // Keep the authority round trip, including foreign activation/retirement;
    // a renderer-local cached HWND could revive an obsolete foreground.
    wrap('foreground_window', () => this.call({ op: 'foreground-query' }));
    wrap('check_input', (...args) => { this.poll(); return original.check_input(...args); });
  }
  retire() {
    if (!this.retired && !this.closed) {
      this.call({ op: 'retire' }); this.retired = true; this.pending = [];
    }
  }
  close() {
    if (this.closing) return this.closing;
    try { this.retire(); } catch { /* broken transport already retired by disconnect */ }
    this.closed = true;
    this.closing = (async () => {
      await this.worker?.terminate();
      await this.authority?.terminate();
      this.observer?.write('exit', { code: null, reason: 'close' });
      await this.observer?.close();
      if (this.directory) fs.rmSync(this.directory, { recursive: true, force: true });
    })();
    return this.closing;
  }
}

if (!isMainThread && ['desktop-authority', 'desktop-client'].includes(workerData?.role)) {
  const trace = observation(workerData.observeDirectory, workerData.role, workerData.endpoint.token);
  if (trace) {
    process.on('uncaughtExceptionMonitor', error => trace.write('error', { stack: String(error.stack).slice(0, 2400) }, true));
    process.on('exit', code => trace.write('exit', { code }, true));
  }
  // --entropy-seed: the authority's OXIDs and other identities (lib/com-ids.js).
  if (workerData.role === 'desktop-authority') require('./com-ids').seedFromEntropy('desktop-authority');
  if (workerData.role === 'desktop-authority') serve(workerData, trace);
  else bridge(workerData, trace);
}
module.exports = { ProcessDesktop, prepareClient, readProcessDesktopObservations };
