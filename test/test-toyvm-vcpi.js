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
const isa = require('../tools/toyvm/isa');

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

// Fix 33: the DE0C switch both ways and INT 21h AH=42h in wasm, against the
// host path they replace. RT.COM is a DPMI-host-shaped loop (source:
// docs/dos-on-desktop.md fix 33): V86 opens DATA.BIN, maps one EMS page,
// DE01, DE0C into protected mode; protected mode counts a round, folds its
// flags and the EMS page's home (linear E0000h through DE01's table) into a
// checksum and DE0Cs back to V86 through the server's entry, IF alternating;
// V86 seeks the file (direct INT 21h on odd rounds, through a JMP FAR hook
// on even ones), writes the EMS frame every fourth round and INT 67h DE0Cs
// back. 300 rounds, then V86 stores both checksums and exits.
const RT_COM = [
  [0x100, 'b43c31c9ba0202cd21a3f20189c3b440b92c01ba0001cd21b443bb0100cd678916f401b8004431dbcd67b82135cd21891ef6018c06f8011e07bf0030be1880b801decd6766891e0072fa66be00700100b80cdecd67f4a1fa01a80175271eb82125baed01cd211fb801428b1ef20131c9ba0700cd21501ec516f601b82125cd211f58eb0eb801428b1ef20131c9ba0b00cd210106fc01c106fc01033d1801720db800428b1ef20131c931d2cd21f606fa0103751406b800e08ec026fe06000026a00000070106fc0166be00700100b80cdecd67f4a1fc01a30060a1fa01a3026066a1fe0166a30460b8004ccd212eff2ef60100000000000000000000000000000000444154412e42494e'],
  [0x400, '66b810008ed88ec08ed08ee08ee8bc0090010066ff05fa010100a1fe0101000305fc010100c1c0059c5981e1ff0f000001c80fb60d00000e0001c8c1c003a3fe0101006800100000680010000068001000006800100000680010000068f0ff00000fb705fa01010083e001c1e00983c80250680010000066813dfa0101002c0173076856010000eb0568d4010000b80cde0000ff1d00720100f4'],
  [0x2000, '073001'],
  [0x7000, '002001000071010008710100000000000004010008'],
  [0x7100, '3f0000800100ff03'],
  [0x7204, '18'],
  [0x8008, 'ffff0000009acf00ffff00000092cf'],
];
const RT_ROUNDS = 300;

async function roundTrips(variant, fast, sabotage) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-vcpi-rt-'));
  const exe = path.join(dir, 'RT.COM');
  const com = Buffer.alloc(0x8030 - 0x100);
  for (const [at, hex] of RT_COM) com.set(Buffer.from(hex, 'hex'), at - 0x100);
  fs.writeFileSync(exe, com);
  const { Machine } = require('../tools/toyvm/dos');
  const prepare = Machine.prototype.fastPrepare;
  // A planted bug the comparison has to catch (the test of the test).
  if (sabotage) {
    Machine.prototype.fastPrepare = function (spaces) {
      prepare.call(this, spaces);
      const ctl = this.fastCtl;
      if (sabotage === 'seek') for (let h = 0; h < isa.VCPI_FILES; h++) { if (ctl[64 + h * 4]) ctl[64 + h * 4 + 2]++; }
      // The frame page "settled" against itself: the module skips a sync
      // the host would have made, and the home goes stale.
      if (sabotage === 'ems' && ctl[0] === 1) ctl[1] = 0xE0000;
    };
  }
  try {
    const r = await runDos({ exe, variant, vcpi: true, pspSeg: 0x1000, loadSeg: 0x1000, fileRoot: dir,
      budget: 400e6, seconds: 60, sound: false, log() {}, vcpiFast: fast, fastSeek: fast });
    const m = Buffer.from(r.vm.mem.subarray(0x10000, 0x19000));
    return { r, m, out: m.subarray(R, R + 8).toString('hex'), int67: r.machine.intCount.get(0x67) };
  } finally {
    Machine.prototype.fastPrepare = prepare;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function checkRoundTrips(variant) {
  const host = await roundTrips(variant, false);
  const fast = await roundTrips(variant, true);
  const where = `${variant} round trips`;
  assert.equal(host.r.machine.exited, true, `${where}: host path exits`);
  assert.equal(fast.r.machine.exited, true, `${where}: fast path exits`);
  assert.equal(host.m.readUInt16LE(R + 2), RT_ROUNDS, `${where}: ${RT_ROUNDS} rounds`);
  assert.equal(fast.out, host.out, `${where}: checksums`);
  assert.ok(fast.m.equals(host.m), `${where}: program, tables and protected-mode stack identical`);
  assert.equal(fast.int67, host.int67, `${where}: INT 67h count`);
  assert.ok(fast.r.intsFast >= RT_ROUNDS, `${where}: seeks answered in wasm: ${fast.r.intsFast}`);
  // What is left is the hook's own INT 21h AH=25h pair on even rounds and
  // the switches the EMS writes make the host's (the frame out of step).
  assert.ok(fast.r.handbacks * 3 < host.r.handbacks,
    `${where}: ${fast.r.handbacks} handbacks vs ${host.r.handbacks} on the host path`);
  return { fast: fast.r.handbacks, host: host.r.handbacks };
}

(async () => {
  for (const variant of ['tailcall', 'switch', 'calls', 'repl_tailcall']) await check(variant);
  console.log('PASS VCPI: presence, page table + GDT, PIC bases, page alloc, V86->PM->V86 through DE0C');
  for (const variant of ['tailcall', 'switch']) {
    const n = await checkRoundTrips(variant);
    console.log(`PASS VCPI ${variant}: ${RT_ROUNDS} DE0C round trips + seeks in wasm = host path, ${n.fast} vs ${n.host} handbacks`);
  }
  const host = await roundTrips('tailcall', false);
  for (const sabotage of ['seek', 'ems']) {
    const bad = await roundTrips('tailcall', true, sabotage);
    assert.notEqual(bad.out, host.out, `sabotage ${sabotage}: the comparison must see it`);
  }
  console.log('PASS VCPI sabotage: a wrong seek position and a skipped EMS frame sync both show');
})().catch(e => { console.error(e); process.exitCode = 1; });
