'use strict';
// Windows 98 guest API compatibility: public EXP fog density 0 -> 64 -> 0.
// Fixed finite eye depths; no geometry, mode, color or enable changes.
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
  // EXP: f=exp(-density*abs(eyeZ)); RGB=f*red+(1-f)*blue.
  // Left depth=0: f=1 at both densities. Right depth=-0.5:
  // density 0 gives f=1; density 64 gives exp(-32), below 1.27e-14.
  // Thus nearest-byte RGB is exactly red or blue, far from half-byte ties.
  // Also 255*f < 3.24e-12, far below half an f32 ULP below 255 (2^-17),
  // so the blue endpoint rounds to exactly 255 before byte conversion.
  // Density 32 was unsuitable for this endpoint contract: exp(-16) leaves
  // blue just below 255 in f32, where truncation differs from nearest-byte.
  // Fog does not alter source alpha 128/255; fog color alpha is deliberately 0.
  const clearFog = [
    255,0,0,128, 255,0,0,128, 255,0,0,128, 255,0,0,128,
    255,0,0,128, 255,0,0,128, 255,0,0,128, 255,0,0,128,
  ];
  const denseFog = [
    255,0,0,128, 255,0,0,128, 0,0,255,128, 0,0,255,128,
    255,0,0,128, 255,0,0,128, 0,0,255,128, 0,0,255,128,
  ];
  function floatQuery(pname, values) {
    put(query, Buffer.alloc(48, 0xa7)); api('glGetFloatv', pname, query + 16);
    const expected = Buffer.alloc(48, 0xa7);
    values.forEach((v,i) => expected.writeFloatLE(v, 16 + i*4));
    assert.deepEqual(read(query, 48), expected, 'float query exact output and guards');
  }
  function draw(density, want, label) {
    api('glFogf', 0xb62, f(density));
    floatQuery(0xb62, [density]);
    integer('glGetIntegerv', [0xb65], 0x800);
    floatQuery(0xb66, [0,0,1,0]);
    assert.equal(api('glIsEnabled', 0xb60), 1);
    api('glClear', 0x4000);
    for (const [x0,z] of [[-1,0],[0,-0.5]]) {
      api('glBegin', 7);
      for (const [x,y] of [[x0,-1],[x0+1,-1],[x0+1,1],[x0,1]]) {
        api('glVertex3f', f(x), f(y), f(z));
      }
      api('glEnd');
    }
    api('glFinish');
    const output = alloc(64); put(output, Buffer.alloc(64, 0xa7));
    api('glReadPixels', 0, 0, 4, 2, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(64, 0xa7); expected.set(want, 16); outputs.push({output, expected});
    for (const o of outputs) assert.deepEqual(read(o.output, 64), o.expected, label + ': whole RGBA and guards, retained outputs');
    observations.push({label, density, rgba:Array.from(read(output + 16, 32))});
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Fog density transition'), 0x10000000,
      0, 0, 4, 2, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 2); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1); api('glPixelStorei', 0xcf5, 1);
    for (const mode of [0x1700,0x1701,0x1702]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    const fog = Buffer.alloc(16); [0,0,1,0].forEach((v,i) => fog.writeFloatLE(v,i*4));
    api('glFogfv', 0xb66, input(fog)); api('glFogi', 0xb65, 0x800);
    api('glEnable', 0xb60); api('glColor4f', f(1), f(0), f(0), f(128/255));
    api('glClearColor', f(0), f(1), f(0), f(1)); error();
    draw(0, clearFog, 'initial density 0');
    draw(64, denseFog, 'density 64 unchanged geometry');
    draw(0, clearFog, 'restored density 0');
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
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS EXP fog density transition ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
