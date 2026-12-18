'use strict';

// Static component only: no instantiation, guest calls, memory writes or cache.
// The maintained ABI decoder supplies metadata, NOT the effect decision. Its
// permissive instruction walker is deliberately replaced below for that proof.
const { decodeWasm } = require('./wasm-abi-diff.js');
const { createHash } = require('node:crypto');
const reports = new WeakSet();
const schema = 'wasm-export-memory-effects-v1';
const valueTypes = new Set([0x7f, 0x7e, 0x7d, 0x7c, 0x7b, 0x70, 0x6f]);

class Reader {
  constructor(bytes) { this.bytes = bytes; this.pos = 0; }
  byte() {
    if (this.pos >= this.bytes.length) throw Error('truncated binary');
    return this.bytes[this.pos++];
  }
  take(n) {
    if (!Number.isSafeInteger(n) || n < 0 || n > this.bytes.length - this.pos)
      throw Error('truncated binary payload');
    const b = this.bytes.subarray(this.pos, this.pos + n); this.pos += n; return b;
  }
  leb(bits, signed = false) {
    let v = 0n, shift = 0n, b;
    const max = Math.ceil(bits / 7);
    for (let n = 0; n < max; n++) {
      b = this.byte(); v |= BigInt(b & 127) << shift; shift += 7n;
      if (!(b & 128)) {
        if (signed && (b & 64)) v -= 1n << shift;
        const low = signed ? -(1n << BigInt(bits - 1)) : 0n;
        const high = (1n << BigInt(signed ? bits - 1 : bits)) - 1n;
        if (v < low || v > high) throw Error('out-of-range LEB');
        return v;
      }
    }
    throw Error('overlong LEB');
  }
  u32() { return Number(this.leb(32)); }
  done() { if (this.pos !== this.bytes.length) throw Error('trailing binary payload'); }
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const x of Object.values(value)) freeze(x);
    Object.freeze(value);
  }
  return value;
}

function codeBodies(bytes) {
  const r = new Reader(bytes); r.take(8);
  const bodies = [];
  while (r.pos < bytes.length) {
    const id = r.byte(), body = r.take(r.u32());
    // Tags, GC types, memory64 and other proposals are outside this component.
    if (id > 12) throw Error('unsupported section ' + id);
    if (id !== 10) continue;
    const c = new Reader(body), n = c.u32();
    if (n > body.length) throw Error('invalid code count');
    for (let i = 0; i < n; i++) bodies.push(c.take(c.u32()));
    c.done();
  }
  return bodies;
}

