'use strict';
// snapshot/wasm-state.js -- the wasm half: memory pages and instance globals.
//
//   tl;dr
//   mutableGlobals(bytes)            [{index,type}] of the shipped module
//   prepareModuleBytes(bytes)        gexport'd twin: every mutable global
//                                    exported as __wrg<idx>, code unchanged
//   saveMemory(memory) -> Buffer     u32 bytes, u32 nSet, bitmap, set pages
//   restoreMemory(memory, buf)       write set pages, zero every other page
//                                    that is nonzero now (fresh pages stay
//                                    untouched, so RSS does not balloon)
//   saveGlobals(natives, gl) / restoreGlobals(natives, gl, saved)
//   memoryHash(memory) -> [h1,h2]    WarpLog.hashWords over all memory, the
//                                    same number a WARP HASH records
const PAGE = 4096;
const ZERO = Buffer.alloc(PAGE);
const WasmSigs = require('../../tools/wasm-replay/wasm-sigs.js');
const { gexport, PREFIX } = require('../../tools/wasm-replay/gexport.js');
const WarpLog = require('../../tools/wasm-replay/log-format.js');

const mutableGlobals = bytes => WasmSigs.parse(bytes).globals.filter(g => g.mutable)
  .map(g => ({ index: g.index, type: g.type }));
const prepareModuleBytes = bytes => gexport(bytes).bytes;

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

module.exports = { mutableGlobals, prepareModuleBytes, saveMemory, restoreMemory,
  saveGlobals, restoreGlobals, memoryHash, PREFIX, PAGE };
