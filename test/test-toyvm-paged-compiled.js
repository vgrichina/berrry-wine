'use strict';
// Paged code on the compiled path (fix 30, docs/dos-on-desktop.md) against
// paging-exec.js, the exact path it replaces and keeps as its oracle.
//
// Each seed builds a random 32-bit program that runs with CR0.PG set and
// does what extenders do to the page tables while code runs: stores that
// straddle pages, REP copies and fills across not-present pages (the guest's
// #PF handler maps them, from a pool, and IRETDs back into the instruction),
// PTE rewrites that remap or unmap data pages under live TLB entries, two
// linear pages aliasing one frame, code patched through an alias mapping of
// its own page, CR3 reloads, software interrupts and loops. It runs once
// under paging-exec.js alone and once the way DosSession.step runs paged
// slices now (pagedEntry/pagedRun, the $smc drop), with random slice budgets.
// Every register, the flags, the first 512K of physical memory (page tables
// included, accessed and dirty bits too) and the exception sequence (vector,
// error code, faulting EIP, CR2) must be identical.
//
//   node test/test-toyvm-paged-compiled.js [--seeds=N] [--variant=V]
const assert = require('node:assert/strict');
const { makeVm } = require('../tools/toyvm/vm');
const { setCpuLevel } = require('../tools/toyvm/decode');
const { DosSession, CodeCache } = require('../tools/toyvm/dos-loop');
const pagingExec = require('../tools/toyvm/paging-exec');
const isa = require('../tools/toyvm/isa');
setCpuLevel(386);

const arg = (n, d) => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const SEEDS = Number(arg('seeds', 40));
const VARIANTS = arg('variant', 'tailcall,switch').split(',');

const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const CODE = 0x10000, PF_HANDLER = 0x6000, INT_HANDLER = 0x6100, LOG = 0x7000;
// Ring 3 (fix 31: INT n / IRET in the module). HELPER, called from ring 0,
// IRETDs out to USTUB at CPL 3 on USTACK; USTUB raises #GP (INT 30h, a DPL 0
// gate), INT 31h (DPL 3: in through the TSS's ring-0 stack, out through an
// outer IRETD that nulls DS/ES) and INT 32h, whose handler drops the frame
// and returns to the caller. NP_HANDLER and GP_HANDLER skip the faulting
// 2-byte INT. TSS holds ESP0/SS0.
const USTUB = 0x6200, H31 = 0x6300, H32 = 0x6380, HELPER = 0x6400, NP_HANDLER = 0x6500, GP_HANDLER = 0x6580;
const TSS = 0x6800, STACK0 = 0x6ff0, USTACK = 0x5f00;
const PD = 0x20000, PT0 = 0x21000, PT1 = 0x22000, POOL = 0x30000, DATA = 0x400000, ALIAS = 0x410000;
const STACK = 0x80000;
// The program's own page is not identity-mapped: linear CODE runs from frame
// CODE_FRAME, so a physical address taken for a linear one (or back) shows.
const CODE_FRAME = 0x50000;
// A code page whose PTE the program rewrites between calls: FUNC is linear,
// FA and FB the two frames it alternates between.
const FUNC = 0x411000, FA = 0x48000, FB = 0x49000;
// Registers the random code may use freely (ECX/ESI/EDI belong to the REP
// templates, ESP to the stack).
const FREE = [0, 2, 3, 5];               // eax edx ebx ebp

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
}

