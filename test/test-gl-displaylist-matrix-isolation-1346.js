'use strict';
// Windows 98 emulator compatibility: one public compile-only texture-matrix display list.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ownedGlCall } = require('./helpers/gl-owned-host');
const apis = require('../src/api_table.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('module sha256', sha(wasm));
  let memory;
  const h = await bootRenderHarness({ fonts: 'none', width: 4, height: 4,
    prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: { gpu_gl_call: ownedGlCall(() => memory, { gps: 0 }) } });
  memory = h.memory;
  const e = h.exports, pe = makeFixture(), allocations = [], inputs = [];
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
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
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, v] of Object.entries(saved)) e['set_' + reg](v);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const out = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(out && !out.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(read(stackArea, 4096), expected, 'full caller stack and guards');
    for (const [reg, v] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, v, reg);
    for (const {p, expected: b} of inputs) assert.deepEqual(read(p, b.length), b, 'full input/code and guards');
    assert.equal(e.guest_span_cursor_bytes(), 0); calls++;
    return e.get_eax() >>> 0;
  }
  const libraries = [], cache = new Map(); let gl = 0, user = 0, hwnd = 0, dc = 0, context = 0, texture = 0, list = 0;
  function api(name, ...args) {
    if (!cache.has(name)) {
      const p = invoke(r(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); assert.equal(r(p + 4), apis.find(a => a.name === name).id, 'public export identity');
      cache.set(name, p);
    }
    return invoke(cache.get(name), args);
  }
  const f = x => new Uint32Array(new Float32Array([x]).buffer)[0];
  const output = alloc(96), query = alloc(36), matrixOut = alloc(96), observations = [];
  function matrix(tx, ty, label) {
    put(matrixOut, Buffer.alloc(96, 0xa7)); api('glGetFloatv', 0xba8, matrixOut + 16);
    const expected = Buffer.alloc(96, 0xa7);
    [1,0,0,0,0,1,0,0,0,0,1,0,tx,ty,0,1].forEach((v,i) => expected.writeFloatLE(v,16+4*i));
    assert.deepEqual(read(matrixOut,96), expected, label + ': full matrix output and guards');
  }
  function queryInt(pname, value) {
    put(query, Buffer.alloc(36, 0xa7)); api('glGetIntegerv', pname, query + 16);
    const expected = Buffer.alloc(36, 0xa7); expected.writeInt32LE(value, 16);
    assert.deepEqual(read(query, 36), expected, 'full integer output and guards');
  }
  const error = () => assert.equal(api('glGetError'), 0);
  const colors = {R:[211,31,53,255], G:[47,193,79,255], B:[61,83,229,255], Y:[239,173,23,255], K:[0,0,0,255]};
  function quad() {
    api('glBegin', 7);
    for (const [x,y,s,t] of [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]]) {
      api('glTexCoord2f', f(s), f(t)); api('glVertex2f', f(x), f(y));
    }
    api('glEnd');
  }
  function pixels(rows, label) {
    api('glFinish');
    put(output, Buffer.alloc(96, 0xa7));
    api('glReadPixels', 0, 0, 4, 4, 0x1908, 0x1401, output + 16); error();
    const expected = Buffer.alloc(96, 0xa7);
    expected.set(rows.flatMap(row => [...row].flatMap(c => colors[c])), 16);
    assert.deepEqual(read(output, 96), expected, label + ': all 16 literal RGBA pixels and all guards');
    observations.push({label, rows, rgba: Array.from(read(output + 16, 64))});
  }
  try {
    gl = invoke(r(iat('LoadLibraryA')), [str('opengl32.dll')]); assert(gl); libraries.push(gl);
    user = invoke(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('List matrix isolation'), 0x10000000,
      0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    dc = api('GetDC', hwnd); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glViewport', 0, 0, 4, 4); api('glDrawBuffer', 0x405); api('glReadBuffer', 0x405);
    api('glPixelStorei', 0xcf5, 1); api('glPixelStorei', 0xd05, 1);
    for (const mode of [0x1700,0x1701,0x1702]) { api('glMatrixMode', mode); api('glLoadIdentity'); }
    put(query, Buffer.alloc(36, 0xa7)); api('glGenTextures', 1, query + 16); texture = r(query + 16); assert(texture);
    const generated = Buffer.alloc(36, 0xa7); generated.writeUInt32LE(texture, 16);
    assert.deepEqual(read(query, 36), generated, 'full texture-name output guards');
    api('glBindTexture', 0xde1, texture);
    for (const [p,v] of [[0x2800,0x2600],[0x2801,0x2600],[0x2802,0x2901],[0x2803,0x2901]]) api('glTexParameteri', 0xde1, p, v);
    const texels = input(Buffer.from([...colors.R,...colors.G,...colors.B,...colors.Y]));
    api('glTexImage2D', 0xde1, 0, 0x1908, 2, 2, 0, 0x1908, 0x1401, texels);
    api('glTexEnvi', 0x2300, 0x2200, 0x1e01); api('glEnable', 0xde1);
    api('glClearColor', 0, 0, 0, f(1)); error(); queryInt(0xba5, 1);
    // Compile while the caller has T(0,.5). Queries remain immediate.
    api('glTranslatef', 0, f(.5), 0); matrix(0,.5,'definition caller');
    api('glClear', 0x4000);
    list = api('glGenLists', 1); assert(list);
    api('glNewList', list, 0x1300);
    api('glPushMatrix'); queryInt(0xba5, 1);
    api('glLoadIdentity'); api('glTranslatef', f(.5), 0, 0);
    matrix(0,.5,'compile change does not leak');
    quad();
    pixels(['KKKK','KKKK','KKKK','KKKK'], 'compile draw does not execute');
    api('glPopMatrix'); api('glEndList');
    assert.equal(api('glIsList', list), 1); error();
    queryInt(0xba5, 1); matrix(0,.5,'compile completion preserves caller');
    // Change the caller after definition: replay must save this new matrix.
    api('glTranslatef', f(.5), 0, 0); matrix(.5,.5,'execution caller');
    api('glCallList', list);
    pixels(['GGRR','GGRR','YYBB','YYBB'], 'list executes changed texture matrix');
    queryInt(0xba5, 1); matrix(.5,.5,'list pop restores execution caller');
    api('glClear', 0x4000); quad();
    pixels(['YYBB','YYBB','GGRR','GGRR'], 'following draw uses restored caller');

  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (context) {
      if (list) clean(() => { api('glDeleteLists', list, 1); assert.equal(api('glIsList', list), 0); error(); });
      if (texture) clean(() => { const names = input(Buffer.from(new Uint32Array([texture]).buffer));
        api('glDeleteTextures', 1, names); assert.equal(api('glIsTexture', texture), 0); error(); });
      clean(() => assert.equal(api('wglMakeCurrent', 0, 0), 1));
      clean(() => assert.equal(api('wglDeleteContext', context), 1));
    }
    if (dc) clean(() => assert.equal(api('ReleaseDC', hwnd, dc), 1));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(invoke(r(iat('FreeLibrary')), [library]), 1));
    clean(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    clean(() => assert.equal(e.guest_span_overflow_count(), 0));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'public object/guest allocation cleanup');
    console.log('cleanup PASS list/texture/context/DC/window/DLLs/guest allocations');
  }
  console.log('PASS compile-only texture matrix display-list isolation ' + JSON.stringify({
    moduleSHA256:sha(wasm), fixturePESHA256:sha(pe), calls, observations, resourcesClosed:true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
