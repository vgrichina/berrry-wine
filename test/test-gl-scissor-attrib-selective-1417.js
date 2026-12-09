'use strict';
// Windows 98 emulator compatibility: selective GL_SCISSOR_BIT restores box
// and enable, while the changed viewport remains live. Public x86 calls only.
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
  const h = await bootRenderHarness({fonts:'none', width:5, height:4,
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
  const output = alloc(112), query = alloc(48), observations = [];
  const error = () => assert.equal(api('glGetError'), 0);
  function state(box, enabled, viewport) {
    assert.equal(api('glIsEnabled', 0xc11), enabled, 'scissor enable');
    put(query, Buffer.alloc(48, 0xa7)); api('glGetIntegerv', 0xc10, query + 16);
    const expected = Buffer.alloc(48, 0xa7);
    box.forEach((v,i) => expected.writeInt32LE(v, 16 + i*4));
    assert.deepEqual(read(query, 48), expected, 'complete scissor box output and guards');
    put(query, Buffer.alloc(48, 0xa7)); api('glGetIntegerv', 0xba2, query + 16);
    const vp = Buffer.alloc(48, 0xa7);
    viewport.forEach((v,i) => vp.writeInt32LE(v, 16 + i*4));
    assert.deepEqual(read(query, 48), vp, 'complete viewport output and guards');
    error();
  }
  const colors = {B:[0,0,255,255], R:[255,0,0,255], G:[0,255,0,255],
    Y:[255,255,0,255], C:[0,255,255,255]};
  function image(rows, label) {
    assert.equal(rows.length, 4); rows.forEach(row => assert.equal(row.length, 5));
    api('glFinish'); put(output, Buffer.alloc(112, 0xa7));
    api('glReadPixels', 0, 0, 5, 4, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(112, 0xa7);
    expected.set(rows.flatMap(row => [...row].flatMap(c => colors[c])), 16);
    assert.deepEqual(read(output, 112), expected, label + ': all 20 literal RGBA pixels and guards');
    observations.push({label, rows, rgba:Array.from(read(output + 16, 80))});
  }
  function clear(color) { api('glClearColor', ...color.map(f)); api('glClear', 0x4000); }
  function draw(color) {
    api('glColor4f', ...color.map(f)); api('glBegin', 4);
    for (const [x,y] of [[-1,-1],[3,-1],[-1,3]]) api('glVertex3f', f(x), f(y), 0);
    api('glEnd');
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('Selective scissor attributes'), 0x10000000,
      0, 0, 5, 4, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 5, 4); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    clear([0,0,1,1]);
    // Literal rows follow glReadPixels bottom-to-top. The oversized triangle
    // covers each viewport pixel without an internal diagonal or edge tie.
    const A = [1,0,3,2], B = [0,2,2,2], V = [1,1,3,2], W = [0,0,2,3];
    api('glScissor', ...A); api('glEnable', 0xc11); state(A, 1, [0,0,5,4]);
    api('glPushAttrib', 0x80000); error();
    api('glScissor', ...B); api('glDisable', 0xc11); api('glViewport', ...V); state(B, 0, V);
    clear([1,0,0,1]); image(['RRRRR','RRRRR','RRRRR','RRRRR'], 'mutated disabled clear');
    draw([0,1,0,1]); image(['RRRRR','RGGGR','RGGGR','RRRRR'], 'mutated disabled triangle in V');
    api('glPopAttrib'); state(A, 1, V);
    clear([1,1,0,1]); image(['RYYYR','RYYYR','RGGGR','RRRRR'], 'restored A enabled clear ignores V');
    draw([0,1,1,1]); image(['RYYYR','RCCCR','RGGGR','RRRRR'], 'restored A triangle intersects retained V');

    // Reverse the enable direction. A pop that always enables would pass the
    // first half; one that restores unrelated viewport would fail both draws.
    api('glScissor', ...B); api('glDisable', 0xc11); state(B, 0, V);
    api('glPushAttrib', 0x80000); error();
    api('glScissor', ...A); api('glEnable', 0xc11); api('glViewport', ...W); state(A, 1, W);
    clear([0,0,1,1]); image(['RBBBR','RBBBR','RGGGR','RRRRR'], 'reverse mutated A clear');
    draw([0,1,0,1]); image(['RGBBR','RGBBR','RGGGR','RRRRR'], 'reverse mutated A triangle in W');
    api('glPopAttrib'); state(B, 0, W);
    clear([1,0,0,1]); image(['RRRRR','RRRRR','RRRRR','RRRRR'], 'restored B disabled clear');
    draw([0,1,1,1]); image(['CCRRR','CCRRR','CCRRR','RRRRR'], 'restored B disabled triangle retains W');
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
  console.log('PASS selective scissor attributes ' + JSON.stringify({moduleSHA256, calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
