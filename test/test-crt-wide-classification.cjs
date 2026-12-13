'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');
const { ThreadManager } = require('../lib/thread-manager');
const table = require('../src/api_table.json');

// Authored inputs only. Microsoft is/isw documentation defines the six
// standard spaces, the WCHAR/wint_t domain and mask unions. Numeric mask ABI:
// microsoft/win32metadata, ucrt/corecrt_wctype.h. These are contract checks,
// NOT a Windows98 reference or a modern Unicode White_Space oracle.
// The existing bounded ctype1_unicode_flags provider supplies the letter and
// control examples. BMP space fallbacks below are explicitly unqualified for
// historical parity; they detect low-byte aliasing within this bounded model.
const rows = [
  [0, 0x20], [8, 0x20], [9, 0x28], [10, 0x28], [11, 0x28],
  [12, 0x28], [13, 0x28], [14, 0x20], [31, 0x20], [32, 0x48],
  [33, 0x10], [47, 0x10], [48, 0x84], [57, 0x84], [58, 0x10],
  [65, 0x181], [70, 0x181], [71, 0x101], [90, 0x101],
  [97, 0x182], [102, 0x182], [103, 0x102], [122, 0x102],
  [127, 0x20], [0x80, 0x20], [0x8a, 0x20], [0x9f, 0x20],
  [0xc0, 0x101], [0xe9, 0x102], [0xff, 0x102],
  [0x152, 0x101], [0x153, 0x102], [0x160, 0x101], [0x161, 0x102],
  [0x178, 0x101], [0x17d, 0x101], [0x17e, 0x102],
  // Full code units: these must not inherit ASCII SPACE/TAB/A/0/DEL.
  [0x120, 0], [0x109, 0], [0x141, 0], [0x130, 0], [0x17f, 0],
  [0x4e20, 0], [0xd820, 0], [0xdc09, 0],
  // Implementation-defined spaces, bounded-provider fallback ONLY.
  [0xa0, 0], [0x1680, 0], [0x2000, 0], [0x2009, 0], [0x2028, 0],
  [0x2029, 0], [0x202f, 0], [0x205f, 0], [0x3000, 0],
  [0xffff, 0], [-1, 0],
  // Deterministic emulator guard, no defined C/Windows parity claimed.
  [0x10020, 0], [0x10041, 0], [-2, 0],
];
const masks = [0, 1, 2, 4, 8, 0x10, 0x20, 0x40, 0x80, 0x100,
  0x103, 0x107, 0x117, 0x157, 0x28, 0xffff, 0x8000];
const crt = [['iswspace', 1], ['iswctype', 2], ['_iswctype', 2],
  ['_errno', 0], ['isspace', 1], ['_isctype', 2], ['_pctype', 0]];
const win = [['LoadLibraryA', 1], ['GetProcAddress', 2], ['SetLastError', 1],
  ['GetLastError', 0], ['SetThreadLocale', 1], ['GetThreadLocale', 0]];

