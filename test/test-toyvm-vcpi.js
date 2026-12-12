'use strict';

// VCPI (tools/toyvm/vcpi.js): a real COM program does what a DOS extender's
// VCPI path does --
//   SMSW (PE reads 1 under a V86 monitor), DE00 presence, DE01 (page table
//   for the first 1MB + HMA, three GDT descriptors, entry offset), DE0A PIC
//   bases, DE04 a page, then DE0C into its own paged 32-bit protected mode;
//   there DE03 through the server's far-call entry, then DE0C back to V86 with
//   its own segment registers, and INT 21h AH=4Ch.
// The same program on a machine without VCPI sees PE=0 and AH=84h from DE00.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runDos } = require('../tools/toyvm/run-dos');
const { SERVER_CODE } = require('../tools/toyvm/vcpi');

const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const u16 = n => [n & 255, n >>> 8 & 255];
// The COM loads at 1000:0100, so DS offset X is linear 0x10000 + X and byte
// X - 0x100 of the file.
const R = 0x6000;                         // results, DS offset
const LOAD = 0x1000 << 4;                 // linear base of segment 1000h

function buildCom() {
  const com = Buffer.alloc(0x9000);
  const at = (off, bytes) => com.set(bytes, off - 0x100);
  at(0x100, [
    0x0f, 0x01, 0xe0, 0xa3, ...u16(R),                    // smsw ax; mov [R], ax
    0xb8, 0x00, 0xde, 0xcd, 0x67,                          // DE00
    0xa3, ...u16(R + 2), 0x89, 0x1e, ...u16(R + 4),
    0xbf, ...u16(0x3000), 0xbe, ...u16(0x8018),            // ES:DI page table, DS:SI GDT[3]
    0xb8, 0x01, 0xde, 0xcd, 0x67,                          // DE01
    0xa3, ...u16(R + 6), 0x89, 0x3e, ...u16(R + 8),
    0x66, 0x89, 0x1e, ...u16(0x7200),                      // entry offset -> far pointer
    0xb8, 0x0a, 0xde, 0xcd, 0x67,                          // DE0A
    0x89, 0x1e, ...u16(R + 0x0c), 0x89, 0x0e, ...u16(R + 0x0e),
    0xb8, 0x04, 0xde, 0xcd, 0x67,                          // DE04
    0xa3, ...u16(R + 0x10), 0x66, 0x89, 0x16, ...u16(R + 0x12),
    0xfa, 0x66, 0xbe, ...u32(0x17000),                     // cli; esi = switch structure
    0xb8, 0x0c, 0xde, 0xcd, 0x67,                          // DE0C
    0xc7, 0x06, ...u16(R + 0x16), 0xad, 0xde,              // (not reached)
    0xb8, 0x00, 0x4c, 0xcd, 0x21]);
  // Protected mode, 32-bit, flat: linear 0x10400.
  const back = [0x1000, 0x1000, 0x1000, 0x1000, 0x1000, 0xfff0, 0x0002, 0x1000, 0x500];
  at(0x400, [
    0x66, 0xb8, 0x10, 0x00, 0x8e, 0xd8, 0x8e, 0xc0, 0x8e, 0xd0, 0x8e, 0xe0, 0x8e, 0xe8,
    0xbc, ...u32(0x19000),
    0xc7, 0x05, ...u32(0x16020), ...u32(0x600df00d),
    0x0f, 0x20, 0xc0, 0xa3, ...u32(0x16024),               // CR0
    0xb8, ...u32(0xde03), 0xff, 0x1d, ...u32(0x17200),     // DE03 through the entry
    0x89, 0x15, ...u32(0x16028), 0xa3, ...u32(0x1602c),
    ...back.flatMap(v => [0x68, ...u32(v)]),               // gs fs ds es ss esp eflags cs eip
    0xb8, ...u32(0xde0c), 0xff, 0x1d, ...u32(0x17200),     // DE0C back to V86
    0xf4]);
  at(0x500, [
    0xc7, 0x06, ...u16(R + 0x18), 0xef, 0xbe,
    0x0f, 0x01, 0xe0, 0xa3, ...u16(R + 0x1a),
    0xb8, 0x00, 0x4c, 0xcd, 0x21]);
  at(0x2000, u32(0x13007));                                // page directory -> DE01's table
  const cr3 = LOAD + 0x2000;                               // the page directory just above
  at(0x7000, [...u32(cr3), ...u32(0x17100), ...u32(0x17108), ...u16(0), ...u16(0),
    ...u32(0x10400), ...u16(0x08)]);
  at(0x7100, [...u16(0x3f), ...u32(0x18000)]);
  at(0x7108, [...u16(0x3ff), ...u32(0)]);
  at(0x7204, u16(0x18));                                   // the server's code selector
  at(0x8008, [0xff, 0xff, 0, 0, 0, 0x9a, 0xcf, 0]);        // 08 flat code32
  at(0x8010, [0xff, 0xff, 0, 0, 0, 0x92, 0xcf, 0]);        // 10 flat data
  return com;
}

