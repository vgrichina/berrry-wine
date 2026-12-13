'use strict';

// Paged execution: checked exception delivery, IRET and task switches, and
// the paged block runner (step, below).
const isa = require('./isa');
const { decodeOne, H } = require('./decode');
const { TAKEN_AT, HANDLERS } = require('./emit');

class DeliveryFault extends Error {
  constructor(vector, error) { super(`exception delivery ${vector}/${error}`); this.vector = vector; this.error = error; }
}
const errorVectors = new Set([8, 10, 11, 12, 13, 14]);
const faultVectors = new Set([0, 5, 6, 7, 10, 11, 12, 13, 14]);
function access(vm) {
  const e = vm.exports;
  const get = n => e[`mget_${n}`]() >>> 0;
  const read = (p, n = 4, user = 0) => e.pg_read(p >>> 0, n, user) >>> 0;
  const desc = (selector, vector = 13) => {
    const ldt = selector & 4;
    const index = selector & 0xfff8;
    const limit = get(ldt ? 'pm_ldt_limit' : 'gdtl');
    if ((!ldt && !index) || (ldt && !get('pm_ldt_valid')) || index + 7 > limit)
      throw new DeliveryFault(vector, selector & 0xfffc);
    const p = (get(ldt ? 'ldtb' : 'gdtb') + index) >>> 0;
    const lo = read(p), hi = read(p + 4);
    let limitValue = (lo & 0xffff) | ((hi >>> 16 & 15) << 16);
    if (hi & 0x800000) limitValue = (limitValue * 4096 + 4095) >>> 0;
    return { p, base: ((lo >>> 16) | ((hi & 255) << 16) | (hi & 0xff000000)) >>> 0,
      limit: limitValue, access: hi >>> 8 & 255, wide: !!(hi & 0x400000), level: hi >>> 13 & 3 };
  };
  const present = (d, vec, selector) => {
    if (!(d.access & 128)) throw new DeliveryFault(vec, selector & 0xfffc);
  };
  const stack = (d, sp, bytes, level, write = 1) => {
    const mask = d.wide ? 0xffffffff : 0xffff;
    sp = (sp & mask) >>> 0;
    const end = sp + bytes - 1;
    if (end > mask || ((d.access & 4) ? sp <= d.limit : end > d.limit)) throw new DeliveryFault(12, 0);
    for (let i = 0; i < bytes; i++) e.pg_probe((d.base + sp + i) >>> 0, write, level === 3 ? 1 : 0);
    return sp;
  };
  return { e, get, read, desc, present, stack };
}

// Diagnostics never invoke pg_read/pg_probe: those can set CR2, roll back the
// guest, mark page tables accessed, or read a device. Only ordinary backed RAM
// is inspected here; unavailable/device bytes are reported explicitly.
function exceptionState(...args) {
  const state = exceptionStateLazy(...args);
  state.complete();
  return state;
}

function exceptionStateLazy(vm, vector, error, ip, software, external, taskSelector) {
  const e = vm.exports, get = n => e[`mget_${n}`]() >>> 0;
  const state = { vector, error: error >>> 0, returnIp: ip >>> 0, software, external,
    cs: vm.get('cs'), ip: vm.get('gip'), ss: vm.get('ss'), sp: vm.raw('sp') >>> 0 };
  state.flags = e.pg_flags() >>> 0;
  state.registers = Object.fromEntries(isa.REG16.map(r => [r, vm.raw(r) >>> 0]));
  for (const n of ['cr0', 'cr2', 'cr3', 'idtb', 'idtl', 'gdtb', 'gdtl',
    'tr', 'pm_tr_valid', 'pm_tr_base', 'pm_tr_limit', 'pm_tr_access',
    'ldtb', 'pm_ldt_limit', 'vm86', 'linmask']) state[n] = get(n);
  const bus = p => state.linmask === 0xfffff ? (p & 0xffefffff) >>> 0 : p >>> 0;
  const byte = p => {
    p = bus(p);
    if (p >= isa.GUEST_RAM_SIZE || (p >= 0xa0000 && p < 0xc0000)) throw Error('not ordinary RAM');
    return vm.mem[p];
  };
  const word = p => (byte(p) | byte(p + 1) << 8 | byte(p + 2) << 16 | byte(p + 3) << 24) >>> 0;
  const inspect = (linear, count) => {
    const out = { linear: linear >>> 0, physical: [], bytes: [], walks: [] };
    try {
      for (let i = 0; i < count; i++) {
        const l = (linear + i) >>> 0;
        let p = l & state.linmask;
        if (state.cr0 & 0x80000000) {
          const pdeAddress = ((state.cr3 & 0xfffff000) + ((l >>> 22) * 4)) >>> 0;
          const de = word(pdeAddress);
          const walk = { page: l >>> 12, pdeAddress, pde: de };
          if (!out.walks.some(w => w.page === walk.page)) out.walks.push(walk);
          if (!(de & 1)) throw Error('PDE not present');
          const pteAddress = ((de & 0xfffff000) + ((l >>> 10) & 0xffc)) >>> 0;
          const te = word(pteAddress);
          Object.assign(walk, { pteAddress, pte: te });
          if (!(te & 1)) throw Error('PTE not present');
          p = ((te & 0xfffff000) | (l & 0xfff)) >>> 0;
        }
        out.physical.push(bus(p)); out.bytes.push(byte(p));
      }
    } catch (err) { out.unavailable = err.message; }
    return out;
  };
  // The tables' bytes are read when a delivery FAILS (exception() calls
  // complete() once the failed attempt is rolled back): every guest exception
  // used to pay for this, and it is only ever read from a fatal chain.
  // Rollback restores the memory it reads, so it sees the same bytes.
  Object.defineProperty(state, 'complete', { enumerable: false, configurable: true, value: () => {
    delete state.complete;
    tables(state, inspect, taskSelector, vector, get);
  } });
  return state;
}

