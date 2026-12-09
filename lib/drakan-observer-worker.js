'use strict';

// Optional observation transport. The controller owns time and input release;
// the guest Worker only observes its existing import and ordinary run calls.
(() => {
const node = typeof module !== 'undefined' && module.exports;
const adapter = node ? require('./drakan-passive-actor-observer') : self.DrakanActorObserver;
const regions = node ? require('./region-map.generated') : self.RegionMap;
// Module admission is structural, not a hash allowlist (issue #43): an
// allowlist of qualified builds refused every later build, so the observer
// could never run on what ships. What the observer and its adapter actually
// call is checked instead -- every export below, the keyboard import it
// wraps and the shared memory it reads with Atomics -- each with its exact
// signature, so a build that renamed, dropped or re-typed one is refused
// before instantiation with the name of what is wrong. The SHA-256 is still
// computed: it binds the owner to these exact bytes (adapter `module/owner`).
const REQUIRED_MODULE_SHAPE = Object.freeze({
  exports: Object.freeze({
    run: 'i32->',
    get_image_base: '->i32',
    get_current_thread_id: '->i32',
    null_diag_root: '->i64',
    null_diag_token: '->i64',
    drakan_actor_observer_version: '->i32',
    drakan_actor_observer_arm: 'i32,i32,i32,i32,i32->i32',
    drakan_actor_observer_cancel: '->',
    drakan_actor_observer_get: 'i32->i32',
  }),
  imports: Object.freeze({ 'host.di_keyboard_buffer': 'i32,i32,i32->i32' }),
  sharedMemoryImport: 'host.memory',
});
const VALTYPES = { 0x7f: 'i32', 0x7e: 'i64', 0x7d: 'f32', 0x7c: 'f64', 0x7b: 'v128', 0x70: 'funcref', 0x6f: 'externref' };

// Minimal binary reader for the type/import/function/export sections; the
// rest of the module is skipped by section size.
function moduleShape(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let p = 0;
  const fail = what => { throw Error('Drakan module structure: ' + what); };
  const byte = () => { if (p >= b.length) fail('truncated'); return b[p++]; };
  const uleb = () => { let r = 0, s = 0, x; do { x = byte(); r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
  // Byte-wise (the required names are ASCII); no TextDecoder dependency.
  const name = () => { const n = uleb(); if (p + n > b.length) fail('truncated name'); return String.fromCharCode(...b.subarray(p, p += n)); };
  const valtype = () => {
    const t = byte();
    if (t === 0x63 || t === 0x64) { uleb(); return 'ref'; }  // (ref null? heaptype)
    return VALTYPES[t] || fail('unknown value type 0x' + t.toString(16));
  };
  const limits = () => { const flags = byte(); uleb(); if (flags & 1) uleb(); return { shared: (flags & 2) !== 0 }; };
  if (b.length < 8 || b[0] !== 0 || b[1] !== 0x61 || b[2] !== 0x73 || b[3] !== 0x6d || b[4] !== 1) fail('not a wasm v1 module');
  p = 8;
  const types = [], funcs = [], imports = new Map(), exports = new Map();
  while (p < b.length) {
    const id = byte(), size = uleb(), end = p + size;
    if (end > b.length) fail('truncated section ' + id);
    if (id === 1) {
      for (let n = uleb(); n--;) {
        if (byte() !== 0x60) fail('unsupported type form');
        const params = Array.from({ length: uleb() }, valtype), results = Array.from({ length: uleb() }, valtype);
        types.push(params.join(',') + '->' + results.join(','));
      }
    } else if (id === 2) {
      for (let n = uleb(); n--;) {
        const key = name() + '.' + name(), kind = byte();
        if (kind === 0) { const sig = types[uleb()]; funcs.push(sig); imports.set(key, { kind: 'func', sig }); }
        else if (kind === 1) { valtype(); limits(); imports.set(key, { kind: 'table' }); }
        else if (kind === 2) imports.set(key, { kind: 'memory', ...limits() });
        else if (kind === 3) { valtype(); byte(); imports.set(key, { kind: 'global' }); }
        else if (kind === 4) { byte(); uleb(); imports.set(key, { kind: 'tag' }); }
        else fail('unknown import kind ' + kind);
      }
    } else if (id === 3) {
      for (let n = uleb(); n--;) funcs.push(types[uleb()]);
    } else if (id === 7) {
      for (let n = uleb(); n--;) {
        const key = name(), kind = byte(), index = uleb();
        exports.set(key, kind === 0 ? { kind: 'func', sig: funcs[index] } : { kind: ['func', 'table', 'memory', 'global', 'tag'][kind] });
      }
    }
    p = end;
  }
  return { imports, exports };
}

function verifyModuleShape(bytes) {
  const { imports, exports } = moduleShape(bytes), problems = [];
  const expect = (what, entry, sig) => {
    if (!entry) problems.push(`missing ${what}`);
    else if (entry.kind !== 'func') problems.push(`${what} is a ${entry.kind}, not a function`);
    else if (entry.sig !== sig) problems.push(`${what} has signature (${entry.sig}), expected (${sig})`);
  };
  for (const [key, sig] of Object.entries(REQUIRED_MODULE_SHAPE.exports)) expect('export ' + key, exports.get(key), sig);
  for (const [key, sig] of Object.entries(REQUIRED_MODULE_SHAPE.imports)) expect('import ' + key, imports.get(key), sig);
  const memory = imports.get(REQUIRED_MODULE_SHAPE.sharedMemoryImport);
  if (!memory || memory.kind !== 'memory' || !memory.shared)
    problems.push(`import ${REQUIRED_MODULE_SHAPE.sharedMemoryImport} must be a shared memory`);
  if (problems.length) throw Error('Drakan module structure: ' + problems.join('; '));
}

async function verifiedModuleSha256(bytes) {
  verifyModuleShape(bytes);
  return adapter.sha256(bytes);
}
const MEDIA = Object.freeze({
  exe: '29ddccec4b073aaeeb998f0ce83d581ccf3e6a3e28791844f4434d661febecbe',
  rfl: 'b0ede61e43571f9ecead5e7637c585e1e3523ba70d7fd325ec39e99381807b1e',
});
const now = () => performance.timeOrigin + performance.now();

// Read installed PE bytes independently of guest memory, then apply only its
// HIGHLOW relocations. Never obtain expected code from the running instance.
async function installedPins(exe, rfl, base) {
  exe = new Uint8Array(exe); rfl = new Uint8Array(rfl);
  if (await adapter.sha256(exe) !== MEDIA.exe || await adapter.sha256(rfl) !== MEDIA.rfl)
    throw Error('installed media identity');
  function image(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), pe = v.getUint32(60, true);
    if (v.getUint16(0, true) !== 0x5a4d || v.getUint32(pe, true) !== 0x4550) throw Error('PE');
    const preferred = v.getUint32(pe + 52, true), n = v.getUint16(pe + 6, true);
    const table = pe + 24 + v.getUint16(pe + 20, true);
    function offset(rva, count) {
      for (let i = 0; i < n; i++) {
        const s = table + i * 40, start = v.getUint32(s + 12, true), size = v.getUint32(s + 16, true);
        if (rva >= start && rva + count <= start + size) {
          const at = v.getUint32(s + 20, true) + rva - start;
          if (at + count <= b.length) return at;
        }
      }
      throw Error('unbacked installed pin');
    }
    return { b, v, pe, preferred, offset };
  }
  const images = { exe: image(exe), rfl: image(rfl) }, pins = {};
  if (images.exe.preferred !== 0x400000 || images.rfl.preferred !== 0x10000000) throw Error('preferred base');
  for (const [name, [start, end]] of Object.entries(adapter.REQUIRED_PINS)) {
    const dll = ['event4', 'actor', 'state1'].includes(name), p = dll ? images.rfl : images.exe;
    const rva = dll ? start : start - p.preferred, at = p.offset(rva, end - start);
    const bytes = p.b.slice(at, at + end - start), out = new DataView(bytes.buffer);
    if (dll) {
      const dir = p.pe + 24 + 96 + 40, size = p.v.getUint32(dir + 4, true);
      const begin = p.offset(p.v.getUint32(dir, true), size), limit = begin + size;
      for (let q = begin; q < limit;) {
        const page = p.v.getUint32(q, true), length = p.v.getUint32(q + 4, true);
        if (length < 8 || q + length > limit || length % 2) throw Error('relocation block');
        for (let i = q + 8; i < q + length; i += 2) {
          const entry = p.v.getUint16(i, true), site = page + (entry & 4095), type = entry >>> 12;
          if (site < rva + bytes.length && site + 4 > rva && type) {
            if (type !== 3 || site < rva || site + 4 > rva + bytes.length) throw Error('relocation pin overlap');
            out.setUint32(site - rva, (out.getUint32(site - rva, true) + base - p.preferred) >>> 0, true);
          }
        }
        q += length;
      }
    }
    pins[name] = { address: dll ? base + start : start, bytes };
  }
  return pins;
}

// Shared seqlock: fresh controller samples are never re-dated in the Worker.
function readControl(buffer, clock = now) {
  if (!(buffer instanceof SharedArrayBuffer) || buffer.byteLength !== 64) throw Error('controller shared sample');
  const w = new Int32Array(buffer), d = new Float64Array(buffer);
  for (let attempt = 0; attempt < 64; attempt++) {
    const first = Atomics.load(w, 0);
    if (first & 1) continue;
    const s = { observedAt: d[4], deadline: d[5], downActive: w[1] === 1,
      timestamp: w[2], unknown: w[3] !== 0, sequence: first };
    if (first === Atomics.load(w, 0)) return { ...s, now: clock() };
  }
  throw Error('controller sample in progress/changed');
}

class Controller {
  constructor({ owner, timestamp, releaseT, maxMs = 1900, clock = now, onStop = () => {}, worker, actionStartedAt }) {
    if (!Number.isInteger(maxMs) || maxMs < 1 || maxMs > 2000 || typeof releaseT !== 'function')
      throw Error('independent release configuration');
    this.owner = Object.freeze({ ...owner }); this.clock = clock; this.releaseT = releaseT; this.onStop = onStop;
    this.buffer = new SharedArrayBuffer(64); this.w = new Int32Array(this.buffer); this.d = new Float64Array(this.buffer);
    this.timestamp = timestamp; this.stopped = false; this.released = false; this.worker = worker;
    try {
      const current = clock();
      if (actionStartedAt === undefined) actionStartedAt = current;
      if (!Number.isFinite(actionStartedAt) || actionStartedAt > current || actionStartedAt + maxMs <= current)
        throw Error('action already expired/future');
      this.deadline = actionStartedAt + maxMs; this.publish(true, false);
    }
    catch (e) { this.stop('initial controller sample error'); throw e; }
    if (worker) {
      this.messageListener = m => this.accept(m.data || m);
      this.errorListener = () => this.stop('Worker error/exit');
      if (worker.on) {
        worker.on('message', this.messageListener); worker.on('error', this.errorListener); worker.on('exit', this.errorListener);
      } else {
        worker.addEventListener('message', this.messageListener); worker.addEventListener('error', this.errorListener);
      }
    }
    // Armed before the caller may dispatch any guest work. Runs outside the
    // guest Worker even when that Worker is blocked in WASM or a host import.
    this.timer = setTimeout(() => this.stop('controller deadline'), Math.max(0, this.deadline - clock()));
    this.heartbeat = setInterval(() => {
      try {
        if (this.stopped) return;
        if (clock() >= this.deadline) this.stop('controller deadline');
        else this.publish(true, false);
      } catch (error) { this.stop('controller sample error'); }
    }, 10);
  }
  publish(down, unknown) {
    Atomics.add(this.w, 0, 1);
    this.w[1] = down ? 1 : 0; this.w[2] = this.timestamp; this.w[3] = unknown ? 1 : 0;
    this.d[4] = this.clock(); this.d[5] = this.deadline;
    Atomics.add(this.w, 0, 1);
  }
  stop(reason = 'stopped') {
    if (this.stopped) return this.releasePromise;
    this.stopped = true; clearTimeout(this.timer); clearInterval(this.heartbeat);
    // Clear down before invoking external code, including a throwing release.
    try { this.publish(false, true); } catch (_) {
      // Even a broken host clock cannot leave the shared action marked down.
      Atomics.store(this.w, 1, 0); Atomics.store(this.w, 3, 1);
    } finally {
      if (!this.released) {
        this.released = true;
        try {
          this.releasePromise = Promise.resolve(this.releaseT()).catch(e => { this.releaseError = String(e); });
        } catch (e) { this.releaseError = String(e); }
      }
      if (this.worker) {
        try { this.worker.postMessage({ t: 'drakanObserver', action: 'stop' }); } catch (_) {}
        if (this.worker.off) {
          this.worker.off('message', this.messageListener); this.worker.off('error', this.errorListener); this.worker.off('exit', this.errorListener);
        } else {
          this.worker.removeEventListener('message', this.messageListener); this.worker.removeEventListener('error', this.errorListener);
        }
      }
      try { this.onStop({ reason, releaseError: this.releaseError || null }); } catch (_) {}
    }
    return this.releasePromise;
  }
  async observe(request, options) {
    try {
      if (options.exe || options.rfl) options = { ...options,
        pins: await installedPins(options.exe, options.rfl, options.base) };
      const { base, object, actor, keyboardDevice, pins } = options;
      const r = await request({ t: 'drakanObserver', action: 'start', base, object, actor, keyboardDevice, pins,
        owner: this.owner, control: this.buffer });
      if (r.result?.status === 'UNKNOWN') this.stop(r.result.reason);
      return r;
    } catch (e) { this.stop('controller command error'); throw e; }
  }
  accept(message) {
    if (message.t === 'error' || message.t === 'drakanObserverUnknown') this.stop('worker error');
    if (message.t !== 'drakanObserverComplete') return false;
    let s;
    try { s = readControl(this.buffer, this.clock); }
    catch (_) { this.stop('controller sample error'); return false; }
    if (this.stopped || s.now >= this.deadline || !s.downActive || s.unknown ||
        message.result?.status !== 'COMPLETE' || message.result?.stage !== 12 ||
        message.result?.timestamp !== this.timestamp || !message.result?.consume ||
        Object.keys(this.owner).some(k => message.result?.owner?.[k] !== this.owner[k])) {
      this.stop('late/wrong completion'); return false;
    }
    if (this.completed) return false;
    this.completed = message.result;
    return true;
  }
}

class WorkerBinding {
  constructor({ getExports, memory, endpoint, slot, moduleBytes, send }) {
    Object.assign(this, { getExports, memory, endpoint, slot, moduleBytes, send });
    this.used = false; this.observer = null;
  }
  read(address, count) {
    const image = this.getExports().get_image_base() >>> 0, at = address - image + regions.BASE.GUEST_BASE;
    if (!Number.isSafeInteger(address) || !Number.isSafeInteger(count) || count < 1 ||
        at < regions.BASE.GUEST_BASE || at + count > regions.BASE.VIRTUAL_BACKING_BASE) throw Error('direct window');
    return new Uint8Array(this.memory.buffer, at, count).slice();
  }
  async start(msg) {
    if (this.used) { this.cancel('rearm'); throw Error('observer already used'); }
    this.used = true;
    const moduleSha256 = await verifiedModuleSha256(this.moduleBytes);
    const e = this.getExports(), dv = new DataView(this.memory.buffer);
    const u = a => new DataView(this.read(a, 4).buffer).getUint32(0, true);
    const process = Atomics.load(new Int32Array(this.memory.buffer), regions.BASE.SHARED_PROCESS_ID >>> 2) >>> 0;
    const epoch = Number(Atomics.load(new BigUint64Array(this.memory.buffer), (regions.BASE.CALLBACK_OWNERSHIP + 8) >>> 3));
    const owner = { worker: String(this.endpoint), endpoint: this.endpoint, slot: this.slot,
      process, epoch, moduleSha256 };
    if (!msg.owner || Object.keys(owner).some(k => owner[k] !== msg.owner[k])) throw Error('actual Worker owner');
    const root = e.null_diag_root(), token = e.null_diag_token(), thread = e.get_current_thread_id();
    const object = u(0x47b700), actor = u(object + 0xa0), base = u(object + 0xa8) - 0x4b320;
    if (base !== msg.base || object !== msg.object || actor !== msg.actor || u(actor + 0x58) !== object ||
        u(actor) !== base + 0x150b20) throw Error('actual actor identity');
    const device = msg.keyboardDevice;
    if (!Number.isInteger(device) || device < regions.BASE.DX_OBJECTS ||
        device >= regions.REGIONS.DX_OBJECTS.end || (device - regions.BASE.DX_OBJECTS) % 32 ||
        dv.getUint32(device, true) !== 7 || dv.getUint32(device + 8, true) !== 1) throw Error('actual keyboard device');
    const control = readControl(msg.control);
    if (control.deadline - control.observedAt > 2000 || control.deadline <= control.now) throw Error('controller deadline');
    const sample = () => {
      const s = readControl(msg.control);
      s.owner = { ...owner, process: Atomics.load(new Int32Array(this.memory.buffer), regions.BASE.SHARED_PROCESS_ID >>> 2) >>> 0 };
      s.owner.epoch = Number(Atomics.load(new BigUint64Array(this.memory.buffer), (regions.BASE.CALLBACK_OWNERSHIP + 8) >>> 3));
      if (e.null_diag_root() !== root || e.null_diag_token() !== token || e.get_current_thread_id() !== thread ||
          s.deadline !== control.deadline) s.unknown = true;
      return s;
    };
    this.observer = await adapter.createVerifiedDrakanActorObserver({ exports: e, moduleBytes: this.moduleBytes,
      expectedSha256: moduleSha256, owner, sample, deadline: control.deadline, maxAge: 50,
      readCode: (a, n) => this.read(a, n), pins: msg.pins, base, object, actor,
      timestamp: control.timestamp, keyboardDevice: device });
    this.runObserved = this.observer.wrap(e.run, result => this.send({ t: 'drakanObserverComplete', result }));
    const expiry = () => {
      if (!this.observer) return;
      this.status();
      if (!this.terminal) this.expiry = setTimeout(expiry, 10);
    };
    this.expiry = setTimeout(expiry, 10);
    return this.status();
  }
  status() {
    let result;
    try { result = this.observer?.snapshot() || { status: 'UNKNOWN', reason: 'not armed' }; }
    catch (_) { this.observer?.cancel('controller sample error'); result = { status: 'UNKNOWN', reason: 'controller sample error' }; }
    if (result.status === 'UNKNOWN' && !this.terminal) {
      this.terminal = true; clearTimeout(this.expiry);
      this.send({ t: 'drakanObserverUnknown', result });
    }
    return result;
  }
  cancel(reason) { this.observer?.cancel(reason); this.status(); clearTimeout(this.expiry); }
  wrapKeyboardBuffer(original) {
    const binding = this;
    return function (...args) {
      // A single persistent wrapper retains records between import operations.
      if (binding.observer && !binding.keyboard) binding.keyboard = binding.observer.wrapKeyboardBuffer(original);
      try { return Reflect.apply(binding.keyboard || original, this, args); }
      catch (e) { binding.cancel('import exception'); throw e; }
    };
  }
  run(receiver, ...args) {
    try { return Reflect.apply(this.runObserved || this.getExports().run, receiver, args); }
    finally { if (this.observer) this.status(); }
  }
}
const api = { REQUIRED_MODULE_SHAPE, verifyModuleShape, verifiedModuleSha256, MEDIA, installedPins, Controller, WorkerBinding, readControl };
if (node) module.exports = api; else self.DrakanObserverWorker = api;
})();
