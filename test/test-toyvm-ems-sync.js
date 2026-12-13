// EMS frame <-> home sync on a VCPI machine (dos.js emsSync / emsFlush).
//
// Under the VCPI server every EMS page has a physical home that a protected-
// mode client reaches through its page tables, and the V86 session sees a
// copy in the E000h frame. Borland's DPMI host (Jazz Jackrabbit) maps ONE
// page into frame pages 0 and 1 and writes through both, so a sync must merge
// each window's own changed bytes home, not copy a window wholesale. The
// merge compares a dword at a time and then bytes inside a moved dword; this
// pins that the result is byte-exact: a write in each window to the SAME
// dword (different bytes), writes at both ends of a page, a protected-mode
// write to the home seen after the sync, and a VCPI call (AH=DEh) that no
// longer syncs on its own leaving the frame alone.
'use strict';
const assert = require('assert'), path = require('path');
const { Machine } = require(path.resolve(process.argv[2] || path.join(__dirname, '..'), 'tools/toyvm/dos.js'));

const FRAME = 0xE0000, PAGE = 0x4000;
function regs(init) {
  const out = { ...init };
  return { out, get: k => out[k] || 0, set: (k, v) => { out[k] = v; }, setResultCf: v => { out.cf = v; } };
}
function ems(m, ax, more = {}) {
  const r = regs({ ax, ...more });
  assert.equal(m.service(0x67, r), true);
  return r.out;
}

let groups = 0;
// Every group runs twice: with the dword loop in dos.js (no module), and on a
// real module's memory, where the "nothing changed" answer is its mem_same.
const groupFns = [];
function test(name, fn) { groupFns.push([name, fn]); }
let newMachine = () => new Machine(new Uint8Array(16 << 20), { vcpi: true });

function setup() {
  const m = newMachine();
  const a = ems(m, 0x4300, { bx: 2 });
  assert.equal(a.ax >> 8, 0, 'allocate');
  const h = a.dx;
  assert.equal(ems(m, 0x4400, { bx: 0, dx: h }).ax >> 8, 0);   // frame 0 <- page 0
  assert.equal(ems(m, 0x4401, { bx: 0, dx: h }).ax >> 8, 0);   // frame 1 <- page 0 too
  assert.equal(ems(m, 0x4402, { bx: 1, dx: h }).ax >> 8, 0);   // frame 2 <- page 1
  const home = i => m.emsHandles.get(h).homes[i];
  return { m, h, home };
}

test('two windows onto one page merge byte-wise, even inside one dword', () => {
  const { m, home } = setup();
  m.mem[FRAME + 0x100] = 0x11;                 // window 0, byte 0 of a dword
  m.mem[FRAME + PAGE + 0x102] = 0x22;          // window 1, byte 2 of the SAME dword
  m.mem[FRAME + 0] = 0x33;                     // first byte of window 0
  m.mem[FRAME + PAGE + PAGE - 1] = 0x44;       // last byte of window 1
  m.emsSync();
  const p = home(0);
  assert.deepEqual([m.mem[p + 0x100], m.mem[p + 0x101], m.mem[p + 0x102], m.mem[p], m.mem[p + PAGE - 1]],
    [0x11, 0, 0x22, 0x33, 0x44], 'home holds both windows\' writes');
  for (const w of [0, 1]) {
    const f = FRAME + w * PAGE;
    assert.deepEqual([m.mem[f + 0x100], m.mem[f + 0x102], m.mem[f], m.mem[f + PAGE - 1]],
      [0x11, 0x22, 0x33, 0x44], `window ${w} shows the merged page`);
  }
});

test('a second sync with nothing written changes nothing; a home write shows', () => {
  const { m, home } = setup();
  m.mem[FRAME + 0x2000] = 0x5a;
  m.emsSync();
  const before = m.mem.slice(FRAME, FRAME + 3 * PAGE);
  m.emsSync();
  assert.deepEqual(m.mem.slice(FRAME, FRAME + 3 * PAGE), before);
  m.mem[home(1) + 7] = 0x77;                   // protected mode writes page 1's home
  m.emsSync();
  assert.equal(m.mem[FRAME + 2 * PAGE + 7], 0x77, 'frame 2 picks up the home write');
  assert.equal(m.mem[home(0) + 0x2000], 0x5a);
});

test('VCPI calls (AH=DEh) leave the frame to the switch', () => {
  const { m, home } = setup();
  m.mem[FRAME + 0x40] = 0x99;
  ems(m, 0xDE00);
  assert.equal(m.mem[home(0) + 0x40], 0, 'DE00 did not sync');
  ems(m, 0x4100);                               // an EMS call syncs around itself
  assert.equal(m.mem[home(0) + 0x40], 0x99);
  assert.equal(m.mem[FRAME + PAGE + 0x40], 0x99, 'the other window too');
});

// The settled fast path (frame == home everywhere) must still level the clean
// copies: here both sides wrote the same byte, so the frame equals its home
// but not its clean copy. A later protected-mode write to that byte has to
// survive the next sync, not be overwritten by the window's older value.
test('both sides wrote the same bytes, then protected mode writes again', () => {
  const { m, home } = setup();
  m.mem[FRAME + 0x300] = 0x5c;                 // V86 writes window 0 ...
  m.mem[FRAME + PAGE + 0x300] = 0x5c;          // ... and window 1 (same page) ...
  m.mem[home(0) + 0x300] = 0x5c;               // ... and protected mode the home: all equal
  m.emsSync();
  m.mem[home(0) + 0x300] = 0x6d;               // protected mode again
  m.emsSync();
  assert.equal(m.mem[home(0) + 0x300], 0x6d, 'the newer home write survives');
  assert.equal(m.mem[FRAME + 0x300], 0x6d, 'window 0 shows it');
  assert.equal(m.mem[FRAME + PAGE + 0x300], 0x6d, 'window 1 shows it');
});

(async () => {
  for (const [name, fn] of groupFns) { fn(); groups++; console.log('PASS ' + name); }
  const { makeVm } = require(path.resolve(process.argv[2] || path.join(__dirname, '..'), 'tools/toyvm/vm.js'));
  const vm = await makeVm('tailcall');
  assert(vm.exports.mem_same, 'the module answers mem_same');
  let calls = 0;
  const ex = { mem_same: (...a) => { calls++; return vm.exports.mem_same(...a); } };
  newMachine = () => {
    vm.mem.fill(0, 0, 16 << 20);
    return new Machine(vm.mem, { vcpi: true }).setVmExports(ex);
  };
  for (const [name, fn] of groupFns) { fn(); groups++; console.log('PASS ' + name + ' (module mem_same)'); }
  assert(calls > 0, 'mem_same was asked');
  console.log(`test-toyvm-ems-sync: ${groups} groups pass`);
})().catch(e => { console.error(e); process.exit(1); });
