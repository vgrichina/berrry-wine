'use strict';

// 386 task switches by far JMP and far CALL (Intel 80386 PRM 7.5), as
// CWSDPMI starts its client with `LTR` then `JMP tss:0`. A real COM program,
// run by runDos paged and nonpaged:
//   task A: LTR A; JMP B           (old busy cleared, no backlink, NT clear)
//   task B: JMP A                  (A resumes after its JMP, registers restored)
//   task A: CALL task-gate -> B    (backlink A, NT set, both busy)
//   task B: IRET                   (NT return to A after the CALL)
//   task A: JMP A (busy, itself)   -> #GP(A), handler skips the JMP
// then back to real mode and INT 21h AH=4Ch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runDos } = require('../tools/toyvm/run-dos');
const isa = require('../tools/toyvm/isa');

const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const mov = (r, n) => [0xb8 + r, ...u32(n)];
const far = (op, sel, off = 0) => [op, ...u32(off), sel, 0];
const PD = 18 * 4096;

function buildCom(paged) {
  const com = Buffer.alloc(0xb000);
  const put = (p, n) => com.writeUInt32LE(n >>> 0, p - 0x10100);
  com.set([0xfa, 0x0f, 1, 0x16, 0xe0, 1, 0x0f, 1, 0x1e, 0xe6, 1,
    ...(paged ? [0x66, ...mov(0, PD), 0x0f, 0x22, 0xd8] : []),
    0x66, ...mov(0, paged ? 0x80000011 : 0x11), 0x0f, 0x22, 0xc0, 0xea, 0, 2, 8, 0]);
  com.writeUInt16LE(0x47, 0xe0); put(0x101e2, 0x18000);
  com.writeUInt16LE(0x7ff, 0xe6); put(0x101e8, 0x17000);
  com.writeUInt16LE(0x3ff, 0xec); put(0x101ee, 0);
  put(0x18008, 0xffff); put(0x1800c, 0x00cf9a01);          // 08 code32 base 10000
  put(0x18010, 0xffff); put(0x18014, 0x00cf9200);          // 10 flat data
  put(0x18020, 0x90000067); put(0x18024, 0x00008901);      // 20 TSS A at 19000
  put(0x18028, 0xa0000067); put(0x1802c, 0x00008901);      // 28 TSS B at 1a000
  put(0x18030, 0xffff); put(0x18034, 0x00009a01);          // 30 code16 base 10000
  put(0x18038, 0xffff); put(0x1803c, 0x00009201);          // 38 data16 base 10000
  put(0x18040, 0x00280000); put(0x18044, 0x00008500);      // 40 task gate -> 28
  put(0x17068, 0x00080600); put(0x1706c, 0x00008e00);      // #GP -> 08:600
  put(PD, 0x13007);
  for (let i = 0; i < 1024; i++) put(0x13000 + i * 4, i * 4096 | 7);
  // Task B's initial image: CS 8 EIP 400, its own registers, same CR3.
  put(0x1901c, PD); // a switch never saves CR3: A's static field is the program's
  put(0x1a01c, PD); put(0x1a020, 0x400); put(0x1a024, 2);
  isa.REG16.forEach((_, i) => put(0x1a028 + i * 4, i === 4 ? 0x80000 : (i + 1) * 0x11111111));
  [16, 8, 16, 16, 16, 16].forEach((s, i) => put(0x1a048 + i * 4, s));
  const main = [0x66, 0xb8, 16, 0, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, 0x8e, 0xe0, 0x8e, 0xe8,
    ...mov(4, 0x90000), 0x66, 0xb8, 0x20, 0, 0x0f, 0, 0xd8, ...mov(0, 0x87654321),
    ...far(0xea, 0x28)];
  const afterJmp = 0x200 + main.length;
  main.push(0xa3, ...u32(0x7100c), ...far(0x9a, 0x40));
  const afterCall = 0x200 + main.length;
  main.push(0x9c, 0x58, 0xa3, ...u32(0x71014), ...far(0xea, 0x20),
    ...mov(0, 0x11), 0x0f, 0x22, 0xc0, ...mov(0, 0), 0x0f, 0x22, 0xd8, ...far(0xea, 0x30, 0xa00));
  com.set(main, 0x100);
  const b = [0xa3, ...u32(0x71000), 0x9c, 0x58, 0xa3, ...u32(0x71004), ...far(0xea, 0x20)];
  const bResume = 0x400 + b.length;
  b.push(0x9c, 0x58, 0xa3, ...u32(0x71010), 0xcf);
  com.set(b, 0x300);
  com.set([0x58, 0xa3, ...u32(0x71018), 0x83, 0x04, 0x24, 7, 0xcf], 0x500);
  com.set([0xb8, 0x38, 0, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, 0x8e, 0xe0, 0x8e, 0xe8,
    0x66, ...mov(4, 0xfffe), 0x66, ...mov(0, 0x10), 0x0f, 0x22, 0xc0, 0xea, 0, 8, 0, 0x10], 0x900);
  com.set([0xb8, 0, 0x10, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, 0x8e, 0xe0, 0x8e, 0xe8,
    0x0f, 1, 0x1e, 0xec, 1, 0xb8, 0, 0x4c, 0xcd, 0x21], 0x700);
  return { com, afterJmp, afterCall, bResume, bLength: b.length };
}

