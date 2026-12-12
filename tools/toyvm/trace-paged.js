#!/usr/bin/env node
'use strict';

// What a paged protected-mode guest did just before an exception.
//
//   node tools/toyvm/trace-paged.js JAZZ.EXE --vcpi --vector=13 --last=200
//
// Runs run-dos.js's runDos on the program, keeps the last N paged block
// entries (CS:EIP, the general registers, DS/ES/SS) in a ring, and at the
// N-th delivery of the named vector (--nth, default 1) prints the ring, the
// faulting state and the descriptors of every loaded selector, read from the
// live GDT/LDT through the guest's own page tables. --vector=-1 prints every
// exception as one line and no ring. --stop ends the run at the report.
// Paged blocks run through paging-exec.js, whose `hooks` this sets; nothing
// changes for a run that does not load this file.

const path = require('path');
const pe = require('./paging-exec');
const { runDos } = require('./run-dos');
const isa = require('./isa');

const argv = process.argv.slice(2);
const arg = (n, d) => { const a = argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const flag = n => argv.includes(`--${n}`);
const exe = argv.find(a => !a.startsWith('--'));
if (!exe) { console.error('usage: trace-paged.js EXE [--vcpi] [--vector=13] [--nth=1] [--last=200] [--stop]'); process.exit(2); }
const wantVec = Number(arg('vector', 13)), nth = Number(arg('nth', 1)), last = Number(arg('last', 200));
const h = (n, w = 4) => (n >>> 0).toString(16).padStart(w, '0');

const ring = new Array(last); let at = 0, total = 0, seen = 0, done = false;
// --watch-phys=ADDR / --watch-lin=ADDR: the dword there (physical, or linear
// through the live page tables) checked at every paged block entry; each change
// is printed with the block that saw it first (the writer is the block before).
const watchPhys = arg('watch-phys') ? parseInt(arg('watch-phys'), 16) : null;
const watchLin = arg('watch-lin') ? parseInt(arg('watch-lin'), 16) : null;
let lastWatch = null, lastBlock = '';
const word = (mem, p) => p < 0 ? -1 : (mem[p] | mem[p + 1] << 8 | mem[p + 2] << 16 | mem[p + 3] << 24) >>> 0;
pe.hooks.block = (vm, cs, ip) => {
  if (done) return;
  if (watchPhys !== null || watchLin !== null) {
    const p = watchPhys !== null ? watchPhys : phys(vm, watchLin);
    const v = `${p < 0 ? 'unmapped' : h(p, 8)}=${h(word(vm.mem, p), 8)}`;
    if (v !== lastWatch) console.log(`watch ${v} at block #${total} ${h(cs)}:${h(ip, 8)} (previous ${lastBlock || '-'})`);
    lastWatch = v; lastBlock = `${h(cs)}:${h(ip, 8)}`;
  }
  ring[at] = `${h(cs)}:${h(ip, 8)} eax=${h(vm.raw('ax'), 8)} ebx=${h(vm.raw('bx'), 8)} ecx=${h(vm.raw('cx'), 8)}`
    + ` edx=${h(vm.raw('dx'), 8)} esi=${h(vm.raw('si'), 8)} edi=${h(vm.raw('di'), 8)} ebp=${h(vm.raw('bp'), 8)}`
    + ` esp=${h(vm.raw('sp'), 8)} ds=${h(vm.get('ds'))} es=${h(vm.get('es'))} ss=${h(vm.get('ss'))} fs=${h(vm.get('fs'))} gs=${h(vm.get('gs'))}`;
  at = (at + 1) % last; total++;
};

// Physical address of a linear one through the live page tables, read straight
// from guest RAM (no pg_read: that would mark accessed bits).
function phys(vm, lin) {
  const e = vm.exports, mem = vm.mem;
  if (!(e.get_cr0() & 0x80000000)) return lin >>> 0;
  const d32 = p => (mem[p] | mem[p + 1] << 8 | mem[p + 2] << 16 | mem[p + 3] << 24) >>> 0;
  const pde = d32(((e.mget_cr3() & ~0xfff) + (lin >>> 22) * 4) >>> 0);
  if (!(pde & 1)) return -1;
  const pte = d32(((pde & ~0xfff) + ((lin >>> 12) & 0x3ff) * 4) >>> 0);
  if (!(pte & 1)) return -1;
  return ((pte & ~0xfff) | (lin & 0xfff)) >>> 0;
}

function describe(vm, sel) {
  try {
    const d = pe.access(vm).desc(sel);
    const p = phys(vm, d.base);
    return `${h(sel)}: base=${h(d.base, 8)} (phys ${p < 0 ? 'unmapped' : h(p, 8)}) limit=${h(d.limit, 8)} access=${h(d.access, 2)}${d.wide ? ' 32' : ' 16'}`;
  } catch (e) { vm.exports.pg_clear(); return `${h(sel)}: unreadable (${e.message})`; }
}

pe.hooks.exception = (vm, vector, error, ip, software, external) => {
  if (done) return;
  if (wantVec < 0) {
    console.log(`exception ${vector} err=${h(error)} at ${h(vm.get('cs'))}:${h(ip, 8)}${software ? ' (INT n)' : ''}${external ? ' (external)' : ''} blocks=${total}`);
    return;
  }
  // INT n counts only with --soft (an INT 31h call is vector 49, software).
  if (vector !== wantVec || (software && !flag('soft')) || ++seen < nth) return;
  done = true;
  const n = Math.min(total, last);
  console.log(`--- last ${n} paged block entries before exception ${vector} (block #${total}) ---`);
  for (let i = 0; i < n; i++) console.log(ring[(at - n + i + last * 2) % last]);
  console.log(`--- exception ${vector} err=${h(error)} at ${h(vm.get('cs'))}:${h(ip, 8)} ---`);
  const e = vm.exports, g = name => e[`mget_${name}`]() >>> 0;
  console.log(`gdt ${h(g('gdtb'), 8)}/${h(g('gdtl'))} ldt sel ${h(g('ldt'))} base ${h(g('ldtb'), 8)}/${h(g('pm_ldt_limit'))} idt ${h(g('idtb'), 8)}/${h(g('idtl'))} cr3 ${h(g('cr3'), 8)}`);
  for (const s of isa.SEG) console.log(`  ${s} ${describe(vm, vm.get(s))}`);
  for (const sel of (arg('sel', '') ? arg('sel').split(',').map(x => parseInt(x, 16)) : [])) console.log(`  sel ${describe(vm, sel)}`);
  // --dump=SEL:OFF:LEN[,...] hex bytes through the selector's base (paged reads).
  for (const spec of (arg('dump', '') ? arg('dump').split(',') : [])) {
    const [sel, off, len] = spec.split(':').map(x => parseInt(x, 16));
    try {
      const base = pe.access(vm).desc(sel).base;
      const bytes = [];
      for (let i = 0; i < len; i++) bytes.push(e.pg_read((base + off + i) >>> 0, 1, 0) & 0xff);
      for (let i = 0; i < len; i += 16) console.log(`  ${h(sel)}:${h(off + i)}  ${bytes.slice(i, i + 16).map(b => h(b, 2)).join(' ')}`);
    } catch (err) { e.pg_clear(); console.log(`  dump ${spec}: ${err.message}`); }
  }
  // --mem=FILE: guest physical memory, first 16 MB, at the report.
  if (arg('mem')) require('fs').writeFileSync(arg('mem'), vm.mem.subarray(0, 16 << 20));
  if (flag('stop')) process.exit(0);
};

runDos({ exe: path.resolve(exe), vcpi: flag('vcpi'), budget: Number(arg('dispatches', 50e6)),
  guestSeconds: arg('guest-seconds') ? Number(arg('guest-seconds')) : undefined })
  .then(r => console.log(`run ended: ${r && r.exited ? `exited ${r.exitCode}` : 'budget'}`), err => { console.error(err.stack || err); process.exit(1); });
