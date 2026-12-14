#!/usr/bin/env node
'use strict';
// The msvcr70 qsort driver (threaded op 396, src/10-helpers-qsort-fold.wat and
// the generated -gen.wat; docs/uop-tier-design.md §54).
//
// UT2003's own msvcr70.dll qsort (main piece and its BBT stubs) is placed at a
// low VA of its own, same page offset, in two instances with the µop tier on:
// one with the driver off (set_uop_qsort(0): qsort runs as threaded blocks)
// and one with it on. A small caller stub pushes (base, num, width, cmp) and
// calls qsort's entry; every case runs in both and the sorted array, every
// register, EIP, flags and the retired block count must agree, under the
// branch clock and under the default clock.
//
// Cases: random keys, all-equal and few-distinct keys (payload bytes tell
// equal-key elements apart, so the placement of equal keys is compared, not
// just the key order), sorted and reversed input, widths 1/3/4/5/8/12, counts
// 0..1000. Comparators: a plain key compare; one whose rare key takes a loop
// the compiled program never saw (a side exit mid-compare); one that stores
// into qsort's own code for one key (the driver must drop its copies and
// leave). Then every batch budget from 1 to a small call's block count stops
// on the same instruction with the same state.
//
// Needs test/binaries/candidates/unreal-tournament-2003-demo (skips when
// absent; QSORT_DLL=path overrides).

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));
const DLL = process.env.QSORT_DLL ||
  path.join(ROOT, 'test/binaries/candidates/unreal-tournament-2003-demo/installed/msvcr70.dll');

let fails = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };

// the generated driver matches its generator (a build step would cost a process)
{
  const r = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gen-qsort-fold.js'), '--check'], { encoding: 'utf8' });
  if (r.status !== 0) fail('src/10-helpers-qsort-fold-gen.wat is stale: node tools/gen-qsort-fold.js ' + (r.stderr || '').trim());
}
if (!fs.existsSync(DLL)) { console.log('SKIP test-qsort-fold: no msvcr70.dll'); process.exit(0); }

// The DLL's bytes at a VA (preferred base, no relocations in qsort's pieces).
function peImage(file) {
  const buf = fs.readFileSync(file);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const pe = dv.getUint32(0x3c, true), n = dv.getUint16(pe + 6, true), opt = dv.getUint16(pe + 20, true);
  const base = dv.getUint32(pe + 52, true);
  const secs = [];
  for (let i = 0; i < n; i++) {
    const s = pe + 24 + opt + i * 40;
    secs.push({ va: base + dv.getUint32(s + 12, true), vs: dv.getUint32(s + 8, true),
      raw: dv.getUint32(s + 20, true), rs: dv.getUint32(s + 16, true) });
  }
  return (va, len) => {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      const s = secs.find((x) => va + i >= x.va && va + i < x.va + x.vs);
      const off = s ? va + i - s.va : -1;
      out[i] = s && off < s.rs ? buf[s.raw + off] : 0;
    }
    return out;
  };
}
const img = peImage(DLL);
const P_DLL = 0x7c002f9e, MAIN = 0x306, STUBS = 0xb6b9, STUB_LEN = 0xf;
// the copy: same page offset as in the DLL, low enough for the direct window
const P = 0x00b02f9e, ENTRY = P + 0x1e1;
const REGS = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const BUF = 0x00a00000, BUF_LEN = 0x4000, STACK = 0x00900000, CODE = 0x00980000;
const CALLER = CODE + 0x200;
const le32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
const SMC_AT = P + 0x300;
const SMC_BYTE = img(P_DLL + 0x300, 1)[0];

// comparators: int cmp(const void *a, const void *b) on the first byte
const LOAD = [0x8B, 0x44, 0x24, 0x04, 0x8B, 0x4C, 0x24, 0x08, 0x0F, 0xB6, 0x00, 0x0F, 0xB6, 0x09];
const CMPS = {
  // sub eax,ecx; ret
  plain: { at: CODE, bytes: [...LOAD, 0x2B, 0xC1, 0xC3] },
  // key >= 0xF0 takes a 50-trip loop first: a path a program compiled on
  // the common keys side-exits on
  deopt: { at: CODE + 0x40, bytes: [...LOAD, 0x3D, 0xF0, 0, 0, 0, 0x73, 0x03, 0x2B, 0xC1, 0xC3,
    0x51, 0xB9, 0x32, 0, 0, 0, 0x49, 0x75, 0xFD, 0x59, 0x2B, 0xC1, 0xC3] },
  // key == 0x77 rewrites one byte of qsort's main piece (the same value): a
  // guest store into the code the driver stands on
  smc: { at: CODE + 0x80, bytes: [...LOAD, 0x83, 0xF8, 0x77, 0x75, 0x07, 0xC6, 0x05, ...le32(SMC_AT), SMC_BYTE,
    0x2B, 0xC1, 0xC3] },
};

