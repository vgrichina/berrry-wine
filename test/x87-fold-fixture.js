'use strict';

// Shared boot for the x87/MMX fold tests (test-x87-fold-exact.js,
// test-fold-probe-fault.js, test-fold-switches.js): the shipped module
// (build/wine-assembly.wasm, or WINE_ASSEMBLY_WASM) on a synthetic one-section
// PE, so the tests run in CI with no gitignored binary. The tests write their
// own guest code and data into the image's direct window and call run().

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');

const ROOT = path.join(__dirname, '..');

// A PE32 EXE with one RWX section at RVA 0x1000 whose entry is `ret`. No
// imports: the tests never call an API, they only need a loaded image so the
// guest address space, FS and the thread state exist.
function fixturePe(imageBase = 0x400000) {
  const SECT = 0x1000;
  const body = Buffer.alloc(0x1000);
  body[0] = 0xC3;
  const hdr = Buffer.alloc(0x200);
  hdr.write('MZ', 0);
  hdr.writeUInt32LE(0x40, 0x3c);
  hdr.write('PE\0\0', 0x40, 'latin1');
  const fh = 0x44;
  hdr.writeUInt16LE(0x14c, fh);
  hdr.writeUInt16LE(1, fh + 2);
  hdr.writeUInt16LE(224, fh + 16);
  hdr.writeUInt16LE(0x0102, fh + 18);
  const oh = fh + 20;
  hdr.writeUInt16LE(0x10b, oh);
  hdr.writeUInt32LE(SECT, oh + 16);              // entry: the ret
  hdr.writeUInt32LE(imageBase, oh + 28);
  hdr.writeUInt32LE(SECT, oh + 32);
  hdr.writeUInt32LE(0x200, oh + 36);
  hdr.writeUInt16LE(4, oh + 40);
  hdr.writeUInt16LE(4, oh + 48);
  hdr.writeUInt32LE(SECT + body.length, oh + 56);
  hdr.writeUInt32LE(0x200, oh + 60);
  hdr.writeUInt16LE(2, oh + 68);
  hdr.writeUInt32LE(0x100000, oh + 72);
  hdr.writeUInt32LE(0x1000, oh + 76);
  hdr.writeUInt32LE(0x100000, oh + 80);
  hdr.writeUInt32LE(0x1000, oh + 84);
  hdr.writeUInt32LE(16, oh + 92);
  const sh = oh + 224;
  hdr.write('.text', sh, 'latin1');
  hdr.writeUInt32LE(body.length, sh + 8);
  hdr.writeUInt32LE(SECT, sh + 12);
  hdr.writeUInt32LE(body.length, sh + 16);
  hdr.writeUInt32LE(0x200, sh + 20);
  hdr.writeUInt32LE(0xE0000060, sh + 36);
  return Buffer.concat([hdr, body]);
}

const modules = new Map();
async function bootFixture({ wasmPath } = {}) {
  const file = wasmPath || process.env.WINE_ASSEMBLY_WASM || path.join(ROOT, 'build', 'wine-assembly.wasm');
  if (!modules.has(file)) modules.set(file, await WebAssembly.compile(fs.readFileSync(file)));
  const module = modules.get(file);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { exports: null, getMemory: () => memory.buffer };
  const host = createHostImports(ctx).host;
  const state = { logs: [] };
  Object.assign(host, {
    memory, exit() {}, log() {}, log_i32(v) { state.logs.push(v >>> 0); },
    crash_unimplemented() {}, wait_multiple: () => 0, shell_execute: () => 33,
  });
  const instance = await WebAssembly.instantiate(module, { host });
  ctx.exports = instance.exports;
  const e = instance.exports;
  const pe = fixturePe();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)), 'synthetic fixture PE must load');
  const mem = new Uint8Array(memory.buffer);
  const dv = new DataView(memory.buffer);
  const g2w = ga => e.guest_to_wasm(ga >>> 0) >>> 0;
  return { e, mem, dv, g2w, state, imageBase: e.get_image_base() >>> 0, file };
}

const le32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];

// Every piece of x87/MMX state a fold could get wrong, as comparable strings.
// $run's epilogue has already published every stale 80-bit image
// ($phys80_sync), so the image bytes are the architectural ones.
function fpuState(fx) {
  const { e, mem } = fx;
  const fb = e.get_fpu_file_addr() >>> 0;
  const ib = e.get_fpu_image_addr() >>> 0;
  const mb = e.get_mmx_file_addr() >>> 0;
  return {
    file: Buffer.from(mem.slice(fb, fb + 128)).toString('hex'),
    images: Buffer.from(mem.slice(ib, ib + 20)).toString('hex'),
    mmx: Buffer.from(mem.slice(mb, mb + 64)).toString('hex'),
    top: e.get_fpu_top(), tag: e.get_fpu_tags(), raw: e.get_fpu_raw_tags(),
    sw: e.get_fpu_sw(), cw: e.get_fpu_cw(),
  };
}

module.exports = { fixturePe, bootFixture, le32, fpuState };
