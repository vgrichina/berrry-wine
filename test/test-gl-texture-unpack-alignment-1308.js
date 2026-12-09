'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ownedGlCall, ownedWindow } = require('./helpers/gl-owned-host');

// One legal GL1.1 odd-width image (1x2), then a 1x2 subimage in a 2x2 image.
// The same eight source bytes distinguish tight rows from default padding.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  let memory;
  const h = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: { gpu_gl_call: ownedGlCall(() => memory, { gps: 0 }) } });
  memory = h.memory;
  const e = h.exports, pe = makeFixture(), allocations = [];
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stackArea = alloc(4096), stack = stackArea + 2048, sentinel = alloc(64);
  put(sentinel, Buffer.alloc(64, 0x79));
  let calls = 0;
  function invoke(entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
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
        assert.equal(e.get_yield_reason(), 5);
        const out = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(out && !out.terminal);
      }
    }
    assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.deepEqual(read(stackArea, 4096), expected, 'full stack ABI guards');
    assert.deepEqual(read(sentinel, 64), Buffer.alloc(64, 0x79));
    for (const [reg, v] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, v);
    assert.equal(e.guest_span_cursor_bytes(), 0); calls++;
    return e.get_eax() >>> 0;
  }
  const load = name => invoke(e.guest_read32(iat('LoadLibraryA')), [str(name)]);
  const gl = load('opengl32.dll'), user = load('user32.dll'); assert(gl && user);
  const cache = new Map();
  function api(name, ...args) {
    if (!cache.has(name)) {
      const p = invoke(e.guest_read32(iat('GetProcAddress')), [/^(gl|wgl)/.test(name) ? gl : user, str(name)]);
      assert(p, name); cache.set(name, p);
    }
    return invoke(cache.get(name), args);
  }
  ownedWindow(e, 42, 8, 8);
  let dc = 0, context = 0;
  const input = alloc(24), output = alloc(48), query = alloc(20), names = alloc(4);
  const authored = Buffer.from([0xa7,0xa7,0xa7,0xa7,0xa7,0xa7,0xa7,0xa7,
    11,23,37,41,53,67,79,83,0xa7,0xa7,0xa7,0xa7,0xa7,0xa7,0xa7,0xa7]);
  const error = () => assert.equal(api('glGetError'), 0);
  function image(want, label) {
    put(output, Buffer.alloc(48, 0xa7));
    api('glGetTexImage', 0xde1, 0, 0x1908, 0x1401, output + 8); error();
    const expected = Buffer.alloc(48, 0xa7); expected.set(want, 8);
    assert.deepEqual(read(output, 48), expected, label + ' full output and guards');
    assert.deepEqual(read(input, 24), authored, label + ' full source and guards');
    console.log(label, JSON.stringify(want));
  }
  try {
    dc = api('GetDC', 42); assert(dc);
    context = api('wglCreateContext', dc); assert(context);
    assert.equal(api('wglMakeCurrent', dc, context), 1);
    api('glBindTexture', 0xde1, 1308);
    put(input, authored); put(query, Buffer.alloc(20, 0xa7));
    api('glGetIntegerv', 0xcf5, query + 8);
    const q = Buffer.alloc(20, 0xa7); q.writeInt32LE(4, 8);
    assert.deepEqual(read(query, 20), q, 'default unpack alignment and full query guards');
    api('glTexImage2D', 0xde1, 0, 0x1908, 1, 2, 0, 0x1907, 0x1401, input + 8); error();
    image([11,23,37,255,53,67,79,255], 'default4 image');
    api('glPixelStorei', 0xcf5, 1); error();
    api('glTexImage2D', 0xde1, 0, 0x1908, 1, 2, 0, 0x1907, 0x1401, input + 8); error();
    image([11,23,37,255,41,53,67,255], 'alignment1 image');
    api('glTexImage2D', 0xde1, 0, 0x1908, 2, 2, 0, 0x1908, 0x1401, 0); error();
    api('glTexSubImage2D', 0xde1, 0, 1, 0, 1, 2, 0x1907, 0x1401, input + 8); error();
    image([0,0,0,0,11,23,37,255,0,0,0,0,41,53,67,255], 'alignment1 subimage');
    api('glPixelStorei', 0xcf5, 4); error();
    api('glTexSubImage2D', 0xde1, 0, 1, 0, 1, 2, 0x1907, 0x1401, input + 8); error();
    image([0,0,0,0,11,23,37,255,0,0,0,0,53,67,79,255], 'alignment4 subimage');
  } finally {
    if (context) {
      e.guest_write32(names, 1308); api('glDeleteTextures', 1, names);
      assert.equal(api('wglMakeCurrent', 0, 0), 1);
      assert.equal(api('wglDeleteContext', context), 1);
    }
    if (dc) assert.equal(api('ReleaseDC', 42, dc), 1);
    for (const dll of [gl, user]) assert.equal(invoke(e.guest_read32(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls }));
  }
  console.log('PASS literal odd RGB row and subimage alignment consequences');
}
main().catch(e => { console.error(e.stack || e); process.exitCode = 1; });