async function qsInstance(on, branchClock) {
  const inst = await bench.newInstance();
  const { e, mem, g2w } = inst;
  mem.set(img(P_DLL, MAIN), g2w(P));
  mem.set(img(P_DLL + STUBS, STUB_LEN), g2w(P + STUBS));
  for (const c of Object.values(CMPS)) mem.set(c.bytes, g2w(c.at));
  writeCaller(inst);
  e.set_uop(1);
  e.set_uop_qsort(on ? 1 : 0);
  if (e.get_uop_qsort() !== (on ? 1 : 0)) fail('set_uop_qsort did not take');
  e.set_branch_clock(branchClock ? 1 : 0);
  return inst;
}

// push dword [ARGS+12] (cmp), [ARGS+8] (width), [ARGS+4] (num), [ARGS] (base);
// call qsort; add esp,16; ret -- written once, the arguments are data
const ARGS = CODE + 0x180;
function writeCaller(inst) {
  const code = [];
  for (const k of [12, 8, 4, 0]) code.push(0xFF, 0x35, ...le32(ARGS + k));
  code.push(0xE8, ...le32(ENTRY - (CALLER + code.length + 5)), 0x83, 0xC4, 0x10, 0xC3);
  inst.mem.set(code, inst.g2w(CALLER));
}
function writeArgs(inst, base, num, width, cmp) {
  const dv = new DataView(inst.e.memory.buffer);
  [base, num, width, cmp].forEach((v, i) => dv.setUint32(inst.g2w(ARGS + 4 * i), v >>> 0, true));
}

let seed = 1;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed >>> 8; };
function makeArray(kind, num, width) {
  const a = new Uint8Array(num * width);
  for (let i = 0; i < num; i++) {
    let key;
    if (kind === 'random') key = rnd() & 0xFF;
    else if (kind === 'equal') key = 0x42;
    else if (kind === 'few') key = 0x40 + (rnd() % 3);
    else if (kind === 'sorted') key = Math.floor(i * 256 / Math.max(num, 1));
    else if (kind === 'reversed') key = 255 - Math.floor(i * 256 / Math.max(num, 1));
    else if (kind === 'rare') key = (rnd() % 16 === 0) ? 0xF0 + (rnd() % 16) : rnd() % 0xF0;
    else if (kind === 'smc') key = (rnd() % 40 === 0) ? 0x77 : rnd() & 0xFF;
    a[i * width] = key;
    for (let k = 1; k < width; k++) a[i * width + k] = (i >> (8 * (k - 1))) & 0xFF;
  }
  return a;
}

function setup(inst, c) {
  const { e, mem, g2w } = inst;
  mem.fill(0xCC, g2w(BUF), g2w(BUF) + BUF_LEN);
  mem.set(c.arr, g2w(BUF));
  writeArgs(inst, BUF, c.num, c.width, CMPS[c.cmp].at);
  for (const r of ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi']) e['set_' + r](0x11111111 * (REGS.indexOf(r) + 1) >>> 0);
  e.set_esp(STACK);
  new DataView(e.memory.buffer).setUint32(g2w(STACK), 0, true);
  e.set_eip(CALLER);
}
const state = (inst) => {
  const { e } = inst;
  return [e.get_eip() >>> 0, e.uop_flags(), ...REGS.map((r) => e['get_' + r]() >>> 0),
    Buffer.from(inst.mem.subarray(inst.g2w(BUF), inst.g2w(BUF) + BUF_LEN)).toString('base64')];
};
function call(inst, c) {
  setup(inst, c);
  const { e } = inst;
  let ok = false, blocks = 0;
  for (let i = 0; i < 1 << 16 && !ok; i++) { e.run(0x7FFFFFFF); blocks += e.get_last_run_blocks(); ok = e.get_eip() === 0; }
  return { ok, blocks, st: state(inst) };
}

const CASES = [];
for (const width of [1, 3, 4, 5, 8, 12])
  for (const num of [0, 1, 2, 3, 7, 8, 9, 15, 16, 17, 40, 100, 1000])
    for (const kind of ['random', 'equal', 'few', 'sorted', 'reversed']) {
      if (num * width > BUF_LEN || (num === 1000 && kind !== 'random' && kind !== 'few')) continue;
      CASES.push({ name: `${kind} n=${num} w=${width}`, num, width, kind, cmp: 'plain' });
    }
for (const num of [40, 300, 1000]) CASES.push({ name: `rare n=${num} w=4 deopt`, num, width: 4, kind: 'rare', cmp: 'deopt' });
for (const num of [100, 1000]) CASES.push({ name: `smc n=${num} w=4`, num, width: 4, kind: 'smc', cmp: 'smc' });
for (const c of CASES) c.arr = makeArray(c.kind, c.num, c.width);

// the guest's own result is sorted by key (a sanity check on the harness)
function sortedByKey(st, c) {
  const b = Buffer.from(st[st.length - 1], 'base64');
  for (let i = 1; i < c.num; i++) if (b[(i - 1) * c.width] > b[i * c.width]) return false;
  return true;
}

async function arm(branchClock) {
  const tag = branchClock ? 'branch clock' : 'default clock';
  const off = await qsInstance(false, branchClock), on = await qsInstance(true, branchClock);
  // three rounds: the comparator's program is compiled during the first
  let blkOff = 0, blkOn = 0;
  for (let round = 0; round < 3; round++) {
    let bad = 0;
    for (const c of CASES) {
      const a = call(off, c), b = call(on, c);
      if (!a.ok || !b.ok) { fail(`[${tag}] ${c.name}: did not return (off ${a.ok} on ${b.ok})`); bad++; continue; }
      if (!sortedByKey(a.st, c)) { fail(`[${tag}] ${c.name}: guest result not sorted`); bad++; }
      const sa = a.st.join(','), sb = b.st.join(',');
      if (round === 2) { blkOff += a.blocks; blkOn += b.blocks; }
      if (sa !== sb || (branchClock && a.blocks !== b.blocks)) {
        bad++;
        const ba = Buffer.from(a.st[a.st.length - 1], 'base64'), bb = Buffer.from(b.st[b.st.length - 1], 'base64');
        let at = -1;
        for (let i = 0; i < ba.length; i++) if (ba[i] !== bb[i]) { at = i; break; }
        fail(`[${tag}] r${round} ${c.name}: blocks ${a.blocks}/${b.blocks} regs ${a.st.slice(0, 10).map((v) => v.toString(16)).join(' ')} / ` +
          `${b.st.slice(0, 10).map((v) => v.toString(16)).join(' ')} first array diff ${at}`);
      }
    }
    console.log(`${`[${tag}] round ${round}: ${CASES.length} cases`.padEnd(43)} ${bad ? bad + ' differ' : 'ok'}`);
  }
  // Off the branch clock a cut (straight-line code running into a block
  // start) costs a block only once threaded code has decoded a block there,
  // so the count depends on decode history; the driver charges every cut,
  // as 07e's programs do (§54). Reported, not compared.
  if (!branchClock) console.log(`[${tag}] blocks, last round: off ${blkOff} on ${blkOn} (${((blkOn / blkOff - 1) * 100).toFixed(1)}%)`);
  const q = (k) => on.e.qsort_fold_stat(k) >>> 0;
  const st = `runs=${q(0)} declines=${q(1)} calls=${q(2)} cmp-prog=${q(6)} cmp-out=${q(7)} cmp-away=${q(8)} (eip ${q(14)} esp ${q(15)} budget ${q(16)} dropped ${q(17)}) ret-run=${q(18)} last-away=0x${q(19).toString(16)}/${q(20) | 0} ` +
    `swaps=${q(9)} bails=${q(11)} copies=${q(12)}`;
  console.log(`[${tag}] on: ${st}`);
  if (!q(2) || !q(6) || !q(9)) fail(`[${tag}] the driver never ran qsort with an inline comparator (${st})`);
  if (!q(8)) fail(`[${tag}] no comparator program ever left elsewhere (deopt/smc cases)`);
  if (q(12) < 2) fail(`[${tag}] the smc cases did not re-register the copy (copies=${q(12)})`);
  if (off.e.qsort_fold_stat(0)) fail(`[${tag}] the off instance ran the driver`);

  if (!branchClock) return;
  // every budget over small calls: the comparator programs exist by now
  let cut = 0;
  const badB = [];
  for (const c of CASES.filter((x) => x.cmp === 'plain' && x.width === 4 && [3, 9, 17].includes(x.num) && x.kind === 'random')) {
    const full = call(off, c).blocks;
    call(on, c);
    for (let b = 1; b <= full + 1; b++) {
      const st2 = [];
      for (const inst of [off, on]) {
        setup(inst, c);
        inst.e.run(b);
        st2.push([inst.e.get_last_run_blocks(), ...state(inst)].join(','));
      }
      cut++;
      if (st2[0] !== st2[1]) badB.push(`${c.name} budget ${b}: ${st2[0].slice(0, 100)} / ${st2[1].slice(0, 100)}`);
    }
  }
  if (badB.length) fail(`[${tag}] every budget: ${badB.length} of ${cut} differ; ${badB.slice(0, 2).join(' | ')}`);
  else console.log(`${`[${tag}] every budget`.padEnd(43)} ok (${cut} batches)`);
}

module.exports = { qsInstance, call, setup, makeArray, P, ENTRY };
if (require.main === module) (async () => {
  await arm(true);
  await arm(false);
  console.log(fails ? `FAIL test-qsort-fold: ${fails}` : 'PASS test-qsort-fold');
  process.exit(fails ? 1 : 0);
})();
