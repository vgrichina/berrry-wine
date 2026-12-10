'use strict';
// The µop tier's MMX ops (07d 72-77, 114) against the threaded handlers
// (06c), on the physical-image contract of d1c848083: MMn is x87 slot n, a
// write publishes the f64 / SE 0xFFFF / valid bit, an instruction ends with
// TOP 0 and every tag valid, and a read of a slot x87 left without a valid
// image materializes it first. Every case runs the same loop twice, threaded
// (set_uop 0) and installed in the tier (set_uop 1), and requires the whole
// state to match after EVERY batch and at the end:
//   - registers, EIP, the x87 control/status/TOP/tags, the shadow tag mask,
//     the FPU file (f64 slots and shadows), the image metadata (SE + valid
//     and stale masks), the MMX file, and the output memory;
//   - batches are small and the branch clock is on, so budget exits land
//     mid-loop at every instruction boundary the tier can leave from.
// Cases:
//   random   random MMX loops (every lowered form, register and memory),
//            x87 ops mixed in so MMX meets stale / FILD-shadowed / pushed
//            slots, followed by MMX->x87 epilogues with and without EMMS
//            (FNSAVE, FSTP m80, FXAM) run by threaded code after the tier
//   fault    a walking load / store that leaves its page: the tier exits on
//            the window miss and the threaded instruction traps -- same
//            state at the trap
//   redirect the same fault routed to an SEH handler (fault_unmapped 3)
// usage: node test/test-uop-mmx-image.js [wasm] [--seeds=N]
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs = require('fs'), a = require('assert/strict'), crypto = require('crypto');

const le = (x) => [x & 255, (x >>> 8) & 255, (x >>> 16) & 255, (x >>> 24) & 255];
const argSeeds = process.argv.find((s) => s.startsWith('--seeds='));
const SEEDS = argSeeds ? +argSeeds.slice(8) : 160;
const argOne = process.argv.find((s) => s.startsWith('--seed='));
const ONE = argOne ? +argOne.slice(7) : 0;   // --seed=N: that loop only, its bytes printed
const argBody = process.argv.find((s) => s.startsWith('--body='));   // with --seed: this loop body (hex) instead

// xorshift32: the cases are the same on every run
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return (n) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return n === undefined ? s : s % n; };
}

// Every opcode 07e lowers through MXOP (two-byte 0F xx), register or [esi+d8].
const BINOPS = [0xFC, 0xFD, 0xFE, 0xD4, 0xF8, 0xF9, 0xFA, 0xFB, 0xEC, 0xED, 0xE8, 0xE9, 0xDC, 0xDD, 0xD8, 0xD9,
  0xDB, 0xDF, 0xEB, 0xEF, 0x74, 0x75, 0x76, 0x64, 0x65, 0x66, 0x60, 0x61, 0x62, 0x68, 0x69, 0x6A, 0x63, 0x67, 0x6B,
  0xD5, 0xE5, 0xE4, 0xF5, 0xDA, 0xDE, 0xEA, 0xEE, 0xE0, 0xE3, 0xD1, 0xD2, 0xD3, 0xE1, 0xE2, 0xF1, 0xF2, 0xF3, 0x6F];
const SHIFTS = [[0x71, 2], [0x71, 4], [0x71, 6], [0x72, 2], [0x72, 4], [0x72, 6], [0x73, 2], [0x73, 6]];
const GPR = [0, 2, 3]; // eax edx ebx: never the loop's ecx/esi/edi/esp/ebp

