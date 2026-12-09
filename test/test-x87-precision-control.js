#!/usr/bin/env node
'use strict';
// x87 precision control: under PC=24 every FADD/FSUB/FMUL/FDIV/FSQRT result
// is rounded to a 24-bit significand, in memory and register forms; PC=53
// keeps the f64 result. And Direct3D's CreateDevice sets PC=24 (round to
// nearest, exceptions masked) unless D3DCREATE_FPU_PRESERVE, as Wine's
// setup_fpu does. GTA III's path builder needs both: it dedupes car-path links
// by comparing register-held sums/quotients against the stored floats, and
// at PC=53 they never match, so the link table overflows into the next array.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

const ROOT = path.join(__dirname, '..');
const le = x => [x & 255, x >>> 8 & 255, x >>> 16 & 255, x >>> 24 & 255];

async function arithmetic() {
  const mod = await WebAssembly.compile(fs.readFileSync(path.join(ROOT, 'build/wine-assembly.wasm')));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), imports = {};
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] =
    i.kind === 'memory' ? memory : i.name === 'math_log2' ? Math.log2 : i.name === 'math_pow2' ? x => 2 ** x : () => 0;
  const e = new WebAssembly.Instance(mod, imports).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const g = x => e.guest_to_wasm(x) >>> 0;
  const pe = fs.readFileSync(path.join(ROOT, 'test/binaries/notepad.exe'));
  mem.set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_fault_unmapped(2); e.set_uop(0); e.set_esp(0x1108000);
  const CW = 0xc02000, OUT = 0xc02010, A = 0xc02020, B = 0xc02030, C = 0xc02040;
  let pc = 0x1820000;
  const exec = bytes => { const at = pc; pc += 256; mem.set([...bytes, 0xeb, 0xfe], g(at)); e.clear_yield(); e.set_eip(at); e.run(1); };
  // fninit; fldcw [CW]; <body>; fstp qword [OUT]
  const run = (cw, body) => {
    dv.setUint16(g(CW), cw, true);
    exec([0xdb, 0xe3, 0xd9, 0x2d, ...le(CW), ...body, 0xdd, 0x1d, ...le(OUT)]);
    return dv.getFloat64(g(OUT), true);
  };
  const f64 = (at, v) => dv.setFloat64(g(at), v, true), f32 = (at, v) => dv.setFloat32(g(at), v, true);
  const PC24 = 0x007f, PC53 = 0x027f, tiny = 2 ** -30;
  const cases = [
    ['FADD m64', () => { f64(A, tiny); return [0xd9, 0xe8, 0xdc, 0x05, ...le(A)]; }, 1, 1 + tiny],
    ['FSUB m32', () => { f32(A, tiny); return [0xd9, 0xe8, 0xd8, 0x25, ...le(A)]; }, 1, 1 - tiny],
    ['FADD ST(1),ST', () => { f64(A, tiny); return [0xd9, 0xe8, 0xdd, 0x05, ...le(A), 0xdc, 0xc1, 0xdd, 0xd8]; }, 1, 1 + tiny],
    ['FDIVP ST(1),ST', () => { f64(A, 3); return [0xd9, 0xe8, 0xdd, 0x05, ...le(A), 0xde, 0xf9]; }, Math.fround(1 / 3), 1 / 3],
    ['FDIV m32', () => { f32(A, 3); return [0xd9, 0xe8, 0xd8, 0x35, ...le(A)]; }, Math.fround(1 / 3), 1 / 3],
    ['FSQRT', () => { f64(A, 2); return [0xdd, 0x05, ...le(A), 0xd9, 0xfa]; }, Math.fround(Math.SQRT2), Math.SQRT2],
    ['FMUL m64', () => { f64(A, 1 + 2 ** -20); f64(B, 1 + 2 ** -20); return [0xdd, 0x05, ...le(A), 0xdc, 0x0d, ...le(B)]; },
      Math.fround((1 + 2 ** -20) ** 2), (1 + 2 ** -20) ** 2],
  ];
  for (const [name, setup, want24, want53] of cases) {
    assert.equal(run(PC24, setup()), want24, `${name} rounds to 24 bits under PC=24`);
    assert.equal(run(PC53, setup()), want53, `${name} keeps f64 under PC=53`);
  }
  // GTA III 0x42a82e: fld a; fadd b; fmul 0.5 (register-held midpoint), then
  // fcomp against the float the earlier link stored; equal only at PC=24.
  const a = 154.61775207519531, b = 257.97750854492188;  // floats from the game's links
  f32(A, a); f32(B, b); f32(C, Math.fround((a + b) * 0.5));
  dv.setFloat32(g(OUT + 8), 0.5, true);
  for (const [cw, equal] of [[PC24, true], [PC53, false]]) {
    dv.setUint16(g(CW), cw, true);
    exec([0xdb, 0xe3, 0xd9, 0x2d, ...le(CW), 0xd9, 0x05, ...le(A), 0xd8, 0x05, ...le(B), 0xd8, 0x0d, ...le(OUT + 8),
      0xd8, 0x1d, ...le(C), 0xdf, 0xe0, 0x66, 0xa3, ...le(OUT)]);
    assert.equal((dv.getUint16(g(OUT), true) & 0x4500) === 0x4000, equal,
      `midpoint ${equal ? 'equals' : 'differs from'} the stored float at PC=${cw === PC24 ? 24 : 53}`);
  }
  console.log(`PASS  x87 PC=24 rounds FADD/FSUB/FMUL/FDIV/FSQRT (${cases.length} forms), PC=53 keeps f64`);
}

const SP = 0x074ff000;
const extraWat = String.raw`
(func (export "t_set_cw") (param i32) (global.set $fpu_cw (local.get 0)))
(func (export "t_get_cw") (result i32) (global.get $fpu_cw))
(func (export "rt_register") (param $wc i32) (param $cls i32) (result i32)
 (local $sp i32) (local.set $sp (i32.load offset=16 (global.get $reg_base)))
 (call $gs32 (i32.add (local.get $wc) (i32.const 4)) (global.get $WNDPROC_BUILTIN))
 (call $gs32 (i32.add (local.get $wc) (i32.const 36)) (local.get $cls))
 (call $handle_RegisterClassA (local.get $wc) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.store offset=16 (global.get $reg_base) (local.get $sp)) (i32.load (global.get $reg_base)))
(func (export "rt_create") (param $cls i32) (param $sp i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (local.get $sp))
 (call $gs32 (local.get $sp) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 24)) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 28)) (i32.const 640))
 (call $gs32 (i32.add (local.get $sp) (i32.const 32)) (i32.const 480))
 (call $gs32 (i32.add (local.get $sp) (i32.const 36)) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 40)) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 44)) (global.get $image_base))
 (call $gs32 (i32.add (local.get $sp) (i32.const 48)) (i32.const 0))
 (call $handle_CreateWindowExA (i32.const 0) (local.get $cls) (i32.const 0) (i32.const 0x90000000) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "d3d8_create") (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const ${SP}))
 (call $handle_Direct3DCreate8 (i32.const 220) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load offset=0 (global.get $reg_base)))
(func (export "d3d8_create_device") (param $hwnd i32) (param $flags i32) (param $pp i32) (param $out i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const ${SP}))
 (call $gs32 (i32.const ${SP + 0x18}) (local.get $pp))
 (call $gs32 (i32.const ${SP + 0x1c}) (local.get $out))
 (call $handle_IDirect3D8_CreateDevice (i32.const 0) (i32.const 0) (i32.const 1) (local.get $hwnd)
   (local.get $flags) (i32.const 0))
 (i32.load offset=0 (global.get $reg_base)))
`;

async function createDevice() {
  const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat,
    beforeInstantiate: ctx => {
      ctx.d3d9GpsBackend = 'software';
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    } });
  const cls = e.guest_alloc(16) >>> 0;
  Buffer.from('FpuDev\0').forEach((v, i) => e.guest_write8(cls + i, v));
  const wc = e.guest_alloc(40) >>> 0;
  for (let i = 0; i < 40; i += 4) e.guest_write32(wc + i, 0);
  assert(e.rt_register(wc, cls), 'window class registered');
  assert(e.d3d8_create(), 'Direct3DCreate8');
  const device = flags => {
    const sp = (e.guest_alloc(1024) >>> 0) + 768;
    const hwnd = e.rt_create(cls, sp) >>> 0;
    assert(hwnd, 'device window created');
    const pp = e.guest_alloc(64) >>> 0, out = e.guest_alloc(4) >>> 0;
    for (let i = 0; i < 13; i++) e.guest_write32(pp + i * 4, 0);
    e.guest_write32(pp, 640); e.guest_write32(pp + 4, 480); e.guest_write32(pp + 8, 22);
    e.guest_write32(pp + 12, 1); e.guest_write32(pp + 20, 1); e.guest_write32(pp + 24, hwnd);
    e.guest_write32(pp + 28, 1);  // windowed
    return e.d3d8_create_device(hwnd, flags, pp, out) >>> 0;
  };
  // MSVC's default (PC=53) with RC=down and ZM unmasked, so every bit Wine's
  // `cw & ~0xf3f | 0x3f` touches is visible.
  e.t_set_cw(0x067b);
  assert.equal(device(0x20), 0, 'SOFTWARE_VERTEXPROCESSING CreateDevice');
  assert.equal(e.t_get_cw(), 0x007f, 'CreateDevice: PC=24, round to nearest, exceptions masked');
  e.t_set_cw(0x067b);
  assert.equal(device(0x22), 0, 'FPU_PRESERVE CreateDevice');
  assert.equal(e.t_get_cw(), 0x067b, 'D3DCREATE_FPU_PRESERVE leaves the control word alone');
  console.log('PASS  D3D8 CreateDevice sets PC=24 unless D3DCREATE_FPU_PRESERVE');
}

(async () => {
  await arithmetic();
  await createDevice();
})().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
