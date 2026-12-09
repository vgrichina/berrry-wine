'use strict';
// Windows 98 emulator compatibility: public GL_VIEWPORT_BIT viewport/depth-range restoration.
// Reuses the retained failing 1355 probe; adds mask/nesting controls in its
// existing context and guarded public-call harness, without a second matrix.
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
  const h = await bootRenderHarness({fonts:'none', width:4, height:4,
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
    assert.equal(args.length, ({glDepthRange:4, glClearDepth:2}[name] ?? apis.find(a => a.name === name).nargs), name + ' public ABI word count');
    if (!cache.has(name)) {
      const p = invoke(r(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); assert.equal(r(p + 4), apis.find(a => a.name === name).id, 'public export identity');
      cache.set(name, p);
    }
    return invoke(cache.get(name), args);
  }
  const f = x => new Uint32Array(new Float32Array([x]).buffer)[0];
  const output = alloc(96), query = alloc(64), observations = [];
  const error = () => assert.equal(api('glGetError'), 0);
  const doubles = (...values) => values.flatMap(value => {
    const b = Buffer.alloc(8); b.writeDoubleLE(value); return [b.readUInt32LE(0), b.readUInt32LE(4)];
  });
  function state(viewport, range, label) {
    for (const [name, pname, values, size] of [
      ['glGetIntegerv', 0xba2, viewport, 4], ['glGetDoublev', 0xb70, range, 8]]) {
      put(query, Buffer.alloc(64, 0xa7)); api(name, pname, query + 16);
      const expected = Buffer.alloc(64, 0xa7);
      values.forEach((v, i) => expected[size === 4 ? 'writeInt32LE' : 'writeDoubleLE'](v, 16 + i * size));
      assert.deepEqual(read(query, 64), expected, label + ': complete query output and guards');
    }
  }
  const colors = {K:[0,0,0,255], B:[0,0,255,255], R:[255,0,0,255], G:[0,255,0,255]};
  function image(rows, label) {
    api('glFinish'); put(output, Buffer.alloc(96, 0xa7));
    api('glReadPixels', 0, 0, 4, 4, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(96, 0xa7);
    expected.set(rows.flatMap(row => [...row].flatMap(c => colors[c])), 16);
    console.log(JSON.stringify({label, actualRGBA:Array.from(read(output + 16, 64)), expectedRows:rows}));
    assert.deepEqual(read(output, 96), expected, label + ': all 16 literal RGBA pixels and guards');
    observations.push({label, rows, rgba:Array.from(read(output + 16, 64))});
  }
  function triangle(z, color) {
    api('glColor4f', ...color.map(f)); api('glBegin', 4);
    for (const [x,y] of [[-1,-1],[.875,-1],[-1,.875]]) api('glVertex3f', f(x), f(y), f(z));
    api('glEnd');
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Viewport attrib'), 0x10000000,
      0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glPushAttrib', 0x800);
    api('glViewport', 1, 0, 2, 3); api('glDepthRange', ...doubles(.25,.5));
    api('glPopAttrib'); error();
    state([0,0,4,4], [0,1], 'default viewport validity restored');
    api('glViewport', 1, 1, 2, 2); api('glDepthRange', ...doubles(.125, .375));
    api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405); api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    api('glEnable', 0xb71); api('glDepthFunc', 0x201); api('glDepthMask', 1);
    api('glClearColor', 0, 0, 0, f(1)); api('glClearDepth', ...doubles(.5)); api('glClear', 0x4100);
    state([1,1,2,2], [.125,.375], 'before push');
    triangle(0, [0,1,0,1]);
    image(['KKKK','KGKK','KKKK','KKKK'], 'pre-push oracle control');
    api('glClear', 0x4100);
    api('glPushAttrib', 0x800);
    api('glViewport', 0, 0, 4, 4); api('glDepthRange', ...doubles(.75,1));
    state([0,0,4,4], [.75,1], 'mutation landed');
    api('glPopAttrib'); error();
    for (const [name,pname,count,size] of [['glGetIntegerv',0xba2,4,4],['glGetDoublev',0xb70,2,8]]) {
      put(query, Buffer.alloc(64, 0xa7)); api(name,pname,query+16);
      const bytes=read(query,64);
      assert.deepEqual(bytes.subarray(0,16),Buffer.alloc(16,0xa7));
      assert.deepEqual(bytes.subarray(16+count*size),Buffer.alloc(48-count*size,0xa7));
      console.log(JSON.stringify({postPop:pname,values:Array.from({length:count},(_,i)=>bytes[size===4?'readInt32LE':'readDoubleLE'](16+i*size))}));
    }
    // z=0 maps to .25 after restoration and .875 if the changed range leaks.
    // Only the restored range passes LESS against clear depth .5. The tiny
    // triangle covers one pixel in the restored offset 2x2 viewport.
    triangle(0, [0,1,0,1]);
    image(['KKKK','KGKK','KKKK','KKKK'], 'restored viewport and depth range');
    state([1,1,2,2], [.125,.375], 'after pop');
    api('glRasterPos3f', f(0), f(0), f(0)); error();
    put(query, Buffer.alloc(64, 0xa7)); api('glGetFloatv', 0xb07, query + 16);
    const raster = Buffer.alloc(64, 0xa7);
    [2,2,.25,1].forEach((value,i) => raster.writeFloatLE(value, 16 + i*4));
    assert.deepEqual(read(query,64), raster, 'raster-position uses restored range and viewport');
    // Both levels carry distinct values. The inner pop must restore B;
    // the outer pop must restore A, rather than replay the latest snapshot.
    api('glPushAttrib', 0x800);
    api('glViewport', 0, 0, 4, 4); api('glDepthRange', ...doubles(.75,1));
    api('glPushAttrib', 0x800);
    api('glViewport', 2, 0, 2, 2); api('glDepthRange', ...doubles(.25,.5));
    api('glPopAttrib'); error(); state([0,0,4,4], [.75,1], 'inner pop');
    api('glPopAttrib'); error(); state([1,1,2,2], [.125,.375], 'outer pop');
    // The depth buffer and empty masks do not own viewport or depth range.
    for (const mask of [0x100, 0]) {
      api('glPushAttrib', mask);
      api('glViewport', 0, 0, 4, 4); api('glDepthRange', ...doubles(.75,1));
      api('glPopAttrib'); error(); state([0,0,4,4], [.75,1], 'unrelated mask ' + mask);
      api('glViewport', 1, 1, 2, 2); api('glDepthRange', ...doubles(.125,.375));
    }
    // VIEWPORT_BIT must leave depth-test state changed; an inner depth-group
    // pop restores its own state while preserving the newest viewport/range.
    api('glPushAttrib', 0x800);
    api('glDisable', 0xb71);
    api('glPushAttrib', 0x100);
    api('glEnable', 0xb71); api('glViewport', 0,0,4,4); api('glDepthRange', ...doubles(.75,1));
    api('glPopAttrib'); error(); assert.equal(api('glIsEnabled', 0xb71), 0);
    state([0,0,4,4], [.75,1], 'mixed inner depth mask');
    api('glPopAttrib'); error(); assert.equal(api('glIsEnabled', 0xb71), 0);
    state([1,1,2,2], [.125,.375], 'mixed outer viewport mask');
    api('glEnable', 0xb71); api('glClear', 0x4100);
    triangle(0, [0,1,0,1]);
    image(['KKKK','KGKK','KKKK','KKKK'], 'nested and selective restoration');
    // Delete a context with an outstanding frame through the existing public
    // teardown, exercising the unchanged linked-frame reclamation path.
    api('glPushAttrib', 0x800); error();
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
  console.log('PASS viewport/depth-range attrib restoration ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