function tables(state, inspect, taskSelector, vector, get) {
  const descriptor = selector => {
    const ldt = selector & 4, offset = selector & 0xfff8;
    return { selector, inBounds: offset + 7 <= state[ldt ? 'pm_ldt_limit' : 'gdtl'],
      ...inspect((state[ldt ? 'ldtb' : 'gdtb'] + offset) >>> 0, 8) };
  };
  state.gate = inspect((state.idtb + vector * 8) >>> 0, 8);
  state.gate.inBounds = vector * 8 + 7 <= state.idtl;
  if (state.gate.bytes.length === 8) {
    const b = state.gate.bytes;
    state.gate.type = b[5] & 31; state.gate.present = !!(b[5] & 128);
    state.gate.dpl = b[5] >>> 5 & 3;
    state.target = descriptor(b[2] | b[3] << 8);
  }
  if (taskSelector !== undefined) state.target = descriptor(taskSelector);
  state.task = descriptor(state.tr);
  if (state.pm_tr_valid) state.currentTss = inspect(state.pm_tr_base, Math.min(state.pm_tr_limit + 1, 104));
  if (state.target?.bytes.length === 8) {
    const b = state.target.bytes;
    if ([9, 11].includes(b[5] & 31)) {
      const base = (b[2] | b[3] << 8 | b[4] << 16 | b[7] << 24) >>> 0;
      let limit = (b[0] | b[1] << 8 | (b[6] & 15) << 16) >>> 0;
      if (b[6] & 128) limit = limit * 4096 + 4095;
      state.targetTss = inspect(base, Math.min(limit + 1, 104));
    }
  }
  state.instruction = inspect((get('csb') + state.ip) >>> 0, 16);
  return state;
}

