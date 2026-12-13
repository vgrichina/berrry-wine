'use strict';

// VCPI 1.0, the Virtual Control Program Interface: how a DOS extender gets
// into protected mode on a machine whose memory manager (EMM386, QEMM, 386MAX)
// already owns it and runs the DOS session in virtual-8086 mode. Enabled per
// machine (Machine option `vcpi`), as DOSBox's `ems=true` does: by default the
// toy VM is a plain real-mode machine with EMS and no VCPI, which is what every
// title registered before this ran on.
//
// The session still executes in real mode -- the client cannot tell the
// difference between V86 and real mode for anything it does there -- except
// that SMSW reads PE=1 ($mswor in emit.js), which is the test every client
// makes before it asks INT 67h AX=DE00h. Borland's DPMI.000 (Jazz Jackrabbit)
// takes that branch, and its real-mode branch needs a BIOS it knows by
// checksum or DPMIINST.
//
// Calls, from the VCPI 1.0 specification (Phar Lap / Quarterdeck, 1989):
//   DE00 presence (BX = version 1.00)     DE07 read CR0 (EBX)
//   DE01 protected-mode interface         DE08/09 read/write DR0-DR7 (ES:DI)
//   DE02 highest physical page (EDX)      DE0A get 8259 vectors (BX, CX)
//   DE03 free 4K pages (EDX)              DE0B set 8259 vectors
//   DE04 allocate a 4K page (EDX)         DE0C switch V86 -> protected mode
//   DE05 free a 4K page (EDX)             (from protected mode: -> V86)
//   DE06 physical address of a page below 1MB (CX -> EDX)
//
// From protected mode the client far-calls the server's entry point, with
// AX = DE03/DE04/DE05/DE0C. The entry is a 32-bit code segment the server
// describes in DE01; its code here is a HLT at SERVER_CODE. The client runs at
// CPL 0, where HLT is not a fault: it ends the block, and the run loop sees
// the guest at SERVER_CODE + 1 and calls pmEntry (dos-loop.js step,
// paging-exec.js step). Nothing else in the machine ever executes there.

const isa = require('./isa');

// Linear (= physical) address of the server's code: one page in the BIOS
// segment, clear of the host stubs (F000:0100-03FF), the ROM fonts
// (F400:0-F6FF:F) and the configuration table at F000:E6F5.
const SERVER_CODE = isa.VCPI_SERVER_CODE;
const PAGE = 4096;
// The page table DE01 fills maps the first megabyte and the HMA one to one:
// 0x110 entries, as EMM386 does.
const FIRST_PAGES = 0x110;

// The CPU as the run loop's vm object presents it, built from the machine's
// own handle on the module (Machine.setMemory), so the INT 67h service needs
// nothing the other DOS services do not have.
function view(machine) {
  const e = machine.vmExports, wide = (n) => n === 'gip' || n === 'sp';
  return { exports: e, mem: machine.mem,
    get: (n) => wide(n) ? e[`get_${n}`]() >>> 0 : e[`get_${n}`]() & 0xFFFF,
    set: (n, v) => e[`set_${n}`](wide(n) ? v : v & 0xFFFF),
    raw: (n) => e[`get_${n}`]() };
}

function install(machine) {
  machine.mem.fill(0xF4, SERVER_CODE, SERVER_CODE + 16);   // hlt
  require('./paging-exec').hostEntries.add(SERVER_CODE + 1);
  // SMSW's PE, while the session runs: a V86 task under the monitor.
  if (machine.vmExports && machine.vmExports.mset_mswor) machine.vmExports.mset_mswor(1);
}

// A code/data descriptor's eight bytes.
function descriptor(base, limit, access, flags) {
  return [limit & 0xFF, (limit >> 8) & 0xFF, base & 0xFF, (base >> 8) & 0xFF,
    (base >> 16) & 0xFF, access, ((flags & 0xF) << 4) | ((limit >> 16) & 0xF), (base >>> 24) & 0xFF];
}

// One 4K physical page from the extended pool, 4K-aligned. Pages share the
// pool with XMS blocks (Machine.xmsAlloc), so the two can never overlap and
// DE03 and XMS 08h answer from the same memory.
function allocPage(machine) {
  const base = machine.xmsAlloc(4, PAGE);
  if (base < 0) return -1;
  machine.vcpiPages.add(base);
  machine.openBus();
  return base;
}