// Real PE imports and public x86 caller wrappers. DLL mode exports those
// same wrappers in an ordinary EAT, so resolution is tested through the
// production loader and imported GetProcAddress without modifying GPA.
function makePe(specs = crt, base = 0x400000, dll = false) {
  const b = Buffer.alloc(0x2200), opt = 0x98, section = opt + 0xe0;
  const raw = rva => rva - 0x1000 + 0x200;
  const u16 = (p, v) => b.writeUInt16LE(v, p);
  const u32 = (p, v) => b.writeUInt32LE(v >>> 0, p);
  u16(0, 0x5a4d); u32(60, 0x80); u32(0x80, 0x4550);
  u16(0x84, 0x14c); u16(0x86, 1); u16(0x94, 0xe0); u16(0x96, dll ? 0x210e : 0x10e);
  u16(opt, 0x10b); u32(opt + 16, dll ? 0 : 0x1000); u32(opt + 28, base);
  u32(opt + 32, 0x1000); u32(opt + 36, 0x200); u32(opt + 56, 0x3000);
  u32(opt + 60, 0x200); u16(opt + 68, 3); u32(opt + 92, 16);
  b.write('.text', section); u32(section + 8, 0x2000); u32(section + 12, 0x1000);
  u32(section + 16, 0x2000); u32(section + 20, 0x200); u32(section + 36, 0xe0000060);
  const all = [...specs.map(([name, nargs]) => ({ name, nargs, cdecl: true })),
    ...win.map(([name, nargs]) => ({ name, nargs, cdecl: false }))];
  u32(opt + 104, 0x1800); u32(opt + 108, 60);
  for (const [i, start, name] of [[0, 0, 'MSVCRT.dll'], [1, specs.length, 'KERNEL32.dll']]) {
    const d = raw(0x1800 + i * 20);
    u32(d, 0x1900 + start * 4); u32(d + 12, 0x1880 + i * 32);
    u32(d + 16, 0x1980 + start * 4); b.write(name + '\0', raw(0x1880 + i * 32));
  }
  // Separate null terminators between descriptor ranges.
  let cursor = 0x1a00;
  all.forEach((s, i) => {
    const slot = i < specs.length ? i : i + 1;
    s.iat = base + 0x1980 + slot * 4; s.entry = base + 0x1000 + i * 32;
    u32(raw(0x1900 + slot * 4), cursor); u32(raw(0x1980 + slot * 4), cursor);
    b.write(s.name + '\0', raw(cursor + 2)); cursor += s.name.length + 3;
    const code = [];
    for (let j = 0; j < s.nargs; j++) code.push(0xff, 0x74, 0x24, s.nargs * 4);
    code.push(0xff, 0x15, s.iat & 255, s.iat >>> 8 & 255, s.iat >>> 16 & 255, s.iat >>> 24);
    if (s.cdecl && s.nargs) code.push(0x8d, 0x64, 0x24, s.nargs * 4);
    code.push(0xc3); b.set(code, raw(s.entry - base));
  });
  // Fix the second descriptor to skip the first terminator.
  u32(raw(0x1814), 0x1900 + (specs.length + 1) * 4);
  u32(raw(0x1824), 0x1980 + (specs.length + 1) * 4);
  if (dll) {
    u32(opt + 96, 0x1400); u32(opt + 100, 0x300);
    for (const [off, value] of [[12, 0x1480], [16, 1], [20, specs.length],
      [24, specs.length], [28, 0x1500], [32, 0x1540], [36, 0x1580]]) u32(raw(0x1400 + off), value);
    b.write('wide-fixture.dll\0', raw(0x1480));
    specs.forEach(([name], i) => {
      u32(raw(0x1500) + i * 4, 0x1000 + i * 32);
      u32(raw(0x1540) + i * 4, 0x1600 + i * 32); u16(raw(0x1580) + i * 2, i);
      b.write(name + '\0', raw(0x1600 + i * 32));
    });
  }
  return { bytes: b, entries: Object.fromEntries(all.map(s => [s.name, s])) };
}

function imports(memory) {
  const ctx = { exports: null, getMemory: () => memory.buffer };
  const { host } = createHostImports(ctx);
  let manager;
  const authority = () => {
    if (!manager) {
      manager = new ThreadManager(null, memory, { exports: ctx.exports }, () => ({ host: {} }), {});
      // Authority records for independently instantiated test threads; no
      // scheduler, native process, or OS-thread suspension is exercised.
      for (let tid = 2; tid <= 16; tid++) manager.threads.set(0xe1000 + tid,
        { tid: tid - 1, locale: 0x409, state: 'active' });
    }
    return manager;
  };
  Object.assign(host, { memory, log: () => {}, log_i32: () => {}, exit: () => {},
    get_thread_locale: tid => authority().getThreadLocale(tid),
    set_thread_locale: (locale, tid) => authority().setThreadLocale(locale, tid),
    crash_unimplemented: p => {
      const m = new Uint8Array(memory.buffer); let name = '';
      while (m[p]) name += String.fromCharCode(m[p++]);
      throw Error('UNIMPLEMENTED API: ' + name);
    } });
  return { ctx, host };
}

