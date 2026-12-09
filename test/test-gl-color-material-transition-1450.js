'use strict';
// Windows 98 emulator compatibility: public x86 color-material temporal state.
// Contract: https://learn.microsoft.com/en-us/windows/win32/opengl/glcolormaterial
// One fixed back-facing quad; whole-image literals, no boundary tolerance.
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
  const output = alloc(64), query = alloc(48), observations = [];
  const error = () => assert.equal(api('glGetError'), 0);
  const vec = values => input(Buffer.from(new Float32Array(values).buffer));
  function integer(pname, want) {
    put(query, Buffer.alloc(48, 0xa7)); api('glGetIntegerv', pname, query + 16);
    const expected = Buffer.alloc(48, 0xa7); expected.writeInt32LE(want, 16);
    assert.deepEqual(read(query, 48), expected, 'whole scalar output and guards');
  }
  const redMaterial = [1,0,0,1], blueColor = [0,0,1,1], greenColor = [0,1,0,1];
  function vectorQuery(name, args, want) {
    put(query, Buffer.alloc(48, 0xa7)); api(name, ...args, query + 16);
    const expected = Buffer.alloc(48, 0xa7);
    expected.set(Buffer.from(new Float32Array(want).buffer), 16);
    assert.deepEqual(read(query, 48), expected, name + ': whole vector and guards');
  }
  // White directional light +Z, unit normal +Z: diffuse factor is exactly 1.
  // Global/light ambient, emission and specular are zero. Only 0/1 channels
  // occur, so RGBA8 endpoints require no floating-point rounding decision.
  const red = [255,0,0,255, 255,0,0,255, 255,0,0,255, 255,0,0,255,
    255,0,0,255, 255,0,0,255, 255,0,0,255, 255,0,0,255];
  const blue = [0,0,255,255, 0,0,255,255, 0,0,255,255, 0,0,255,255,
    0,0,255,255, 0,0,255,255, 0,0,255,255, 0,0,255,255];
  function draw(enabled, material, current, pixels, label) {
    integer(0xb57, enabled); assert.equal(api('glIsEnabled', 0xb57), enabled);
    integer(0xb55, 0x408); integer(0xb56, 0x1201);
    vectorQuery('glGetMaterialfv', [0x404, 0x1201], material);
    vectorQuery('glGetMaterialfv', [0x405, 0x1201], material);
    vectorQuery('glGetFloatv', [0xb00], current); error();
    api('glClear', 0x4000); api('glBegin', 7); // GL_QUADS
    // Counterclockwise under default CCW front-face. Window boundary is 0..4,0..2.
    // Centers are strictly interior; neither triangulation diagonal meets a
    // center: x+.5=2(y+.5) or x+.5=4-2(y+.5) has no integer x,y solution.
    for (const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) api('glVertex3f', f(x), f(y), 0);
    api('glEnd'); api('glFinish'); put(output, Buffer.alloc(64, 0xa7));
    api('glReadPixels', 0, 0, 4, 2, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(64, 0xa7); expected.set(pixels, 16);
    assert.deepEqual(read(output, 64), expected, label + ': all eight RGBA pixels and both guards');
    const rgba = Array.from(read(output + 16, 32));
    observations.push({label, enabled, material, current, rgba}); return rgba;
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Color material transition'), 0x10000000,
      0, 0, 4, 2, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 2); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    api('glMatrixMode', 0x1700);
    api('glFrontFace', 0x901); api('glDisable', 0xb44); api('glDisable', 0xb57);
    const black = vec([0,0,0,1]), white = vec([1,1,1,1]);
    api('glLightModelfv', 0xb53, black);
    for (const p of [0x1200,0x1202]) api('glLightfv', 0x4000, p, black);
    api('glLightfv', 0x4000, 0x1201, white);
    api('glLightfv', 0x4000, 0x1203, vec([0,0,1,0]));
    for (const p of [0x1200,0x1202,0x1600]) api('glMaterialfv', 0x408, p, black);
    api('glMaterialfv', 0x408, 0x1201, vec(redMaterial));
    api('glColorMaterial', 0x408, 0x1201); // GL_FRONT_AND_BACK, GL_DIFFUSE
    api('glColor4f', ...blueColor.map(f));
    api('glNormal3f', f(0), f(0), f(1));
    api('glEnable', 0xb50); api('glEnable', 0x4000);
    api('glDisable', 0xbd0); // GL_DITHER
    api('glClearColor', f(1), f(1), f(0), f(1));
    const first = draw(0, redMaterial, blueColor, red, 'initial disabled: material differs from current color');
    api('glPushAttrib', 0x40); // GL_LIGHTING_BIT saves materials and tracking state, not current color.
    api('glEnable', 0xb57);
    const enabled = draw(1, blueColor, blueColor, blue, 'enabled: adopts existing current color without another color call');
    api('glDisable', 0xb57);
    api('glColor4f', ...greenColor.map(f));
    draw(0, blueColor, greenColor, blue, 'disabled: later current color leaves last material intact');
    api('glPopAttrib');
    const restored = draw(0, redMaterial, greenColor, red, 'lighting attributes restore material and disabled tracking, retain current color');
    assert.notDeepEqual(enabled, first, 'enable changes every pixel');
    assert.deepEqual(restored, first, 'attribute restore recovers the complete original image');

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
  console.log('PASS color material transition ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
