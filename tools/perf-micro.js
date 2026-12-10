#!/usr/bin/env node
'use strict';
// tl;dr: the perf suite's "micro" group. Tiny hand-encoded x86 hot loops run
// straight on a wine-assembly.wasm instance (no game files, no Win32), one
// shape per process, and report per guest x86 instruction:
//   dispatches/insn   handler executions (handler histogram), deterministic
//   blocks/insn       block entries (hot-block histogram), deterministic
//   native insn/insn  instructions:u retired by the whole process inside the
//                     timed region, when run under `perf stat --control`
//                     (tools/perf-window.cjs); null otherwise
//   ns/insn           wall ns of the timed region (CPU-bound, single thread)
// plus a checksum of the guest state the loop leaves behind, so a build that
// gets faster by computing the wrong answer fails the suite instead of winning.
//
//   node tools/perf-micro.js --list
//   node tools/perf-micro.js [--wasm=build/wine-assembly.wasm] [--shapes=a,b] [--json]
//   node tools/perf-micro.js --child --shape=alu_flags --wasm=PATH   (one shape, one JSON line)
//   --set=set_x87_folds:1,set_mmx_copy64:0   call these exports after load (same-build A/B)
//
// Parent mode runs every shape in its own child process. With --perf it wraps
// each child in `perf stat --delay=-1 --control=fifo:...` and adds the
// counters; without it (CI, laptop) only the deterministic counters and ns are
// reported. Method borrowed from tools/bench-loops.js (same exports, same
// run-to-sentinel loop); this file is standalone so it keeps working against
// OLD release builds whose bench-loops differs.
//
// Shapes run steady-state: one warm-up rep (decode + V8 tier-up), one counting
// rep with the histograms on, then --reps timed reps on the same decoded code.
// `smc` is the exception by design: it rewrites its own code every iteration.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const perfWindow = require('./perf-window.cjs');

const argv = process.argv.slice(2);
const opt = (n, d) => { const h = argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const flag = n => argv.includes(`--${n}`);

// ---------------------------------------------------------------- encoding --
const d32 = v => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
// Labelled assembler: numbers/arrays are bytes; {label}, {jcc: OPC, to} (rel8),
// {jcc32: [0x0F,0x85], to} / {jmp32: to} / {call32: to} (rel32).
function asm(items) {
  const at = new Map();
  let out = [];
  for (let pass = 0; pass < 2; pass++) {
    out = [];
    for (const it of items) {
      if (typeof it === 'number') out.push(it);
      else if (Array.isArray(it)) out.push(...it);
      else if (it.label) at.set(it.label, out.length);
      else if (it.jcc !== undefined) {
        const t = at.get(it.to) ?? out.length;
        const rel = t - (out.length + 2);
        if (pass === 1 && (rel < -128 || rel > 127)) throw new Error(`rel8 out of range to ${it.to}`);
        out.push(it.jcc, rel & 0xFF);
      } else if (it.abs32 !== undefined) {
        out.push(...d32(it.base + (at.get(it.abs32) ?? 0)));
      } else if (it.rel32) {
        const t = at.get(it.to) ?? out.length;
        out.push(...it.rel32);
        out.push(...d32(t - (out.length + 4)));
      } else throw new Error(`bad asm item ${JSON.stringify(it)}`);
    }
  }
  return { bytes: out, at };
}
const loopTail = top => [0x49, { jcc: 0x75, to: top }];             // dec ecx; jnz top
const loopTail32 = top => [0x49, { rel32: [0x0F, 0x85], to: top }]; // dec ecx; jnz rel32

// A minimal one-section PE so load_pe sets up a normal process without any
// game file (tools/bench-loops.js borrows notepad.exe, which is gitignored).
function tinyPe(imageBase = 0x400000) {
  const img = Buffer.alloc(0x400);
  const pe = 0x80, o = pe + 24, sec = o + 0xE0;
  img.writeUInt16LE(0x5A4D, 0); img.writeUInt32LE(pe, 0x3C); img.writeUInt32LE(0x4550, pe);
  img.writeUInt16LE(0x014C, pe + 4); img.writeUInt16LE(1, pe + 6); img.writeUInt16LE(0xE0, pe + 20);
  img.writeUInt16LE(0x0102, pe + 22); img.writeUInt16LE(0x010B, o);
  img.writeUInt32LE(0x200, o + 4); img.writeUInt32LE(0x1000, o + 16); img.writeUInt32LE(0x1000, o + 20);
  img.writeUInt32LE(imageBase, o + 28); img.writeUInt32LE(0x1000, o + 32); img.writeUInt32LE(0x200, o + 36);
  img.writeUInt16LE(4, o + 40); img.writeUInt16LE(4, o + 48); img.writeUInt32LE(0x2000, o + 56);
  img.writeUInt32LE(0x200, o + 60); img.writeUInt16LE(2, o + 68);
  img.writeUInt32LE(0x100000, o + 72); img.writeUInt32LE(0x1000, o + 76);
  img.writeUInt32LE(0x100000, o + 80); img.writeUInt32LE(0x1000, o + 84); img.writeUInt32LE(16, o + 92);
  img.write('.text\0\0\0', sec, 'ascii'); img.writeUInt32LE(0x1000, sec + 8); img.writeUInt32LE(0x1000, sec + 12);
  img.writeUInt32LE(0x200, sec + 16); img.writeUInt32LE(0x200, sec + 20); img.writeUInt32LE(0xE0000060, sec + 36);
  img[0x200] = 0xC3;                                    // entry: ret
  return img;
}

// ------------------------------------------------------------------ shapes --
// emit(L) -> { code: asm items, insns: guest x86 instructions per rep (or a
// function of the final state), setup(e, dv, g2w), check(e, dv, g2w) -> string|null }
// L = { code, data, data2, stackTop, sparse? }. Every loop counts ECX down.
const SHAPES = {
  alu_flags: {
    describe: 'integer ALU + flag producers/consumers (add/adc/sub/sbb/imul/shl/rol/test/setcc)',
    emit() {
      const n = 2_000_000;
      return {
        n, insns: n * 12,
        code: [{ label: 'top' },
          0x01, 0xD8, 0x11, 0xC2, 0x31, 0xD3, 0xC1, 0xE0, 0x03,  // add eax,ebx; adc edx,eax; xor ebx,edx; shl eax,3
          0x29, 0xC6, 0x19, 0xF7, 0x6B, 0xDB, 0x21,              // sub esi,eax; sbb edi,esi; imul ebx,ebx,33
          0x85, 0xD0, 0x0F, 0x95, 0xC0, 0xC1, 0xC2, 0x05,        // test eax,edx; setnz al; rol edx,5
          ...loopTail('top')],
        setup(e) { e.set_eax(1); e.set_ebx(0x12345); e.set_edx(7); e.set_esi(0); e.set_edi(0); },
      };
    },
  },
  branchy: {
    describe: 'data-dependent CMP/TEST+Jcc on an LCG (mixed taken/not-taken)',
    emit() {
      const n = 1_500_000;
      // Fixed part per iteration: imul, add, mov, shr, test, jz, cmp, jb, test, jnz, dec, jnz = 12,
      // plus one inc for each branch that falls through.
      let x = 1, extra = 0, ebx = 0, esi = 0, edi = 0;
      for (let i = 0; i < n; i++) {
        x = (Math.imul(x, 1103515245) + 12345) | 0;
        const dl = (x >>> 16) & 0xFF;
        if (dl & 1) { ebx++; extra++; }
        if (dl >= 0x80) { esi++; extra++; }
        if (!(dl & 6)) { edi++; extra++; }
      }
      return {
        n, insns: n * 12 + extra, expect: { ebx, esi, edi },
        code: [{ label: 'top' },
          0x69, 0xC0, ...d32(1103515245), 0x05, ...d32(12345),   // imul eax,eax,K; add eax,C
          0x89, 0xC2, 0xC1, 0xEA, 0x10,                          // mov edx,eax; shr edx,16
          0xF6, 0xC2, 0x01, { jcc: 0x74, to: 's1' }, 0x43, { label: 's1' },   // test dl,1; jz; inc ebx
          0x80, 0xFA, 0x80, { jcc: 0x72, to: 's2' }, 0x46, { label: 's2' },   // cmp dl,0x80; jb; inc esi
          0xF6, 0xC2, 0x06, { jcc: 0x75, to: 's3' }, 0x47, { label: 's3' },   // test dl,6; jnz; inc edi
          ...loopTail('top')],
        setup(e) { e.set_eax(1); e.set_ebx(0); e.set_esi(0); e.set_edi(0); },
        check(e) {
          const got = { ebx: e.get_ebx() >>> 0, esi: e.get_esi() >>> 0, edi: e.get_edi() >>> 0 };
          return JSON.stringify(got) === JSON.stringify(this.expect) ? null : `got ${JSON.stringify(got)} want ${JSON.stringify(this.expect)}`;
        },
      };
    },
  },
  call_ret: {
    describe: 'direct CALL/RET plus CALL [table+idx*4] through 4 targets',
    emit(L) {
      const n = 1_000_000;
      const table = L.data;
      return {
        n, insns: n * 10,
        code: [{ label: 'top' },
          0x89, 0xC8, 0x83, 0xE0, 0x03,                 // mov eax,ecx; and eax,3
          0xFF, 0x54, 0x85, 0x00,                       // call [ebp+eax*4]
          { rel32: [0xE8], to: 'fd' },                  // call fd
          ...loopTail('top'), 0xC3,                     // ... ret to sentinel
          { label: 'f0' }, 0x83, 0xC3, 0x01, 0xC3,      // add ebx,1; ret
          { label: 'f1' }, 0x83, 0xC3, 0x02, 0xC3,
          { label: 'f2' }, 0x83, 0xC3, 0x03, 0xC3,
          { label: 'f3' }, 0x83, 0xC3, 0x05, 0xC3,
          { label: 'fd' }, 0x46, 0xC3],                 // inc esi; ret
        noRet: true,
        setup(e, dv, g2w, at) {
          ['f0', 'f1', 'f2', 'f3'].forEach((f, i) => dv.setUint32(g2w(table + i * 4), L.code + at.get(f), true));
          e.set_ebp(table); e.set_ebx(0); e.set_esi(0);
        },
        check(e) {
          // ecx runs n..1: ecx&3 visits every residue n/4 times.
          const want = (n / 4) * (1 + 2 + 3 + 5);
          return (e.get_ebx() >>> 0) === want && (e.get_esi() >>> 0) === n ? null : `ebx=${e.get_ebx()} esi=${e.get_esi()}`;
        },
      };
    },
  },
  mem_direct: memShape('direct'),
  mem_sparse: memShape('sparse'),
  rep_string: {
    describe: 'REP MOVSD 4KB + REP STOSD 4KB per iteration (counted as 2 string insns)',
    emit(L) {
      const n = 4000;
      const src = L.data, dst = L.data + 0x10000, fill = L.data + 0x20000;
      return {
        n, insns: n * 10 + 1,
        code: [0x89, 0xCD, { label: 'top' },             // mov ebp,ecx (outer count)
          0xBE, ...d32(src), 0xBF, ...d32(dst), 0xB9, ...d32(1024), 0xF3, 0xA5,   // rep movsd
          0xBF, ...d32(fill), 0xB9, ...d32(1024), 0x89, 0xE8, 0xF3, 0xAB,          // mov eax,ebp; rep stosd
          0x4D, { jcc: 0x75, to: 'top' }],                // dec ebp; jnz
        setup(e, dv, g2w) {
          for (let i = 0; i < 1024; i++) dv.setUint32(g2w(src + i * 4), (i * 2654435761) >>> 0, true);
          dv.setUint32(g2w(dst + 4092), 0, true);
        },
        check(e, dv, g2w) {
          const a = dv.getUint32(g2w(dst + 4092), true), b = dv.getUint32(g2w(fill), true);
          return a === ((1023 * 2654435761) >>> 0) && b === 1 ? null : `dst[1023]=${a} fill=${b}`;
        },
        digest: (dv, g2w) => [g2w(dst), 4096],
      };
    },
  },
  x87_chain: {
    describe: 'x87: FLD m80, FMUL/FDIV/FADD m64, FSQRT, FSTP m64, FILD/FIMUL-style integer round trip',
    emit(L) {
      const n = 600_000;
      const d = L.data;
      return {
        n, insns: n * 12 + 3,
        code: [0xDB, 0xE3, 0xBE, ...d32(d), 0xBF, ...d32(d + 0x100), { label: 'top' }, // fninit; mov esi; mov edi
          0xDB, 0x2E,                 // fld tbyte [esi]
          0xDC, 0x4E, 0x10,           // fmul qword [esi+16]
          0xDC, 0x76, 0x18,           // fdiv qword [esi+24]
          0xDC, 0x46, 0x20,           // fadd qword [esi+32]
          0xD9, 0xFA,                 // fsqrt
          0xDC, 0x47, 0x10,           // fadd qword [edi+16]  (running accumulator)
          0xDD, 0x5F, 0x10,           // fstp qword [edi+16]
          0xDB, 0x46, 0x28,           // fild dword [esi+40]
          0xD8, 0xC8,                 // fmul st0,st0
          0xDB, 0x5F, 0x08,           // fistp dword [edi+8]
          ...loopTail('top')],
        setup(e, dv, g2w) {
          // 80-bit 1.5: mantissa 0xC000000000000000, exponent 0x3FFF.
          dv.setUint32(g2w(d), 0, true); dv.setUint32(g2w(d + 4), 0xC0000000, true); dv.setUint16(g2w(d + 8), 0x3FFF, true);
          dv.setFloat64(g2w(d + 16), 1.25, true); dv.setFloat64(g2w(d + 24), 3.0, true);
          dv.setFloat64(g2w(d + 32), 0.5, true); dv.setInt32(g2w(d + 40), 1234, true);
          dv.setFloat64(g2w(d + 0x110), 0, true);
        },
        check(e, dv, g2w) {
          const acc = dv.getFloat64(g2w(d + 0x110), true), sq = dv.getInt32(g2w(d + 0x108), true);
          const want = n * Math.sqrt(1.5 * 1.25 / 3 + 0.5);
          return Math.abs(acc - want) < want * 1e-9 && sq === 1234 * 1234 ? null : `acc=${acc} want≈${want} sq=${sq}`;
        },
      };
    },
  },
  mmx: {
    describe: 'MMX: MOVQ loads, PADDW, PMADDWD, PADDD accumulate, MOVQ store (copy64)',
    emit(L) {
      const n = 1_000_000;
      const s = L.data, t = L.data + 0x20000;
      return {
        n, insns: n * 10 + 3,
        code: [0x31, 0xD2, { label: 'top' },                    // xor edx,edx
          0x0F, 0x6F, 0x04, 0x16, 0x0F, 0x6F, 0x4C, 0x16, 0x08,   // movq mm0,[esi+edx]; movq mm1,[esi+edx+8]
          0x0F, 0xFD, 0xC1, 0x0F, 0xF5, 0xCA, 0x0F, 0xFE, 0xD9,   // paddw mm0,mm1; pmaddwd mm1,mm2; paddd mm3,mm1
          0x0F, 0x7F, 0x04, 0x17,                                 // movq [edi+edx],mm0
          0x83, 0xC2, 0x10, 0x81, 0xE2, ...d32(0xFFFF),           // add edx,16; and edx,0xFFFF
          ...loopTail('top'), 0x0F, 0x7E, 0xD8, 0x0F, 0x77],      // movd eax,mm3; emms
        setup(e, dv, g2w) {
          for (let i = 0; i < 0x10010; i += 4) dv.setUint32(g2w(s + i), (i * 0x9E3779B1) >>> 0, true);
          e.set_esi(s); e.set_edi(t); e.set_eax(0);
        },
        digest: (dv, g2w) => [g2w(t), 0x10000],
      };
    },
  },
  sse: {
    describe: 'SSE: MOVAPS load, MULPS, ADDPS accumulate, MOVAPS store',
    emit(L) {
      const n = 1_000_000;
      const s = L.data, t = L.data + 0x20000;
      return {
        n, insns: n * 8 + 3,
        code: [0x31, 0xD2, 0x0F, 0x28, 0x0E, 0x0F, 0x57, 0xD2, { label: 'top' },   // xor edx; movaps xmm1,[esi]; xorps xmm2,xmm2
          0x0F, 0x28, 0x04, 0x16, 0x0F, 0x59, 0xC1, 0x0F, 0x58, 0xD0,             // movaps xmm0,[esi+edx]; mulps xmm0,xmm1; addps xmm2,xmm0
          0x0F, 0x29, 0x14, 0x17, 0x83, 0xC2, 0x10, 0x81, 0xE2, ...d32(0xFFFF),   // movaps [edi+edx],xmm2; add edx,16; and edx,0xFFFF
          ...loopTail('top')],
        setup(e, dv, g2w) {
          for (let i = 0; i < 0x10000; i += 4) dv.setFloat32(g2w(s + i), ((i >> 2) % 7) * 0.125, true);
          e.set_esi(s); e.set_edi(t);
        },
        digest: (dv, g2w) => [g2w(t), 0x10000],
      };
    },
  },
  smc: {
    describe: 'self-modifying code: patch an imm8 in a callee every iteration (invalidate + re-decode)',
    emit(L) {
      const n = 20_000;
      return {
        n, insns: n * 6,
        code: [{ label: 'top' },
          0x88, 0x0D, { rel32: [], to: 'imm', abs: true },   // placeholder, replaced in fixup
          { rel32: [0xE8], to: 'fn' }, ...loopTail('top'), 0xC3,
          { label: 'pad' }, ...new Array(0x1000).fill(0x90),  // callee on another page
          { label: 'fn' }, 0x83, 0xC3, { label: 'imm' }, 0x00, 0xC3],  // add ebx,imm8; ret
        noRet: true,
        absFixups: [['imm', 2]],   // mov [abs32], cl: abs32 at byte 2 of the code
        setup(e) { e.set_ebx(0); },
        check(e) {
          // imm is written with cl = ecx before the call; `add ebx, imm8` sign-extends it.
          let want = 0;
          for (let c = n; c >= 1; c--) want = (want + ((c << 24) >> 24)) >>> 0;
          return (e.get_ebx() >>> 0) === want ? null : `ebx=${e.get_ebx() >>> 0} want ${want}`;
        },
      };
    },
  },
  page_walk: {
    describe: '128 code pages chained by JMP rel32 (block entry + code-page lookup per page)',
    emit() {
      const P = 128, n = 20_000;
      const items = [{ label: 'top' }];
      for (let p = 0; p < P; p++) {
        items.push({ label: `p${p}` }, 0x83, 0xC3, (p & 0x7F), { rel32: [0xE9], to: p + 1 < P ? `p${p + 1}x` : 'tail' });
        if (p + 1 < P) items.push(...new Array(0x1000 - 8).fill(0xCC), { label: `p${p + 1}x` });
      }
      items.push({ label: 'tail' }, ...loopTail32('top'));
      return {
        n, insns: n * (P * 2 + 2),
        code: items,
        setup(e) { e.set_ebx(0); },
      };
    },
  },
};

function memShape(kind) {
  return {
    describe: kind === 'direct'
      ? 'dword load/add/store over 1MB in the direct g2w window'
      : 'same loop over guest_map_alloc memory (sparse/VirtualAlloc translation path)',
    sparse: kind === 'sparse',
    emit(L) {
      const n = 2_000_000;
      const src = kind === 'sparse' ? L.sparse : L.data;
      const dst = src + 0x100000;
      return {
        n, insns: n * 7,
        code: [{ label: 'top' },
          0x8B, 0x04, 0x96, 0x01, 0xC3, 0x89, 0x1C, 0x97,     // mov eax,[esi+edx*4]; add ebx,eax; mov [edi+edx*4],ebx
          0x42, 0x81, 0xE2, ...d32(0x3FFFF),                  // inc edx; and edx,0x3FFFF
          ...loopTail('top')],
        setup(e, dv, g2w) {
          for (let i = 0; i < 0x40000; i += 64) dv.setUint32(g2w(src + i * 4), i, true);
          e.set_esi(src); e.set_edi(dst); e.set_edx(0); e.set_ebx(0);
        },
        digest: (dv, g2w) => [g2w(dst), 4096],
      };
    },
  };
}

// ------------------------------------------------------- Win32 synthetic PEs --
// Shapes that need the real Win32 layer (API dispatch, the thread scheduler)
// cannot run on a bare instance, so they are written out as tiny PEs and run
// by test/run.js like any app (`--write-pes=DIR`); the suite meters them with
// the same --cpu-window/perf window as the games and divides by API calls.
// One RWX section at RVA 0x1000; imports at RVA 0x1400; data at RVA 0x2000.
function win32Pe(imports, codeFn) {
  const IB = 0x400000, SECT = 0x1000, RAW = 0x200;
  const img = Buffer.alloc(RAW + 0x1000);
  const at = rva => RAW + (rva - SECT);
  const iat = {};
  const impDir = 0x1400, impSize = (imports.length + 1) * 20;
  let p = impDir + impSize;
  const desc = imports.map(([name, funcs]) => {
    const oft = p; p += (funcs.length + 1) * 4;
    const ft = p; p += (funcs.length + 1) * 4;
    return { name, funcs, oft, ft };
  });
  for (const d of desc) {
    d.nameRva = p; img.write(`${d.name}\0`, at(p), 'ascii'); p += d.name.length + 1;
    d.funcs.forEach((f, i) => {
      p = (p + 1) & ~1;
      img.write(`${f}\0`, at(p) + 2, 'ascii');
      img.writeUInt32LE(p, at(d.oft) + i * 4); img.writeUInt32LE(p, at(d.ft) + i * 4);
      iat[f] = IB + d.ft + i * 4;
      p += 2 + f.length + 1;
    });
  }
  desc.forEach((d, i) => {
    const o = at(impDir) + i * 20;
    img.writeUInt32LE(d.oft, o); img.writeUInt32LE(d.nameRva, o + 12); img.writeUInt32LE(d.ft, o + 16);
  });
  const { bytes } = asm(codeFn(iat, IB + 0x1000, IB + 0x2000));
  if (bytes.length > 0x400) throw new Error('synthetic PE code overflows 0x400 bytes');
  Buffer.from(bytes).copy(img, at(0x1000));
  const pe = 0x80, o = pe + 24, sec = o + 0xE0;
  img.writeUInt16LE(0x5A4D, 0); img.writeUInt32LE(pe, 0x3C); img.writeUInt32LE(0x4550, pe);
  img.writeUInt16LE(0x014C, pe + 4); img.writeUInt16LE(1, pe + 6); img.writeUInt16LE(0xE0, pe + 20);
  img.writeUInt16LE(0x0102, pe + 22); img.writeUInt16LE(0x010B, o); img.writeUInt32LE(0x1000, o + 4);
  img.writeUInt32LE(0x1000, o + 16); img.writeUInt32LE(SECT, o + 20); img.writeUInt32LE(IB, o + 28);
  img.writeUInt32LE(0x1000, o + 32); img.writeUInt32LE(0x200, o + 36); img.writeUInt16LE(4, o + 40);
  img.writeUInt16LE(4, o + 48); img.writeUInt32LE(SECT + 0x3000, o + 56); img.writeUInt32LE(RAW, o + 60);
  img.writeUInt16LE(2, o + 68); img.writeUInt32LE(0x100000, o + 72); img.writeUInt32LE(0x1000, o + 76);
  img.writeUInt32LE(0x100000, o + 80); img.writeUInt32LE(0x1000, o + 84); img.writeUInt32LE(16, o + 92);
  img.writeUInt32LE(impDir, o + 104); img.writeUInt32LE(impSize, o + 108);
  img.write('.text\0\0\0', sec, 'ascii'); img.writeUInt32LE(0x3000, sec + 8); img.writeUInt32LE(SECT, sec + 12);
  img.writeUInt32LE(0x1000, sec + 16); img.writeUInt32LE(RAW, sec + 20); img.writeUInt32LE(0xE0000060, sec + 36);
  return img;
}
const callImp = (iat, f) => [0xFF, 0x15, ...d32(iat[f])];   // call dword [IAT]
const pushMem = a => [0xFF, 0x35, ...d32(a)];                // push dword [abs]

const WIN32_PES = {
  // GetTickCount + PeekMessageA(PM_NOREMOVE) forever: the Win32 dispatch path
  // (thunk -> $win32_dispatch -> handler -> return) with almost no work inside.
  api_storm: () => win32Pe([['KERNEL32.dll', ['GetTickCount']], ['USER32.dll', ['PeekMessageA']]], (iat, code, data) => [
    { label: 'top' }, ...callImp(iat, 'GetTickCount'),
    0x6A, 0x00, 0x6A, 0x00, 0x6A, 0x00, 0x6A, 0x00, 0x68, ...d32(data), ...callImp(iat, 'PeekMessageA'),
    { jcc: 0xEB, to: 'top' }]),
  // Two threads ping-ponging two auto-reset events: every round trip is
  // SetEvent + WaitForSingleObject on each side, i.e. two thread switches.
  thread_pingpong: () => win32Pe([['KERNEL32.dll', ['CreateEventA', 'CreateThread', 'SetEvent', 'WaitForSingleObject']]], (iat, code, data) => {
    const E1 = data, E2 = data + 4, TID = data + 8;
    const ev = slot => [0x6A, 0x00, 0x6A, 0x00, 0x6A, 0x00, 0x6A, 0x00, ...callImp(iat, 'CreateEventA'), 0xA3, ...d32(slot)];
    return [...ev(E1), ...ev(E2),
      0x68, ...d32(TID), 0x6A, 0x00, 0x6A, 0x00, 0x68, { abs32: 'worker', base: code }, 0x6A, 0x00, 0x6A, 0x00,
      ...callImp(iat, 'CreateThread'),
      { label: 'ping' }, ...pushMem(E1), ...callImp(iat, 'SetEvent'),
      0x6A, 0xFF, ...pushMem(E2), ...callImp(iat, 'WaitForSingleObject'), { jcc: 0xEB, to: 'ping' },
      { label: 'worker' }, 0x6A, 0xFF, ...pushMem(E1), ...callImp(iat, 'WaitForSingleObject'),
      ...pushMem(E2), ...callImp(iat, 'SetEvent'), { jcc: 0xEB, to: 'worker' }];
  }),
};

function writePes(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, make] of Object.entries(WIN32_PES)) fs.writeFileSync(path.join(dir, `${name}.exe`), make());
}