function scan(body, functionCount, globalCount) {
  const r = new Reader(body), calls = new Set(), writes = new Set();
  let instructions = 0;
  const fail = reason => ({ calls: [...calls], directGlobalWrites: [...writes], instructions, reason });
  try {
    const groups = r.u32();
    if (groups > body.length) throw Error('invalid local count');
    for (let i = 0; i < groups; i++) {
      r.u32(); if (!valueTypes.has(r.byte())) throw Error('unsupported local type');
    }
    let depth = 1;
    while (r.pos < body.length) {
      const offset = r.pos, op = r.byte(); instructions++;
      const at = label => label + ' at body offset ' + offset;
      if (op === 0x02 || op === 0x03 || op === 0x04) {
        // blocktype is a signed s33, including empty/value shorthand.
        r.leb(33, true); depth++; continue;
      }
      if (op === 0x0b) {
        if (--depth === 0) { r.done(); return fail(null); }
        continue;
      }
      if ([0x00, 0x01, 0x05, 0x0f, 0x1a, 0x1b].includes(op)) continue;
      if (op === 0x0c || op === 0x0d) { r.u32(); continue; }
      if (op === 0x0e) {
        const n = r.u32(); if (n > body.length) throw Error('invalid branch count');
        for (let i = 0; i <= n; i++) r.u32();
        continue;
      }
      if (op === 0x10) {
        const target = r.u32(); if (target >= functionCount) throw Error('invalid call target');
        calls.add(target); continue;
      }
      // Even direct tail calls are outside v1. Dynamic/ref calls cannot be
      // justified by the table's initial contents or by an export's name.
      if ([0x11, 0x12, 0x13, 0x14, 0x15].includes(op)) return fail(at('unproved indirect/ref/tail call'));
      if (op === 0x1c) {
        const n = r.u32(); if (n !== 1 || !valueTypes.has(r.byte())) throw Error('unsupported select type');
        continue;
      }
      if (op >= 0x20 && op <= 0x24) {
        const index = r.u32();
        if (op >= 0x23 && index >= globalCount) throw Error('invalid global index');
        if (op === 0x24) writes.add(index);
        continue;
      }
      if (op >= 0x28 && op <= 0x35) {
        const align = r.u32();
        if (align & 0x40) throw Error('unsupported multi-memory load');
        r.u32(); continue; // scalar loads, all widths/sign extensions
      }
      if (op >= 0x36 && op <= 0x3e) return fail(at('scalar memory store'));
      if (op === 0x3f) { if (r.u32() !== 0) throw Error('unsupported memory index'); continue; }
      if (op === 0x40) return fail(at('memory.grow'));
      if (op === 0x41) { r.leb(32, true); continue; }
      if (op === 0x42) { r.leb(64, true); continue; }
      if (op === 0x43 || op === 0x44) { r.take(op === 0x43 ? 4 : 8); continue; }
      if (op >= 0x45 && op <= 0xc4) continue; // scalar numeric ops, no immediates
      if (op === 0xfc) {
        const sub = r.u32();
        if (sub <= 7) continue; // scalar saturating float-to-int conversions
        return fail(at('unproved bulk/table opcode 0xfc:' + sub));
      }
      // The seven threads-proposal atomic LOADS have only a memarg and do
      // not write memory. Engine validation above checks their exact natural
      // alignment and shared-memory typing; still decode both immediates here
      // so an offset byte can never masquerade as an instruction. This proof
      // grants only synchronous return reuse, never custody across host calls.
      if (op === 0xfe) {
        const sub = r.u32();
        if (sub >= 0x10 && sub <= 0x16) {
          const align = r.u32();
          if (align & 0x40) throw Error('unsupported multi-memory atomic load');
          r.u32(); continue;
        }
        return fail(at('unproved atomic opcode 0xfe:' + sub));
      }
      // SIMD operations remain refused, including their stores.
      // Never assume an unknown prefixed opcode has no immediate/effect.
      if (op === 0xfd) return fail(at('unproved SIMD opcode 0xfd'));
      return fail(at('unsupported opcode 0x' + op.toString(16)));
    }
    throw Error('missing function end');
  } catch (e) { return fail('unsupported/malformed body: ' + e.message); }
}

// Iterative DFS avoids a JS stack overflow on deep call graphs. Reject cycles
// rather than assuming a recursive fixed point is memory safe or terminating.
function resolve(nodes) {
  const results = new Map(), active = new Set();
  for (let root = 0; root < nodes.length; root++) {
    if (results.has(root)) continue;
    const stack = [{ index: root, next: 0, writes: new Set(nodes[root].directGlobalWrites) }];
    active.add(root);
    while (stack.length) {
      const frame = stack[stack.length - 1], node = nodes[frame.index];
      const close = result => { results.set(frame.index, result); active.delete(frame.index); stack.pop(); };
      const refuse = (reason, witness) => close({ memoryReadonly: false, globalWrites: null, reason, witness });
      if (node.reason) { refuse(node.reason, [frame.index]); continue; }
      if (frame.next === node.calls.length) {
        close({ memoryReadonly: true, globalWrites: [...frame.writes].sort((a,b) => a-b), reason: null, witness: [] });
        continue;
      }
      const target = node.calls[frame.next];
      if (active.has(target)) { refuse('call graph cycle', [frame.index, target]); continue; }
      if (!results.has(target)) {
        active.add(target);
        stack.push({ index: target, next: 0, writes: new Set(nodes[target].directGlobalWrites) });
        continue;
      }
      const child = results.get(target);
      if (!child.memoryReadonly) { refuse(child.reason, [frame.index, ...child.witness].slice(0, 64)); continue; }
      for (const index of child.globalWrites) frame.writes.add(index);
      frame.next++;
    }
  }
  return results;
}