async function check(paged, variant, tier = {}) {
  const { com, afterJmp, afterCall, bResume, bLength } = buildCom(paged);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-task-jmp-'));
  const exe = path.join(dir, 'TASKJMP.COM');
  fs.writeFileSync(exe, com);
  const r = await runDos({ exe, variant, ...tier, pspSeg: 0x1000, loadSeg: 0x1000,
    budget: 10000, seconds: 3, sound: false, log() {} });
  const name = `${paged ? 'paged' : 'nonpaged'} ${variant} ${JSON.stringify(tier)}`;
  assert.equal(r.machine.exited, true, `${name}: exits through DOS`);
  assert.equal(r.machine.exitCode, 0);
  const v = new DataView(r.vm.mem.buffer), rd = p => v.getUint32(p, true);
  assert.equal(rd(0x71000), 0x11111111, `${name}: B runs on its own registers`);
  assert.equal(rd(0x71004) & 0x4000, 0, `${name}: JMP leaves NT clear`);
  assert.equal(rd(0x7100c), 0x87654321, `${name}: A's registers restored by JMP back`);
  assert.equal(rd(0x71010) & 0x4000, 0x4000, `${name}: CALL through a task gate sets NT`);
  assert.equal(rd(0x71014) & 0x4000, 0, `${name}: NT IRET returns to A with NT clear`);
  assert.equal(rd(0x71018), 0x20, `${name}: JMP to the busy current TSS is #GP(sel)`);
  assert.equal(v.getUint16(0x1a000, true), 0x20, `${name}: CALL wrote the backlink`);
  assert.equal(rd(0x19020) >>> 0 >= afterCall, true, `${name}: A saved past the CALL`);
  assert.equal(rd(0x1a020), 0x400 + bLength, `${name}: B saved after its IRET`);
  assert.equal(r.vm.mem[0x18025], 0x8b, `${name}: A busy`);
  assert.equal(r.vm.mem[0x1802d], 0x89, `${name}: B released`);
  void afterJmp; void bResume;
}

// Paged blocks put no pg_mark (checkpoint) before the instructions
// paging-exec's UNMARKED_RE names, which is sound only while every one of them
// touches no memory, stack or segment and can raise nothing.
function unmarkedAreFaultFree() {
  const { UNMARKED_RE } = require('../tools/toyvm/paging-exec');
  const { table } = require('../tools/toyvm/handler-effects');
  const { HANDLERS } = require('../tools/toyvm/emit');
  let n = 0;
  for (const e of table()) {
    if (!UNMARKED_RE.test(e.name)) continue;
    n++;
    const body = HANDLERS[e.index].body.replace(/\(i32\.load(?: offset=\d+)? \(global\.get \$ip\)\)/g, '');
    assert.ok(e.readable && !e.memRead.length && !e.memWrite.length && !e.stack.length
      && !e.address.length && !e.segRead.length && !e.segWrite.length && !e.escapes.length
      && !e.countDown && !e.countRead, `${e.name}: effects say it may fault`);
    assert.doesNotMatch(body, /unreachable|\.store|\.load|call \$(?!rget|rset|rec_|flags_|get_|cond|sh_|shld|shrd|off_add|pow2)/,
      `${e.name}: body reaches memory or a helper that may fault`);
  }
  assert.ok(n > 200, `${n} unmarked handlers`);
}

(async () => {
  unmarkedAreFaultFree();
  for (const variant of ['tailcall', 'switch', 'calls', 'repl_tailcall'])
    for (const paged of [true, false]) await check(paged, variant);
  for (const tier of [{ uopOnly: true }, { uop: true }, { treeFold: true }]) await check(false, 'tailcall', tier);
  console.log('PASS far JMP/CALL task switches: TSS and task gate, busy bits, backlink, NT, #GP on busy, paged and nonpaged');
})().catch(e => { console.error(e); process.exitCode = 1; });
