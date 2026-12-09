'use strict';
// Windows 98 emulator compatibility: public x86 COPY -> XOR -> COPY with asymmetric integral RGBA bytes.
// Contract: https://learn.microsoft.com/en-us/windows/win32/opengl/gllogicop
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ownedGlCall } = require('./helpers/gl-owned-host');
const apis = require('../src/api_table.json');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  console.log(JSON.stringify({moduleSHA256}));
  let memory;
  const h = await bootRenderHarness({fonts:'none', width:4, height:2,
    prebuiltModule:new WebAssembly.Module(wasm),
    extraHostOverrides:{gpu_gl_call:ownedGlCall(() => memory, {gps:0})}});
  memory = h.memory;
  assert(memory.buffer.byteLength <= 512*1024*1024, 'one weighted emulator slot');
  const e = h.exports, pe = makeFixture(), allocations = [], inputs = [];
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({length:n}, (_, i) => e.guest_read8(p + i)));
  const r = p => e.guest_read32(p) >>> 0;
  function input(b) {
    const p = alloc(b.length + 32), expected = Buffer.alloc(b.length + 32, 0x79);
    expected.set(b, 16); put(p, expected); inputs.push({p, expected}); return p + 16;
  }
  const str = s => input(Buffer.from(s + '\0'));
  const stackArea = alloc(4096), stack = stackArea + 2048;
  let calls = 0;
  function invoke(entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const code = input(Buffer.from(body));
    put(stackArea, Buffer.alloc(4096, 0xa5)); e.guest_write32(stack, 0);
    const expected = read(stackArea, 4096), base = stack - args.length * 4;
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, base - stackArea + i * 4));
    expected.writeUInt32LE(code + body.length - 1, base - stackArea - 4);
    const saved = {ebx:0x12345678, esi:0x23456789, edi:0x3456789a, ebp:0x456789ab};
    for (const [reg, v] of Object.entries(saved)) e['set_' + reg](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const out = require('../lib/dll-loader').serviceDllUnload({exports:e, memoryBuffer:memory.buffer});
        assert(out && !out.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(read(stackArea, 4096), expected, 'full caller stack and guards');
    for (const [reg, v] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, v, reg);
    for (const {p, expected:b} of inputs) assert.deepEqual(read(p, b.length), b, 'full input/code and guards');
    assert.equal(e.guest_span_cursor_bytes(), 0); calls++;
    return e.get_eax() >>> 0;
  }
  const libraries = [], cache = new Map(); let gl = 0, user = 0, hwnd = 0, dc = 0, context = 0;
  function api(name, ...args) {
    const spec = apis.find(a => a.name === name); assert(spec, name);
    assert.equal(spec.convention, 'stdcall');
    assert.equal(args.length, spec.nargs, name + ' public argument count');
    if (!cache.has(name)) {
      const p = invoke(r(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); assert.equal(r(p + 4), spec.id, 'public export identity'); cache.set(name, p);
    }
    return invoke(cache.get(name), args);
  }
  const f = x => new Uint32Array(new Float32Array([x]).buffer)[0];
  const query = alloc(48), observations = [], outputs = [];
  const error = () => assert.equal(api('glGetError'), 0);
  function integer(name, args, value) {
    put(query, Buffer.alloc(48, 0xa7)); api(name, ...args, query + 16);
    const expected = Buffer.alloc(48, 0xa7); expected.writeUInt32LE(value, 16);
    assert.deepEqual(read(query, 48), expected, name + ': exact four output bytes and guards');
  }
  // Frozen bottom-row-first 4x2 RGBA images. Fixed central two columns.
  // S=(51,85,119,153), D=(15,30,45,60); S XOR D=(60,75,90,165).
  // Expectations contain no rasterizer or runtime bitwise computation.
  const imageA = [
    15,30,45,60, 51,85,119,153, 51,85,119,153, 15,30,45,60,
    15,30,45,60, 51,85,119,153, 51,85,119,153, 15,30,45,60,
  ];
  const imageB = [
    15,30,45,60, 60,75,90,165, 60,75,90,165, 15,30,45,60,
    15,30,45,60, 60,75,90,165, 60,75,90,165, 15,30,45,60,
  ];
  function draw(op, want, label, enabled=1) {
    api('glLogicOp', op);
    integer('glGetIntegerv', [0xbf0], op);
    assert.equal(api('glIsEnabled', 0xbf2), enabled);
    assert.equal(api('glIsEnabled', 0xbf1), 0);
    api('glClear', 0x4000);
    api('glBegin', 7);
    for (const [x,y] of [[-.5,-1],[.5,-1],[.5,1],[-.5,1]])
      api('glVertex2f', f(x), f(y));
    api('glEnd'); api('glFinish');
    const output = alloc(64); put(output, Buffer.alloc(64, 0xa7));
    api('glReadPixels', 0, 0, 4, 2, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(64, 0xa7); expected.set(want, 16); outputs.push({output, expected});
    for (const o of outputs) assert.deepEqual(read(o.output, 64), o.expected, label + ': whole RGBA and guards, retained outputs');
    observations.push({label, op, enabled, rgba:Array.from(read(output + 16, 32))});
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Color logic operation transition'), 0x10000000,
      0, 0, 4, 2, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 2); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1); api('glPixelStorei', 0xcf5, 1);
    for (const mode of [0x1700,0x1701,0x1702]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    for (const cap of [0xbd0,0xbc0,0xb71,0xb90,0xc11,0xb50,0xb60,0xde0,0xde1,0xbf1,0xbf2,0xbe2])
      api('glDisable', cap); // Dither, alpha, depth, stencil, scissor, lighting, fog, texture, logic.
    api('glColorMask', 1, 1, 1, 1);
    api('glClearColor', f(15/255), f(30/255), f(45/255), f(60/255));
    api('glColor4ub', 51, 85, 119, 153);
    integer('glGetIntegerv', [0xbf0], 0x1503);
    assert.equal(api('glIsEnabled', 0xbf2), 0);
    api('glPushAttrib', 0x4000); api('glEnable', 0xbf2); error();
    draw(0x1503, imageA, 'initial COPY');
    draw(0x1506, imageB, 'XOR unchanged geometry and colors');
    draw(0x1503, imageA, 'restored COPY');
    api('glPopAttrib');
    integer('glGetIntegerv', [0xbf0], 0x1503);
    assert.equal(api('glIsEnabled', 0xbf2), 0, 'restored original logic disable');
    draw(0x1503, imageA, 'draw after attribute restoration', 0);
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (context) {
      clean(() => assert.equal(api('wglMakeCurrent', 0, 0), 1));
      clean(() => assert.equal(api('wglGetCurrentContext'), 0));
      clean(() => assert.equal(api('wglGetCurrentDC'), 0));
      clean(() => assert.equal(api('wglDeleteContext', context), 1));
    }
    if (dc) clean(() => assert.equal(api('ReleaseDC', hwnd, dc), 1));
    if (hwnd) {
      clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
      clean(() => assert.equal(api('IsWindow', hwnd), 0));
    }
    for (const library of libraries.reverse()) clean(() => assert.equal(invoke(r(iat('FreeLibrary')), [library]), 1));
    clean(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    clean(() => assert.equal(e.guest_span_overflow_count(), 0));
    clean(() => { for (const o of outputs) assert.deepEqual(read(o.output, 64), o.expected, 'outputs survive resource retirement'); });
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    clean(() => h.hostCtx.vfs?.closeAllDiskHandles());
    clean(() => h.hostCtx.stopAudio?.());
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS color logic operation transition ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