function analyze(input) {
  if (!(input instanceof Uint8Array) && !(input instanceof ArrayBuffer))
    throw TypeError('exact module bytes required');
  const source = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (typeof SharedArrayBuffer !== 'undefined' && source.buffer instanceof SharedArrayBuffer)
    throw TypeError('shared module bytes refused');
  const bytes = Buffer.from(source); // own immutable snapshot, no caller alias
  const identity = { sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length };
  let report;
  try {
    // Mandatory, cannot be disabled: structural decoding alone is insufficient.
    if (!WebAssembly.validate(bytes)) throw Error('engine validation failed');
    const bodies = codeBodies(bytes), m = decodeWasm(bytes);
    for (const rec of [...m.importedMemories, ...m.memories])
      if (rec.limits.flags > 3) throw Error('unsupported memory limits');
    if (m.importedMemories.length + m.memories.length > 1) throw Error('unsupported multi-memory module');
    for (const rec of [...m.importedTables, ...m.tables])
      if (rec.limits.flags > 1) throw Error('unsupported table limits');
    if (bodies.length !== m.funcTypeIndices.length) throw Error('function/code count mismatch');
    const count = m.importedFuncCount + bodies.length, globalCount = m.importedGlobals.length + m.globals.length;
    const nodes = m.imports.filter(x => x.kind === 'func').map(x => ({
      calls: [], directGlobalWrites: [], instructions: 0,
      reason: 'unsafe imported call (including reentrant host writes): ' + x.module + '.' + x.name,
    })).concat(bodies.map(b => scan(b, count, globalCount)));
    const effects = resolve(nodes);
    report = { schema, module: identity, supported: true, refusal: null,
      functions: nodes.length, importedFunctions: m.importedFuncCount,
      exports: m.exports.filter(x => x.kind === 'func').map(x => ({
        name: x.name, index: x.index, ...effects.get(x.index),
        directCalls: nodes[x.index].calls, directGlobalWrites: nodes[x.index].directGlobalWrites,
        instructions: nodes[x.index].instructions,
      })) };
  } catch (e) {
    report = { schema, module: identity, supported: false, refusal: e.message, exports: [] };
  }
  freeze(report); reports.add(report); return report;
}

// Deserialized reports are diagnostics, never authority. This only retrieves
// a static proof; it does not bind a runtime instance or authorize digest reuse.
// A future consumer MUST compare the exact loaded module digest, keep ALL
// crossings/endpoints/globals/host checks, and have an exclusive parked writer
// for the entire uninterrupted call (also on throw). No host-JS write or
// interleaved call is covered. Global writes are explicitly NOT memory writes.
function readonlyExportProof(report, name, expectedModuleSha256) {
  if (!reports.has(report)) throw Error('live analysis required');
  if (typeof expectedModuleSha256 !== 'string' || expectedModuleSha256 !== report.module.sha256)
    throw Error('exact module SHA-256 required');
  const ex = report.exports.find(x => x.name === name);
  if (!report.supported || !ex?.memoryReadonly) return null;
  return freeze({ schema, module: report.module, export: ex });
}

module.exports = { analyze, readonlyExportProof };

if (require.main === module) {
  const fs = require('node:fs');
  if (process.argv.length !== 3) throw Error('usage: node tools/wasm-export-memory-effects.cjs MODULE.wasm');
  const report = analyze(fs.readFileSync(process.argv[2]));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (!report.supported) process.exitCode = 1;
}