function deliver(vm, vector, error, ip, software = false, external = false, context = {}) {
  const a = access(vm), { e, get, read, desc, present, stack } = a;
  const idtError = vector * 8 + 2;
  if (vector * 8 + 7 > get('idtl')) throw new DeliveryFault(13, idtError);
  const gate = (get('idtb') + vector * 8) >>> 0;
  const lo = read(gate), hi = read(gate + 4);
  const type = hi >>> 8 & 31, gateLevel = hi >>> 13 & 3;
  const oldCs = vm.get('cs'), oldSs = vm.get('ss'), oldSp = vm.raw('sp') >>> 0;
  const v86 = !!get('vm86'), oldLevel = v86 ? 3 : oldCs & 3;
  if (![5, 6, 7, 14, 15].includes(type)) throw new DeliveryFault(13, idtError);
  if (software && oldLevel > gateLevel) throw new DeliveryFault(13, idtError);
  if (!(hi & 0x8000)) throw new DeliveryFault(11, idtError);
  if (type === 5) {
    if (!software && !external && faultVectors.has(vector)) e.pg_set_flags(e.pg_flags() | 0x10000);
    require('./task-switch').switchTask(vm, lo >>> 16, ip, false, context,
      !software && !external && errorVectors.has(vector) ? error : undefined);
    vm.set('intno', vector);
    return;
  }
  const width = type & 8 ? 4 : 2;
  if (v86 && width !== 4) throw new DeliveryFault(13, idtError);
  const selector = lo >>> 16;
  const code = desc(selector);
  present(code, 11, selector);
  if ((code.access & 24) !== 24 || code.level > oldLevel) throw new DeliveryFault(13, selector & 0xfffc);
  const level = code.access & 4 ? oldLevel : code.level;
  const target = ((lo & 0xffff) | (width === 4 ? hi & 0xffff0000 : 0)) >>> 0;
  if (target > code.limit) throw new DeliveryFault(13, 0);
  let ss = oldSs, sp = oldSp;
  let sd = { base: get('ssb'), wide: get('spm') === 0xffffffff,
    limit: get('pm_ss_valid') ? get('pm_ss_limit') : 0xffffffff,
    access: get('pm_ss_valid') ? get('pm_ss_access') : 0x92 };
  const inner = level < oldLevel;
  if (inner) {
    if (!get('pm_tr_valid')) throw new DeliveryFault(10, get('tr') & 0xfffc);
    const trType = get('pm_tr_access') & 15;
    const tss32 = trType === 9 || trType === 11;
    if (!tss32 && trType !== 1 && trType !== 3) throw new DeliveryFault(10, get('tr') & 0xfffc);
    const offset = tss32 ? 4 + level * 8 : 2 + level * 4;
    if (offset + (tss32 ? 5 : 3) > get('pm_tr_limit')) throw new DeliveryFault(10, get('tr') & 0xfffc);
    const t = get('pm_tr_base') + offset;
    sp = read(t, tss32 ? 4 : 2); ss = read(t + (tss32 ? 4 : 2), 2);
    sd = desc(ss);
    if ((ss & 3) !== level || sd.level !== level || (sd.access & 26) !== 18) throw new DeliveryFault(10, ss & 0xfffc);
    present(sd, 12, ss);
  }
  const flags = (e.pg_flags() | (v86 ? 0x20000 : 0)) >>> 0;
  const savedFlags = !software && !external && faultVectors.has(vector) ? flags | 0x10000 : flags;
  const values = [];
  if (v86) values.push(vm.get('gs'), vm.get('fs'), vm.get('ds'), vm.get('es'));
  if (inner) values.push(oldSs, oldSp);
  values.push(savedFlags, oldCs, ip >>> 0);
  if (!software && !external && errorVectors.has(vector)) values.push(error >>> 0);
  const mask = sd.wide ? 0xffffffff : 0xffff;
  const fullSp = sp;
  // Preflight the whole frame, including each push's wrap and privilege.
  const locations = values.map(() => { sp = ((sp - width) & mask) >>> 0; return stack(sd, sp, width, level); });
  for (let i = 0; i < values.length; i++) e.pg_write((sd.base + locations[i]) >>> 0, width, values[i], level === 3 ? 1 : 0);
  // Descriptor access writes are supervisor references and can themselves fault.
  e.pg_write(code.p + 5, 1, code.access | 1, 0);
  if (inner) e.pg_write(sd.p + 5, 1, sd.access | 1, 0);
  e.mset_vm86(0);
  vm.set('cs', (selector & 0xfffc) | level);
  if (inner) vm.set('ss', ss);
  vm.set('sp', ((fullSp & ~mask) | sp) >>> 0);
  if (v86) for (const s of ['es', 'ds', 'fs', 'gs']) vm.set(s, 0);
  e.pg_set_flags(flags & ~(0x100 | 0x4000 | 0x10000 | 0x20000 | ((type & 1) ? 0 : 0x200)));
  vm.set('gip', target); vm.set('intno', vector); vm.set('rtop', 0);
}

function iret(vm, width, context = {}, nextIp = vm.get('gip')) {
  const { e, get, read, desc, present, stack } = access(vm);
  const v86 = !!get('vm86'), oldLevel = v86 ? 3 : vm.get('cs') & 3, mask = get('spm');
  const oldFlags = e.pg_flags() >>> 0;
  if (v86 && (oldFlags >>> 12 & 3) !== 3) throw new DeliveryFault(13, 0);
  // NT selects a TSS backlink return regardless of IRET's operand width.
  if (!v86 && (oldFlags & 0x4000)) {
    if (!get('pm_tr_valid') || get('pm_tr_limit') < 1) throw new DeliveryFault(10, get('tr') & 0xfffc);
    require('./task-switch').switchTask(vm, read(get('pm_tr_base'), 2), nextIp, true, context);
    return;
  }
  const sp = vm.raw('sp') >>> 0, base = get('ssb');
  const oldStack = { base, wide: mask === 0xffffffff,
    limit: v86 ? 0xffff : get('pm_ss_limit'), access: v86 ? 0x92 : get('pm_ss_access') };
  stack(oldStack, sp, 3 * width, oldLevel, 0);
  const word = i => read((base + ((sp + i * width) & mask)) >>> 0, width, oldLevel === 3 ? 1 : 0);
  const ip = word(0), cs = word(1) & 0xffff, flags = word(2);
  if (v86) {
    if (ip > 0xffff) throw new DeliveryFault(13, 0);
    vm.set('cs', cs); vm.set('gip', ip);
    vm.set('sp', ((sp & ~mask) | ((sp + 3 * width) & mask)) >>> 0);
    const f = width === 2 ? (oldFlags & 0xffff0000) | flags : flags;
    e.pg_set_flags((f & ~0x3000) | (oldFlags & 0x3000) | 0x20002); return;
  }
  if (width === 4 && oldLevel === 0 && (flags & 0x20000)) {
    stack(oldStack, sp, 9 * width, oldLevel, 0);
    if (ip > 0xffff) throw new DeliveryFault(13, 0);
    const newsp = word(3), ss = word(4), segments = [word(5), word(6), word(7), word(8)];
    e.mset_vm86(1); vm.set('cs', cs); vm.set('ss', ss); vm.set('sp', newsp);
    ['es', 'ds', 'fs', 'gs'].forEach((s, i) => vm.set(s, segments[i]));
    e.pg_set_flags(flags); vm.set('gip', ip & 0xffff); return;
  }
  const level = cs & 3, code = desc(cs);
  if (level < oldLevel || (code.access & 24) !== 24 ||
      ((code.access & 4) ? code.level > level : code.level !== level)) throw new DeliveryFault(13, cs & 0xfffc);
  present(code, 11, cs);
  if (ip > code.limit) throw new DeliveryFault(13, 0);
  let newSp = ((sp & ~mask) | ((sp + 3 * width) & mask)) >>> 0, ss;
  if (level > oldLevel) {
    stack(oldStack, sp, 5 * width, oldLevel, 0);
    newSp = word(3); ss = word(4) & 0xffff;
    const sd = desc(ss);
    if ((ss & 3) !== level || sd.level !== level || (sd.access & 26) !== 18) throw new DeliveryFault(13, ss & 0xfffc);
    present(sd, 12, ss);
  }
  vm.set('cs', cs);
  if (ss !== undefined) vm.set('ss', ss);
  vm.set('sp', newSp); vm.set('gip', ip);
  if (level > oldLevel) for (const s of ['es', 'ds', 'fs', 'gs']) {
    const selector = vm.get(s);
    if (!(selector & 0xfffc)) continue;
    const access = get(`pm_${s}_access`), dpl = access >>> 5 & 3;
    if (!(access & 16) || ((access & 8) && !(access & 2)) ||
        ((access & 12) !== 12 && dpl < Math.max(level, selector & 3))) vm.set(s, 0);
  }
  let newFlags = width === 2 ? (oldFlags & 0xffff0000) | flags : flags;
  if (oldLevel) newFlags = (newFlags & ~0x3000) | (oldFlags & 0x3000);
  if (oldLevel > (oldFlags >>> 12 & 3)) newFlags = (newFlags & ~0x200) | (oldFlags & 0x200);
  e.pg_set_flags(newFlags);
}

