'use strict';

// Paged blocks (tools/toyvm/paging-exec.js): straight-line runs of decoded
// instructions with a checkpoint mark per instruction, and a block whose last
// branch returns to its own head looping without a handback. A real COM
// program under paging:
//   1. a loop that rewrites the immediate of its own `add eax, imm32` every
//      turn: each turn must see the new bytes (the store stops the loop).
//   2. a loop that stores and sums dwords across a page the #PF handler maps
//      on demand: the fault restarts the faulting instruction exactly once,
//      the loop's registers are those at that instruction.
// then back to real mode and INT 21h AH=4Ch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runDos } = require('../tools/toyvm/run-dos');

const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const mov = (r, n) => [0xb8 + r, ...u32(n)];
const PD = 18 * 4096, IMM0 = 1000, TURNS = 10, DWORDS = 0x800, FROM = 0x7f000;

function buildCom() {
  const com = Buffer.alloc(0xb000);
  const put = (p, n) => com.writeUInt32LE(n >>> 0, p - 0x10100);
  com.set([0xfa, 0x0f, 1, 0x16, 0xe0, 1, 0x0f, 1, 0x1e, 0xe6, 1,
    0x66, ...mov(0, PD), 0x0f, 0x22, 0xd8,
    0x66, ...mov(0, 0x80000011), 0x0f, 0x22, 0xc0, 0xea, 0, 2, 8, 0]);
  com.writeUInt16LE(0x3f, 0xe0); put(0x101e2, 0x18000);
  com.writeUInt16LE(0x7ff, 0xe6); put(0x101e8, 0x17000);
  com.writeUInt16LE(0x3ff, 0xec); put(0x101ee, 0);
  put(0x18008, 0xffff); put(0x1800c, 0x00cf9a01);          // 08 code32 base 10000
  put(0x18010, 0xffff); put(0x18014, 0x00cf9200);          // 10 flat data
  put(0x18030, 0xffff); put(0x18034, 0x00009a01);          // 30 code16 base 10000
  put(0x18038, 0xffff); put(0x1803c, 0x00009201);          // 38 data16 base 10000
  put(0x17070, 0x00080600); put(0x17074, 0x00008e00);      // #PF -> 08:600
  put(PD, 0x13007);
  for (let i = 0; i < 1024; i++) put(0x13000 + i * 4, i * 4096 | 7);
  put(0x13000 + 0x80 * 4, 0x80000 | 6);                    // page 80000 not present
  // 08:200 = linear 10200.
  const main = [0x66, 0xb8, 16, 0, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, ...mov(4, 0x90000),
    ...mov(1, TURNS), 0x31, 0xc0];
  const loop = 0x10200 + main.length;
  main.push(0x05, ...u32(IMM0),                            // L: add eax, imm32
    0xff, 0x05, ...u32(loop + 1),                          //    inc dword [L+1]
    0x49, 0x75, 0xf2,                                      //    dec ecx; jnz L
    0xa3, ...u32(0x71000),
    ...mov(6, FROM), ...mov(1, DWORDS), 0x31, 0xd2,
    0x89, 0x36, 0x03, 0x16, 0x83, 0xc6, 4, 0x49, 0x75, 0xf6, // L2: mov [esi],esi; add edx,[esi]; add esi,4; dec ecx; jnz L2
    0x89, 0x15, ...u32(0x71004), 0x89, 0x0d, ...u32(0x71008),
    ...mov(0, 0x11), 0x0f, 0x22, 0xc0, ...mov(0, 0), 0x0f, 0x22, 0xd8,
    0xea, ...u32(0xa00), 0x30, 0);
  com.set(main, 0x100);
  // #PF: count it, map the page CR2 names, retry.
  com.set([0x58, 0xff, 0x05, ...u32(0x7100c), 0x0f, 0x20, 0xd0, 0xc1, 0xe8, 12,
    0x83, 0x0c, 0x85, ...u32(0x13000), 1, 0x0f, 0x20, 0xd8, 0x0f, 0x22, 0xd8, 0xcf], 0x500);
  com.set([0xb8, 0x38, 0, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, 0x8e, 0xe0, 0x8e, 0xe8,
    0x66, ...mov(4, 0xfffe), 0x66, ...mov(0, 0x10), 0x0f, 0x22, 0xc0, 0xea, 0, 8, 0, 0x10], 0x900);
  com.set([0xb8, 0, 0x10, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, 0x8e, 0xe0, 0x8e, 0xe8,
    0x0f, 1, 0x1e, 0xec, 1, 0xb8, 0, 0x4c, 0xcd, 0x21], 0x700);
  return com;
}

async function check(variant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-paged-blocks-'));
  const exe = path.join(dir, 'PGBLOCK.COM');
  fs.writeFileSync(exe, buildCom());
  const r = await runDos({ exe, variant, pspSeg: 0x1000, loadSeg: 0x1000,
    budget: 200000, seconds: 10, sound: false, log() {} });
  assert.equal(r.machine.exited, true, `${variant}: exits through DOS`);
  const v = new DataView(r.vm.mem.buffer), rd = p => v.getUint32(p, true);
  assert.equal(rd(0x71000), TURNS * IMM0 + TURNS * (TURNS - 1) / 2,
    `${variant}: every turn ran the immediate the previous turn wrote`);
  let sum = 0;
  for (let k = 0; k < DWORDS; k++) sum = (sum + FROM + 4 * k) >>> 0;
  assert.equal(rd(0x71004), sum, `${variant}: demand-paged loop sums every dword once`);
  assert.equal(rd(0x71008), 0, `${variant}: loop counter ran out`);
  assert.equal(rd(0x7100c), 1, `${variant}: one #PF, restarted at the faulting store`);
}

(async () => {
  for (const variant of ['tailcall', 'switch', 'calls', 'repl_tailcall']) await check(variant);
  console.log('PASS paged blocks: self-modifying loop sees each store, demand #PF restarts mid-block once');
})().catch(e => { console.error(e); process.exitCode = 1; });