// ---------------------------------------------------------------- instance --
async function instantiate(wasmPath) {
  const wasm = fs.readFileSync(wasmPath);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const MATH = { math_sin: Math.sin, math_cos: Math.cos, math_tan: Math.tan, math_atan2: Math.atan2,
    math_log2: Math.log2, math_pow: Math.pow, math_pow2: x => Math.pow(2, x) };
  // A shape never reaches Win32: every host import is a typed no-op except the
  // f64 math ones (same reasoning as bench-loops.js --stub-host).
  const host = new Proxy({ memory }, { get: (t, k) => (k in t ? t[k] : (MATH[k] || (() => 0))) });
  const { instance } = await WebAssembly.instantiate(wasm, { host });
  const e = instance.exports;
  const pe = tinyPe();
  new Uint8Array(e.memory.buffer).set(pe, e.get_staging());
  const entry = e.load_pe(pe.length);
  if (entry < 0) throw new Error(`load_pe rejected the micro PE (${entry})`);
  // --set=export:value,...: runtime switches for a same-build A/B (perf-suite
  // --variant), e.g. set_x87_folds:1. An export this build lacks is an error,
  // so an arm never silently measures the default.
  for (const kv of (opt('set', '') || '').split(',').filter(Boolean)) {
    const [name, value] = kv.split(':');
    if (typeof e[name] !== 'function') throw new Error(`--set: no export ${name} in this build`);
    e[name](Number(value));
  }
  return e;
}

