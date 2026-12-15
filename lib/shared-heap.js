'use strict';
(function () {

// The system heap belongs to the emulated system authority, not a process or
// a transport connection. Only the authority calls this class. Guest addresses
// address this byte store; no process-private mirror is created.
const BASE = 0x80000000;
const CAPACITY = 0x01000000;
const HANDLE_TAG = 0xd5000000;

// v1 transfers only an explicitly owned authority domain. The caller must
// supply its authenticated census; this API never discovers or adopts actors.
const stateFault = (code, message) => { throw Object.assign(new Error(message), { code }); };
const need = (ok, message, code = 'ESHAREDHEAP_STATE') => { if (!ok) stateFault(code, message); };
function list(x, max, min = 0) {
  need(Array.isArray(x) && x.length >= min && x.length <= max &&
    Object.keys(x).length === x.length && Array.from({ length: x.length }, (_, i) => Object.hasOwn(x, i)).every(Boolean), 'invalid/sparse state list');
}
const uint = (x, max = 0xffffffff) => Number.isSafeInteger(x) && x >= 0 && x <= max;
const textId = x => typeof x === 'string' && x.length > 0 && x.length <= 256;
function fields(x, names) {
  need(x && Object.getPrototypeOf(x) === Object.prototype &&
    Reflect.ownKeys(x).every(k => typeof k === 'string') &&
    Reflect.ownKeys(x).sort().join(',') === names.split(' ').sort().join(','), 'invalid record fields');
  for (const k of Reflect.ownKeys(x)) need('value' in Object.getOwnPropertyDescriptor(x, k) && Object.getOwnPropertyDescriptor(x, k).enumerable, 'accessor in state');
}
function census(rows) {
  list(rows, 4096, 1);
  const processes = new Set(), incarnations = new Set();
  return rows.map(p => {
    fields(p, 'process session incarnation threads');
    need(textId(p.process) && textId(p.session) && textId(p.incarnation) &&
      !processes.has(p.process) && !incarnations.has(p.incarnation), 'aliased process/session incarnation', 'ESHAREDHEAP_IDENTITY');
    processes.add(p.process); incarnations.add(p.incarnation);
    list(p.threads, 4096);
    const tids = new Set(), births = new Set();
    const threads = p.threads.map(t => {
      fields(t, 'tid incarnation');
      need(uint(t.tid) && t.tid > 0 && textId(t.incarnation) && !tids.has(t.tid) && !births.has(t.incarnation), 'aliased TID incarnation', 'ESHAREDHEAP_IDENTITY');
      tids.add(t.tid); births.add(t.incarnation);
      return Object.freeze({ tid: t.tid, incarnation: t.incarnation });
    });
    return Object.freeze({ process: p.process, session: p.session, incarnation: p.incarnation, threads: Object.freeze(threads) });
  });
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function actorIn(scope, actor) {
  const p = scope.find(p => p.process === actor.process && p.session === actor.session && p.incarnation === actor.processIncarnation);
  need(p && p.threads.some(t => t.tid === actor.tid && t.incarnation === actor.tidIncarnation), 'foreign or stale actor', 'ESHAREDHEAP_EXTERNAL');
  return p;
}
function frozenState(state) {
  for (const v of Object.values(state)) {
    if (v && typeof v === 'object' && !(v instanceof Uint8Array)) { frozenState(v); Object.freeze(v); }
  }
  return Object.freeze(state);
}

class SharedHeap {
  #scope;
  #epoch = 0;
  #transactions = new WeakMap();
  constructor(options = {}) {
    this.#scope = options.identities === undefined ? null : Object.freeze(census(options.identities));
    const crypto = typeof require === 'function' ? require('node:crypto').webcrypto : globalThis.crypto;
    const generation = new Uint32Array(1);
    const seed = typeof process !== 'undefined' && process.env && process.env.WINE_ENTROPY_SEED;
    if (seed) generation[0] = (Number(seed) * 0x9e3779b1) >>> 0 | 1;  // --entropy-seed
    else do { crypto.getRandomValues(generation); } while (!(generation[0] & 0xffffff));
    this.handle = (HANDLE_TAG | (generation[0] & 0xffffff)) >>> 0;
    this.bytes = new Uint8Array(CAPACITY);
    this.view = new DataView(this.bytes.buffer);
    this.top = 0;
    this.live = new Map();
    this.free = [];
    this.sections = new Map();
    this.nextSection = 0xd6000000;
  }
  get epoch() { return this.#epoch; }
  get generation() { return this.handle & 0xffffff; }
  static validateIdentities(identities) { return census(identities); }
  reconcileOwnedThreads(identities) {
    need(this.#scope, 'unscoped census reconciliation', 'ESHAREDHEAP_SCOPE');
    const owned = census(identities);
    need(owned.length === this.#scope.length && this.#scope.every(p => owned.some(q =>
      p.process === q.process && p.session === q.session && p.incarnation === q.incarnation)),
    'process scope cannot be expanded by lifecycle updates', 'ESHAREDHEAP_EXTERNAL');
    // Retired actors must have released ownership/queues before their TID can
    // acquire another incarnation. Validate before replacing the census.
    this.#captureState(owned);
    this.#scope = Object.freeze(owned); this.#epoch++;
  }
  allocate(size, flags) {
    this.#epoch++;
    if (size > CAPACITY) return { value: 0, error: 8 };
    const extent = Math.max(8, Math.ceil(size / 8) * 8);
    let offset;
    const index = this.free.findIndex(block => block.size >= extent);
    if (index >= 0) {
      const block = this.free[index];
      offset = block.offset;
      block.offset += extent; block.size -= extent;
      if (!block.size) this.free.splice(index, 1);
    } else {
      if (extent > CAPACITY - this.top) return { value: 0, error: 8 };
      offset = this.top; this.top += extent;
    }
    const ptr = BASE + offset;
    this.live.set(ptr, { offset, extent, size });
    if (flags & 8) this.bytes.fill(0, offset, offset + extent);
    return { value: ptr, error: 0 };
  }
  release(ptr) {
    this.#epoch++;
    const block = this.live.get(ptr);
    if (!block) return { value: 0, error: 87 };
    for (const address of this.sections.keys()) {
      if (address >= ptr && address < ptr + block.extent) this.sections.delete(address);
    }
    this.live.delete(ptr);
    this.free.push({ offset: block.offset, size: block.extent });
    this.free.sort((a, b) => a.offset - b.offset);
    for (let i = this.free.length - 1; i > 0; i--) {
      const before = this.free[i - 1], after = this.free[i];
      if (before.offset + before.size === after.offset) {
        before.size += after.size; this.free.splice(i, 1);
      }
    }
    const tail = this.free[this.free.length - 1];
    if (tail && tail.offset + tail.size === this.top) {
      this.top = tail.offset; this.free.pop();
    }
    return { value: 1, error: 0 };
  }
  access(ptr, width) {
    if (![1, 2, 4].includes(width)) throw Object.assign(new Error('shared heap width'), { code: 'EINVAL' });
    for (const [base, block] of this.live) {
      if (ptr >= base && ptr - base <= block.extent - width) return ptr - BASE;
    }
    throw Object.assign(new Error('invalid shared heap memory access'), { code: 'ESHAREDHEAP_ACCESS' });
  }
  // One serialized transaction owns the counters, queue and byte publication.
  // Numeric guest TIDs can collide in different processes. The authenticated
  // transport supplies process/session identity; neither a TID nor a semaphore
  // tag alone authorizes recursion or a parked retry.
  sectionWords(address, section) {
    const offset = address - BASE;
    this.view.setInt32(offset + 4, section.recursion + section.waiters.size - 1, true);
    this.view.setUint32(offset + 8, section.recursion, true);
    this.view.setUint32(offset + 12, section.owner?.tid || 0, true);
    this.view.setUint32(offset + 16, section.global ? section.token : 0, true);
  }
  sectionWake(section) {
    if (section.owner || !section.waiters.size) return;
    const [key, waiter] = section.waiters.entries().next().value;
    section.waiters.delete(key);
    section.owner = { ...waiter, key, granted: true };
    section.recursion = 1;
  }
  retireSections(process, tid, session) {
    this.#epoch++;
    let released = 0;
    const matches = owner => owner && owner.process === process &&
      (session === undefined ? owner.tid === tid : owner.session === session);
    for (const [address, section] of this.sections) {
      for (const [key, waiter] of section.waiters) if (matches(waiter)) section.waiters.delete(key);
      if (matches(section.owner)) { section.owner = null; section.recursion = 0; released++; }
      this.sectionWake(section);
      this.sectionWords(address, section);
    }
    return released;
  }
  sectionCall(op, address, tid, generation, process, session, actor) {
    this.#epoch++;
    if (op === 27) return { value: this.retireSections(process, tid), error: 0 };
    const offset = this.access(address, 4);
    // All six words must belong to the same live allocation, even if packed.
    if (![...this.live].some(([base, block]) => address >= base && address - base <= block.extent - 24)) {
      throw Object.assign(new Error('invalid shared section extent'), { code: 'ESHAREDHEAP_ACCESS' });
    }
    const key = process + ':' + tid;
    let section = this.sections.get(address);
    if (op === 20) {
      if (section && (section.owner || section.waiters.size)) return { value: 0, error: 170 };
      if (this.nextSection >= 0xd7000000) return { value: 0, error: 8 };
      section = { token: ++this.nextSection, process, global: false, owner: null, recursion: 0, waiters: new Map() };
      if (actor) section.creator = { process, session, processIncarnation: actor.processIncarnation };
      this.sections.set(address, section);
      this.view.setUint32(offset, 0, true);
      this.view.setUint32(offset + 20, generation, true); // spin count on init
      this.sectionWords(address, section);
      return { value: 1, error: 0 };
    }
    if (!section || (!section.global && section.process !== process) ||
        (generation && generation !== section.token)) return { value: 0, error: 6 };
    if (op === 21) {
      section.global = true; this.sectionWords(address, section);
      return { value: 1, error: 0 };
    }
    if (op === 25) {
      this.sections.delete(address);
      this.bytes.fill(0, offset, offset + 24); this.view.setInt32(offset + 4, -1, true);
      return { value: 1, error: 0 };
    }
    if (op === 26) return { value: section.owner?.key !== key && !!section.owner ? 1 : 0, error: 0 };
    if (op === 22 || op === 23) {
      if (section.owner?.key === key) {
        if (section.owner.granted && op === 23) return { value: 0, error: 0 };
        if (section.owner.granted && op === 22) section.owner.granted = false;
        else section.recursion++;
      } else if (!section.owner) {
        section.owner = { key, process, tid, session, granted: false, ...(actor || {}) }; section.recursion = 1;
      } else {
        if (op === 23) return { value: 0, error: 0 };
        if (!section.waiters.has(key)) {
          if (section.waiters.size >= 4096) return { value: 0, error: 8 };
          section.waiters.set(key, { process, tid, session, ...(actor || {}) });
        }
        this.sectionWords(address, section);
        return { value: section.token, error: 0 };
      }
    } else if (op === 24) {
      if (section.owner?.key !== key || section.owner.granted) return { value: 0, error: 288 };
      if (--section.recursion === 0) { section.owner = null; this.sectionWake(section); }
    } else throw Object.assign(new Error('unsupported shared section operation'), { code: 'ENOTSUP' });
    this.sectionWords(address, section);
    return { value: 1, error: 0 };
  }

  exportState(identities) {
    need(this.#scope, 'unscoped authority cannot export', 'ESHAREDHEAP_SCOPE');
    const owned = census(identities);
    need(same(owned, this.#scope), 'ownership census differs', 'ESHAREDHEAP_EXTERNAL');
    return this.#captureState(owned);
  }
  // Trusted authority transition, never a request-driven scope adoption. The
  // transport owner first proves the COMPLETE participant census. Legacy calls
  // without authenticated lifecycle metadata cannot be captured by this path.
  // The live authority remains unscoped and exportState still rejects it.
  exportLegacyOwned(identities) {
    need(!this.#scope, 'legacy capture requires an unscoped source', 'ESHAREDHEAP_SCOPE');
    const owned = census(identities);
    const state = this.#captureState(owned);
    // Reuse the full strict graph validator without installing or changing the
    // source. These identities are validation locals, never runtime actors.
    const tag = 'validate:' + globalThis.crypto.randomUUID() + ':';
    const target = owned.map((p, i) => ({ process: tag + i, session: tag + 's' + i,
      incarnation: tag + 'p' + i, threads: p.threads.map(t => ({ tid: t.tid, incarnation: tag + 't' + i + ':' + t.tid })) }));
    const candidate = new SharedHeap({ identities: target });
    candidate.prepareImport(state, { sourceIdentities: owned, sourceGeneration: state.generation,
      expectedEpoch: candidate.epoch, expectedGeneration: candidate.generation, replace: false,
      bindings: owned.map((p, i) => ({ sourceProcess: p.process, targetProcess: target[i].process,
        threads: p.threads.map((t, j) => ({ sourceTid: t.tid, sourceIncarnation: t.incarnation,
          targetTid: target[i].threads[j].tid, targetIncarnation: target[i].threads[j].incarnation })) })) });
    return state;
  }
  #captureState(owned) {
    const packActor = a => {
      actorIn(owned, a);
      return { process: a.process, session: a.session, processIncarnation: a.processIncarnation,
        tid: a.tid, tidIncarnation: a.tidIncarnation };
    };
    const sections = [...this.sections].map(([address, r]) => {
      need(r.creator && owned.some(p => p.process === r.process && p.process === r.creator.process &&
        p.session === r.creator.session && p.incarnation === r.creator.processIncarnation), 'foreign section creator', 'ESHAREDHEAP_EXTERNAL');
      return { address, token: r.token, process: r.process, creator: { ...r.creator }, global: r.global,
        owner: r.owner ? { ...packActor(r.owner), granted: r.owner.granted } : null,
        recursion: r.recursion, waiters: [...r.waiters.values()].map(packActor) };
    });
    const state = { version: 1, base: BASE, capacity: CAPACITY, generation: this.generation, handle: this.handle,
      top: this.top, nextSection: this.nextSection, identities: owned,
      live: [...this.live].map(([address, b]) => ({ address, offset: b.offset, extent: b.extent, size: b.size })),
      free: this.free.map(b => ({ offset: b.offset, size: b.size })), sections };
    // Typed-array elements cannot be frozen by JS. Expose a new copy on each
    // read, so neither the authority nor the exported value can be changed.
    const bytes = this.bytes.slice();
    frozenState(state);
    const result = { ...state };
    Object.defineProperty(result, 'bytes', { enumerable: true, get: () => bytes.slice() });
    return Object.freeze(result);
  }
  prepareImport(input, options) {
    need(this.#scope, 'unscoped authority cannot import', 'ESHAREDHEAP_SCOPE');
    fields(options, 'sourceIdentities sourceGeneration bindings expectedEpoch expectedGeneration replace');
    need(options.expectedEpoch === this.#epoch && options.expectedGeneration === this.generation, 'stale target', 'ESHAREDHEAP_STALE');
    need(typeof options.replace === 'boolean', 'replacement must be explicit');
    need(options.replace || (!this.top && !this.live.size && !this.free.length && !this.sections.size &&
      this.nextSection === 0xd6000000 && this.bytes.every(b => b === 0)), 'target is not empty', 'ESHAREDHEAP_TARGET');
    // Copy first, then validate the entire detached graph. The codec already
    // understands Uint8Array; no sockets, functions or transport objects occur.
    need(input && typeof input === 'object', 'missing state');
    // exportState's immutable byte image deliberately uses a copying getter.
    // Other root accessors are not part of the transfer format. The final
    // epoch check also covers any reentrant byte/list getter during copying.
    for (const k of Reflect.ownKeys(input)) need(k === 'bytes' ||
      'value' in Object.getOwnPropertyDescriptor(input, k), 'accessor in state');
    const state = { ...input, bytes: input.bytes };
    fields(state, 'version base capacity generation handle top nextSection identities live free sections bytes');
    need(state.version === 1 && state.base === BASE && state.capacity === CAPACITY, 'unsupported heap format');
    need(state.generation === options.sourceGeneration && uint(state.generation, 0xffffff) && state.generation > 0 && state.handle === ((HANDLE_TAG | state.generation) >>> 0), 'heap generation/handle mismatch');
    need(Object.getPrototypeOf(state.bytes || {}) === Uint8Array.prototype && state.bytes.byteLength === CAPACITY && state.bytes.buffer instanceof ArrayBuffer, 'invalid backing bytes');
    const bytes = Uint8Array.prototype.slice.call(state.bytes);
    const source = census(state.identities), provided = census(options.sourceIdentities);
    need(same(source, provided), 'source census mismatch', 'ESHAREDHEAP_EXTERNAL');
    need(source.every(p => this.#scope.every(q => p.process !== q.process && p.session !== q.session && p.incarnation !== q.incarnation)), 'old identity aliases target', 'ESHAREDHEAP_IDENTITY');
    const bindings = options.bindings;
    list(bindings, 4096, 1);
    need(Array.isArray(bindings) && bindings.length === source.length && bindings.length === this.#scope.length, 'incomplete identity bijection', 'ESHAREDHEAP_IDENTITY');
    const destinations = new Set();
    const remap = new Map();
    for (const p of source) {
      const rows = bindings.filter(b => b.sourceProcess === p.process);
      need(rows.length === 1, 'source binding not unique', 'ESHAREDHEAP_IDENTITY');
      const b = rows[0]; fields(b, 'sourceProcess targetProcess threads');
      const q = this.#scope.find(q => q.process === b.targetProcess);
      need(q && !destinations.has(q.process), 'target binding not owned/unique', 'ESHAREDHEAP_IDENTITY');
      destinations.add(q.process);
      list(b.threads, 4096);
      need(b.threads.length === p.threads.length && b.threads.length === q.threads.length, 'incomplete thread bijection', 'ESHAREDHEAP_IDENTITY');
      const tids = new Set();
      const threads = new Map();
      for (const t of p.threads) {
        const ts = b.threads.filter(x => x.sourceTid === t.tid && x.sourceIncarnation === t.incarnation);
        need(ts.length === 1, 'missing source TID incarnation', 'ESHAREDHEAP_IDENTITY');
        const x = ts[0]; fields(x, 'sourceTid sourceIncarnation targetTid targetIncarnation');
        need(q.threads.some(u => u.tid === x.targetTid && u.incarnation === x.targetIncarnation) && !tids.has(x.targetTid), 'target TID not owned/unique', 'ESHAREDHEAP_IDENTITY');
        tids.add(x.targetTid); threads.set(t.tid, { process: q.process, session: q.session, processIncarnation: q.incarnation, tid: x.targetTid, tidIncarnation: x.targetIncarnation });
      }
      remap.set(p.process, { process: q, threads });
    }
    const actor = a => {
      fields(a, 'process session processIncarnation tid tidIncarnation'); actorIn(source, a);
      return { ...remap.get(a.process).threads.get(a.tid) };
    };
    need(uint(state.top, CAPACITY) && state.top % 8 === 0, 'invalid heap top');
    need(uint(state.nextSection) && state.nextSection >= 0xd6000000 && state.nextSection <= 0xd7000000, 'invalid section cursor');
    list(state.live, CAPACITY / 8); list(state.free, CAPACITY / 8);
    const live = new Map(), free = [], ranges = [];
    for (const b of state.live) {
      fields(b, 'address offset extent size');
      need(uint(b.offset, state.top) && b.offset % 8 === 0 && uint(b.extent, state.top) && b.extent >= 8 && b.extent % 8 === 0 && b.extent <= state.top - b.offset && uint(b.size, b.extent) && b.address === BASE + b.offset && !live.has(b.address), 'invalid live allocation');
      live.set(b.address, { offset: b.offset, extent: b.extent, size: b.size }); ranges.push({ offset: b.offset, size: b.extent });
    }
    let end = -1;
    for (const b of state.free) {
      fields(b, 'offset size');
      need(uint(b.offset, state.top) && b.offset % 8 === 0 && uint(b.size, state.top) && b.size >= 8 && b.size % 8 === 0 && b.offset > end && b.size < state.top - b.offset, 'invalid/uncoalesced free extent');
      end = b.offset + b.size; free.push({ ...b }); ranges.push({ ...b });
    }
    ranges.sort((a, b) => a.offset - b.offset);
    let cursor = 0;
    for (const b of ranges) { need(b.offset === cursor, 'allocator overlap or uncovered extent'); cursor += b.size; }
    need(cursor === state.top, 'allocator does not cover top');
    list(state.sections, Math.floor(CAPACITY / 24));
    // Validation collections are local to this synchronous preparation. Only
    // the detached candidate survives, behind an unforgeable transaction token.
    const sections = new Map(), tokens = new Set();
    const sourceView = new DataView(bytes.buffer);
    for (const r of state.sections) {
      fields(r, 'address token process creator global owner recursion waiters');
      need(uint(r.address) && r.address % 4 === 0 && [...live].some(([a, b]) => r.address >= a && r.address - a <= b.extent - 24) && !sections.has(r.address), 'foreign/duplicate section address');
      need(uint(r.token) && r.token > 0xd6000000 && r.token <= state.nextSection && !tokens.has(r.token) && typeof r.global === 'boolean', 'invalid section token'); tokens.add(r.token);
      fields(r.creator, 'process session processIncarnation');
      const p = source.find(p => p.process === r.process && p.process === r.creator.process && p.session === r.creator.session && p.incarnation === r.creator.processIncarnation);
      need(p, 'foreign creator incarnation', 'ESHAREDHEAP_EXTERNAL');
      const q = remap.get(p.process).process;
      need(uint(r.recursion, 0x7fffffff), 'invalid recursion'); list(r.waiters, 4096);
      let owner = null;
      if (r.owner !== null) {
        fields(r.owner, 'process session processIncarnation tid tidIncarnation granted');
        need(typeof r.owner.granted === 'boolean' && r.recursion > 0 && (!r.owner.granted || r.recursion === 1), 'invalid reserved grant');
        need(r.global || r.owner.process === r.process, 'foreign private section owner', 'ESHAREDHEAP_EXTERNAL');
        const { granted, ...a } = r.owner; owner = { ...actor(a), granted }; owner.key = owner.process + ':' + owner.tid;
      } else need(r.recursion === 0 && r.waiters.length === 0, 'owner/recursion inconsistency');
      const waiters = new Map();
      for (const a of r.waiters) {
        need(r.global || a.process === r.process, 'foreign private section waiter', 'ESHAREDHEAP_EXTERNAL');
        const w = actor(a), key = w.process + ':' + w.tid;
        need(key !== owner?.key && !waiters.has(key), 'duplicate owner/waiter'); waiters.set(key, w);
      }
      const offset = r.address - BASE;
      need(sourceView.getInt32(offset + 4, true) === r.recursion + r.waiters.length - 1 && sourceView.getUint32(offset + 8, true) === r.recursion && sourceView.getUint32(offset + 12, true) === (r.owner?.tid || 0) && sourceView.getUint32(offset + 16, true) === (r.global ? r.token : 0), 'section bytes disagree with records');
      sections.set(r.address, { token: r.token, process: q.process, creator: { process: q.process, session: q.session, processIncarnation: q.incarnation }, global: r.global, owner, recursion: r.recursion, waiters });
      // TID rebinding is the sole byte rewrite; execution frames are outside
      // this heap API and must be rebound by their own session participants.
      sourceView.setUint32(offset + 12, owner?.tid || 0, true);
    }
    const candidate = { bytes, view: sourceView, handle: state.handle, top: state.top, live, free, sections, nextSection: state.nextSection };
    need(options.expectedEpoch === this.#epoch && options.expectedGeneration === this.generation,
      'target changed during prepare', 'ESHAREDHEAP_STALE');
    const token = Object.freeze({});
    this.#transactions.set(token, { candidate, epoch: this.#epoch, generation: this.generation });
    return token;
  }
  commitImport(token) {
    const tx = this.#transactions.get(token);
    need(tx, 'unknown/consumed import transaction', 'ESHAREDHEAP_TRANSACTION');
    need(tx.epoch === this.#epoch && tx.generation === this.generation, 'target changed after prepare', 'ESHAREDHEAP_STALE');
    // No callbacks, byte copies, parsing or allocation after this point.
    // All candidate objects are detached, validated and inaccessible to callers.
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(this))) {
      if (Object.hasOwn(tx.candidate, k)) need('value' in d && d.writable, 'target field not writable', 'ESHAREDHEAP_TARGET');
    }
    need(Object.keys(tx.candidate).every(k => Object.hasOwn(this, k)), 'target field missing', 'ESHAREDHEAP_TARGET');
    Object.assign(this, tx.candidate);
    this.#epoch++;
    this.#transactions.delete(token);
    return this.#epoch;
  }

  call(op, a, b, c, d, identity) {
    // Scoped calls are a trusted authority seam, not a wire protocol. All
    // callers, including byte/allocator users, must belong to this domain.
    let actor;
    if (this.#scope) {
      need(identity, 'missing scoped actor', 'ESHAREDHEAP_EXTERNAL');
      actor = { process: identity.process, session: identity.session, processIncarnation: identity.processIncarnation,
        tid: identity.tid, tidIncarnation: identity.tidIncarnation };
      actorIn(this.#scope, actor);
      if (op >= 20 && op <= 27) need(b === actor.tid, 'TID differs from authenticated actor', 'ESHAREDHEAP_IDENTITY');
    } else if (identity?.processIncarnation && identity?.tidIncarnation) {
      // Supplied only by the authority's registered transport lifecycle. Keep
      // metadata from creation onward; an old actor cannot be invented later.
      actor = { process: identity.process, session: identity.session, processIncarnation: identity.processIncarnation,
        tid: identity.tid, tidIncarnation: identity.tidIncarnation };
      if (op >= 20 && op <= 27) need(b === actor.tid, 'TID differs from registered actor', 'ESHAREDHEAP_IDENTITY');
    }
    this.#epoch++;
    if (op >= 20 && op <= 27) {
      if (!identity?.process || !identity?.session) throw Object.assign(new Error('missing shared section identity'), { code: 'EINVAL' });
      return this.sectionCall(op, a, b, c, identity.process, identity.session, actor);
    }
    if (op === 1) return { value: this.handle, error: 0 };
    if (op === 13) {
      const offset = this.access(a, d);
      const old = this.view['getUint' + d * 8](offset, true);
      const mask = d === 4 ? 0xffffffff : (1 << (d * 8)) - 1;
      if (old === ((b & mask) >>> 0)) this.view['setUint' + d * 8](offset, c, true);
      return { value: old, error: 0 };
    }
    if (op === 10 || op === 11) {
      const offset = this.access(a, b);
      const method = (op === 10 ? 'getUint' : 'setUint') + b * 8;
      if (op === 10) return { value: this.view[method](offset, true), error: 0 };
      this.view[method](offset, c, true);
      return { value: 1, error: 0 };
    }
    if (a !== this.handle) return { value: op === 6 ? 0xffffffff : 0, error: 6 };
    if ([3, 4, 5, 6].includes(op)) {
      const allowed = op === 3 ? 9 : op === 5 ? 25 : 1;
      if (b & ~allowed) return { value: op === 6 ? 0xffffffff : 0, error: b & 4 ? 50 : 87 };
    }
    if (op === 2) return { value: 1, error: 0 }; // System lifetime; HeapDestroy cannot retire it.
    if (op === 3) return this.allocate(c, b);
    if (op === 4) return this.release(c);
    if (op === 5) {
      const block = this.live.get(c);
      if (!block) return { value: 0, error: 87 };
      if (d <= block.extent) {
        if ((b & 8) && d > block.size) this.bytes.fill(0, block.offset + block.size, block.offset + d);
        block.size = d;
        return { value: c, error: 0 };
      }
      if (b & 16) return { value: 0, error: 8 };
      const next = this.allocate(d, b);
      if (!next.value) return next;
      this.bytes.copyWithin(next.value - BASE, block.offset, block.offset + block.size);
      this.release(c);
      return next;
    }
    if (op === 6) return { value: this.live.get(c)?.size ?? 0xffffffff, error: this.live.has(c) ? 0 : 87 };
    if (op === 7) return { value: !(b & ~1) && (!c || this.live.has(c)) ? 1 : 0, error: 0 };
    throw Object.assign(new Error('unsupported shared heap operation'), { code: 'ENOTSUP' });
  }
}
// Browser host imports run on the desktop's page thread, including calls from
// real guest Workers. Separate emulated process memories therefore serialize
// through this one authority, just as Node peers use the namespace server.
let systemHeap;
const browserProcesses = new WeakMap();
let nextBrowserProcess = 0;
const api = { SharedHeap, BASE, CAPACITY, HANDLE_TAG,
  systemOperation(op, a, b, c, d, memory) {
    if (!systemHeap) systemHeap = new SharedHeap();
    let identity;
    if (op >= 20 && op <= 27) {
      if (!memory || typeof memory !== 'object') throw new Error('missing browser process memory identity');
      if (!browserProcesses.has(memory)) browserProcesses.set(memory, String(++nextBrowserProcess));
      const process = browserProcesses.get(memory) + ':' + (d >>> 0);
      identity = { process, session: process };
    }
    return systemHeap.call(op >>> 0, a >>> 0, b >>> 0, c >>> 0, d >>> 0, identity);
  } };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else globalThis.SharedHeapAuthority = api;
})();
