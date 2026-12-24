(function() {
'use strict';
const Buffer = typeof module !== 'undefined' && module.exports ? globalThis.Buffer : globalThis.SnapshotBytes;
// snapshot/wasm-state.js -- the wasm half: memory pages and instance globals.
//
//   tl;dr
//   mutableGlobals(bytes)            [{index,type}] of the shipped module
//   prepareModuleBytes(bytes)        gexport'd twin: every mutable global
//                                    exported as __wrg<idx>; hidden immutable
//                                    cells have read-only __wro<idx> exports
//   saveMemory(memory) -> Buffer     u32 bytes, u32 nSet, bitmap, set pages
//   restoreMemory(memory, buf)       write set pages, zero every other page
//                                    that is nonzero now (fresh pages stay
//                                    untouched, so RSS does not balloon)
//   saveGlobals(natives, gl) / restoreGlobals(natives, gl, saved)
//   memoryHash(memory) -> [h1,h2]    WarpLog.hashWords over all memory, the
//                                    same number a WARP HASH records
const PAGE = 4096;
const ZERO = Buffer.alloc(PAGE);
const WasmSigs = (typeof require === 'function' ? require('../../tools/wasm-replay/wasm-sigs.js') : globalThis.WasmSigs);
const { gexport, PREFIX } = (typeof require === 'function' ? require('../../tools/wasm-replay/gexport.js') : globalThis.SnapshotGexport);
const { observeGlobals } = (typeof require === 'function' ? require('../../tools/wasm-replay/observe-globals.cjs') : globalThis.SnapshotObserveGlobals);
const WarpLog = (typeof require === 'function' ? require('../../tools/wasm-replay/log-format.js') : globalThis.WarpLog);

const mutableGlobals = bytes => WasmSigs.parse(bytes).globals.filter(g => g.mutable)
  .map(g => ({ index: g.index, type: g.type }));

// The run-depth count VERIFY's crossing digest needs ("is a guest `run` on
// this instance's stack?") exists only in the snapshot twin: the shipped
// module has no counter at all, so it costs nothing outside a snapshot
// session (it measured +0.3..0.8% Spelunky CPU as two global writes in the
// shipped $run, docs/snapshot.md). Appended, so no existing index moves:
//   global  D (mut i32) = 0, exported as RUN_DEPTH
//   func    W = run's type: D++; call run(params...); D--
//   export "run" -> W
const RUN_DEPTH = '__snap_run_depth';
const uleb = n => { const out = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; };

// Extend only complete existing maps, naming the two declarations this
// transform actually creates. Never infer names for an unnamed/partial input.
// Legacy unnamed twins retain their exact bytes and snapshot fingerprints.
function runDepthNames(bytes, sections, wrapper, depth) {
  const named = sections.filter(s => s.id === 0 &&
    Buffer.from(bytes.subarray(s.bodyStart, s.bodyStart + 5)).equals(Buffer.from([4, 110, 97, 109, 101])));
  if (named.length !== 1) return null;
  const section = named[0], subs = [], maps = new Map();
  let p = section.bodyStart + 5;
  const uint = end => {
    let value = 0, shift = 0, b;
    do {
      if (p >= end || shift >= 35) throw new Error('snapshot: invalid declaration names');
      b = bytes[p++]; value |= (b & 127) << shift; shift += 7;
    } while (b & 128);
    return value >>> 0;
  };
  while (p < section.end) {
    const start = p, id = bytes[p++], len = uint(section.end), bodyStart = p, end = p + len;
    if (end > section.end) throw new Error('snapshot: truncated declaration names');
    const sub = { id, start, bodyStart, end };
    if (id === 1 || id === 7) {
      if (maps.has(id)) return null;
      const count = uint(end), entriesStart = p, names = new Set();
      let complete = count === (id === 1 ? wrapper : depth);
      for (let i = 0; i < count; i++) {
        const index = uint(end), n = uint(end);
        if (p + n > end) throw new Error('snapshot: truncated declaration name');
        const name = Buffer.from(bytes.subarray(p, p + n)).toString('utf8'); p += n;
        if (index !== i || !name || names.has(name)) complete = false;
        names.add(name);
      }
      if (p !== end) throw new Error('snapshot: trailing declaration names');
      maps.set(id, { count, entriesStart, names, complete });
    }
    subs.push(sub); p = end;
  }
  if (![1, 7].every(id => maps.get(id)?.complete)) return null;
  const out = [bytes.subarray(section.bodyStart, section.bodyStart + 5)];
  for (const sub of subs) {
    const map = maps.get(sub.id);
    if (!map) { out.push(bytes.subarray(sub.start, sub.end)); continue; }
    const stem = sub.id === 1 ? '__snap_run_wrapper' : RUN_DEPTH;
    let name = stem, suffix = 0;
    while (map.names.has(name)) name = stem + '$' + (++suffix);
    const nm = Buffer.from(name);
    const body = Buffer.concat([Buffer.from(uleb(map.count + 1)), bytes.subarray(map.entriesStart, sub.end),
      Buffer.from(uleb(map.count)), Buffer.from(uleb(nm.length)), nm]);
    out.push(Buffer.from([sub.id, ...uleb(body.length)]), body);
  }
  return { section, body: Buffer.concat(out) };
}

function addRunDepth(bytes) {
  const m = WasmSigs.parse(bytes);
  const run = m.exports.find(e => e.name === 'run' && e.kind === 'func');
  if (!run) throw new Error('snapshot: module exports no run function');
  const nImpFuncs = m.funcImports.length;
  if (run.index < nImpFuncs) throw new Error('snapshot: run is an import');
  const nImpGlobals = m.imports.filter(i => i.kind === 'global').length;
  const depth = nImpGlobals + m.globals.length;
  const sec = id => m.sections.find(s => s.id === id);
  const readU = (p) => { let r = 0, sh = 0, b; do { b = bytes[p++]; r |= (b & 0x7f) << sh; sh += 7; } while (b & 0x80); return [r >>> 0, p]; };
  const fsec = sec(3), csec = sec(10), gsec = sec(6), esec = sec(7);
  if (!fsec || !csec || !gsec || !esec) throw new Error('snapshot: module lacks a function/code/global/export section');
  const [nFuncs, fp] = readU(fsec.bodyStart);
  // run's type index: walk the function section to entry run.index - nImpFuncs.
  let p = fp, runType = -1;
  for (let i = 0; i < nFuncs; i++) { const [t, q] = readU(p); if (i === run.index - nImpFuncs) runType = t; p = q; }
  const wrapper = nImpFuncs + nFuncs;
  const body = [0x00,
    0x23, ...uleb(depth), 0x41, 0x01, 0x6a, 0x24, ...uleb(depth),
    ...run.params.flatMap((_, i) => [0x20, ...uleb(i)]), 0x10, ...uleb(run.index),
    0x23, ...uleb(depth), 0x41, 0x01, 0x6b, 0x24, ...uleb(depth), 0x0b];
  if (run.results.length) throw new Error('snapshot: run has results; the depth wrapper expects none');
  const grow = (s, extra) => {
    const [n, q] = readU(s.bodyStart);
    return Buffer.concat([Buffer.from(uleb(n + 1)), Buffer.from(bytes.subarray(q, s.end)), Buffer.from(extra)]);
  };
  const bodies = new Map();
  bodies.set(3, grow(fsec, uleb(runType)));
  bodies.set(10, grow(csec, [...uleb(body.length), ...body]));
  bodies.set(6, grow(gsec, [0x7f, 0x01, 0x41, 0x00, 0x0b]));
  // Exports: run -> wrapper, plus the depth global.
  {
    const [n, q0] = readU(esec.bodyStart);
    const out = [...uleb(n + 1)];
    let q = q0;
    for (let i = 0; i < n; i++) {
      const [len, q1] = readU(q); const nameEnd = q1 + len;
      const name = Buffer.from(bytes.subarray(q1, nameEnd)).toString('utf8');
      const kind = bytes[nameEnd]; const [idx, q2] = readU(nameEnd + 1);
      out.push(...bytes.subarray(q, nameEnd + 1), ...uleb(name === 'run' && kind === 0 ? wrapper : idx));
      q = q2;
    }
    const nm = Buffer.from(RUN_DEPTH);
    out.push(...uleb(nm.length), ...nm, 0x03, ...uleb(depth));
    bodies.set(7, Buffer.from(out));
  }
  const names = runDepthNames(bytes, m.sections, wrapper, depth);
  const parts = [bytes.subarray(0, m.sections[0].start)];
  for (const s of m.sections) {
    const b = s === names?.section ? names.body : s.id !== 0 ? bodies.get(s.id) : null;
    parts.push(b ? Buffer.concat([Buffer.from([s.id, ...uleb(b.length)]), b]) : bytes.subarray(s.start, s.end));
  }
  return Buffer.concat(parts.map(x => Buffer.from(x)));
}
// The twin a snapshot session runs: the run-depth wrapper, then every mutable
// global exported (gexport; the depth global included, always 0 at a save).
// Read-only access to the remaining actual immutable cells is export-only.
// Save/restore still operates on the original mutable set, and the session
// fingerprints the original module, before either export transform.
const prepareModuleBytes = bytes => observeGlobals(gexport(addRunDepth(bytes)).bytes).bytes;

function pageIsZero(buf, off) {
  return Buffer.from(buf, off, PAGE).equals(ZERO);
}

function saveMemory(memory) {
  const buf = memory.buffer;
  const n = buf.byteLength / PAGE;
  const bitmap = Buffer.alloc(Math.ceil(n / 8));
  const set = [];
  for (let pg = 0; pg < n; pg++) {
    if (!pageIsZero(buf, pg * PAGE)) { set.push(pg); bitmap[pg >> 3] |= 1 << (pg & 7); }
  }
  const head = Buffer.alloc(8);
  head.writeUInt32LE(n, 0); head.writeUInt32LE(set.length, 4);
  const body = Buffer.alloc(set.length * PAGE);
  const src = new Uint8Array(buf);
  set.forEach((pg, i) => body.set(src.subarray(pg * PAGE, pg * PAGE + PAGE), i * PAGE));
  return { data: Buffer.concat([head, bitmap, body]), pages: set.length };
}

function restoreMemory(memory, data) {
  const buf = memory.buffer;
  const n = data.readUInt32LE(0), count = data.readUInt32LE(4);
  if (buf.byteLength / PAGE !== n)
    throw new Error(`snapshot: memory is ${buf.byteLength / PAGE} pages here, ${n} in the snapshot`);
  const bitmap = data.subarray(8, 8 + Math.ceil(n / 8));
  let p = 8 + bitmap.length, written = 0;
  const dst = new Uint8Array(buf);
  for (let pg = 0; pg < n; pg++) {
    const off = pg * PAGE;
    if (bitmap[pg >> 3] & (1 << (pg & 7))) {
      dst.set(data.subarray(p, p + PAGE), off); p += PAGE; written++;
    } else if (!pageIsZero(buf, off)) dst.fill(0, off, off + PAGE);
  }
  if (written !== count) throw new Error('snapshot: page count mismatch');
  return written;
}

const readGlobal = (exp, g) => {
  const obj = exp[PREFIX + g.index];
  if (!obj) throw new Error(`snapshot: global ${g.index} not exported (module not gexport'd)`);
  const v = obj.value;
  return typeof v === 'bigint' ? v.toString() : Object.is(v, -0) ? '-0' : Number.isNaN(v) ? 'NaN' : v;
};
const writeGlobal = (exp, g, v) => {
  const obj = exp[PREFIX + g.index];
  obj.value = g.type === 0x7e ? BigInt(v) : v === '-0' ? -0 : v === 'NaN' ? NaN : v;
};
const saveGlobals = (natives, gl) => natives.map(exp => gl.map(g => readGlobal(exp, g)));
function restoreGlobals(natives, gl, saved) {
  if (natives.length !== saved.length)
    throw new Error(`snapshot: ${natives.length} instances here, ${saved.length} saved`);
  natives.forEach((exp, i) => {
    if (saved[i].length !== gl.length) throw new Error('snapshot: global count mismatch');
    gl.forEach((g, k) => writeGlobal(exp, g, saved[i][k]));
  });
}

function memoryHash(memory) {
  const u32 = new Uint32Array(memory.buffer);
  return WarpLog.hashWords(u32, 0, u32.length);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { mutableGlobals, prepareModuleBytes, addRunDepth, RUN_DEPTH, saveMemory, restoreMemory,
  saveGlobals, restoreGlobals, memoryHash, PREFIX, PAGE };
else globalThis.SnapshotWasmState = { mutableGlobals, prepareModuleBytes, addRunDepth, RUN_DEPTH, saveMemory, restoreMemory,
  saveGlobals, restoreGlobals, memoryHash, PREFIX, PAGE };

})();