// INT 67h AH=DEh from the (virtual-8086) DOS session. r is the stub's register
// view. Returns true when serviced.
function realCall(machine, al, r) {
  const vm = view(machine);
  const st = (code) => r.set('ax', (code << 8) | al);
  const e = vm.exports;
  const set32 = (n, v) => e[`set_${n}`](v | 0);
  const lin = (seg, off) => ((r.get(seg) << 4) + (off & 0xFFFF)) >>> 0;
  switch (al) {
    case 0x00: st(0); r.set('bx', 0x0100); return true;
    case 0x01: {
      // ES:DI -> the client's page table 0; DS:SI -> three GDT slots.
      let pt = lin('es', r.get('di'));
      for (let i = 0; i < FIRST_PAGES; i++, pt += 4) {
        const v = machine.physPage(i) | 0x67;     // present, writable, user, accessed, dirty
        machine.guestWrite(pt, [v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, v >>> 24]);
      }
      r.set('di', (r.get('di') + FIRST_PAGES * 4) & 0xFFFF);
      const gdt = lin('ds', r.get('si'));
      machine.guestWrite(gdt, [
        ...descriptor(SERVER_CODE, PAGE - 1, 0x9A, 0x4),     // 32-bit code, DPL 0
        ...descriptor(SERVER_CODE, PAGE - 1, 0x92, 0x4),     // its data
        ...descriptor(0, 0xFFFFF, 0x92, 0xC)]);              // flat data, 4G
      set32('bx', 0);                                        // entry offset
      st(0);
      return true;
    }
    case 0x02: set32('dx', (isa.GUEST_RAM_SIZE - PAGE) >>> 0); st(0); return true;
    case 0x03: set32('dx', Math.floor(machine.xmsFreeKb() / 4)); st(0); return true;
    case 0x04: {
      const p = allocPage(machine);
      if (p < 0) { st(0x88); return true; }
      set32('dx', p); st(0);
      return true;
    }
    case 0x05: st(freePage(machine, vm.raw('dx') >>> 0)); return true;
    case 0x06: {
      const page = r.get('cx') & 0xFFFF;
      if (page >= FIRST_PAGES) { st(0x8B); return true; }
      set32('dx', machine.physPage(page)); st(0);
      return true;
    }
    case 0x07: set32('bx', (e.get_cr0() | 0x80000001) >>> 0); st(0); return true;
    case 0x08: case 0x09: {
      const at = lin('es', r.get('di'));
      const names = ['dr0', 'dr1', 'dr2', 'dr3', 'dr6', 'dr6', 'dr7', 'dr7'];
      if (al === 0x08) {
        const out = [];
        for (const n of names) {
          const v = e[`mget_${n}`] ? e[`mget_${n}`]() >>> 0 : 0;
          out.push(v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, v >>> 24);
        }
        machine.guestWrite(at, out);
      } else {
        const b = machine.guestBytes(at, 32);
        names.forEach((n, i) => {
          if (i === 4 || i === 6 || !e[`mset_${n}`]) return;   // DR4/DR5 alias DR6/DR7
          e[`mset_${n}`](b[i * 4] | (b[i * 4 + 1] << 8) | (b[i * 4 + 2] << 16) | (b[i * 4 + 3] << 24));
        });
      }
      st(0);
      return true;
    }
    case 0x0A: r.set('bx', machine.vcpiPic[0]); r.set('cx', machine.vcpiPic[1]); st(0); return true;
    case 0x0B: machine.vcpiPic = [r.get('bx') & 0xFF, r.get('cx') & 0xFF]; st(0); return true;
    case 0x0C: {
      // ESI = linear address (below 1MB) of the switch structure. The switch
      // replaces the stub's IRET (Machine.afterIret).
      const at = vm.raw('si') >>> 0;
      machine.afterIret = () => enterProtected(machine, vm, at);
      return true;
    }
    default: st(0x8F); return true;
  }
}

function freePage(machine, p) {
  if (!machine.vcpiPages.has(p)) return 0x8A;
  machine.vcpiPages.delete(p);
  machine.xmsGen = (machine.xmsGen | 0) + 1;     // Machine.xmsAlloc's low-water mark
  return 0;
}

