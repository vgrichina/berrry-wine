'use strict';

// The µop tier's control page (isa.UOP_CTL) has fixed tables: 64 heads, 1024
// held blocks, and a window sample list drained into JS when full. A game
// that reaches one of those limits must keep running, exactly, on L1:
// uop-live.js passes over a head that does not fit (ctlFull.heads/keep),
// evicts the newest head if a table write would overflow anyway
// (ctlFull.evicted), and drains the sample list at its length
// (ctlFull.drains).
//
// Each arm lowers one limit (UopLive ctlLimits) far enough that this
// program reaches it, runs to the end without throwing, and must leave guest
// RAM and the dispatch count exactly as L1 alone does.
//
// The program: three hot loops in turn, so the profile windows find three
// heads, each held in the compiled code that calls it.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { runDos } = require('../tools/toyvm/run-dos');
const isa = require('../tools/toyvm/isa');

function program() {
  const b = [];
  const w = (...x) => b.push(...x);
  const at = () => 0x100 + b.length;
  const calls = [];
  w(0xB9, 0x60, 0x00);                     // mov cx,0x60
  w(0x31, 0xDB);                           // xor bx,bx
  w(0x31, 0xF6);                           // xor si,si
  w(0x31, 0xED);                           // xor bp,bp
  const outer = at();
  for (let k = 0; k < 3; k++) {
    w(0x51);                               // push cx
    w(0xB9, 0xFF, 0x2F);                   // mov cx,0x2FFF
    calls.push(b.length); w(0xE8, 0, 0);   // call loop k
    w(0x59);                               // pop cx
  }
  w(0xE2, (outer - (at() + 2)) & 0xFF);    // loop outer
  w(0xB8, 0x00, 0x4C);                     // mov ax,4C00h
  w(0xCD, 0x21);                           // int 21h
  const bodies = [
    [0x01, 0xCB, 0x81, 0xF3, 0x5A, 0x5A],  // add bx,cx ; xor bx,5A5Ah
    [0x01, 0xDE, 0x83, 0xC6, 0x07],        // add si,bx ; add si,7
    [0x31, 0xF5, 0xD1, 0xC5],              // xor bp,si ; rol bp,1
  ];
  for (let k = 0; k < 3; k++) {
    while (at() & 15) w(0x90);
    const top = at();
    const rel = top - (0x100 + calls[k] + 3);
    b[calls[k] + 1] = rel & 0xFF; b[calls[k] + 2] = (rel >> 8) & 0xFF;
    w(...bodies[k]);
    w(0xE2, (top - (at() + 2)) & 0xFF);    // loop top
    w(0xC3);                               // ret
  }
  return Buffer.from(b);
}

async function run(com, uop) {
  const r = await runDos({ exe: com, budget: 60e6, slice: 5e4, log: () => {}, uop });
  const ram = crypto.createHash('sha256').update(Buffer.from(r.vm.mem.buffer, 0, isa.GUEST_RAM_SIZE)).digest('hex');
  return { ram, dispatched: r.dispatched, regs: r.vm.getAll(), uop: r.uop };
}

const SCHED = { sampleAfter: 2e5, profileFor: 4e5, every: 8e5, top: 4 };

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-uop-limits-'));
  const com = path.join(dir, 'LIMITS.COM');
  fs.writeFileSync(com, program());
  const off = await run(com, null);
  assert.ok(off.dispatched > 5e6, `the program ran only ${off.dispatched} dispatches`);
  const arms = [
    // name, ctlLimits, engine, what must have happened
    ['default', {}, 'e1', (u) => u.installs >= 3 && u.ctlFull.heads === 0 && u.ctlFull.keep === 0],
    ['heads=1', { heads: 1 }, 'e1', (u) => u.ctlFull.heads > 0 && u.heads.length === 1],
    ['heads=0', { heads: 0 }, 'e1', (u) => u.ctlFull.heads > 0 && u.installs === 0],
    ['keep=0', { keep: 0 }, 'e1', (u) => u.ctlFull.keep > 0 && u.installs === 0],
    ['keep=1', { keep: 1 }, 'e1', (u) => u.ctlFull.keep > 0 && u.installs >= 1],
    ['samples=1', { samples: 1 }, 'e1', (u) => u.ctlFull.drains > 10 && u.installs >= 3],
    ['heads=1 evict', { heads: 1, evictOnly: true }, 'e1', (u) => u.ctlFull.evicted > 0 && u.heads.length <= 1],
    ['keep=1 evict', { keep: 1, evictOnly: true }, 'e1', (u) => u.ctlFull.evicted > 0],
    ['heads=1 loopfn', { heads: 1 }, 'loopfn', (u) => u.ctlFull.heads > 0],
    ['keep=1 evict loopfn', { keep: 1, evictOnly: true }, 'loopfn', (u) => u.ctlFull.evicted > 0],
  ];
  const baseline = {};
  for (const [name, ctlLimits, engine, want] of arms) {
    const on = await run(com, { ...SCHED, engine, coldSteps: 0, ctlLimits });
    const u = on.uop;
    if (name === 'default') Object.assign(baseline, { installs: u.installs });
    assert.ok(want(u), `${name}: the limit was not reached as planned: installs ${u.installs} heads ${u.heads.length}`
      + ` ctlFull ${JSON.stringify(u.ctlFull)} declined ${JSON.stringify(u.declined)} demoted ${JSON.stringify(u.demoted)}`);
    assert.strictEqual(on.ram, off.ram, `${name}: guest RAM differs from L1`);
    assert.strictEqual(on.dispatched, off.dispatched, `${name}: dispatch count ${on.dispatched}, L1 ${off.dispatched}`);
    for (const k of ['bx', 'si', 'bp', 'ip']) assert.strictEqual(on.regs[k], off.regs[k], `${name}: ${k} differs from L1`);
    console.log(`${name}: ok  ${on.dispatched} dispatches, installs ${u.installs}, heads ${u.heads.length}, `
      + `steps ${u.steps}, ctlFull ${JSON.stringify(u.ctlFull)}`);
  }
  console.log('test-toyvm-uop-limits: ok');
}

main().catch((e) => { console.error(e); process.exit(1); });