// The guest program: [{ bytes, patch?: index of a later `mov r, imm32` }].
function program(seed) {
  const r = rng(seed * 2654435761);
  const pick = a => a[r() % a.length];
  const data = () => DATA + (r() % 4 === 0 ? (r() % 15) * 4096 + 4093 + (r() % 3) : r() % 0xf000);
  const out = [];
  const n = 60 + r() % 60;
  for (let i = 0; i < n; i++) {
    const reg = pick(FREE), reg2 = pick(FREE);
    switch (r() % 24) {
      case 23: out.push({ bytes: [0x0f, 0x06] }); break;                        // CLTS, TS already clear or not
      case 22:
        // mov eax,cr0 / or eax,8 / mov cr0,eax: TS set (a new address space:
        // CR0.TS is in its key), then perhaps more code, then CLTS compiled
        // in that space clears it (fix 32).
        out.push({ bytes: [0x0f, 0x20, 0xc0, 0x83, 0xc8, 0x08, 0x0f, 0x22, 0xc0, ...(r() & 1 ? [0x01, 0xc3] : []), 0x0f, 0x06] });
        break;
      case 21:
      case 20:
        // mov ax,sel / mov es,ax / mov [data],eax: a descriptor-cache write
        // (a global the restart mark saves only when one changed) and then a
        // store that may #PF and roll back to its own mark. The two selectors
        // differ in limit, and state() compares the caches.
        out.push({ bytes: [0x66, 0xb8, r() & 1 ? 0x18 : 0x10, 0, 0x8e, 0xc0, 0x89, 0x05, ...u32(data())] });
        break;
      case 19:
        // A loop keeping a variable in its own code (Daggerfall's spans):
        // mov ecx,k / L: add eax,imm / mov [alias of M+2],eax / jmp M / M: add ebx,imm32 / dec ecx / jnz L
        out.push({ selfPatch: true, bytes: null, k: 1 + r() % 20, step: r() });
        break;
      case 18: {
        // Unrolled stores, no branch: more journal bytes than one block head
        // can cover (Daggerfall's span loops). mov ebx, page / mov [ebx+d8], reg ...
        // Half go to the code page's unused tail through the alias: a page
        // holding compiled code takes the byte-wise store path, four journal
        // entries a dword.
        if (r() % 3) { out.push({ bytes: [0xeb, 0x00] }); break; }
        const run = [0xbb, ...u32(r() & 1 ? ALIAS + 0xf80 : DATA + (r() % 15) * 4096 + 0x80)];
        for (let k = 60 + r() % 40; k > 0; k--) run.push(0x89, 0x43 | (reg & 3) << 3, (r() % 64) * 4 - 128 & 255);
        out.push({ bytes: run });
        break;
      }
      case 16: out.push({ call: true, bytes: null }); break;
      case 17: out.push({ bytes: [0xc7, 0x05, ...u32(PT1 + 17 * 4), ...u32((r() & 1 ? FA : FB) | 7)] }); break;
      case 0: out.push({ bytes: [0xb8 + reg, ...u32(r())] }); break;
      case 1: out.push({ bytes: [0x89, 0x05 | reg << 3, ...u32(data())] }); break;
      case 2: out.push({ bytes: [0x8b, 0x05 | reg << 3, ...u32(data())] }); break;
      case 3: out.push({ bytes: [pick([0x01, 0x31, 0x29]), 0x05 | reg << 3, ...u32(data())] }); break;
      case 4: out.push({ bytes: [0x66, 0x89, 0x05 | reg << 3, ...u32(data())] }); break;
      case 5: out.push({ bytes: [0x88, 0x05 | (reg & 3) << 3, ...u32(data())] }); break;
      case 6: out.push({ bytes: [0x50 + reg, 0x01, 0xc0 | reg << 3 | reg2, 0x58 + reg2] }); break;
      // REP MOVSD, half of them first in their block (jmp $+2 before it):
      // a head that marks only now and then has to mark for a REP (fix 31).
      case 7: out.push({ bytes: [0xbe, ...u32(data()), 0xbf, ...u32(data()), 0xb9, ...u32(1 + r() % 40),
        ...(r() & 1 ? [0xeb, 0x00] : []), 0xf3, 0xa5] }); break;
      case 8: out.push({ bytes: [0xbf, ...u32(data()), 0xb9, ...u32(1 + r() % 200), 0xf3, 0xaa] }); break;
      case 9: {
        // Remap (or unmap) a data page under whatever the TLB holds.
        const k = r() % 16, v = r() % 3 === 0 ? 0 : (POOL + (r() % 16) * 4096) | 7;
        out.push({ bytes: [0xc7, 0x05, ...u32(PT1 + k * 4), ...u32(v)] });
        break;
      }
      case 10: {
        // Two linear pages on one frame.
        const a = r() % 16, b = r() % 16, frame = (POOL + (r() % 16) * 4096) | 7;
        out.push({ bytes: [0xc7, 0x05, ...u32(PT1 + a * 4), ...u32(frame), 0xc7, 0x05, ...u32(PT1 + b * 4), ...u32(frame)] });
        break;
      }
      case 11: out.push({ patch: true, bytes: null }); break;
      case 12: {
        // A loop: mov ecx,k / L: add [m],eax / add eax,ebx / dec ecx / jnz L
        const body = [0x01, 0x05, ...u32(data()), 0x01, 0xd8, 0x49];
        out.push({ bytes: [0xb9, ...u32(1 + r() % 30), ...body, 0x75, (-(body.length + 2)) & 255] });
        break;
      }
      case 13: out.push({ bytes: [0xcd, pick([0x30, 0x30, 0x33])] }); break;   // INT 33h: #NP(19Ah)
      case 15: out.push({ ring3: true, bytes: null }); break;
      case 14: out.push({ bytes: [0x0f, 0x20, 0xd8, 0x0f, 0x22, 0xd8] }); break;   // mov eax,cr3 / mov cr3,eax
      default: out.push({ bytes: [0xeb, 0x00] }); break;                            // a block boundary
    }
  }
  // Patches: a store through the alias mapping of the code page into the
  // imm32 of a `mov r, imm32` further on, behind a jump (both paths start a
  // new block there, so neither runs stale bytes it already decoded).
  for (let i = 0; i < out.length; i++) {
    if (!out[i].patch) continue;
    const t = out.findIndex((x, j) => j > i + 1 && x.bytes && x.bytes.length === 5 && (x.bytes[0] & 0xf8) === 0xb8);
    out[i] = t < 0 ? { bytes: [0x90] } : { target: t, value: r(), bytes: null };
  }
  // Layout: the patch instruction is 10 bytes, `mov dword [alias+x], imm32`
  // then `jmp $+2`.
  const at = [];
  let p = CODE;
  for (const x of out) { at.push(p); p += x.bytes ? x.bytes.length : x.call || x.ring3 ? 5 : x.selfPatch ? 27 : 12; }
  const bytes = [];
  out.forEach((x, i) => {
    if (x.bytes) { bytes.push(...x.bytes); return; }
    if (x.call) { bytes.push(0xe8, ...u32(FUNC - (at[i] + 5))); return; }
    if (x.ring3) { bytes.push(0xe8, ...u32(HELPER - (at[i] + 5))); return; }
    if (x.selfPatch) {
      bytes.push(0xb9, ...u32(x.k), 0x05, ...u32(x.step), 0x89, 0x05, ...u32(ALIAS + at[i] + 20 - CODE),
        0xeb, 0x00, 0x81, 0xc3, ...u32(0), 0x49, 0x75, 0xea);
      return;
    }
    const imm = at[x.target] + 1 - CODE + ALIAS;
    bytes.push(0xc7, 0x05, ...u32(imm), ...u32(x.value), 0xeb, 0x00);
  });
  const end = CODE + bytes.length;
  bytes.push(0xeb, 0xfe);                  // jmp $: the end
  assert(bytes.length < 0xf00, 'program fits its page, below the stores into its tail');
  return { bytes, end, trapGate: r() & 1 };
}