function runOnce(e, codeAddr, stackTop, g2w) {
  e.set_esp(stackTop);
  new DataView(e.memory.buffer).setUint32(g2w(stackTop), 0, true);   // ret -> EIP 0 sentinel
  e.set_eip(codeAddr);
  for (let i = 0; i < 1 << 16; i++) {
    e.run(0x7FFFFFFF);
    if (e.get_eip() === 0) return true;
  }
  return false;
}

function histTotals(e) {
  const dv = new DataView(e.memory.buffer);
  let dispatches = 0;
  const base = e.get_handler_hist_base(), slots = e.get_handler_hist_slots();
  for (let i = 0; i < slots; i++) dispatches += dv.getUint32(base + i * 4, true);
  let blocks = e.get_hot_block_hist_collisions();
  const hb = e.get_hot_block_hist_base(), hc = e.get_hot_block_hist_count();
  for (let i = 0; i < hc; i++) if (dv.getUint32(hb + i * 8, true) !== 0) blocks += dv.getUint32(hb + i * 8 + 4, true);
  return { dispatches, blocks };
}

async function runShape(name, wasmPath, reps) {
  const shape = SHAPES[name];
  if (!shape) throw new Error(`unknown shape ${name}`);
  const e = await instantiate(wasmPath);
  const g2w = ga => e.guest_to_wasm(ga >>> 0) >>> 0;
  const ib = e.get_image_base();
  const L = { code: ib + 0x200000, data: ib + 0x1000000, stackTop: ib + 0xF00000 };
  if (shape.sparse) {
    if (!e.guest_map_alloc) return { shape: name, unsupported: 'no guest_map_alloc export' };
    L.sparse = e.guest_map_alloc(0x300000) >>> 0;
    if (!L.sparse) throw new Error('guest_map_alloc failed');
  }
  const built = shape.emit(L);
  const items = built.code.map(it => (it.rel32 && it.rel32.length === 0 ? [0, 0, 0, 0] : it));
  const { bytes, at } = asm(built.noRet ? items : [...items, 0xC3]);
  for (const [label, off] of built.absFixups || []) bytes.splice(off, 4, ...d32(L.code + at.get(label)));
  new Uint8Array(e.memory.buffer).set(bytes, g2w(L.code));
  const dv = () => new DataView(e.memory.buffer);
  const rep = () => {
    e.set_ecx(built.n);
    built.setup(e, dv(), g2w, at);
    if (!runOnce(e, L.code, L.stackTop, g2w)) throw new Error(`${name}: did not return (EIP=0x${(e.get_eip() >>> 0).toString(16)})`);
  };
  rep();   // warm-up: decode, V8 tier-up
  e.set_handler_hist_enabled(1); e.reset_handler_hist();
  rep();
  e.set_handler_hist_enabled(0);
  const counts = histTotals(e);
  const why = built.check ? built.check.call(built, e, dv(), g2w) : null;
  // Checksum: registers plus the shape's output span, comparable across builds.
  const h = crypto.createHash('sha256');
  for (const r of ['eax', 'ebx', 'edx', 'esi', 'edi', 'ebp']) h.update(String(e[`get_${r}`]() >>> 0) + ',');
  if (built.digest) { const [wa, len] = built.digest(dv(), g2w); h.update(new Uint8Array(e.memory.buffer, wa, len)); }
  const checksum = h.digest('hex').slice(0, 16);
  const insns = built.insns;
  const perfOn = perfWindow.enable();
  const t0 = process.hrtime.bigint();
  for (let r = 0; r < reps; r++) rep();
  const ns = Number(process.hrtime.bigint() - t0);
  if (perfOn) perfWindow.disable();
  return {
    shape: name, insnsPerRep: insns, reps, checksum, check: why || 'ok',
    dispatchesPerInsn: counts.dispatches / insns, blocksPerInsn: counts.blocks / insns,
    nsPerInsn: ns / (insns * reps), ns,
  };
}