function insn(r, mixX87) {
  const k = r(mixX87 ? 15 : 11);
  const d = r(8), s = r(8), disp = 8 * r(16);
  switch (k) {
    case 0: case 1: case 2: return [0x0F, BINOPS[r(BINOPS.length)], 0xC0 | (d << 3) | s];
    case 3: case 4: return [0x0F, BINOPS[r(BINOPS.length)], 0x46 | (d << 3), disp];
    case 5: { const [op, g] = SHIFTS[r(SHIFTS.length)]; return [0x0F, op, 0xC0 | (g << 3) | d, r(4) ? r(70) : r(256)]; }
    case 6: return [0x0F, 0x6E, 0xC0 | (d << 3) | GPR[r(3)]];                    // movd mm, r32
    case 7: return [0x0F, 0x7E, 0xC0 | (s << 3) | GPR[r(3)]];                    // movd r32, mm
    case 8: return [0x0F, 0x6E, 0x46 | (d << 3), disp];                          // movd mm, [esi+d]
    case 9: return [0x0F, r(2) ? 0x7F : 0x7E, 0x47 | (s << 3), disp];            // movq/movd [edi+d], mm
    case 10: return r(4) ? [0x0F, 0x6F, 0xC0 | (d << 3) | s] : [0x0F, 0x77];     // movq mm, mm / emms
    // x87, so MMX reads meet stale images, FILD shadows and pushed slots
    case 11: return [0xDD, 0x46, disp];                                          // fld qword [esi+d]
    case 12: return [0xDF, 0x6E, disp];                                          // fild qword [esi+d]
    case 13: return [[0xD9, 0xE8], [0xD8, 0xC1], [0xD9, 0xE0], [0xDE, 0xC1]][r(4)]; // fld1 / fadd st1 / fchs / faddp
    default: return [0xDD, 0x5F, disp];                                          // fstp qword [edi+d]
  }
}