async function machine(variant, prog) {
  const vm = await makeVm(variant);
  const e = vm.exports, v = new DataView(vm.mem.buffer);
  e.set_cpu(386);
  const put = (p, n) => v.setUint32(p, n >>> 0, true);
  const descriptor = (p, access) => { put(p, 0xffff); put(p + 4, 0x00cf0000 | access << 8); };
  descriptor(0x19008, 0x9a); descriptor(0x19010, 0x92);
  put(0x19018, 0xffff); put(0x1901c, 0x00c09200);     // data, 256 MB limit (0x10 has 4 GB)
  descriptor(0x19020, 0xfa); descriptor(0x19028, 0xf2);            // ring 3 code 23h, data 2Bh
  put(0x19030, (TSS << 16) | 0x67); put(0x19034, 0x8900 | (TSS >>> 16) & 0xff);   // 32-bit TSS 30h
  put(TSS + 4, STACK0); put(TSS + 8, 0x10);
  e.mset_gdtb(0x19000); e.mset_gdtl(0x37); e.mset_idtb(0x1a000); e.mset_idtl(0x7ff);
  const gate = (vec, at, type = 0x8e00) => { put(0x1a000 + vec * 8, 0x00080000 | at & 0xffff); put(0x1a004 + vec * 8, (at & 0xffff0000) | type); };
  gate(14, PF_HANDLER); gate(0x30, INT_HANDLER, prog.trapGate ? 0x8f00 : 0x8e00);
  gate(0x31, H31, 0xee00); gate(0x32, H32, 0xee00); gate(0x33, INT_HANDLER, 0x6e00);   // 33h: not present
  gate(11, NP_HANDLER); gate(13, GP_HANDLER);
  // Every handler counts through SS (DS is null after an outer IRET).
  const count = k => [0x36, 0xff, 0x05, ...u32(LOG + k)];
  // add [esp+4],2 / pop dword ss:[LOG+k+4] (the error code) / push eax /
  // mov eax,[esp+12] (the saved EFLAGS, RF included) / add ss:[LOG+k+8],eax /
  // mov eax,ss:[LOG+k+4] / add ss:[LOG+k+8],eax / rol dword ss:[LOG+k+8],5 / pop eax / iretd:
  // a running hash of every error code and flags image, which memory compares.
  const skip = k => [0x83, 0x44, 0x24, 0x04, 0x02, 0x36, 0x8f, 0x05, ...u32(LOG + k + 4), 0x50,
    0x8b, 0x44, 0x24, 0x0c, 0x36, 0x01, 0x05, ...u32(LOG + k + 8), 0x36, 0xa1, ...u32(LOG + k + 4),
    0x36, 0x01, 0x05, ...u32(LOG + k + 8), 0x36, 0xc1, 0x05, ...u32(LOG + k + 8), 0x05, 0x58, 0xcf];
  // add eax,k / push eax / mov eax,ds / push eax / hlt (#GP(0), skipped with the nop) / nop / clts (#GP(0) at CPL 3,
  // skipped: fix 32) / int 30h / int 31h /
  // mov eax,ds / push eax / push ebx / int 32h. HLT comes first: the IRETD back from a fault's handler
  // sets RF, and an instruction run under RF is paging-exec.js's.
  // DS as each IRETD outward left it goes onto the user stack, where memory compares it.
  vm.mem.set([0x05, ...u32(0x01020304), 0x50, 0x8c, 0xd8, 0x50, 0xf4, 0x90, 0x0f, 0x06, 0xcd, 0x30, 0xcd, 0x31, 0x8c, 0xd8, 0x50, 0x53, 0xcd, 0x32, 0xeb, 0xfe], USTUB);
  vm.mem.set([...count(8), 0xcf], H31);
  vm.mem.set([...count(12), 0x36, 0x8b, 0x25, ...u32(LOG + 16), 0x66, 0xb8, 0x10, 0, 0x8e, 0xd8, 0x8e, 0xc0, 0xc3], H32);
  vm.mem.set([0x36, 0x89, 0x25, ...u32(LOG + 16), 0x6a, 0x2b, 0x68, ...u32(USTACK), 0x9c, 0x6a, 0x23,
    0x68, ...u32(USTUB), 0xcf], HELPER);
  vm.mem.set([...count(20), ...skip(20)], NP_HANDLER);
  vm.mem.set([...count(40), ...skip(40)], GP_HANDLER);
  e.mset_cr0(1); e.mset_linmask(isa.LIN_MASK_FLAT);
  vm.setAll({ cs: 8, ds: 16, es: 16, ss: 16, sp: STACK, ip: 0x8000, flags: 2 });
  put(PD, PT0 | 7); put(PD + 4, PT1 | 7);
  for (let i = 0; i < 1024; i++) put(PT0 + i * 4, (i * 4096) | 7);
  put(PT0 + (CODE >>> 12) * 4, CODE_FRAME | 7);
  for (let k = 0; k < 16; k++) put(PT1 + k * 4, k % 4 === 3 ? 0 : (POOL + k * 4096) | 7);
  put(PT1 + 16 * 4, CODE_FRAME | 7);     // ALIAS -> the code page
  put(PT1 + 17 * 4, FA | 7);             // FUNC -> FA (or FB, as the program says)
  vm.mem.set([0xb8, ...u32(0x11111111), 0x01, 0xc3, 0xc3], FA);   // mov eax,.. / add ebx,eax / ret
  vm.mem.set([0xb8, ...u32(0x22222222), 0x29, 0xc3, 0xc3], FB);   // mov eax,.. / sub ebx,eax / ret
  for (let p = POOL; p < POOL + 0x10000; p += 4) put(p, (p * 2654435761) >>> 0);
  // #PF: map the faulting data page to a pool frame chosen by a counter.
  vm.mem.set([0x50, 0x53, 0x0f, 0x20, 0xd0, 0xc1, 0xe8, 0x0c, 0x25, 0x0f, 0, 0, 0,
    0x8b, 0x1d, ...u32(LOG), 0xff, 0x05, ...u32(LOG), 0x83, 0xe3, 0x0f, 0xc1, 0xe3, 0x0c,
    0x81, 0xc3, ...u32(POOL | 7), 0x89, 0x1c, 0x85, ...u32(PT1), 0x5b, 0x58, 0x83, 0xc4, 0x04, 0xcf], PF_HANDLER);
  vm.mem.set([0xff, 0x05, ...u32(LOG + 4), 0xcf], INT_HANDLER);
  // Boot: real CR3 and CR0 loads, then a near jump into the program (CS is
  // already the flat 32-bit selector).
  const boot = [0x66, 0xb8, 0x30, 0, 0x0f, 0x00, 0xd8, 0xb8, ...u32(PD), 0x0f, 0x22, 0xd8, 0xb8, ...u32(0x80000011), 0x0f, 0x22, 0xc0,
    0xe9, ...u32(CODE - (0x8000 + 28))];
  vm.mem.set(boot, 0x8000);
  vm.mem.set(prog.bytes, CODE_FRAME);
  for (let i = 0; i < 6; i++) assert(vm.stepOne());
  assert.equal(e.get_cr0() >>> 0, 0x80000011);
  assert(vm.stepOne());
  assert.equal(vm.get('gip'), CODE);
  return vm;
}