// ------------------------------------------------------------------ parent --
function parsePerf(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const f = line.split(',');
    if (f.length >= 3 && /^[\d.]+$/.test(f[0])) out[f[2]] = Number(f[0]);
  }
  return out;
}

function runChildUnderPerf(name, wasmPath, reps, usePerf) {
  const args = [__filename, '--child', `--shape=${name}`, `--wasm=${wasmPath}`, `--reps=${reps}`,
    ...(opt('set') ? [`--set=${opt('set')}`] : [])];
  if (!usePerf) {
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.status !== 0) return { shape: name, error: (r.stderr || '').trim().split('\n').slice(-3).join(' | ') };
    return JSON.parse(r.stdout.trim().split('\n').pop());
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-micro-'));
  const ctl = path.join(dir, 'ctl'), ack = path.join(dir, 'ack'), out = path.join(dir, 'perf.csv');
  spawnSync('mkfifo', [ctl, ack]);
  const r = spawnSync('perf', ['stat', '-x,', '--delay=-1', `--control=fifo:${ctl},${ack}`, '-o', out,
    '-e', 'instructions:u,cycles:u,branch-misses:u', '--', process.execPath, ...args],
  { encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, PERF_SUITE_CTL: ctl, PERF_SUITE_ACK: ack } });
  const counters = fs.existsSync(out) ? parsePerf(fs.readFileSync(out, 'utf8')) : {};
  fs.rmSync(dir, { recursive: true, force: true });
  if (r.status !== 0) return { shape: name, error: (r.stderr || '').trim().split('\n').slice(-3).join(' | ') };
  const row = JSON.parse(r.stdout.trim().split('\n').pop());
  const total = row.insnsPerRep * row.reps;
  if (counters['instructions:u']) row.nativeInsnPerInsn = counters['instructions:u'] / total;
  if (counters['cycles:u']) row.cyclesPerInsn = counters['cycles:u'] / total;
  if (counters['branch-misses:u'] !== undefined) row.branchMissesPerKInsn = counters['branch-misses:u'] * 1000 / total;
  return row;
}