function caller(e, entries) {
  const stack = e.guest_alloc(256) >>> 0, text = e.guest_alloc(128) >>> 0;
  assert(stack && text);
  const str = s => { Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(text + i, v)); return text; };
  function call(name, args) {
    const entry = entries[name]; assert.equal(args.length, entry.nargs);
    const sp = stack + 64;
    for (let i = 0; i < 64; i++) e.guest_write32(stack + i * 4, 0x6d6d6d6d);
    e.guest_write32(sp, 0); args.forEach((v, i) => e.guest_write32(sp + 4 + i * 4, v));
    const regs = ['ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi'];
    regs.forEach((r, i) => e['set_' + r](0x12345000 + i * 0x101));
    e.set_eax(0x76543210); e.clear_yield(); e.set_esp(sp); e.set_eip(entry.entry);
    const tid = e.get_current_thread_id();
    e.run(10000);
    assert.equal(e.get_eip(), 0, name + ' x86 return');
    assert.equal(e.get_esp(), sp + 4, name + ' caller/cdecl cleanup');
    assert.equal(e.get_current_thread_id(), tid, 'actual TID preserved');
    regs.forEach((r, i) => assert.equal(e['get_' + r](), 0x12345000 + i * 0x101, name + ' ' + r));
    args.forEach((v, i) => assert.equal(e.guest_read32(sp + 4 + i * 4) >>> 0, v >>> 0, name + ' args'));
    assert.equal(e.guest_read32(stack), 0x6d6d6d6d, 'lower stack guard');
    assert.equal(e.guest_read32(stack + 252), 0x6d6d6d6d, 'upper stack guard');
    return e.get_eax() | 0;
  }
  return { call, str };
}

function matrix(e, entries) {
  const { call, str } = caller(e, entries), errno = call('_errno', []) >>> 0;
  e.guest_write32(errno, 0x12345678);
  let calls = 0;
  // The emulator has no absent-MSVCRT LoadLibrary facade. Its ordinary
  // name-dispatch fallback is distinct from the real DLL EAT checked below.
  const module = e.get_image_base() >>> 0;
  for (const name of ['iswspace', 'iswctype', '_iswctype']) {
    const resolved = call('GetProcAddress', [module, str(name)]) >>> 0;
    assert(resolved, name + ' public module export resolution');
    assert.equal(e.guest_read32(resolved + 4), table.find(r => r.name === name).id, name + ' resolved dispatch');
  }
  // Thread locale is the supported public locale API. No authentic setlocale
  // implementation is loaded or simulated, and CRT locale changes are not
  // claimed by these thread-locale checks.
  for (const locale of [0x409, 0x407, 0x419, 0x400]) {
    assert.equal(call('SetThreadLocale', [locale]), 1);
    assert.equal(call('GetThreadLocale', []) >>> 0, locale === 0x400 ? 0x409 : locale);
    for (let repeat = 0; repeat < 2; repeat++) for (const [ch, flags] of rows) {
      call('SetLastError', [0x23456789]);
      assert.equal(call('iswspace', [ch]), flags & 8, `iswspace U${ch.toString(16)}`); calls++;
      for (const name of ['iswctype', '_iswctype']) for (const mask of masks) {
        assert.equal(call(name, [ch, mask]), flags & mask, `${name} U${ch.toString(16)} mask ${mask}`); calls++;
      }
      assert.equal(call('GetLastError', []), 0x23456789, 'LastError preserved');
      assert.equal(e.guest_read32(errno), 0x12345678, 'errno preserved');
    }
  }
  // Existing narrow contracts, including byte-indexed CRT table, stay intact.
  for (const [ch, expected] of [[9, 1], [11, 1], [12, 1], [32, 1], [65, 0]])
    assert.equal(call('isspace', [ch]), expected);
  assert.equal(call('_isctype', [65, 0x181]), 0x181);
  const pctype = call('_pctype', []) >>> 0;
  assert.equal(e.guest_read8(pctype + (65 + 1) * 2), 0x81);
  return { tid: e.get_current_thread_id(), calls };
}