function exception(vm, vector, error, ip, software = false, faultIp = ip, external = false) {
  const e = vm.exports, chain = [];
  if (hooks.exception) hooks.exception(vm, vector, error, ip, software, external);
  const fatal = err => { err.pagingException = { chain }; return err; };
  for (let attempt = 0; attempt < 3; attempt++) {
    chain.push(exceptionStateLazy(vm, vector, error, ip, software, external));
    const last = chain[chain.length - 1];
    const context = { committed: false, ip };
    e.pg_clear(); e.pg_checkpoint();
    try { deliver(vm, vector, error, ip, software, external, context); e.pg_set_error(0); e.pg_clear(); e.pg_checkpoint(); return; }
    catch (err) {
      const pending = e.pg_pending();
      chain[chain.length - 1].failure = { message: err.message, pending,
        cr2: e.mget_cr2() >>> 0, error: e.pg_error() >>> 0,
        vector: err instanceof DeliveryFault ? err.vector : null,
        committed: context.committed, task: e.mget_tr() >>> 0, faultIp: context.ip };
      if (!pending && !(err instanceof DeliveryFault)) { if (last.complete) last.complete(); throw fatal(err); }
      if (pending === 3) { e.pg_clear(); throw fatal(Error(`unbacked physical paging bus at ${(e.pg_bus_address() >>> 0).toString(16)}`)); }
      const next = pending ? (pending === 4 ? e.pg_vector() : 14) : err.vector;
      const nextError = pending ? e.pg_error() : err.error | (external ? 1 : 0);
      if (!pending) e.pg_rollback();
      if (last.complete) last.complete();
      if (context.committed) ip = faultIp = context.ip;
      else if (software) ip = faultIp;
      if (!software && !external && vector === 8) { e.pg_clear(); throw fatal(Error('386 shutdown: fault delivering #DF')); }
      const contributory = n => [0, 10, 11, 12, 13].includes(n);
      if (!software && !external && ((vector === 14 && (next === 14 || contributory(next))) || (contributory(vector) && contributory(next)))) {
        vector = 8; error = 0;
      } else { vector = next; error = nextError; }
      software = false; external = false;
    }
  }
  throw fatal(Error('386 exception delivery did not terminate'));
}

// Paged execution runs straight-line BLOCKS of decoded instructions, one
// pg_mark op in front of each: the mark checkpoints the machine and names the
// instruction, so a #PF/#GP raised anywhere in the block rolls back to the
// start of the faulting instruction and is delivered there, exactly as when
// each instruction was its own invocation. A block ends at the first
// control transfer, at an instruction that must run alone (CR/DR moves, CLTS,
// LMSW, x87 that CR0 would trap), at a code byte the page tables do not map
// as ordinary RAM, or at MAX_BLOCK instructions. Blocks are cached per
// address space, and every entry re-validates the translation of each code
// page and the code bytes themselves, so a remapped or rewritten page is
// decoded again (a real TLB would be allowed to be staler than this).
// step() then runs blocks until the budget is spent or something other than
// an ordinary transfer ended one.
const MAX_BLOCK = 48, MAX_WORDS = 500, CACHE_LIMIT = 1 << 15;
// Per vm: the block cache (linear address -> blocks there) and the two arena
// slots blocks run from. The paged arena is the 4KB dos-loop keeps free past
// its own; two 2KB slots let a loop of two blocks run without re-copying.
const caches = new WeakMap();
function stateOf(vm) {
  let st = caches.get(vm);
  if (!st) {
    const base = isa.THREAD_BASE + isa.THREAD_SIZE - 4096;
    st = { map: new Map(), size: 0, slots: [null, null], looped: [false, false], last: 0,
      views: [new Int32Array(vm.mem.buffer, base, 512), new Int32Array(vm.mem.buffer, base + 2048, 512)],
      entries: [base, base + 2048] };
    caches.set(vm, st);
  }
  return st;
}
const alone = new Set(['mov_cr_r', 'mov_r_cr', 'clts', 'mov_dr_r', 'mov_r_dr',
  'lmsw_r16', 'lmsw_m16'].map(n => H[n]).filter(x => x !== undefined));
// Register-only instructions that cannot fault get no pg_mark of their own: a
// fault in a later instruction is that instruction's, and its own mark saves
// the state these left. A block's first and last instructions are always
// marked (the last names what ended the block). test-toyvm-task-jmp.js holds
// this pattern to handler-effects.js: every name it matches must touch no
// memory, stack or segment and call nothing that can fault.
const UNMARKED_RE = /^(?:(?:add|or|adc|sbb|and|sub|xor|cmp|test|mov)_r[ri](?:8|16|32)|(?:xchg_rr|not_r|neg_r|inc_r|dec_r)(?:8|16|32)|mov[zs]x(?:8|16)_rr(?:16|32)|set_[a-z]+_r8|sh\d_r(?:8|16|32)|cbw|cwd|clc|stc|cmc|cld|std|nop|lahf|sahf|salc)(?:_nf)?$/;
const unmarked = new Set(Object.keys(H).filter(n => UNMARKED_RE.test(n)).map(n => H[n]));
// Exits after which the guest is simply somewhere else and may run on.
const RUN_ON = new Set([1, 2, 3, 4, 7, 14]);   // edge, indirect, ret, end, far32, syn

// The page walk a fetch does, without faulting: the physical address of an
// ordinary-RAM code byte, or -1. Sets the accessed bits, as the fetch would.
function fetchWalk(vm, linear, user) {
  const e = vm.exports, mem = vm.mem, RAM = isa.GUEST_RAM_SIZE;
  const bus = (e.get_linmask() >>> 0) !== 0xfffff ? 0xffffffff : 0xffefffff;
  const dp = (((e.mget_cr3() & 0xfffff000) + ((linear >>> 22) << 2)) & bus) >>> 0;
  if (dp > RAM - 4 || (dp >= 0xa0000 && dp < 0xc0000)) return -1;
  const de = (mem[dp] | mem[dp + 1] << 8 | mem[dp + 2] << 16 | mem[dp + 3] << 24) >>> 0;
  if (!(de & 1)) return -1;
  const tp = (((de & 0xfffff000) + ((linear >>> 10) & 0xffc)) & bus) >>> 0;
  if (tp > RAM - 4 || (tp >= 0xa0000 && tp < 0xc0000)) return -1;
  const te = (mem[tp] | mem[tp + 1] << 8 | mem[tp + 2] << 16 | mem[tp + 3] << 24) >>> 0;
  if (!(te & 1) || (user && !(de & te & 4))) return -1;
  const q = (((te & 0xfffff000) | (linear & 0xfff)) & bus) >>> 0;
  if (q >= RAM || (q >= 0xa0000 && q < 0xc0000)) return -1;
  if (!(de & 0x20)) mem[dp] = de | 0x20;
  if (!(te & 0x20)) mem[tp] = te | 0x20;
  return q;
}

// Build the block at cs:ip. The first instruction is fetched through the
// faulting accessor, so a fetch #PF or a CS limit #GP is delivered as before;
// later ones only through fetchWalk, and the block stops short of any that
// would not decode cleanly.
function buildBlock(vm, cs, ip, user, max = MAX_BLOCK) {
  const e = vm.exports, csb = e.get_csb() >>> 0, d32 = !!e.get_d32(), ip32 = !e.get_vm86();
  const limited = !!e.mget_pm_task_segments();
  const limitOk = p => !limited || (e.mget_pm_cs_valid() && ((p - csb) >>> 0) <= (e.mget_pm_cs_limit() >>> 0));
  const first = decodeOne(p => {
    if (!limitOk(p)) throw new DeliveryFault(13, 0);
    return e.pg_read(p, 1, user);
  }, cs, ip, csb, -1, d32, null, ip32);
  if (!first) return null;
  const cr0 = e.get_cr0();
  const insns = [{ ip, d: first }];
  // Code bytes as [linear, physical, value]; null once any is not walkable.
  let bytes = [];
  const record = (from, to) => {
    for (let l = from; l !== to; l = (l + 1) >>> 0) {
      const lin = (csb + (ip32 ? l : l & 0xffff)) >>> 0, p = fetchWalk(vm, lin, user);
      if (p < 0) return false;
      bytes.push(lin, p, vm.mem[p]);
    }
    return true;
  };
  const trapsX87 = d => (d.x87 && (cr0 & 12)) || (d.wait && (cr0 & 10) === 10);
  if (!record(ip, first.nextIp)) bytes = null;
  let words = alone.has(first.words[0]) || trapsX87(first) ? null : 0;
  if (words !== null && bytes && !first.endsBlock && !(e.pg_flags() & 0x100)) {
    let at = first.nextIp, count = first.words.length + 2;
    while (insns.length < max) {
      let d = null;
      try {
        d = decodeOne(p => {
          if (!limitOk(p)) throw RangeError('limit');
          const q = fetchWalk(vm, p, user);
          if (q < 0) throw RangeError('unmapped');
          return vm.mem[q];
        }, cs, at, csb, -1, d32, null, ip32);
      } catch (err) { if (!(err instanceof RangeError)) throw err; d = null; }
      if (!d || alone.has(d.words[0]) || trapsX87(d)) break;
      if (count + d.words.length + 4 > MAX_WORDS) break;
      if (!record(at, d.nextIp)) break;
      insns.push({ ip: at, d }); count += d.words.length + 2;
      at = d.nextIp;
      if (d.endsBlock) break;
    }
  }
  const out = [];
  insns.forEach(({ ip: at, d }, i) => {
    if (i === 0 || i === insns.length - 1 || !unmarked.has(d.words[0])) out.push(H.pg_mark, at);
    out.push(...d.words);
  });
  const last = insns[insns.length - 1].d;
  if (!last.endsBlock) out.push(H.end, last.nextIp);
  // For revalidation: each code page once as [linear, physical], then the
  // code bytes as [physical, value].
  // A last instruction that branches back to this block's head: the arena
  // operands (each one before its guest ip) that may point at the block's own
  // entry, so a loop runs without a handback per turn.
  const selfAt = [];
  {
    const lastAt = out.length - (last.endsBlock ? last.words.length : 2);
    const op = out[lastAt], at = TAKEN_AT.get(op);
    if (last.endsBlock && at !== undefined && at >= 1) {
      const arity = HANDLERS[op].args, tail = arity - (at - 1);
      if (out[lastAt + 1 + at] === ip) selfAt.push(lastAt + at);
      if (tail === 4 && out[lastAt + 1 + at + 2] === ip) selfAt.push(lastAt + at + 2);
    }
  }
  let pages = null, code = null, codeLo = 0, codeHi = 0;
  if (bytes) {
    const pg = [], cd = [];
    for (let i = 0; i < bytes.length; i += 3) {
      const lin = bytes[i], ph = bytes[i + 1];
      if (!pg.length || pg[pg.length - 2] !== ((lin & ~0xfff) >>> 0)) pg.push((lin & ~0xfff) >>> 0, (ph & ~0xfff) >>> 0);
      cd.push(ph, bytes[i + 2]);
    }
    pages = Uint32Array.from(pg); code = Uint32Array.from(cd);
    codeLo = 0xffffffff; for (let i = 0; i < cd.length; i += 2) { codeLo = Math.min(codeLo, cd[i]); codeHi = Math.max(codeHi, cd[i] + 1); }
  }
  return { insns, words: Int32Array.from(out), pages, code, codeLo, codeHi, selfAt,
    firstAlone: words === null };
}

// Whether a cached block still describes the bytes at its addresses: each
// code page still translates to the same frame, and every code byte is the
// one decoded.
function blockValid(vm, b, user) {
  const pages = b.pages, code = b.code, mem = vm.mem;
  for (let i = 0; i < pages.length; i += 2) {
    if (((fetchWalk(vm, pages[i], user) & ~0xfff) >>> 0) !== pages[i + 1]) return false;
  }
  for (let i = 0; i < code.length; i += 2) if (mem[code[i]] !== code[i + 1]) return false;
  return true;
}

function blockAt(vm, cs, ip, user, single) {
  const e = vm.exports;
  if (single) return buildBlock(vm, cs, ip, user, 1);
  const st = stateOf(vm);
  const cr3 = e.mget_cr3() >>> 0, csb = e.get_csb() >>> 0;
  const mode = (e.get_d32() ? 1 : 0) | (e.get_vm86() ? 2 : 0) | (user << 2) | ((e.get_cr0() & 14) << 3);
  const limit = e.mget_pm_task_segments() ? e.mget_pm_cs_limit() >>> 0 : -1;
  const lin = (csb + ip) >>> 0;
  const list = st.map.get(lin);
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const hit = list[i];
      if (hit.ip === ip && hit.cr3 === cr3 && hit.csb === csb && hit.mode === mode && hit.limit === limit) {
        if (blockValid(vm, hit, user)) return hit;
        list.splice(i, 1); st.size--;
        break;
      }
    }
  }
  const b = buildBlock(vm, cs, ip, user);
  if (!b) return null;
  // A first instruction that must run alone is checked afresh every time.
  if (b.pages && !b.firstAlone) {
    if (st.size >= CACHE_LIMIT) { st.map.clear(); st.size = 0; }
    Object.assign(b, { ip, cr3, csb, mode, limit });
    const l = st.map.get(lin);
    if (l) l.push(b); else st.map.set(lin, [b]);
    st.size++;
  }
  return b;
}