// Software INT n and #GP are left out: the compiled path delivers most INTs
// and HLT's #GP(0) in the module (fix 31), where no hook sees them. Their
// handlers' counters and stored error codes in memory, and the registers,
// still have to agree.
function watchExceptions(log) {
  pagingExec.hooks.exception = (vm, vector, error, ip, software) => {
    if (software || vector === 13) return;
    log.push([vector, error >>> 0, ip >>> 0, vm.exports.get_cr2() >>> 0].join(':'));
  };
}

function state(vm) {
  const regs = {};
  for (const r of ['ax', 'cx', 'dx', 'bx', 'sp', 'bp', 'si', 'di']) regs[r] = vm.raw(r) >>> 0;
  regs.flags = vm.exports.pg_flags() >>> 0;
  regs.cr3 = vm.exports.mget_cr3() >>> 0;
  regs.cr0 = vm.exports.get_cr0() >>> 0;
  for (const g of ['es', 'ds', 'ss']) for (const k of ['access', 'limit', 'mask', 'valid']) {
    const get = vm.exports[`mget_pm_${g}_${k}`]; if (get) regs[`pm_${g}_${k}`] = get() >>> 0;
  }
  for (const g of ['es', 'cs', 'ss', 'ds']) regs[g] = vm.get(g) & 0xffff;
  return { regs, mem: Buffer.from(vm.mem.subarray(0, 0x80000)) };
}

