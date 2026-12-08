#!/usr/bin/env node
// $decode_run keeps decoding past a conditional branch: the Jcc's not-taken
// side is compiled speculatively, before anything has executed it. Obfuscated
// loaders put junk right there. The SafeDisc 2 stub in GTA III's gta3.exe
// (0x984be9) and the DLL it unpacks hide real code behind always-taken js/jns
// or jb/jnb pairs, and the junk that follows reads as ENTER imm16,0xFF, RETF or
// CALL FAR. The decoder used to trap on those AT DECODE TIME (0xCA165E0C,
// 0xCA165E00), so a path that never runs killed the emulator.
//
// Both refusals are now made at execution time, the way an unrecognized
// opcode already was: the decoder emits $th_bad_opcode and ends the block.
// This test checks both halves on authored code (no game file):
//   1. junk on a never-taken side no longer traps, and the taken side runs;
//   2. executing the same instruction still traps through $th_bad_opcode
//      (log 0xBADC0DE0 + its EIP), so nothing is silently approximated.
//
//   node test/test-speculative-junk-decode.js [module.wasm]

'use strict';

const fs = require('fs');
const assert = require('assert/strict');
const path = require('path');

const le = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

// A one-section PE32 the loader accepts; its own code is a lone RET.
function fixturePE() {
  const b = Buffer.alloc(1024), p = 128, o = p + 24, s = o + 224;
  b.writeUInt16LE(0x5a4d); b.writeUInt32LE(p, 60); b.writeUInt32LE(0x4550, p);
  b.writeUInt16LE(0x14c, p + 4); b.writeUInt16LE(1, p + 6);
  b.writeUInt16LE(224, p + 20); b.writeUInt16LE(0x102, p + 22); b.writeUInt16LE(0x10b, o);
  for (const [k, v] of [[16, 4096], [28, 0x400000], [32, 4096], [36, 512], [56, 8192],
    [60, 512], [72, 0x100000], [76, 4096], [92, 16]]) b.writeUInt32LE(v, o + k);
  b.write('.text', s);
  for (const [k, v] of [[8, 4096], [12, 4096], [16, 512], [20, 512], [36, 0xe0000020]]) {
    b.writeUInt32LE(v, s + k);
  }
  b[512] = 0xc3;
  return b;
}

// Junk forms, each one the decoder refuses in flat 32-bit code.
const JUNK = {
  'ENTER imm16,level': [0xc8, 0xfe, 0xff, 0xff],
  RETF: [0xcb, 0x90, 0x90, 0x90],
  'RETF imm16': [0xca, 0x08, 0x00, 0x90],
  'CALL FAR m16:32': [0xff, 0x1d, ...le(0x00c07000)],
  'JMP FAR m16:32': [0xff, 0x2d, ...le(0x00c07000)],
};

async function main() {
  const file = process.argv[2] || path.join(__dirname, '..', 'build', 'wine-assembly.wasm');
  const mod = await WebAssembly.compile(fs.readFileSync(file));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = {};
  let logs = [];
  for (const i of WebAssembly.Module.imports(mod)) {
    (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : (...args) => {
      if (i.module + '.' + i.name === 'host.log_i32') logs.push(args[0] >>> 0);
      return 0;
    };
  }
  const e = new WebAssembly.Instance(mod, imports).exports;
  const mem = new Uint8Array(memory.buffer);
  const g = (x) => e.guest_to_wasm(x) >>> 0;
  const pe = fixturePE();
  mem.set(pe, e.get_staging());
  assert(e.load_pe(pe.length) >= 0, 'fixture PE loads');
  e.set_esp(0x1108000);

  let pc = 0x1800000;
  let n = 0;
  for (const [name, junk] of Object.entries(JUNK)) {
    // 1. Never-taken side: XOR sets ZF, so the JZ is always taken and the
    //    junk is only ever decoded, as the JZ's speculative fall-through.
    //      xor eax,eax ; jz +len ; <junk> ; mov eax,0x11223344 ; jmp $
    const at = pc; pc += 64;
    const body = [0x31, 0xc0, 0x74, junk.length, ...junk,
      0xb8, ...le(0x11223344), 0xeb, 0xfe];
    mem.set(body, g(at));
    logs = [];
    e.clear_yield(); e.set_eip(at);
    e.run(16);
    assert.equal(e.get_eax() >>> 0, 0x11223344, `${name}: the taken side ran`);
    assert(!logs.includes(0xca165e0c) && !logs.includes(0xca165e00),
      `${name}: no decode-time trap for junk on the not-taken side`);
    assert(!logs.includes(0xbadc0de0), `${name}: the junk was never executed`);

    // 2. Executed: xor eax,eax ; <junk>. Still a hard trap, at the junk's EIP.
    const at2 = pc; pc += 64;
    mem.set([0x31, 0xc0, ...junk, 0xeb, 0xfe], g(at2));
    logs = [];
    e.clear_yield(); e.set_eip(at2);
    let err = null;
    try { e.run(16); } catch (x) { err = x; }
    assert(err && /unreachable/.test(String(err.message)), `${name}: executing it traps`);
    const k = logs.indexOf(0xbadc0de0);
    assert(k >= 0 && logs[k + 1] === at2 + 2, `${name}: trap names the instruction (${logs.map((x) => x.toString(16))})`);
    n++;
  }
  console.log(`PASS  ${n} junk forms: speculative decode does not trap; execution does`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