async function run(variant, vcpi) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-vcpi-'));
  const exe = path.join(dir, 'VCPI.COM');
  fs.writeFileSync(exe, buildCom());
  const r = await runDos({ exe, variant, vcpi, pspSeg: 0x1000, loadSeg: 0x1000,
    budget: 200000, seconds: 10, sound: false, log() {} });
  const v = new DataView(r.vm.mem.buffer);
  return { r, w: o => v.getUint16(0x10000 + o, true), d: o => v.getUint32(0x10000 + o, true),
    lin: p => v.getUint32(p, true) };
}

async function check(variant) {
  const { r, w, d, lin } = await run(variant, true);
  assert.equal(r.machine.exited, true, `${variant}: exits through DOS`);
  assert.equal(w(R) & 1, 1, `${variant}: SMSW reads PE under the V86 monitor`);
  assert.equal(w(R + 2) >> 8, 0, `${variant}: DE00 succeeds`);
  assert.equal(w(R + 4), 0x0100, `${variant}: VCPI 1.00`);
  assert.equal(w(R + 6) >> 8, 0, `${variant}: DE01 succeeds`);
  assert.equal(w(R + 8), 0x3000 + 0x110 * 4, `${variant}: DI past the 0x110 entries filled`);
  assert.equal(lin(0x13000 + 0x10f * 4) & ~0xfff, 0x10f000, `${variant}: HMA mapped one to one`);
  assert.equal(lin(0x13000 + 5 * 4) & 1, 1, `${variant}: entries present`);
  const g = 0x18018;
  assert.equal(lin(g + 2) & 0xffffff, SERVER_CODE, `${variant}: entry code descriptor base`);
  assert.equal((lin(g + 4) >>> 8) & 0xff, 0x9a, `${variant}: entry is code`);
  assert.equal(w(R + 0x0c), 8, `${variant}: DE0A master base`);
  assert.equal(w(R + 0x0e), 0x70, `${variant}: DE0A slave base`);
  assert.equal(w(R + 0x10) >> 8, 0, `${variant}: DE04 succeeds`);
  const page = d(R + 0x12);
  assert.ok(page >= 0x110000 && (page & 0xfff) === 0, `${variant}: DE04 page ${page.toString(16)} extended, aligned`);
  assert.equal(w(R + 0x16), 0, `${variant}: DE0C did not return to V86`);
  assert.equal(d(0x6020), 0x600df00d, `${variant}: ran at the DE0C entry`);
  assert.equal((d(0x6024) & 0x80000001) >>> 0, 0x80000001, `${variant}: paged protected mode`);
  assert.equal(d(0x602c) & 0xff00, 0, `${variant}: DE03 from protected mode succeeds`);
  assert.ok(d(0x6028) > 0, `${variant}: DE03 counts free pages`);
  assert.equal(w(R + 0x18), 0xbeef, `${variant}: DE0C back lands at the V86 CS:EIP`);
  assert.equal(w(R + 0x1a) & 1, 1, `${variant}: back in V86`);

  const plain = await run(variant, false);
  assert.equal(plain.w(R) & 1, 0, `${variant}: no monitor, SMSW reads real mode`);
  assert.equal(plain.w(R + 2) >> 8, 0x84, `${variant}: no monitor, DE00 is an unknown function`);
}

(async () => {
  for (const variant of ['tailcall', 'switch', 'calls', 'repl_tailcall']) await check(variant);
  console.log('PASS VCPI: presence, page table + GDT, PIC bases, page alloc, V86->PM->V86 through DE0C');
})().catch(e => { console.error(e); process.exitCode = 1; });