async function main() {
  const wasmPath = path.resolve(opt('wasm', path.join(__dirname, '..', 'build', 'wine-assembly.wasm')));
  const reps = +opt('reps', '5');
  if (opt('write-pes')) { writePes(path.resolve(opt('write-pes'))); return; }
  if (flag('list')) { for (const [k, v] of Object.entries(SHAPES)) console.log(`${k.padEnd(12)} ${v.describe}`); return; }
  if (flag('child')) {
    let row;
    try { row = await runShape(opt('shape'), wasmPath, reps); } catch (err) { row = { shape: opt('shape'), error: String(err.message || err) }; }
    console.log(JSON.stringify(row));
    return;
  }
  const names = opt('shapes', Object.keys(SHAPES).join(',')).split(',').filter(Boolean);
  const usePerf = flag('perf');
  const rows = names.map(n => runChildUnderPerf(n, wasmPath, reps, usePerf));
  if (flag('json')) { console.log(JSON.stringify({ wasm: wasmPath, reps, rows })); return; }
  const f = (v, d = 3) => (v === undefined || v === null ? '-' : v.toFixed(d));
  console.log('shape        disp/insn blk/insn native/insn  ns/insn  check  checksum');
  for (const r of rows) {
    if (r.error || r.unsupported) { console.log(`${r.shape.padEnd(12)} ${r.error || r.unsupported}`); continue; }
    console.log(`${r.shape.padEnd(12)} ${f(r.dispatchesPerInsn).padStart(8)} ${f(r.blocksPerInsn).padStart(8)} ` +
      `${f(r.nativeInsnPerInsn, 1).padStart(11)} ${f(r.nsPerInsn, 2).padStart(8)}  ${r.check}  ${r.checksum}`);
  }
}

module.exports = { SHAPES, WIN32_PES, runShape, parsePerf, writePes };
if (require.main === module) main().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
