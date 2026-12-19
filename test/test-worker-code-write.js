#!/usr/bin/env node
'use strict';

// A guest thread that rewrites code it has already run must run the new code.
// Each guest thread is its own instance with its own decoded blocks, and only
// the main instance loads the PE; the write barrier used to be off in any
// instance that had not (03-registers $invalidate_code_write/$code_write_hit).
// Generated x86 only. --wasm=PATH runs a given module.
const assert = require('assert');
const fs = require('fs');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');
const le32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
const PAGE = 4096;

function fixturePE() {
  const b = Buffer.alloc(1024), pe = 0x80, opt = pe + 24, sec = opt + 224;
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(pe, 0x3c);
  b.writeUInt32LE(0x4550, pe); b.writeUInt16LE(0x14c, pe + 4);
  b.writeUInt16LE(1, pe + 6); b.writeUInt16LE(224, pe + 20);
  b.writeUInt16LE(0x102, pe + 22); b.writeUInt16LE(0x10b, opt);
  for (const [off, value] of [[16, 0x1000], [28, 0x400000], [32, PAGE],
    [36, 512], [56, 0x2000], [60, 512], [72, 0x100000], [76, PAGE], [92, 16]])
    b.writeUInt32LE(value, opt + off);
  b.write('.text', sec);
  for (const [off, value] of [[8, PAGE], [12, PAGE], [16, 512], [20, 512], [36, 0xe0000020]])
    b.writeUInt32LE(value, sec + off);
  b[512] = 0xc3;
  return b;
}

async function instance(wasm, memory) {
  const ctx = { exports: null, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx), exits = [];
  Object.assign(imports.host, { memory, log() {}, log_i32() {}, exit(code) { exits.push(code >>> 0); },
    crash_unimplemented(code) { throw new Error(`unexpected API ${code}`); } });
  const e = (await WebAssembly.instantiate(wasm, imports)).instance.exports;
  ctx.exports = e;
  return { e, exits };
}

async function main() {
  const arg = process.argv.find(a => a.startsWith('--wasm='));
  const wasm = arg ? fs.readFileSync(arg.slice(7)) : await compileSrcWasm();
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const m = await instance(wasm, memory), pe = fixturePE(), bytes = new Uint8Array(memory.buffer);
  bytes.set(pe, m.e.get_staging());
  assert(m.e.load_pe(pe.length) >= 0, 'generated PE loads');
  m.e.set_api_log(0);
  const w = await instance(wasm, memory);
  w.e.init_thread(1, m.e.get_image_base(), m.e.get_code_start(), m.e.get_code_end(),
    m.e.get_thunk_base(), m.e.get_thunk_end(), m.e.get_num_thunks(), 0);

  let failed = 0;
  for (const [who, t] of [['main', m], ['worker', w]]) {
    for (const [how, writer] of [
      // mov [edi],eax ; ret
      ['mov', [0x89, 0x07, 0xc3]],
      // mov ecx,4 ; mov esi,data ; cld ; rep movsb ; ret
      ['rep movsb', null]]) {
      const area = m.e.guest_alloc(3 * PAGE) >>> 0, code = (area + PAGE - 1) & -PAGE;
      const data = m.e.guest_alloc(PAGE) >>> 0, stack = (m.e.guest_alloc(PAGE) >>> 0) + 3000;
      const put = (a, b) => bytes.set(b, m.e.guest_to_wasm(a) >>> 0);
      put(code, [0xb8, ...le32(0x1111), 0xc3]);             // mov eax,1111h ; ret
      put(code + 0x100, writer || [0xb9, ...le32(4), 0xbe, ...le32(data), 0xfc, 0xf3, 0xa4, 0xc3]);
      put(data, le32(0x2222));
      const call = eip => {
        put(stack, le32(0));
        t.e.set_esp(stack); t.e.set_eip(eip);
        for (let s = 0; s < 64 && (t.e.get_eip() >>> 0); s++) t.e.run(1000);
        assert.strictEqual(t.e.get_eip() >>> 0, 0, 'returned');
        assert.deepStrictEqual(t.exits, [], 'no fault');
        return t.e.get_eax() >>> 0;
      };
      assert.strictEqual(call(code), 0x1111);
      t.e.set_eax(0x2222); t.e.set_edi(code + 1);
      call(code + 0x100);
      const got = call(code);
      console.log(`${who} ${how}: ${got === 0x2222 ? 'ok' : 'STALE 0x' + got.toString(16)}`);
      if (got !== 0x2222) failed++;
    }
  }
  assert.strictEqual(failed, 0, 'every thread runs the code it wrote');
  console.log('PASS worker code write');
}
main().catch(err => { console.error(err); process.exit(1); });