// DE0C from V86: CR3, GDTR and IDTR (each through a linear pointer), LDTR, TR,
// then CS:EIP, interrupts disabled, CPL 0, paging on with the client's CR3.
function enterProtected(machine, vm, at) {
  const b = machine.guestBytes(at, 22);
  const d32 = (o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const w16 = (o) => b[o] | (b[o + 1] << 8);
  const cr3 = d32(0), gdtp = d32(4), idtp = d32(8);
  const ldt = w16(12), tr = w16(14), eip = d32(16), cs = w16(20);
  const hex = (n) => (n >>> 0).toString(16);
  machine.log(`vcpi DE0C to protected mode: cr3=${hex(cr3)} gdt@${hex(gdtp)} idt@${hex(idtp)}`
    + ` ldt=${hex(ldt)} tr=${hex(tr)} ${hex(cs)}:${hex(eip)}`);
  const table = (p) => { const t = machine.guestBytes(p, 6); return [t[0] | (t[1] << 8),
    (t[2] | (t[3] << 8) | (t[4] << 16) | (t[5] << 24)) >>> 0]; };
  const e = vm.exports, set = (n, v) => e[`mset_${n}`](v);
  machine.emsSync();
  machine.vcpiReal = { gdtb: e.mget_gdtb(), gdtl: e.mget_gdtl(), idtb: e.mget_idtb(), idtl: e.mget_idtl() };
  const [gl, gb] = table(gdtp), [il, ib] = table(idtp);
  machine.log(`vcpi DE0C tables: gdt ${hex(gb)}/${hex(gl)} idt ${hex(ib)}/${hex(il)}`);
  set('gdtb', gb); set('gdtl', gl); set('idtb', ib); set('idtl', il);
  set('cr3', cr3);
  machine.openBus();                       // a V86 monitor's machine has A20 on
  set('cr0', (e.get_cr0() | 0x80000001) >>> 0);
  set('vm86', 0);
  set('pg_epoch', e.mget_pg_epoch() + 1);
  vm.set('flags', vm.get('flags') & ~(0x200 | 0x4000 | 0x100));
  const { access } = require('./paging-exec');
  // A descriptor the client's own page tables do not map is the client's
  // error, and on a real server a shutdown: say where, rather than trap.
  const read = access(vm).desc;
  const desc = (sel) => {
    try { return read(sel, 13); }
    catch (err) {
      if (!e.pg_pending()) throw err;
      e.pg_clear();
      const pd = machine.guestBytes(cr3 & ~0xFFF, 4);
      throw new Error(`VCPI DE0C: selector ${hex(sel)} unreadable, #PF at ${hex(e.mget_cr2())}`
        + ` (gdt ${hex(gb)}, cr3 ${hex(cr3)}, pde0 ${hex(pd[0] | pd[1] << 8 | pd[2] << 16 | pd[3] << 24)})`);
    }
  };
  if (ldt & 0xFFFC) {
    const d = desc(ldt, 13);
    set('ldt', ldt); set('ldtb', d.base); set('pm_ldt_limit', d.limit);
    set('pm_ldt_access', d.access); set('pm_ldt_valid', 1);
  } else { set('ldt', 0); set('ldtb', 0); set('pm_ldt_valid', 0); set('pm_ldt_limit', 0); }
  if (tr & 0xFFFC) {
    const d = desc(tr, 13);
    e.pg_write((d.p + 5) >>> 0, 1, d.access | 2, 0);        // busy
    set('tr', tr); set('pm_tr_base', d.base); set('pm_tr_limit', d.limit);
    set('pm_tr_access', d.access | 2); set('pm_tr_valid', 1);
  }
  const code = desc(cs, 13);
  // The caches loaded here are the architectural ones, as after a task
  // switch (task-switch.js): segment checks are the CPU's from now on.
  set('pm_task_segments', 1);
  loadSegments(vm, { cs, ss: 0, ds: 0, es: 0, fs: 0, gs: 0 }, { cs: code });
  vm.set('gip', eip);
  vm.set('rtop', 0);
}

// Selectors and descriptor caches written directly, as task-switch.js does:
// sset would re-read descriptors through whatever state is half-installed.
function loadSegments(vm, sels, descs) {
  const e = vm.exports, set = (n, v) => e[`mset_${n}`](v);
  const selectors = new DataView(vm.mem.buffer, isa.REGFILE_SEL, isa.SEG.length * 4);
  isa.SEG.forEach((s, i) => {
    const v = sels[s] & 0xFFFF, d = descs[s];
    selectors.setUint32(i * 4, v, true);
    if (!d) {
      set(`${s}b`, 0); set(`pm_${s}_valid`, 0); set(`pm_${s}_limit`, 0); set(`pm_${s}_access`, 0);
      return;
    }
    set(`${s}b`, d.base); set(`pm_${s}_limit`, d.limit);
    set(`pm_${s}_access`, d.access | 1); set(`pm_${s}_valid`, 1);
    if (s === 'cs') set('d32', d.wide ? 1 : 0);
    else if (s === 'ss') set('spm', d.wide ? -1 : 0xFFFF);
    else set(`pm_${s}_mask`, d.wide ? -1 : 0xFFFF);
  });
}

// The client far-called the entry point (a 32-bit CALL FWORD: EIP then CS on
// its stack) and the HLT there ended the block. AX names the call.
function pmEntry(machine) {
  const vm = view(machine), e = vm.exports;
  const ax = vm.get('ax');
  const espFull = vm.raw('sp') >>> 0;
  const wide = e.mget_spm() >>> 0 === 0xFFFFFFFF;
  const esp = wide ? espFull : espFull & 0xFFFF;
  const ssb = e.get_ssb() >>> 0;
  const rd = (o) => e.pg_read((ssb + ((esp + o) >>> 0)) >>> 0, 4, 0) >>> 0;
  const st = (code) => vm.set('ax', (code << 8) | (ax & 0xFF));
  machine.log(`vcpi protected-mode call ax=${ax.toString(16)} edx=${(vm.raw('dx') >>> 0).toString(16)}`
    + ` return ${rd(4).toString(16)}:${rd(0).toString(16)}`);
  const retf = () => {
    const ip = rd(0), cs = rd(4) & 0xFFFF;
    const sp = (esp + 8) >>> 0;
    e.set_sp(wide ? sp : ((espFull & 0xFFFF0000) | (sp & 0xFFFF)));
    const { access } = require('./paging-exec');
    const d = access(vm).desc(cs, 13);
    const sels = Object.fromEntries(isa.SEG.map(s => [s, vm.get(s)]));
    sels.cs = cs;
    const descs = { cs: d };
    // Data caches stay as they are; only CS moves.
    for (const s of isa.SEG) if (s !== 'cs') descs[s] = cached(vm, s);
    loadSegments(vm, sels, descs);
    vm.set('gip', ip);
  };
  switch (ax) {
    case 0xDE03: e.set_dx(Math.floor(machine.xmsFreeKb() / 4)); st(0); retf(); return;
    case 0xDE04: {
      const p = allocPage(machine);
      if (p < 0) st(0x88); else { e.set_dx(p); st(0); }
      retf(); return;
    }
    case 0xDE05: st(freePage(machine, vm.raw('dx') >>> 0)); retf(); return;
    case 0xDE0C: {
      // Back to V86: the frame above the return address is EIP, CS, EFLAGS,
      // ESP, SS, ES, DS, FS, GS, one dword each.
      const v = [8, 12, 16, 20, 24, 28, 32, 36, 40].map(rd);
      const real = machine.vcpiReal || { gdtb: 0, gdtl: 0, idtb: 0, idtl: 0x3FF };
      const set = (n, x) => e[`mset_${n}`](x);
      set('cr0', (e.get_cr0() & ~0x80000001) >>> 0);
      set('vm86', 0);
      set('pg_epoch', e.mget_pg_epoch() + 1);
      set('gdtb', real.gdtb); set('gdtl', real.gdtl);
      set('idtb', real.idtb); set('idtl', real.idtl);
      set('d32', 0); set('spm', 0xFFFF);
      for (const s of isa.SEG) set(`pm_${s}_valid`, 0);
      const [eip, cs, flags, sp, ss, es, ds, fs, gs] = v;
      machine.emsSync();
      vm.set('es', es & 0xFFFF); vm.set('cs', cs & 0xFFFF); vm.set('ss', ss & 0xFFFF);
      vm.set('ds', ds & 0xFFFF); vm.set('fs', fs & 0xFFFF); vm.set('gs', gs & 0xFFFF);
      e.set_sp(sp & 0xFFFF);
      vm.set('flags', flags & 0xFFFF & ~0x4000);
      vm.set('gip', eip & 0xFFFF);
      vm.set('rtop', 0);
      return;
    }
    default: st(0x8F); retf();
  }
}

function cached(vm, s) {
  const e = vm.exports;
  if (!e[`mget_pm_${s}_valid`]()) return null;
  return { base: e[`mget_${s}b`]() >>> 0, limit: e[`mget_pm_${s}_limit`]() >>> 0,
    access: e[`mget_pm_${s}_access`]() & 0xFF,
    wide: s === 'ss' ? (e.mget_spm() >>> 0) === 0xFFFFFFFF
      : s === 'cs' ? !!e.mget_d32() : (e[`mget_pm_${s}_mask`]() >>> 0) === 0xFFFFFFFF };
}

// True when the guest is standing just past the server's HLT in protected
// mode, i.e. the client called the entry point.
function atEntry(machine) {
  const vm = view(machine);
  const e = vm.exports;
  if (!(e.get_cr0() & 1)) return false;
  return ((e.get_csb() >>> 0) + (vm.get('gip') >>> 0)) >>> 0 === SERVER_CODE + 1;
}

module.exports = { SERVER_CODE, FIRST_PAGES, install, realCall, pmEntry, atEntry, enterProtected };