// One block. Returns false when the first instruction is not implemented,
// 'run' when the guest may run on, true when the host must look first.
function runBlock(vm, budget, single) {
  const e = vm.exports, ip = vm.get('gip'), cs = vm.get('cs');
  const context = { committed: false, ip };
  const user = e.get_vm86() || (cs & 3) === 3 ? 1 : 0;
  e.set_steps(budget); e.set_exitwhy(0);
  e.pg_clear(); e.pg_reset_vector(); e.pg_checkpoint();
  let insn = { ip, d: null }, ran = false, found = false;
  try {
    if (hooks.block) hooks.block(vm, cs, ip);
    const b = blockAt(vm, cs, ip, user, single);
    if (!b) return false;
    insn = b.insns[0];
    if (b.firstAlone) {
      const d = insn.d;
      if ((d.words[0] === H.mov_cr_r || d.words[0] === H.mov_r_cr || d.words[0] === H.clts ||
           d.words[0] === H.mov_dr_r || d.words[0] === H.mov_r_dr) &&
          (e.get_vm86() || (cs & 3))) throw new DeliveryFault(13, 0);
      if (d.words[0] === H.mov_cr_r && !(d.words[1] & 0x70)) {
        const value = vm.raw(isa.REG16[d.words[1] & 7]);
        if ((value >>> 31) && !(value & 1)) throw new DeliveryFault(13, 0);
      }
      const cr0 = e.get_cr0();
      if ((d.x87 && (cr0 & 12)) || (d.wait && (cr0 & 10) === 10)) throw new DeliveryFault(7, 0);
    }
    // The arena words are trusted only while the slot is known to hold them.
    const st = stateOf(vm);
    // Under TF every instruction traps, so the block may not loop on itself.
    const cacheable = !!(b.pages && !b.firstAlone);
    const loops = cacheable && b.selfAt.length > 0 && !(e.pg_flags() & 0x100);
    const holds = k => cacheable && st.slots[k] === b && st.looped[k] === loops;
    let slot = holds(0) ? 0 : holds(1) ? 1 : -1;
    if (slot < 0) {
      slot = st.last ^ 1;
      if (st.views[slot].buffer !== vm.mem.buffer) st.views = st.entries.map(x => new Int32Array(vm.mem.buffer, x, 512));
      st.views[slot].set(b.words);
      if (loops) for (const k of b.selfAt) st.views[slot][k] = st.entries[slot];
      st.slots[slot] = cacheable ? b : null; st.looped[slot] = loops;
    }
    if (loops) e.pg_code_range(b.codeLo, b.codeHi); else e.pg_code_range(0, 0);
    st.last = slot;
    const entry = st.entries[slot];
    e.pg_authorize(1); ran = true;
    try { e.run(entry, budget); } finally { e.pg_authorize(0); }
    const at = e.pg_insn_ip() >>> 0;
    insn = b.insns.find(x => x.ip === at) || b.insns[b.insns.length - 1]; found = true;
    context.ip = insn.ip;
    const d = insn.d;
    // A far JMP/CALL to a TSS or task gate ($pm_task_xfer) wrote nothing.
    if (e.mget_pm_req() === 3) {
      e.mset_pm_req(0);
      require('./task-switch').farTask(vm, e.mget_pm_req_vec() & 0xffff, e.mget_pm_req_kind(), d.nextIp, context);
      e.pg_checkpoint();
      return true;
    }
    const vec = e.pg_vector();
    if (vec === -2) iret(vm, e.pg_return(), context, d.nextIp);
    else if (vec >= 0) exception(vm, vec, e.pg_error(), e.pg_return(),
      d.words[0] === H.int_imm || d.words[0] === H.into, insn.ip);
    if (vec === -1 && d.words[0] !== H.popf && d.words[0] !== H.popf32 && (vm.raw('flags') & 0x10000)) {
      e.pg_set_flags(e.pg_flags() & ~0x10000);
    }
    e.pg_checkpoint();
    return vec === -1 && RUN_ON.has(e.get_exitwhy()) && !e.mget_pm_xfer_stop() ? 'run' : true;
  } catch (err) {
    const pending = e.pg_pending();
    if (!pending && !(err instanceof DeliveryFault)) throw err;
    if (pending === 3) { e.pg_clear(); throw Error(`unbacked physical paging bus at ${(e.pg_bus_address() >>> 0).toString(16)}`); }
    const vector = pending ? (pending === 4 ? e.pg_vector() : 14) : err.vector, error = pending ? e.pg_error() : err.error;
    if (!pending) e.pg_rollback();
    // A fault inside the block belongs to the instruction its mark named; one
    // before it (the first fetch) or after it (a host-completed transfer) to insn.
    const faultIp = context.committed ? context.ip : pending && ran && !found ? e.pg_insn_ip() >>> 0 : insn.ip;
    exception(vm, vector, error, faultIp);
    return true;
  }
}

