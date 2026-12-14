'use strict';
// One authority per existing emulator-created fork tree. Only inherited IPC
// links carry these messages. Identities are guest DWORDs plus opaque object
// incarnations; neither OS PIDs nor a filesystem/service directory is used.
//
// Object ids only need to be unique within their tree. A root draws a random
// id, except under --entropy-seed (WINE_ENTROPY_SEED), where it is derived
// from the seed and its guest PID, as lib/com-ids.js draws COM identities:
// two seeded boots, and a fresh boot vs a snapshot load, then save the same
// part `process-tree`. Every other object id is childId(): this tree's id
// plus its saved serial, so it is unique in the tree and the same after a load.
const { randomUUID, createHash } = require('node:crypto');
const TAG = 'native-process-object';
function rootId(pid) {
  const seed = typeof process !== 'undefined' && process.env ? process.env.WINE_ENTROPY_SEED : undefined;
  if (seed === undefined || seed === '') return randomUUID();
  const h = createHash('sha256').update(`wine-assembly native-process-tree v1:entropy ${seed}:root ${pid >>> 0}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
class NativeProcessTree {
  constructor({ pid, id = rootId(pid), parent = null, onUpdate = () => {} }) {
    this.pid = pid >>> 0; this.id = id; this.parent = parent;
    this.onUpdate = onUpdate; this.children = new Set(); this.pending = new Map();
    this.rows = new Map(); this.directory = new Map(); this.ended = new Set();
    this.serial = 0; this.closed = false; this.retired = new Set();
    if (!parent) this.apply({ op: 'birth', pid: this.pid, id, owner: id });
    else parent.on('message', this.parentListener = m => this.receiveParent(m));
  }
  token() { return this.id + ':' + ++this.serial; }
  childId() { return this.id + '/' + ++this.serial; }
  send(link, value) { if (link?.connected) link.send({ t: TAG, ...value }, () => {}); }
  broadcast(row) {
    this.onUpdate(row);
    for (const child of this.children) this.send(child, { update: row });
  }
  retire(row) {
    if (!row.exited || row.refs.size) return;
    this.rows.delete(row.id); this.retired.add(row.id);
    if (this.directory.get(row.pid) === row.id) this.directory.delete(row.pid);
    this.broadcast({ id: row.id, pid: row.pid, retired: true });
  }
  scalar(row) {
    return { id: row.id, pid: row.pid, exited: row.exited, exitCode: row.exitCode >>> 0,
      inputIdleConsole: !!row.inputIdleConsole, inputIdleState: row.inputIdleState >>> 0 };
  }
  apply(q) {
    if (q.op === 'birth') {
      if (!Number.isInteger(q.pid) || q.pid < 1 || q.pid > 0xffffffff || typeof q.id !== 'string') return -87;
      if (this.retired.has(q.id)) return -87;
      if (this.rows.has(q.id)) return this.scalar(this.rows.get(q.id));
      // A replacement may get a PID, but retained references keep the old id.
      const row = { id: q.id, pid: q.pid, exited: false, exitCode: 259, refs: new Map(),
        inputIdleConsole: !!q.inputIdleConsole, inputIdleState: q.inputIdleState >>> 0 };
      if (q.lease) row.refs.set(q.lease, q.owner);
      this.rows.set(q.id, row); this.directory.set(q.pid, q.id);
      this.broadcast(this.scalar(row)); return this.scalar(row);
    }
    if (q.op === 'owner-exit') {
      this.ended.add(q.owner);
      for (const row of this.rows.values()) {
        for (const [lease, owner] of row.refs) if (owner === q.owner) row.refs.delete(lease);
        this.retire(row);
      }
      return 1;
    }
    const row = this.rows.get(q.op === 'open' ? this.directory.get(q.pid) : q.id);
    if (!row) return -87;
    if (q.op === 'open' || q.op === 'hold') {
      if (this.ended.has(q.owner) || typeof q.lease !== 'string') return -6;
      row.refs.set(q.lease, q.owner); return this.scalar(row);
    }
    if (q.op === 'release') {
      if (row.refs.get(q.lease) === q.owner) row.refs.delete(q.lease);
      this.retire(row); return 1;
    }
    if (q.op === 'state') {
      // Completion is sticky. Late input/exit frames cannot rewrite an old
      // object or a later incarnation that happens to use its virtual PID.
      if (row.exited) return 1;
      if (typeof q.inputIdleConsole === 'boolean') row.inputIdleConsole = q.inputIdleConsole;
      if ([0, 1, 3].includes(q.inputIdleState)) row.inputIdleState |= q.inputIdleState;
      if (q.exited) { row.exited = true; row.exitCode = q.exitCode >>> 0; }
      this.broadcast(this.scalar(row)); this.retire(row); return 1;
    }
    return -50;
  }
  request(q) {
    if (this.closed) return -6;
    if (!this.parent) return this.apply(q);
    const request = randomUUID(); // transport correlation is derived, never a guest reference
    // Finite IPC deadline; no synchronous host waiting or watchdog extension.
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.pending.delete(request); resolve(-50); }, 5000);
      this.pending.set(request, result => { clearTimeout(timer); resolve(result); });
      this.send(this.parent, { request, query: q });
    });
  }
  receiveParent(m) {
    if (this.closed || m?.t !== TAG) return;
    if (m.reply) { const done = this.pending.get(m.reply); if (done) { this.pending.delete(m.reply); done(m.result); } }
    if (m.update) this.broadcast(m.update);
  }
  adopt(child) {
    this.children.add(child);
    const listener = m => {
      if (this.closed || !this.children.has(child) || m?.t !== TAG || !m.request || !m.query) return;
      const result = this.request(m.query);
      Promise.resolve(result).then(value => {
        if (this.children.has(child)) this.send(child, { reply: m.request, result: value });
      });
    };
    child.on('message', listener);
    child.once('close', () => { this.children.delete(child); child.removeListener('message', listener); });
  }
  save() {
    return { id: this.id, serial: this.serial, ended: [...this.ended], retired: [...this.retired],
      rows: [...this.rows.values()].map(row => ({ ...this.scalar(row), refs: [...row.refs] })),
      directory: [...this.directory] };
  }
  restore(s) {
    this.id = s.id; this.serial = s.serial; this.ended = new Set(s.ended); this.retired = new Set(s.retired || []);
    this.rows = new Map(s.rows.map(row => [row.id, { ...row, refs: new Map(row.refs) }]));
    this.directory = new Map(s.directory);
  }
  close() {
    this.closed = true;
    this.parent?.removeListener('message', this.parentListener);
    for (const done of this.pending.values()) done(-6);
    this.pending.clear();
  }
}
module.exports = { NativeProcessTree };
