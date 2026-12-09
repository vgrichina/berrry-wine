'use strict';
// Windows 98 emulator compatibility: spotlight cutoff wide-narrow-wide changes
// on one public WGL drawable, with independently derived literal RGBA8.
// https://learn.microsoft.com/en-us/windows/win32/opengl/gllightf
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
  const libraries = [], cache = new Map(); let gl = 0, user = 0, hwnd = 0, dc = 0, context = 0;
  function api(name, ...args) {
    assert.equal(args.length, apis.find(a => a.name === name).nargs, name + ' public argument count');
    if (!cache.has(name)) {
      const p = invoke(r(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); assert.equal(r(p + 4), apis.find(a => a.name === name).id, 'public export identity');
      cache.set(name, p);
    }
    return invoke(cache.get(name), args);
  }
  const f = x => new Uint32Array(new Float32Array([x]).buffer)[0];
  const output = alloc(64), query = alloc(36), observations = [];
  const error = () => assert.equal(api('glGetError'), 0);
  const vec = values => input(Buffer.from(new Float32Array(values).buffer));
  function coefficient(pname, value) {
    put(query, Buffer.alloc(36, 0xa7));
    api('glGetLightfv', 0x4000, pname, query + 16);
    const expected = Buffer.alloc(36, 0xa7); expected.writeFloatLE(value, 16);
    assert.deepEqual(read(query, 36), expected, 'coefficient full output and guards');
  }
  function draw(label, cutoff, want) {
    coefficient(0x1206, cutoff); coefficient(0x1205, 0);
    coefficient(0x1207, 1); coefficient(0x1208, 0); coefficient(0x1209, 0);
    api('glClear', 0x4000);
    api('glBegin', 0);
    api('glVertex3f', f(0), f(0), f(0));
    api('glVertex3f', f(.75), f(0), f(0)); api('glEnd');
    api('glFinish'); put(output, Buffer.alloc(64, 0xa7));
    api('glReadPixels', 0, 0, 4, 2, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(64, 0xa7); expected.set(want, 16);
    assert.deepEqual(read(output, 64), expected, label + ': whole RGBA and guards');
    observations.push({label, cutoff, rgba:Array.from(read(output + 16, 32))});
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Spotlight cutoff transition'), 0x10000000,
      0, 0, 4, 2, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 2); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    api('glMatrixMode', 0x1700);
    const black = vec([0,0,0,1]), white = vec([1,1,1,1]);
    api('glLightModelfv', 0xb53, black);
    for (const p of [0x1201,0x1202]) api('glLightfv', 0x4000, p, black);
    api('glLightfv', 0x4000, 0x1200, white);
    for (const p of [0x1201,0x1202]) api('glMaterialfv', 0x408, p, black);
    api('glMaterialfv', 0x408, 0x1200, vec([1,.5,0,1]));
    api('glMaterialfv', 0x408, 0x1600, vec([0,0,.25,1]));
    api('glNormal3f', f(0), f(0), f(1));
    api('glEnable', 0xb50); api('glEnable', 0x4000);
    api('glClearColor', f(0), f(1), f(0), f(1));
    api('glDisable', 0xbd0); // DITHER: exact RGBA8.
    api('glPointSize', f(1));
    api('glLightfv', 0x4000, 0x1203, vec([0,0,1,1]));
    api('glLightf', 0x4000, 0x1209, f(0));
    api('glLightf', 0x4000, 0x1207, f(1));
    api('glLightf', 0x4000, 0x1208, f(0));
    api('glLightfv', 0x4000, 0x1204, vec([0,0,-1]));
    api('glLightf', 0x4000, 0x1205, f(0));
    // Light=(0,0,1), axis=-Z; points=(0,0,0),(.75,0,0).
    // Their cone cosines are exactly 1 and 4/5: both inside 60 degrees,
    // only the first inside 20 degrees. No boundary or diffuse rounding.
    // Ambient light*material=(1,.5,0), emission=(0,0,.25), exponent=0,
    // attenuation=1. Lit RGBA=(255,128,64,255); masked=(0,0,64,255).
    // Identity matrices map these points to (2,1) and (3,1); rest green.
    api('glLightf', 0x4000, 0x1206, f(60));
    draw('initial wide60', 60,
      [0,255,0,255, 0,255,0,255, 0,255,0,255, 0,255,0,255,
       0,255,0,255, 0,255,0,255, 255,128,64,255, 255,128,64,255]);
    api('glLightf', 0x4000, 0x1206, f(20));
    draw('narrow20', 20,
      [0,255,0,255, 0,255,0,255, 0,255,0,255, 0,255,0,255,
       0,255,0,255, 0,255,0,255, 255,128,64,255, 0,0,64,255]);
    api('glLightf', 0x4000, 0x1206, f(60));
    draw('restored wide60', 60,
      [0,255,0,255, 0,255,0,255, 0,255,0,255, 0,255,0,255,
       0,255,0,255, 0,255,0,255, 255,128,64,255, 255,128,64,255]);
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
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS spotlight cutoff transition ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });

