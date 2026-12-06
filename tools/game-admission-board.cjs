'use strict';

const fs = require('node:fs');

// Only OWN/RELEASE scope lists (before the prose separator) count. Owner names,
// comments, Heroes II, individual logs and task-file mentions confer no priority.
function runScopes(text) {
  return [...text.split(';', 1)[0].matchAll(/(?:^|[\s,])(?:["'`])?(scratch\/runs\/[^\s;,"'`]+)(?=$|[\s;,"'`])/g)]
    .map(m => m[1]).filter(p => /^scratch\/runs\/(?:\d{8}(?:T\d+Z?)?[-_])?heroes(?:[-_]?3|[-_]?iii)(?:[-_][^/.]+)?\/?$/i.test(p))
    .map(p => p.endsWith('/') ? p : p + '/');
}

class AdmissionBoard {
  constructor(file, {chunkBytes = 65536, maxPollBytes = 1048576,
    maxLineBytes = 262144, maxScopes = 512, maxSamples = 32, io = fs} = {}) {
    for (const n of [chunkBytes, maxPollBytes, maxLineBytes, maxScopes, maxSamples])
      if (!Number.isSafeInteger(n) || n < 1) throw Error('positive integer bounds required');
    this.file = file;
    this.io = io;
    Object.assign(this, {maxPollBytes, maxLineBytes, maxScopes, maxSamples});
    this.buffer = Buffer.alloc(Math.min(chunkBytes, maxPollBytes));
    this.pending = Buffer.alloc(0);
    this.position = 0;
    this.bytesRead = 0;
    this.identity = null;
    this.active = new Map();
    this.samples = [];
    this.fault = null;
  }

  line(bytes) {
    const m = bytes.toString('utf8').replace(/\0|\r/g, '').match(/^\S+\s+(\S+)\s+(OWN|RELEASE)\s+(.*)$/);
    if (!m) return;
    const [, owner, op, text] = m;
    for (const scope of runScopes(text)) {
      const key = JSON.stringify([owner, scope]);
      if (op === 'RELEASE') this.active.delete(key);
      else if (!this.active.has(key)) {
        if (this.active.size >= this.maxScopes) {
          this.fault = 'ownership-capacity-exceeded';
          return;
        }
        // Copy only the small parsed fields; never retain a board-sized string.
        this.active.set(key, {owner, scope, timestamp: m[0].split(/\s/, 1)[0],
          liveness: 'unverified; explicit matching RELEASE required'});
      }
    }
  }

  consume(bytes) {
    let start = 0;
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] !== 10) continue;
      const part = bytes.subarray(start, i);
      if (this.pending.length + part.length > this.maxLineBytes) {
        this.fault = 'line-capacity-exceeded'; return;
      }
      this.line(Buffer.concat([this.pending, part]));
      this.pending = Buffer.alloc(0);
      start = i + 1;
      if (this.fault) return;
    }
    if (this.pending.length + bytes.length - start > this.maxLineBytes) {
      this.fault = 'line-capacity-exceeded'; return;
    }
    this.pending = Buffer.concat([this.pending, bytes.subarray(start)]);
  }

  poll() {
    if (this.fault) return this.snapshot(false);
    const fd = this.io.openSync(this.file, 'r');
    let complete = false;
    try {
      const stat = this.io.fstatSync(fd);
      const identity = `${stat.dev}:${stat.ino}`;
      if ((this.identity !== null && this.identity !== identity) || stat.size < this.position) {
        this.fault = 'board-replaced-or-truncated';
      } else {
        this.identity = identity;
        const end = Math.min(stat.size, this.position + this.maxPollBytes);
        while (this.position < end && !this.fault) {
          const n = this.io.readSync(fd, this.buffer, 0,
            Math.min(this.buffer.length, end - this.position), this.position);
          if (!n) { this.fault = 'unexpected-board-eof'; break; }
          this.position += n;
          this.bytesRead += n;
          this.consume(this.buffer.subarray(0, n));
        }
        complete = !this.fault && this.position === this.io.fstatSync(fd).size && !this.pending.length;
      }
    } finally { this.io.closeSync(fd); }
    return this.snapshot(complete);
  }

  snapshot(complete) {
    return {complete, blocked: !complete || !!this.fault || this.active.size > 0,
      uncertainty: this.fault || (!complete ? 'board-not-complete' :
        this.active.size ? 'owner-liveness-unverified; no automatic expiry' : null),
      owners: [...this.active.values()].map(o => ({...o})),
      bytesRead: this.bytesRead, position: this.position, pendingBytes: this.pending.length};
  }

  // Bounded scalar samples avoid retaining snapshots or board backing strings.
  sample(freeBytes, state) {
    if (!Number.isSafeInteger(freeBytes) || freeBytes < 0) throw Error('invalid free bytes');
    if (this.samples.length === this.maxSamples) this.samples.shift();
    this.samples.push({at: Date.now(), freeBytes, blocked: state.blocked,
      owners: state.owners.length, uncertainty: state.uncertainty, bytesRead: state.bytesRead});
  }
}

module.exports = {AdmissionBoard, runScopes};