async function run(file = process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm') {
  const bytes = fs.readFileSync(file), mod = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), imports = {};
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory
    : i.name === 'math_log2' ? Math.log2 : i.name === 'math_pow2' ? (x) => 2 ** x : () => 0;
  const e = (await WebAssembly.instantiate(mod, imports)).exports;
  const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer), g = (x) => e.guest_to_wasm(x) >>> 0;
  const pe = fs.readFileSync('test/binaries/notepad.exe'); mem.set(pe, e.get_staging()); a(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_fault_unmapped(2); e.set_uop(0); e.set_uop_trace_heads(0);
  const STACK = 0x1108000, input = 0xc10000, out = 0xc12000, env = 0xc14000, save = 0xc14100, code0 = 0x1840000;
  const fp = e.get_fpu_file_addr() >>> 0, meta = e.get_fpu_image_addr() >>> 0, mmx = e.get_mmx_file_addr() >>> 0;
  const write = (at, b) => b.forEach((v, i) => e.guest_write8(at + i, v));
  const hex = (p, n) => Buffer.from(mem.subarray(p, p + n)).toString('hex');
  function state() {
    return {
      eip: e.get_eip() >>> 0, regs: ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'].map((r) => e['get_' + r]() >>> 0),
      fpu: [e.get_fpu_top(), e.get_fpu_tags(), e.get_fpu_sw(), e.get_fpu_cw(), e.get_fpu_raw_tags()].join(','),
      // a shadow whose raw-tag bit is clear is unreadable: x87N's FLD1
      // leaves a 1 there that threaded code does not (pre-existing, no MMX)
      file: hex(fp, 64) + [0, 1, 2, 3, 4, 5, 6, 7].map((p) => ((e.get_fpu_raw_tags() >> p) & 1 ? hex(fp + 64 + 8 * p, 8) : '-')).join(''),
      meta: hex(meta, 32), mmx: hex(mmx, 64),
      out: crypto.createHash('sha1').update(mem.subarray(g(out) - 64, g(out) + 0x400)).digest('hex'),
    };
  }
  // A start state with every kind of image: slots valid (FLD m80), stale
  // (FADD), FILD-shadowed, at a random TOP, and random MMX/input bytes.
  function init(r) {
    e.set_uop(0);
    const run1 = (b) => { const at = code0 - 0x1000; write(at, [...b, 0xeb, 0]); e.clear_yield(); e.set_eip(at); e.run(1); };
    run1([0xdb, 0xe3]);
    for (let k = 0; k < 0x200; k++) mem[g(input) + k] = r(256);
    for (let k = 0; k < 8; k += 2) dv.setUint16(g(input) + 0x1f8 - 8 * (k >> 1), [0x3fff, 0xbffe, 0x4010, 0xffff][k >> 1], true);
    mem.fill(0x5a, g(out) - 64, g(out) + 0x400);
    // fld tbyte [abs] x8 with absolute disp32 (mod 00 rm 101)
    const loads = []; for (let k = 0; k < 8; k++) loads.push(0xdb, 0x2d, ...le(input + 0x1a0 + 10 * (k % 4)));
    run1([...loads.slice(0, 10 * (4 + r(5)))]);
    if (r(2)) run1([0xd8, 0xc1]);                                   // fadd: a stale image
    if (r(2)) run1([0xdf, 0x2d, ...le(input + 0x40)]);              // fild m64: a live shadow
    if (r(3) === 0) for (let k = 0; k < 8; k++) e.set_mmx(k, BigInt.asIntN(64, (BigInt(r()) << 32n) | BigInt(r())));
    e.set_eax(r()); e.set_edx(r()); e.set_ebx(r()); e.set_ebp(0);
    e.set_esi(input); e.set_edi(out); e.set_esp(STACK); e.guest_write32(STACK, 0);
  }
  const rows = [];
  // Run code at `at` to completion (EIP 0, the RET to the zero return address),
  // `uop` installs the loop head first. Returns the per-batch states.
  function exec(at, head, uop, budget, setup) {
    setup();
    e.set_uop(uop ? 1 : 0);
    let installed = 0;
    if (uop) { installed = e.uop_compile(head); if (installed) e.uop_install(head, installed); }
    const enters = e.uop_stats(4), svcs = e.uop_mx_svcs();
    e.set_eip(at);
    const seq = []; let trap = null;
    for (let k = 0; k < 5000; k++) {
      e.clear_yield();
      try { e.run(budget); } catch (err) { trap = String(err.message); break; }
      seq.push(state());
      if ((e.get_eip() >>> 0) === 0 || e.get_yield_reason() === 2) break;
    }
    const st = { seq, end: state(), trap, installed: !!installed, entered: e.uop_stats(4) - enters, svcs: e.uop_mx_svcs() - svcs };
    e.set_uop(0);
    return st;
  }
  function compare(name, off, on, want = {}) {
    const issues = [];
    if (want.compile !== false && !on.installed) issues.push('did not compile');
    if (on.installed && !on.entered) issues.push('never entered');
    if (off.trap !== on.trap) issues.push(`trap ${off.trap} vs ${on.trap}`);
    if (off.seq.length !== on.seq.length) issues.push(`batches ${off.seq.length} vs ${on.seq.length}`);
    for (let k = 0; k < Math.min(off.seq.length, on.seq.length) && issues.length < 4; k++) {
      for (const f of Object.keys(off.seq[k])) {
        if (JSON.stringify(off.seq[k][f]) !== JSON.stringify(on.seq[k][f])) { issues.push(`batch ${k} ${f}: ${JSON.stringify(off.seq[k][f])} vs ${JSON.stringify(on.seq[k][f])}`); break; }
      }
    }
    // At a trap (fault_unmapped 2) threaded code still holds its block's
    // entry EIP while the tier left at the faulting instruction's boundary;
    // EIP at a trap is a host artifact, every other field must agree.
    for (const f of Object.keys(off.end)) if (!(f === 'eip' && want.trap && !want.redirect && off.trap) && JSON.stringify(off.end[f]) !== JSON.stringify(on.end[f])) issues.push(`end ${f}: ${JSON.stringify(off.end[f])} vs ${JSON.stringify(on.end[f])}`);
    if (want.trap && !on.trap && !want.redirect) issues.push('expected a trap');
    rows.push({ name, pass: !issues.length, issues, batches: on.seq.length, entered: on.entered, svcs: on.svcs });
    return on;
  }
  e.set_branch_clock(1);
  let pc = code0, svcTotal = 0, enteredCases = 0;
  // ---- random loops ----
  for (let seed = ONE || 1; seed <= (ONE || SEEDS); seed++) {
    const r = rng(seed), mix = seed % 3 !== 0, n = 4 + r(12);
    let body = []; for (let k = 0; k < n; k++) body.push(...insn(r, mix));
    if (ONE && argBody) body = [...Buffer.from(argBody.slice(7), 'hex')];
    // dec ecx; jnz head; then the MMX->x87 epilogue (threaded either way)
    const loop = [...body, 0x49, 0x0F, 0x85, ...le(-(body.length + 7))];
    const epi = [];
    if (r(2)) epi.push(0x0F, 0x77);                                             // with / without EMMS
    epi.push(0xDD, 0x35, ...le(save), 0xDD, 0x25, ...le(save));                 // fnsave / frstor
    epi.push(0xD9, 0xE5, 0xDF, 0xE0, 0x89, 0xC3);                               // fxam; fnstsw ax; mov ebx,eax
    epi.push(0xDB, 0x3D, ...le(out + 0x200), 0xDD, 0x1D, ...le(out + 0x210));     // fstp m80; fstp m64
    epi.push(0xC3);
    const at = pc; pc += 0x200; write(at, [...loop, ...epi]);
    if (ONE) console.log('code', Buffer.from(loop).toString('hex'));
    const iters = 2 + r(40), budget = 1 + r(4), s0 = seed;
    const setup = () => { init(rng(s0 * 7919)); e.set_ecx(iters); };
    const off = exec(at, at, false, budget, setup), on = exec(at, at, true, budget, setup);
    compare(`random seed=${seed} n=${n} iters=${iters} budget=${budget} x87=${mix}`, off, on);
    svcTotal += on.svcs; if (on.entered) enteredCases++;
  }
  // ---- a walking access leaves its page mid-loop ----
  const page = 0xe5000000; a(e.test_virtual_map_commit(page, 4096));
  for (const [name, body, reg] of [
    ['load movq', [0x0F, 0x6F, 0x06, 0x0F, 0xFC, 0xC8], 'esi'], ['load paddb', [0x0F, 0xFC, 0x0E, 0x0F, 0x7E, 0xC8], 'esi'],
    ['load movd', [0x0F, 0x6E, 0x06, 0x0F, 0xEF, 0xC8], 'esi'], ['store movq', [0x0F, 0xFC, 0xC1, 0x0F, 0x7F, 0x07], 'edi'],
    ['store movd', [0x0F, 0xFD, 0xC1, 0x0F, 0x7E, 0x07], 'edi']]) {
    for (const redirect of [false, true]) {
      const loop = [...body, 0x83, reg === 'esi' ? 0xC6 : 0xC7, 0x04, 0x49, 0x75, 256 - (body.length + 6), 0xC3];
      const at = pc; pc += 0x100; write(at, loop);
      const setup = () => {
        init(rng(77)); e.set_ecx(100); e['set_' + reg](page + 4096 - 40);
        for (let k = 0; k < 4096; k += 4) e.guest_write32(page + k, k * 0x01010101);
        if (redirect) { e.set_fs_base(env + 256); e.guest_write32(env + 256, -1); e.set_fault_unmapped(3); }
      };
      const off = exec(at, at, false, 3, setup); e.set_fault_unmapped(2);
      const on = exec(at, at, true, 3, setup); e.set_fault_unmapped(2);
      compare(`fault ${name}${redirect ? ' redirected' : ''}`, off, on, { trap: true, redirect });
    }
  }
  e.set_branch_clock(0);
  const failures = rows.filter((x) => !x.pass);
  return { module: file, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), cases: rows.length,
    failures: failures.length, entered: enteredCases, mxSvcs: svcTotal, rows };
}

module.exports = { run };
if (require.main === module) {
  run(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : undefined).then((r) => {
    for (const x of r.rows) if (!x.pass) console.log('FAIL', x.name, x.issues.join('; '));
    console.log(JSON.stringify({ module: r.module, cases: r.cases, failures: r.failures, entered: r.entered, mxSvcs: r.mxSvcs }));
    if (r.failures) process.exitCode = 1;
  }).catch((err) => { console.error(err); process.exitCode = 2; });
}