// `single` runs exactly one instruction (vm.stepOne, the tests' stepper).
// Linear addresses just past a HLT that the host answers (the VCPI server's
// protected-mode entry, vcpi.js): a block that ends there is the loop's. HLT
// alone ends a block and runs on (its 'end' is in RUN_ON).
const hostEntries = new Set();
// Tracing callbacks (tools/toyvm/trace-paged.js): block(vm, cs, ip) before
// each paged block, exception(vm, vector, error, ip, software, external) as
// each delivery starts. Null unless a tracer sets them.
const hooks = { block: null, exception: null };

// `maxBlocks` bounds the blocks run: dos-loop.js runs one here to replay a
// fault the compiled path rolled back, or an instruction it will not compile.
// `stay`, when given, is asked after each block whether to run another.
function step(vm, budget = 1000, single = false, maxBlocks = Infinity, stay = null) {
  const e = vm.exports;
  e.set_intfast(0);
  if (e.set_vcpi_fast) e.set_vcpi_fast(0);
  // INT n and IRET are delivered here, by deliver()/iret(), never by the
  // module's own copy ($pg_int/$pg_iret): this is the path that copy is
  // tested against.
  if (e.set_pg_inwasm) e.set_pg_inwasm(0);
  if (e.set_pg_rep_sparse) e.set_pg_rep_sparse(0);
  e.set_rtop(0); e.set_edgelook(0);
  // Between host entries the host may have written anything, page tables
  // included (DOS services, test fixtures): no translation survives one.
  e.tlb_flush();
  let left = budget;
  for (let n = 0; ; n++) {
    // RF (set in a fault's frame, restored by its IRET) lasts one
    // instruction: a block would carry it into an INT's frame further on.
    const r = runBlock(vm, left, single || (vm.raw('flags') & 0x10000) !== 0);
    if (r === false) { if (n) { e.set_steps(left); return true; } return false; }
    const now = e.get_steps() | 0;
    if (single || r !== 'run' || now <= 0 || e.get_cr0() >= 0 || n + 1 >= maxBlocks) return true;
    if (stay && !stay()) return true;
    // Host entries (the IVT stubs a V86 reflection reaches) are the loop's.
    if (vm.get('cs') === 0xf000) return true;
    if (hostEntries.size && e.get_exitwhy() === 4
      && hostEntries.has(((e.get_csb() >>> 0) + (vm.get('gip') >>> 0)) >>> 0)) return true;
    left = now;
  }
}

// Nonpaged protected mode runs at full speed in the module, which builds only
// the same-privilege, no-error-code interrupt frame and the same-ring IRET.
// Everything else -- a ring change through the TSS stack, an error code, a
// task gate, a DPL-refused INT n, an outer-ring IRET -- is posted as $pm_req
// before any write, and completed here by the same checked deliver()/iret()
// paged execution uses. Returns true when it serviced a request.
function serviceRequest(vm) {
  const e = vm.exports;
  if (!e.mget_pm_req) return false;
  const req = e.mget_pm_req();
  if (!req) return false;
  e.mset_pm_req(0);
  const vec = e.mget_pm_req_vec(), fip = e.mget_pm_req_fip() >>> 0;
  if (req === 1) {
    const kind = e.mget_pm_req_kind();
    exception(vm, vec, e.pg_error(), e.mget_pm_req_ret() >>> 0, kind === 1, fip, kind === 2);
    return true;
  }
  if (req === 3 || req === 4) {
    // Far JMP/CALL to a TSS or task gate (3), or an NT IRET (4): a task
    // switch. The old task resumes after the instruction, so decode its
    // length; nothing in it has run yet.
    const e32 = !!e.get_d32(), csb = e.get_csb() >>> 0;
    const d = decodeOne(p => e.pg_read(p, 1, 0), vm.get('cs'), fip, csb, -1, e32, null, !e.get_vm86());
    const context = { committed: false, ip: fip };
    e.pg_clear(); e.pg_checkpoint();
    try {
      if (req === 3) require('./task-switch').farTask(vm, vec & 0xffff, e.mget_pm_req_kind(), d.nextIp, context);
      else iret(vm, 0, context, d.nextIp);
    } catch (err) {
      if (e.pg_pending() || !(err instanceof DeliveryFault)) throw err;
      e.pg_rollback();
      exception(vm, err.vector, err.error, context.committed ? context.ip : fip);
    }
    e.pg_clear(); e.pg_checkpoint();
    return true;
  }
  e.pg_clear(); e.pg_checkpoint();
  try {
    // NT returns stop in the module before posting, so no backlink is taken
    // here and IRET's own address stands in for the unused next address.
    iret(vm, vec, {}, fip);
  } catch (err) {
    if (e.pg_pending() || !(err instanceof DeliveryFault)) throw err;
    e.pg_rollback();
    exception(vm, err.vector, err.error, fip);
  }
  e.pg_clear(); e.pg_checkpoint();
  return true;
}

module.exports = { alone, UNMARKED_RE, hostEntries, hooks, step, exception, iret, serviceRequest, DeliveryFault, exceptionState, access };