async function oracle(variant, prog) {
  const vm = await machine(variant, prog);
  const log = []; watchExceptions(log);
  for (let i = 0; i < 20000 && vm.get('gip') !== prog.end; i++) {
    assert(pagingExec.step(vm, 1000), 'oracle step');
  }
  assert.equal(vm.get('gip'), prog.end, 'oracle reaches the end');
  return { ...state(vm), log };
}

async function compiled(variant, prog, seed) {
  const vm = await machine(variant, prog);
  const log = []; watchExceptions(log);
  const s = Object.create(DosSession.prototype);
  Object.assign(s, { vm, cache: new CodeCache(vm, {}), pagedReplays: 0, pagedOracle: 0, lastSpace: 0, pagedInt: true });
  const r = rng(seed + 99);
  const e = vm.exports;
  for (let i = 0; i < 40000 && vm.get('gip') !== prog.end; i++) {
    const budget = 20 + r() % 3000;
    e.set_edgelook(1);
    const entry = s.pagedEntry(vm.get('cs'), vm.get('gip'), e.get_csb(), !!e.get_d32(), true, false);
    assert(s.pagedRun(entry, budget, false), 'compiled slice');
    e.set_exitwhy(0);
    if (vm.raw('smc')) {
      const kind = vm.raw('smc');
      vm.set('smc', 0);
      if (kind === 2) s.codeStored(e.get_smclo() >>> 0, e.get_smchi() >>> 0, true);
    }
  }
  assert.equal(vm.get('gip'), prog.end, 'compiled reaches the end');
  return { ...state(vm), log, stats: { replays: s.pagedReplays, oracle: s.pagedOracle, compiles: s.cache.pagedCompiles, repairs: s.cache.patched,
    wint: e.pg_wint(), wiret: e.pg_wiret(), wexc: e.pg_wexc(), wspace: e.pg_wspace() } };
}

