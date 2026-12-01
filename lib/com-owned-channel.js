'use strict';

// Authority-side COM object identities and byte requests. No guest address,
// CPU, memory object, or callback is accepted here. Guest continuations are
// serviced separately by the authenticated exporter that owns each ticket.
const comIds = require('./com-ids');
const {OwnedComActivation}=require('./com-owned-activation');
const MAX_BYTES = 1024 * 1024;
const MAX_QUEUE = 256;
const MAX_EXPORTS = 4096;
const guid = /^[0-9a-f]{32}$/;
const pin = /^[0-9a-f]{64}$/;
const id = n => {for(let attempt=0;attempt<8;attempt++){const value=comIds.hex(n);if(!/^0+$/.test(value))return value;}throw new Error('COM identity entropy failure');};
const fail = code => { throw Object.assign(new Error(code), { code }); };
const requireGuid = value => {
  if (typeof value !== 'string' || !guid.test(value) || /^0+$/.test(value)) fail('EINVAL');
  return value;
};
const bytes = value => {
  if (!(value instanceof Uint8Array) || value.byteLength > MAX_BYTES) fail('EINVAL');
  return Uint8Array.from(value);
};
const ownerKey = owner => {
  if (!owner || !Number.isSafeInteger(owner.thread) || owner.thread < 1 || owner.thread > 16 ||
      typeof owner.generation !== 'string' || owner.generation.length > 20 || !/^[1-9][0-9]*$/.test(owner.generation) ||
      BigInt(owner.generation) > 0xffffffffffffffffn ||
      !pin.test(owner.source || '') || !pin.test(owner.module || '')) fail('EINVAL');
  return [owner.thread, owner.generation, owner.source, owner.module].join(':');
};

