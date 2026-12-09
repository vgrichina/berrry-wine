'use strict';
// Windows 98 emulator compatibility: public x86 LESS -> GEQUAL -> LESS.
// Contract: https://learn.microsoft.com/en-us/windows/win32/opengl/glalphafunc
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
  const libraries = [], cache = new Map(); let gl = 0, user = 0, hwnd = 0, dc = 0, context = 0, texture = 0;
  function api(name, ...args) {
    const spec = apis.find(a => a.name === name); assert(spec, name);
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
  // Independent literal whole 4x2 RGBA images, bottom row first.
  // Threshold 128/255; input alphas 64,192,128,127 cover below/above/equal.
  // Clear=(0,0,255,255). One upload and binding throughout; no attribute stack.
  const less = [
    16,32,48,64, 16,32,48,64, 0,0,255,255, 0,0,255,255,
    0,0,255,255, 0,0,255,255, 208,224,240,127, 208,224,240,127,
  ];
  const gequal = [
    0,0,255,255, 0,0,255,255, 80,96,112,192, 80,96,112,192,
    144,160,176,128, 144,160,176,128, 0,0,255,255, 0,0,255,255,
  ];
  function draw(func, want, label) {
    api('glAlphaFunc', func, f(128/255));
    integer('glGetIntegerv', [0xbc1], func);
    put(query, Buffer.alloc(48, 0xa7)); api('glGetFloatv', 0xbc2, query + 16);
    const reference = Buffer.alloc(48, 0xa7); reference.writeFloatLE(128/255, 16);
    assert.deepEqual(read(query, 48), reference, 'reference output and guards');
    assert.equal(api('glIsEnabled', 0xbc0), 1);
    integer('glGetIntegerv', [0x8069], texture);
    api('glClear', 0x4000);
    for (const [x0,y0,s,t] of [[-1,-1,.25,.25],[0,-1,.75,.25],[-1,0,.25,.75],[0,0,.75,.75]]) {
      api('glBegin', 7);
      for (const [x,y] of [[x0,y0],[x0+1,y0],[x0+1,y0+1],[x0,y0+1]]) {
        api('glTexCoord2f', f(s), f(t)); api('glVertex2f', f(x), f(y));
      }
      api('glEnd');
    }
    api('glFinish');
    const output = alloc(64); put(output, Buffer.alloc(64, 0xa7));
    api('glReadPixels', 0, 0, 4, 2, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(64, 0xa7); expected.set(want, 16); outputs.push({output, expected});
    for (const o of outputs) assert.deepEqual(read(o.output, 64), o.expected, label + ': whole RGBA and guards, retained outputs');
    observations.push({label, func, texture, rgba:Array.from(read(output + 16, 32))});
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Alpha function transition'), 0x10000000,
      0, 0, 4, 2, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 2); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1); api('glPixelStorei', 0xcf5, 1);
    for (const mode of [0x1700,0x1701,0x1702]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    put(query, Buffer.alloc(48, 0xa7)); api('glGenTextures', 1, query + 16);
    texture = r(query + 16); assert(texture);
    const generated = Buffer.alloc(48, 0xa7); generated.writeUInt32LE(texture, 16);
    assert.deepEqual(read(query, 48), generated, 'generated name full output and guards');
    // Exactly one generated texture, binding and upload for all three draws.
    api('glBindTexture', 0xde1, texture); assert.equal(api('glIsTexture', texture), 1);
    for (const [p,v] of [[0x2800,0x2600],[0x2801,0x2600],[0x2803,0x2901]]) api('glTexParameteri', 0xde1, p, v);
    const texels = input(Buffer.from([16,32,48,64, 80,96,112,192, 144,160,176,128, 208,224,240,127]));
    api('glTexImage2D', 0xde1, 0, 0x1908, 2, 2, 0, 0x1908, 0x1401, texels);
    api('glTexEnvi', 0x2300, 0x2200, 0x1e01);
    api('glEnable', 0xde1); api('glColor4f', f(1), f(1), f(1), f(1)); error();
    api('glClearColor', f(0), f(0), f(1), f(1)); api('glEnable', 0xbc0);
    draw(0x201, less, 'initial LESS');
    draw(0x206, gequal, 'GEQUAL unchanged texture and reference');
    draw(0x201, less, 'restored LESS without rebinding');
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (texture) clean(() => {
      const name = Buffer.alloc(4); name.writeUInt32LE(texture);
      api('glDeleteTextures', 1, input(name)); assert.equal(api('glIsTexture', texture), 0);
      integer('glGetIntegerv', [0x8069], 0); error();
    });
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
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS texture/context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS alpha function transition ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