(async () => {
  const vectors = {}, counts = { 8: 0, 12: 0, 20: 0, 40: 0 };
  const totals = { faults: 0, replays: 0, oracle: 0, compiles: 0, repairs: 0, wint: 0, wiret: 0, wexc: 0, wspace: 0 };
  for (const variant of VARIANTS) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const prog = program(seed);
      const a = await oracle(variant, prog);
      const b = await compiled(variant, prog, seed);
      const where = `${variant} seed ${seed}`;
      assert.deepEqual(b.log, a.log, `${where}: exception sequence`);
      assert.deepEqual(b.regs, a.regs, `${where}: registers`);
      if (!a.mem.equals(b.mem)) {
        const diff = [];
        for (let i = 0; i < a.mem.length && diff.length < 8; i++) {
          if (a.mem[i] !== b.mem[i]) diff.push(`${i.toString(16)}: oracle ${a.mem[i]} compiled ${b.mem[i]}`);
        }
        assert.fail(`${where}: memory differs at ${diff.join(', ')}`);
      }
      totals.faults += a.log.length;
      for (const x of a.log) { const v = x.split(':')[0]; vectors[v] = (vectors[v] || 0) + 1; }
      for (const k of [8, 12, 20, 40]) counts[k] += new DataView(a.mem.buffer, a.mem.byteOffset).getUint32(LOG + k, true);
      for (const k of ['replays', 'oracle', 'compiles', 'repairs', 'wint', 'wiret', 'wexc', 'wspace']) totals[k] += b.stats[k];
    }
  }
  // INVLPG (486): decoded and compiled, and each one starts a new TLB
  // generation. mov ecx,50 / L: invlpg [eax] / dec ecx / jnz L / jmp $
  setCpuLevel(486);
  {
    const bytes = [0xb9, ...u32(50), 0x0f, 0x01, 0x38, 0x49, 0x75, 0xfa], end = CODE + bytes.length;
    bytes.push(0xeb, 0xfe);
    const vm = await machine(VARIANTS[0], { bytes, end });
    vm.set('ax', DATA);
    const s = Object.create(DosSession.prototype);
    Object.assign(s, { vm, cache: new CodeCache(vm, {}), pagedReplays: 0, pagedOracle: 0, lastSpace: 0 });
    const e = vm.exports;
    let flushes = 0;
    for (let i = 0; i < 100 && vm.get('gip') !== end; i++) {
      e.set_edgelook(1);
      const entry = s.pagedEntry(vm.get('cs'), vm.get('gip'), e.get_csb(), !!e.get_d32(), true, false);
      assert(entry, 'invlpg compiles');
      e.tlb_flush();
      const before = e.tlb_gen();
      assert(s.pagedRun(entry, 1000, false));
      flushes += (e.tlb_gen() - before + 4095) % 4095;
      e.set_exitwhy(0);
    }
    assert.equal(vm.get('gip'), end, 'invlpg loop ends');
    assert(flushes >= 50, `50 invlpg, ${flushes} TLB generations`);
  }
  // Every kind of delivery the programs were built to raise did happen.
  // #NP and #GP escalate from a software INT, which the hook reports once,
  // as the INT: their handlers' counters and stored error codes in memory
  // are what both paths must agree on.
  assert(vectors[14] && counts[20] && counts[40] >= 3 * counts[8] && counts[8] && counts[8] === counts[12],
    `#PF, #NP, #GP and ring-3 excursions all happened: ${JSON.stringify({ vectors, counts })}`);
  assert(totals.wint && totals.wiret && totals.wexc, 'INT n, IRET and HLT #GP delivered in the module');
  assert(totals.wspace, 'INT n / IRET across rings ran on in the module (fix 32)');
  // Fix 32's shape: a ring-3 excursion (IRETD out, HLT #GP in and IRETD
  // out, INT 31h in and out, INT 32h in) stays in one compiled slice, the
  // module moving between the ring 0 and ring 3 spaces itself, and a
  // delivered HLT #GP runs on into its handler. Here the #GP handler clears
  // RF in the frame, as a 16-bit gate's frame has none (Jazz's DPMI host),
  // and INT 30h is left out (a DPL refusal is the host's); CLTS at CPL 3 is
  // still a rollback and replay, one slice end per excursion. Off, every
  // ring change ends the slice.
  setCpuLevel(386);
  {
    const slicesFor = async (spaceSwitch) => {
      const bytes = [], N = 8;
      for (let i = 0; i < N; i++) bytes.push(0xe8, ...u32(HELPER - (CODE + bytes.length + 5)));
      const end = CODE + bytes.length;
      bytes.push(0xeb, 0xfe);
      const vm = await machine(VARIANTS[0], { bytes, end, trapGate: 0 });
      // add dword [esp+4],2 / add esp,4 / and dword [esp+8],~RF / iretd
      vm.mem.set([0x83, 0x44, 0x24, 0x04, 0x02, 0x83, 0xc4, 0x04, 0x81, 0x64, 0x24, 0x08, ...u32(~0x10000), 0xcf], GP_HANDLER);
      const int30 = vm.mem.indexOf(0x30, USTUB) - 1;
      assert.equal(vm.mem[int30], 0xcd);
      vm.mem.set([0x90, 0x90], int30);
      const s = Object.create(DosSession.prototype);
      Object.assign(s, { vm, cache: new CodeCache(vm, {}), pagedReplays: 0, pagedOracle: 0, lastSpace: 0,
        pagedInt: true, pagedSpaceSwitch: spaceSwitch });
      const e = vm.exports;
      let slices = 0;
      // Twice: the first pass compiles, the second runs what is cached.
      for (let pass = 0; pass < 2; pass++) {
        if (pass) { vm.set('gip', CODE); slices = 0; }
        for (let i = 0; i < 2000 && vm.get('gip') !== end; i++) {
          e.set_edgelook(1);
          const entry = s.pagedEntry(vm.get('cs'), vm.get('gip'), e.get_csb(), !!e.get_d32(), true, false);
          assert(s.pagedRun(entry, 100000, false));
          e.set_exitwhy(0);
          slices++;
        }
        assert.equal(vm.get('gip'), end, 'excursions end');
      }
      return { slices, wspace: e.pg_wspace(), oracle: s.pagedOracle };
    };
    const on = await slicesFor(true), off = await slicesFor(false);
    console.log(`8 ring-3 excursions, cached: ${on.slices} slices with the module switching spaces (${on.wspace} switches), ${off.slices} without`);
    assert(on.wspace >= 8 * 6, `every ring change switched in the module: ${on.wspace}`);
    assert(on.slices <= 8 + 2 && on.slices * 3 < off.slices, `slices ${on.slices} with switching, ${off.slices} without`);
  }
  setCpuLevel(386);
  console.log(`ring-3 excursions ${counts[8]}, #NP ${counts[20]}, #GP ${counts[40]}, logged exceptions by vector ${JSON.stringify(vectors)}`);
  console.log(`PASS paged compiled path = paging-exec.js on ${SEEDS} random programs x ${VARIANTS.join('/')}: `
    + `${totals.faults} exceptions, ${totals.replays} replays, ${totals.oracle} refused blocks, ${totals.compiles} paged compiles, ${totals.repairs} operand repairs, ${totals.wint} INT n, ${totals.wiret} IRET and ${totals.wexc} faults in the module, ${totals.wspace} space switches there`);
})().catch(e => { console.error(e); process.exit(1); });