class OwnedComAuthority {
  constructor() {
    this.sessions = new Map();this.exports = new Map();this.requests = new Map();
    this.activation=new OwnedComActivation(this);
  }
  connect(identity) {
    // identity is assigned by the authenticated transport, never taken from
    // an object reference supplied by a caller.
    if (typeof identity !== 'string' || !identity || this.sessions.has(identity)) fail('EAUTH');
    const session = { identity, oxid: id(8), owners: new Map(), lastGeneration: new Map(), queue: [], live: true };
    this.sessions.set(identity, session);return session;
  }
  check(session) {
    if (!session?.live || this.sessions.get(session.identity) !== session) fail('ECLOSED');
  }
  registerOwner(session, descriptor) {
    this.check(session);const key = ownerKey(descriptor);
    if (session.owners.has(descriptor.thread)) fail('EALREADY');
    if (BigInt(descriptor.generation) <= (session.lastGeneration.get(descriptor.thread) || 0n)) fail('ESTALE');
    const owner = Object.freeze({ ...descriptor, key });
    session.owners.set(owner.thread, owner);session.lastGeneration.set(owner.thread, BigInt(owner.generation));return owner;
  }
  owner(session, descriptor) {
    this.check(session);const current = session.owners.get(descriptor?.thread);
    if (!current || ownerKey(descriptor) !== current.key) fail('ESTALE');
    return current;
  }
  prepareExport(session, descriptor, iid, mode, objectIdentity) {
    const owner = this.owner(session, descriptor);requireGuid(iid);
    // Weak-table lifetimes require a separate owner-side liveness service.
    if (mode !== 0 && mode !== 1) fail('ENOTSUP');
    if (typeof objectIdentity !== 'string' || !guid.test(objectIdentity)) fail('EINVAL');
    if (this.exports.size >= MAX_EXPORTS) fail('ENOSPC');
    let oid;
    for (const entry of this.exports.values()) {
      if (entry.session === session && entry.owner === owner && entry.objectIdentity === objectIdentity) {
        oid = entry.oid;break;
      }
    }
    const entry = { session, owner, iid, mode, objectIdentity, oxid: session.oxid,
      oid: oid || id(8), ipid: id(16), packet: true, committed: false,
      proxies: new Map(), calls: 0, retiring: false };
    this.exports.set(entry.ipid, entry);
    return this.reference(entry);
  }
  reference(entry) {
    return Object.freeze({ oxid: entry.oxid, oid: entry.oid, ipid: entry.ipid,
      iid: entry.iid, publicRefs: entry.mode === 0 ? 1 : 0 });
  }
  lookup(reference, committed = true) {
    if (!reference || !/^[0-9a-f]{16}$/.test(reference.oxid || '') ||
        !/^[0-9a-f]{16}$/.test(reference.oid || '')) fail('EINVAL');
    requireGuid(reference.ipid);requireGuid(reference.iid);
    const entry = this.exports.get(reference.ipid);
    if (!entry || entry.retiring || (committed && !entry.committed) ||
        entry.oxid !== reference.oxid || entry.oid !== reference.oid ||
        entry.iid !== reference.iid || reference.publicRefs !== (entry.mode === 0 ? 1 : 0)) fail('EDISCONNECTED');
    this.owner(entry.session, entry.owner);return entry;
  }
  commitExport(session, descriptor, reference) {
    const owner = this.owner(session, descriptor), entry = this.lookup(reference, false);
    if (entry.session !== session || entry.owner !== owner || entry.committed) fail('ESTALE');
    entry.committed = true;
  }
  abandonExport(session, descriptor, reference) {
    const owner = this.owner(session, descriptor), entry = this.lookup(reference, false);
    if (entry.session !== session || entry.owner !== owner || entry.committed) fail('ESTALE');
    this.exports.delete(entry.ipid);
    // The owner still owns its unpublished IUnknown/stub references and must
    // release them on its continuation. No packet was exposed to a client.
  }
  consume(session, descriptor, reference) {
    const owner = this.owner(session, descriptor), entry = this.lookup(reference);
    if (!entry.packet) fail('EDISCONNECTED');
    const token = id(16);
    entry.proxies.set(token, { session, owner });
    if (entry.mode === 0) entry.packet = false;
    return Object.freeze({ token, reference: this.reference(entry) });
  }
  proxy(session, descriptor, reference, token) {
    const owner = this.owner(session, descriptor), entry = this.lookup(reference);
    const lease = entry.proxies.get(token);
    if (!lease || lease.session !== session || lease.owner !== owner) fail('ESTALE');
    return entry;
  }
  releaseProxy(session, descriptor, reference, token) {
    const entry = this.proxy(session, descriptor, reference, token);
    entry.proxies.delete(token);this.maybeRetire(entry);
  }
  releaseData(session, descriptor, reference) {
    const owner = this.owner(session, descriptor), entry = this.lookup(reference);
    // CoReleaseMarshalData belongs to the apartment that produced the packet.
    if (entry.session !== session || entry.owner !== owner || !entry.packet) fail('ESTALE');
    entry.packet = false;this.maybeRetire(entry);
  }
  submit(session, descriptor, reference, token, request) {
    const entry = this.proxy(session, descriptor, reference, token);
    if (!request || !Number.isInteger(request.method) || request.method < 3 || request.method > 65535 ||
        !Number.isInteger(request.representation) || request.representation < 0 || request.representation > 0xffffffff ||
        !Number.isInteger(request.flags) || request.flags < 0 || request.flags > 0xffffffff) fail('EINVAL');
    if (entry.session.queue.length >= MAX_QUEUE || this.requests.size >= MAX_EXPORTS) fail('ENOSPC');
    const payload = bytes(request.bytes), ticket = id(16);
    const row = { ticket, entry, caller: session, callerOwner: session.owners.get(descriptor.thread),
      method: request.method, representation: request.representation, flags: request.flags,
      bytes: payload, state: 'queued' };
    this.requests.set(ticket, row);entry.calls++;entry.session.queue.push(row);
    return ticket;
  }
  queryInterface(session, descriptor, reference, token, iid) {
    const entry = this.proxy(session, descriptor, reference, token);
    if (typeof iid !== 'string' || !guid.test(iid)) fail('EINVAL');
    if (entry.session.queue.length >= MAX_QUEUE || this.requests.size >= MAX_EXPORTS) fail('ENOSPC');
    const ticket = id(16), row = { ticket, kind: 'queryInterface', iid, entry,
      caller: session, callerOwner: session.owners.get(descriptor.thread), state: 'queued' };
    this.requests.set(ticket, row);entry.calls++;entry.session.queue.push(row);return ticket;
  }
  cancelQuery(session, descriptor, ticket) {
    return this.cancelRequest(session,descriptor,ticket,'queryInterface');
  }
  cancelCall(session, descriptor, ticket) {
    return this.cancelRequest(session,descriptor,ticket,'invoke');
  }
  cancelRequest(session, descriptor, ticket, kind) {
    const owner = this.owner(session, descriptor), row = this.requests.get(ticket);
    if (!row || (row.kind||'invoke') !== kind || row.caller !== session || row.callerOwner !== owner) fail('ESTALE');
    if (row.state === 'executing') { row.cancelled = true;return; }
    if (row.state === 'queued') {
      row.entry.calls--;row.entry.session.queue = row.entry.session.queue.filter(x => x !== row);
      this.maybeRetire(row.entry);
    } else if (row.response?.lease) {
      // A server retirement may already have removed the export. Discarding
      // this unpolled reply must still succeed for the authenticated caller.
      const result = this.exports.get(row.response.reference.ipid);
      if (result?.proxies.delete(row.response.lease.token)) this.maybeRetire(result);
    }
    for (const attachment of row.response?.attachments || []) {
      const entry=this.exports.get(attachment.reference.ipid);
      if(entry?.proxies.delete(attachment.token))this.maybeRetire(entry);
    }
    this.requests.delete(ticket);
  }
  take(session, descriptor) {
    const owner = this.owner(session, descriptor);
    const at = session.queue.findIndex(row => row.entry.owner === owner && row.state === 'queued');
    if (at < 0) return null;
    const row = session.queue.splice(at, 1)[0];row.state = 'executing';
    return Object.freeze({ ticket: row.ticket, kind: row.kind || 'invoke',
      ...(row.kind === 'queryInterface' ? { iid: row.iid } : {}),
      reference: this.reference(row.entry), method: row.method,
      representation: row.representation, flags: row.flags,
      bytes: row.bytes ? Uint8Array.from(row.bytes) : new Uint8Array() });
  }
  complete(session, descriptor, ticket, response) {
    const owner = this.owner(session, descriptor), row = this.requests.get(ticket);
    if (!row || row.state !== 'executing' || row.entry.session !== session || row.entry.owner !== owner) fail('ESTALE');
    if (row.kind === 'retire') {
      this.requests.delete(ticket);this.exports.delete(row.entry.ipid);return;
    }
    if (!response || !Number.isInteger(response.hresult) || response.hresult < 0 || response.hresult > 0xffffffff ||
        !Number.isInteger(response.status) || response.status < 0 || response.status > 0xffffffff) fail('EINVAL');
    const reply = bytes(response.bytes);
    let result = null;
    if (row.kind === 'queryInterface') {
      if (reply.length || response.status !== 0) fail('EINVAL');
      if (response.hresult >>> 31) {
        if (response.reference != null) fail('EINVAL');
      } else {
        result = this.lookup(response.reference);
        if (result.session !== session || result.owner !== owner || result.iid !== row.iid ||
            result.oxid !== row.entry.oxid || result.oid !== row.entry.oid ||
            result.mode !== 0 || !result.packet || result.proxies.size) fail('EINVAL');
      }
    }
    // Returned interfaces are authenticated export packets, independent of
    // opaque application bytes. Transfer custody even when no reply is polled.
    const attachments=response.attachments || [];
    if(!Array.isArray(attachments)||attachments.length>16384)fail('EINVAL');
    const seen=new Set(),attached=attachments.map(reference=>{
      const entry=this.lookup(reference);
      if(row.kind==='queryInterface'||seen.has(entry.ipid)||entry.session!==session||entry.owner!==owner||
          entry.mode!==0||!entry.packet||entry.proxies.size)fail('EINVAL');
      seen.add(entry.ipid);return entry;
    });
    // Revalidate both sides after the actual guest callback, including a call
    // that suspended. Replacement never publishes a result to an old caller.
    let callerLive = !row.cancelled;
    try { this.owner(row.caller, row.callerOwner); } catch (_) { callerLive = false; }
    row.entry.calls--;row.state = 'completed';row.bytes = null;
    let lease = null;
    if (result) {
      // Transfer the returned marshal packet to this exact caller before
      // publishing completion. Retirement can then release an unpolled reply.
      if (callerLive) lease = this.consume(row.caller, row.callerOwner, response.reference);
      else { result.packet = false;this.maybeRetire(result); }
    }
    const transferred=[];
    for(const entry of attached){
      if(callerLive)transferred.push(this.consume(row.caller,row.callerOwner,this.reference(entry)));
      else {entry.packet=false;this.maybeRetire(entry);}
    }
    if (callerLive) row.response = Object.freeze({ hresult: response.hresult, ...(transferred.length?{attachments:transferred}:{}),
      status: response.status, bytes: reply,
      ...(row.kind === 'queryInterface' ? { reference: result ? this.reference(result) : null, lease } : {}) });
    else this.requests.delete(ticket);
    this.maybeRetire(row.entry);
  }
  failCall(session, descriptor, ticket) {
    const owner=this.owner(session,descriptor),row=this.requests.get(ticket);
    if(!row||(row.kind||'invoke')!=='invoke'||row.state!=='executing'||
        row.entry.session!==session||row.entry.owner!==owner)fail('ESTALE');
    // The actual exporting continuation has unwound without a method result.
    // Release its executing pin and expose RPC disconnection, never S_OK or
    // fabricated output bytes. A cancelled caller receives no later response.
    row.entry.calls--;row.state='completed';row.bytes=null;row.error='EDISCONNECTED';
    if(row.cancelled)this.requests.delete(ticket);
    this.maybeRetire(row.entry);
  }
  poll(session, descriptor, ticket) {
    const owner = this.owner(session, descriptor), row = this.requests.get(ticket);
    if (!row || row.cancelled || row.caller !== session || row.callerOwner !== owner) fail('ESTALE');
    if (row.state !== 'completed') return null;
    this.requests.delete(ticket);
    if (row.error) fail(row.error);
    return { ...row.response, bytes: Uint8Array.from(row.response.bytes) };
  }
  maybeRetire(entry) {
    if (entry.packet || entry.proxies.size || entry.calls || entry.retiring) return;
    // The exporter must execute actual stub Disconnect/Release and canonical
    // IUnknown Release before acknowledging this retirement ticket.
    entry.retiring = true;
    const row = { ticket: id(16), kind: 'retire', entry, state: 'queued' };
    this.requests.set(row.ticket, row);entry.session.queue.push(row);
  }
  retireOwner(session, descriptor) {
    const owner = this.owner(session, descriptor);session.owners.delete(owner.thread);
    this.activation.retireOwner(session,owner);
    for (const row of [...this.requests.values()]) {
      if (row.entry.session === session && row.entry.owner === owner) {
        if (!row.cancelled && row.caller?.live && row.caller.owners.get(row.callerOwner.thread) === row.callerOwner) {
          row.state = 'completed';row.error = 'EDISCONNECTED';row.bytes = null;
        } else this.requests.delete(row.ticket);
      } else if (row.caller === session && row.callerOwner === owner && row.state !== 'executing') {
        this.requests.delete(row.ticket);
        if(row.state === 'queued') {
          row.entry.calls--;row.entry.session.queue=row.entry.session.queue.filter(x=>x!==row);
        }
        row.state = 'cancelled';this.maybeRetire(row.entry);
      }
    }
    session.queue = session.queue.filter(row => row.entry.owner !== owner);
    for (const [ipid, entry] of this.exports) {
      if (entry.session === session && entry.owner === owner) this.exports.delete(ipid);
      else {
        for (const [token, lease] of entry.proxies)
          if (lease.session === session && lease.owner === owner) entry.proxies.delete(token);
        this.maybeRetire(entry);
      }
    }
  }
  // Snapshot (docs/snapshot.md, part `desktop`): the whole authority as
  // JSON -- every session's OXID, owners and generations, every export with
  // its proxy leases, every request row (queued, executing or an unpolled
  // reply) and the activation tables. Object links become identities
  // (session identity, owner descriptor, IPID, ticket); the identity stream
  // (lib/com-ids.js) is saved with them, so new identities match too.
  snapshotState(now = performance.now()) {
    const ownerRef = (session, owner) => owner ? { s: session.identity, thread: owner.thread,
      generation: owner.generation, source: owner.source, module: owner.module } : null;
    const entries = [], entryAt = new Map(), rows = [], rowAt = new Map();
    const addEntry = entry => {
      if (!entryAt.has(entry)) { entryAt.set(entry, entries.length); entries.push(entry); }
      return entryAt.get(entry);
    };
    const addRow = row => { if (!rowAt.has(row)) { rowAt.set(row, rows.length); rows.push(row); } return rowAt.get(row); };
    for (const entry of this.exports.values()) addEntry(entry);
    for (const row of this.requests.values()) addRow(row);
    for (const session of this.sessions.values()) for (const row of session.queue) addRow(row);
    for (const row of rows) addEntry(row.entry);
    const b64 = value => value ? Buffer.from(value).toString('base64') : null;
    return {
      ids: require('./com-ids').state(),
      sessions: [...this.sessions.values()].map(s => ({ identity: s.identity, oxid: s.oxid, live: s.live,
        owners: [...s.owners.values()].map(o => ownerRef(s, o)),
        lastGeneration: [...s.lastGeneration].map(([t, g]) => [t, g.toString()]),
        queue: s.queue.map(row => rowAt.get(row)) })),
      entries: entries.map(e => ({ listed: this.exports.get(e.ipid) === e, session: e.session.identity,
        owner: ownerRef(e.session, e.owner), iid: e.iid, mode: e.mode, objectIdentity: e.objectIdentity,
        oxid: e.oxid, oid: e.oid, ipid: e.ipid, packet: e.packet, committed: e.committed,
        proxies: [...e.proxies].map(([token, lease]) => [token, ownerRef(lease.session, lease.owner)]),
        calls: e.calls, retiring: e.retiring })),
      requests: rows.map(r => ({ listed: this.requests.get(r.ticket) === r, ticket: r.ticket, kind: r.kind,
        iid: r.iid, entry: entryAt.get(r.entry), caller: r.caller ? r.caller.identity : null,
        callerOwner: r.caller ? ownerRef(r.caller, r.callerOwner) : null, method: r.method,
        representation: r.representation, flags: r.flags, bytes: b64(r.bytes), state: r.state,
        cancelled: r.cancelled, error: r.error,
        response: r.response ? { ...r.response, bytes: b64(r.response.bytes) } : r.response })),
      activation: this.activation.snapshotState(ownerRef, now),
    };
  }
  // Inverse of snapshotState over sessions the namespace restore has already
  // connected (lib/process-desktop.js restoreAll). A session or owner that a
  // row names but that is gone (retired) comes back as an equally dead one.
  restoreState(state, now = performance.now()) {
    require('./com-ids').restore(state.ids);
    const dead = new Map(), detached = new Map();
    const session = identity => {
      if (identity == null) return undefined;
      const live = this.sessions.get(identity);
      if (live) return live;
      if (!dead.has(identity)) dead.set(identity, { identity, oxid: null, owners: new Map(),
        lastGeneration: new Map(), queue: [], live: false });
      return dead.get(identity);
    };
    const owner = ref => {
      if (!ref) return undefined;
      const descriptor = { thread: ref.thread, generation: ref.generation, source: ref.source, module: ref.module };
      const key = ownerKey(descriptor), current = session(ref.s).owners.get(ref.thread);
      if (current && current.key === key) return current;
      if (!detached.has(key)) detached.set(key, Object.freeze({ ...descriptor, key }));
      return detached.get(key);
    };
    for (const saved of state.sessions) {
      const s = this.sessions.get(saved.identity);
      if (!s) fail('EINVAL');
      s.oxid = saved.oxid; s.live = saved.live; s.queue = [];
      s.owners = new Map(saved.owners.map(ref => {
        const d = { thread: ref.thread, generation: ref.generation, source: ref.source, module: ref.module };
        return [ref.thread, Object.freeze({ ...d, key: ownerKey(d) })];
      }));
      s.lastGeneration = new Map(saved.lastGeneration.map(([t, g]) => [t, BigInt(g)]));
    }
    const entries = state.entries.map(e => ({ session: session(e.session), owner: owner(e.owner), iid: e.iid,
      mode: e.mode, objectIdentity: e.objectIdentity, oxid: e.oxid, oid: e.oid, ipid: e.ipid, packet: e.packet,
      committed: e.committed, calls: e.calls, retiring: e.retiring,
      proxies: new Map(e.proxies.map(([token, ref]) => [token, { session: session(ref.s), owner: owner(ref) }])) }));
    const raw = value => value == null ? value : Uint8Array.from(Buffer.from(value, 'base64'));
    const rows = state.requests.map(r => {
      const row = { ticket: r.ticket, entry: entries[r.entry], state: r.state };
      if (r.kind !== undefined) row.kind = r.kind;
      if (r.iid !== undefined) row.iid = r.iid;
      if (r.caller != null) { row.caller = session(r.caller); row.callerOwner = owner(r.callerOwner); }
      for (const k of ['method', 'representation', 'flags', 'cancelled', 'error']) if (r[k] !== undefined) row[k] = r[k];
      if (r.bytes !== undefined) row.bytes = raw(r.bytes);
      if (r.response) row.response = Object.freeze({ ...r.response, bytes: raw(r.response.bytes) });
      else if (r.response !== undefined) row.response = r.response;
      return row;
    });
    for (const saved of state.sessions) this.sessions.get(saved.identity).queue = saved.queue.map(i => rows[i]);
    this.exports = new Map(state.entries.map((e, i) => [e, entries[i]]).filter(([e]) => e.listed).map(([e, x]) => [e.ipid, x]));
    this.requests = new Map(state.requests.map((r, i) => [r, rows[i]]).filter(([r]) => r.listed).map(([r, x]) => [r.ticket, x]));
    this.activation.restoreState(state.activation, { session, owner }, now);
  }
  disconnect(session) {
    this.check(session);
    for (const owner of [...session.owners.values()]) this.retireOwner(session, owner);
    session.live = false;session.queue.length = 0;this.sessions.delete(session.identity);
  }
}

module.exports = { OwnedComAuthority, MAX_BYTES };