async function run({ transform, baseline = null, workers = true, onCompiled } = {}) {
  const hash = value => createHash('sha256').update(value).digest('hex');
  const sources = [];
  const binary = compileSrcWasm((file, source) => {
    const changed = transform ? transform(file, source) : source;
    const actual = changed === undefined ? source : changed;
    sources.push({ file, sha256: hash(actual) }); return actual;
  });
  const moduleSha256 = hash(binary), module = await WebAssembly.compile(binary);
  if (onCompiled) onCompiled({ binary, moduleSha256, sources });
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const { ctx, host } = imports(memory), instance = await WebAssembly.instantiate(module, { host });
  const e = ctx.exports = instance.exports;
  const specs = baseline === 'missing' ? [['iswspace', 1]] : baseline === 'zero' ? [['iswctype', 2]] : crt;
  const fixture = makePe(specs); new Uint8Array(memory.buffer).set(fixture.bytes, e.get_staging());
  assert.equal(e.load_pe(fixture.bytes.length) >>> 0, 0x401000, 'checked public CRT PE load');
  e.set_api_log(0);
  if (baseline) {
    const { call } = caller(e, fixture.entries);
    if (baseline === 'missing') assert.throws(() => call('iswspace', [32]), /UNIMPLEMENTED API: iswspace/);
    else {
      const observed = [call('iswctype', [32, 8]), call('iswctype', [65, 0x103]), call('iswctype', [48, 4])];
      assert.deepEqual(observed, [0, 0, 0]); console.log({ observed, required: [8, 0x101, 4] });
    }
    console.log('PASS reproduced baseline ' + baseline); return;
  }
  for (const [name, nargs] of crt) {
    const row = table.find(r => r.name === name); assert(row, name + ' registration');
    assert.equal(row.nargs, nargs); assert.equal(row.convention, 'cdecl');
    assert.equal(e.guest_read32(e.guest_read32(fixture.entries[name].iat) + 4), row.id, name + ' public IAT dispatch');
  }
  const results = [matrix(e, fixture.entries)];
  const dllBase = e.get_next_dll_addr() >>> 0;
  const dll = makePe(crt, dllBase, true);
  new Uint8Array(memory.buffer).set(dll.bytes, e.get_staging());
  assert.equal(e.load_dll(dll.bytes.length, dllBase), 0, 'authored CRT caller DLL loads');
  e.mark_dll_initialized(dllBase);
  const { call, str } = caller(e, fixture.entries);
  assert.equal(call('LoadLibraryA', [str('wide-fixture.dll')]) >>> 0, dllBase, 'public authored DLL module lookup');
  for (const [name] of crt) {
    const entry = call('GetProcAddress', [dllBase, str(name)]) >>> 0;
    assert.equal(entry, dll.entries[name].entry, name + ' public authored DLL EAT');
  }
  results.push(matrix(e, dll.entries));
  const meta = [e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(),
    e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()];
  for (let tid = 2; tid <= 16; tid++) {
    const child = imports(memory), inst = await WebAssembly.instantiate(module, { host: child.host });
    const t = child.ctx.exports = inst.exports;
    t.init_thread(tid - 1, ...meta); t.set_api_log(0);
    assert.equal(t.get_current_thread_id(), tid, 'real init_thread identity');
    results.push(matrix(t, fixture.entries));
  }
  if (workers) {
    const w = new Worker(__filename, { workerData: { module, memory, meta, entries: fixture.entries } });
    const exited = new Promise((resolve, reject) => {
      w.once('exit', code => code === 0 ? resolve() : reject(Error('Worker exit ' + code)));
      w.once('error', reject);
    });
    try {
      results.push(await new Promise((resolve, reject) => {
        w.once('message', value => value.error ? reject(Error(value.error)) : resolve(value));
        w.once('error', reject); w.once('exit', code => { if (code) reject(Error('Worker exit ' + code)); });
      }));
      await exited;
    } finally { await w.terminate(); }
  }
  console.log(JSON.stringify({ moduleSha256, sourceManifestSha256: hash(JSON.stringify(sources)), dllBase,
    results, calls: results.reduce((n, r) => n + r.calls, 0),
    historicalBmpSpaceParity: 'UNQUALIFIED; bounded-provider fallbacks only' }));
  console.log('PASS authored public CRT imports/exports, masks, WCHAR domain, cdecl, errno/LastError, TIDs 1..16');
}

if (!isMainThread) {
  (async () => {
    const { ctx, host } = imports(workerData.memory);
    const instance = await WebAssembly.instantiate(workerData.module, { host });
    const e = ctx.exports = instance.exports;
    e.init_thread(15, ...workerData.meta); e.set_api_log(0);
    parentPort.postMessage({ ...matrix(e, workerData.entries), transport: 'node Worker shared memory/module' });
    parentPort.close();
  })().catch(error => { parentPort.postMessage({ error: error.stack }); parentPort.close(); });
} else if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { run, makePe, rows, masks };
