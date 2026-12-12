'use strict';
// Authored public PE32 calls: Win98 guest API/memory compatibility only.
// Only public SetEnvironmentVariable installs authored ASCII fixtures; no host environment access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const names = ['ExpandEnvironmentStringsA', 'ExpandEnvironmentStringsW'];
const stats = { queries: 0, checks: 0, failures: 0, exceptions: 0, expectedExceptions: 0, failed: {}, scenarios: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    const tag = stats.current?.label || label; stats.scenarios[tag] = (stats.scenarios[tag] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...names, 'SetEnvironmentVariableA', 'SetEnvironmentVariableW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'GetEnvironmentVariableA', 'GetEnvironmentStringsA', 'FreeEnvironmentStringsA', 'HeapCreate', 'HeapAlloc', 'HeapSize',
  'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [];
  let active = false, transfers = [], lastException = null;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: (op, a, b, c, d) => {
      // Observe actual authority reads/writes; a rejected scalar publishes no bytes.
      const r = systemOperation(op, a, b, c, d);
      if (active && (op === 10 || op === 11)) transfers.push([op, a >>> 0, b, c >>> 0]);
      return r;
    } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(); mem.set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const allocations = [], shared = [], ranges = [], views = [], pages = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  const pc = alloc(256), stackBase = alloc(512), direct = alloc(512), setup = alloc(256);
  const initialized = new Set(), originalEnvironments = new Map(), literal = pid === 4552 ? 'Cfg=7%!' : 'Other9';
  const encoded = (text, wide) => Buffer.from(text + '\0', wide ? 'utf16le' : 'latin1');
  const physical = g => g >>> 24 === 0x80 ? 's' + g : pages.has(g & ~4095)
    ? pages.get(g & ~4095) + (g & 4095) : 0xf0;
  function view(g, n, sharedView = false) {
    if (!sharedView) for (let p = g & ~4095; p < g + n; p += 4096) pages.set(p, e.guest_to_wasm(p) >>> 0);
    const p = sharedView ? g : e.guest_to_wasm(g) >>> 0;
    const v = { g, n, shared: sharedView, p,
      read: () => sharedView ? Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, g + i, 1, 0, 0).value))
        : Buffer.from(mem.subarray(p, p + n)),
      fill: () => sharedView ? put(e, g, Buffer.alloc(n, 0x93)) : mem.fill(0x93, p, p + n) };
    views.push(v); return v;
  }
  view(pc, 256); view(stackBase, 512); view(direct, 512);
  views.push({ g: 0, n: 80, p: 0xe0, read: () => Buffer.from(mem.subarray(0xe0, 0x130)),
    fill: () => mem.fill(0x57, 0xe0, 0x130) });
  function api(t, name, args = [], options = {}) {
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stackBase, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 256 - args.length * 4 - 4);
    options.before?.(code, frame);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stackBase + 256); t.set_eip(pc);
    lastException = null; transfers = []; active = names.includes(name);
    try { for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); }
    catch (error) {
      lastException = error.code || error.message; stats.exceptions++;
      if (!options.exception && !process.argv.includes('--collect-red')) throw error;
    } finally { active = false; }
    if (lastException) {
      eq('exception EAX unchanged', t.get_eax() >>> 0, 0x81234567);
      eq('exception API stack', t.get_esp() >>> 0, stackBase + 256 - args.length * 4 - 4);
    } else {
      eq('finite x86 return', t.get_eip(), 0); eq('synchronous public call', t.get_yield_reason(), 0);
      eq('stdcall', t.get_esp() >>> 0, stackBase + 260);
    }
    if (!options.before) {
      eq('whole call stack', Buffer.from(mem.subarray(physical(stackBase), physical(stackBase) + 512)), frame);
      eq('whole call code', Buffer.from(mem.subarray(physical(pc), physical(pc) + 256)), code);
    }
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert.equal(p >>> 24, 0x80); shared.push(p); return p; };
  const a = sharedAlloc(64), b = sharedAlloc(64); assert.equal(b, a + 64); view(a, 128, true);
  const tiny = Array.from({ length: 8 }, () => sharedAlloc(1));
  for (let i = 1; i < tiny.length; i++) assert.equal(tiny[i], tiny[0] + i * 8);
  view(tiny[0], 64, true); eq('rounded requested HeapSize', api(e, 'HeapSize', [heap, 0, tiny[0]]), 1);
  const base = 0x30000000, spacerGuest = base + 0x800000, alias = base + 0x200000;
  for (const p of [base, spacerGuest, base + 65536, alias]) {
    assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
  }
  assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine ordinary pages');
  view(base + 61440, 4096); view(base + 65536, 4096); view(spacerGuest, 4096);
  const ptes = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const original = [Atomics.load(ptes, alias >>> 12), Atomics.load(ptes, (alias + 4096) >>> 12)];
  function remap() {
    Atomics.store(ptes, alias >>> 12, Atomics.load(ptes, (base + 61440) >>> 12));
    Atomics.store(ptes, (alias + 4096) >>> 12, Atomics.load(ptes, (base + 65536) >>> 12));
    pages.set(alias, pages.get(base + 61440)); pages.set(alias + 4096, pages.get(base + 65536));
  }
  remap();
  function environment(t) {
    const p = api(t, 'GetEnvironmentStringsA'); assert(p);
    const b = [];
    try {
      for (let i = 0; i < 8192; i++) {
        b.push(t.guest_read8(p + i));
        if (i && b[i] === 0 && b[i - 1] === 0) return Buffer.from(b);
      }
      throw Error('bounded authored guest environment termination');
    } finally { eq('free environment copy', api(t, 'FreeEnvironmentStringsA', [p]), 1); }
  }
  function install(t) {
    if (!initialized.has(t)) originalEnvironments.set(t, environment(t));
    // Exercise both public setters and case replacement, without assuming any
    // changes to the existing per-instance ANSI environment provider.
    put(t, setup, encoded('Ev4552', false)); put(t, setup + 64, encoded('old', false));
    eq('public ANSI setup', api(t, 'SetEnvironmentVariableA', [setup, setup + 64]), 1);
    put(t, setup, encoded('eV4552', true)); put(t, setup + 64, encoded(literal, true));
    eq('public wide case replacement', api(t, 'SetEnvironmentVariableW', [setup, setup + 64]), 1);
    put(t, setup, encoded('Empty4552', false)); put(t, setup + 64, [0]);
    eq('public empty setup', api(t, 'SetEnvironmentVariableA', [setup, setup + 64]), 1);
    put(t, setup, encoded('Loop4552', false)); put(t, setup + 64, encoded('%Ev4552%', false));
    eq('public nonrecursive setup', api(t, 'SetEnvironmentVariableA', [setup, setup + 64]), 1);
    initialized.add(t);
  }
  // The oracle uses authored names and values, never the implementation's
  // output. Mapping is modeled by the fixture's independently retained views.
  function query(t, name, src, dst, capacity, label, text = '%Ev4552%', literalOutput = literal, tail = true) {
    stats.current = { pid, name, src, dst, capacity, label, text };
    for (const v of views) if (v.g !== pc && v.g !== stackBase) v.fill();
    const wide = name.endsWith('W'), width = wide ? 2 : 1;
    const input = encoded(text, wide), wantedWrites = [];
    let expected, wantedResult = 0x81234567, wantedException = null;
    api(t, 'SetLastError', [0x87654321]);
    const result = api(t, name, [src, dst, capacity], { exception: true, before(code, frame) {
      if (src && src !== 0x48000000) {
        const bytes = tail ? Buffer.concat([input, encoded('IGNORE%Ev4552%', wide)]) : input;
        for (let i = 0; i < bytes.length; i++) {
          try { t.guest_write8(src + i, bytes[i]); }
          catch (error) { assert.equal(error.code, 'ESHAREDHEAP_ACCESS'); break; }
        }
      }
      expected = views.map(v => v.read());
      expected[views.findIndex(v => v.g === stackBase)] = Buffer.from(frame);
      if (src >= stackBase && src < stackBase + 512) {
        const bytes = tail ? Buffer.concat([input, encoded('IGNORE%Ev4552%', wide)]) : input;
        bytes.copy(expected[views.findIndex(v => v.g === stackBase)], src - stackBase);
      }
      const locate = (g, key = physical(g)) => {
        const index = views.findIndex(v => typeof key === 'string'
          ? v.shared && g >= v.g && g < v.g + v.n : !v.shared && key >= v.p && key < v.p + v.n);
        if (index < 0) throw 'ESHAREDHEAP_ACCESS';
        return [index, typeof key === 'string' ? g - views[index].g : key - views[index].p];
      };
      const scalarKey = (g, i) => !pages.has(g & ~4095) && g >>> 24 !== 0x80 ? 0xf0 + i : physical(g + i);
      const clearMiss = g => {
        if (!pages.has(g & ~4095) && g >>> 24 !== 0x80)
          expected[views.findIndex(v => v.p === 0xe0)].fill(0, 16, 20);
      };
      const read = g => {
        clearMiss(g);
        let ch = 0;
        for (let i = 0; i < width; i++) { const [j, off] = locate(g + i, scalarKey(g, i)); ch |= expected[j][off] << (8 * i); }
        return ch;
      };
      const store = (g, bytes) => {
        // Validate the entire WCHAR before publication; prior scalars survive
        // a later failure. Ordinary unmapped scalars keep their sentinel sink.
        const places = bytes.map((_, i) => locate(g + i, scalarKey(g, i)));
        clearMiss(g);
        places.forEach(([j, off], i) => { expected[j][off] = bytes[i];
          if (g >>> 24 === 0x80) wantedWrites.push([g + i, bytes[i]]); });
      };
      try {
        if (!src) { wantedResult = 0; return; }
        // First prove that the *complete* first-NUL input is accessible.
        // Literal expected expansions below are independent of emulator output.
        for (let i = 0; i <= text.length; i++) if (!read(src + i * width)) break;
        const outputText = src === 0x48000000 ? '' : literalOutput;
        const output = encoded(outputText, wide), count = outputText.length + 1;
        if (dst && (capacity >>> 0) >= count)
          for (let i = 0; i < output.length; i += width) store(dst + i, [...output.subarray(i, i + width)]);
        wantedResult = count;
      } catch (error) { assert.equal(error, 'ESHAREDHEAP_ACCESS'); wantedException = error; }
    } });
    const trace = transfers.slice(), exception = lastException;
    if (wantedException) stats.expectedExceptions++;
    eq('exception contract', exception, wantedException); eq('required count or unchanged EAX', result, wantedResult);
    for (let i = 0; i < views.length; i++) eq('whole backing and ABI guards ' + i, views[i].read(), expected[i]);
    eq('current LastError preserved', api(t, 'GetLastError'), 0x87654321);
    const writes = trace.filter(r => r[0] === 11).flatMap(([, g, n, v]) => Array.from({ length: n }, (_, i) => [g + i, v >>> (i * 8) & 255]));
    eq('authority byte publication order', writes, wantedWrites);
    if (src >>> 24 === 0x80 && !wantedException) {
      const firstWrite = trace.findIndex(r => r[0] === 11);
      const reads = trace.slice(0, firstWrite < 0 ? trace.length : firstWrite).filter(r => r[0] === 10).flatMap(([, g, n]) => Array.from({ length: n }, (_, i) => g + i));
      eq('complete input first NUL read', input.every((_, i) => reads.includes(src + i)), true);
      if (dst >>> 24 !== 0x80) eq('no input read past first NUL', reads.every(g => g >= src && g < src + input.length), true);
    }
    stats.queries++;
    return trace;
  }
  function audit(t, full) {
    install(t);
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(a), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, a + 8, 4, 0x59d32a71, 0); eq('authority rejoin read', t.guest_read32(a + 8) >>> 0, 0x59d32a71);
    t.guest_write32(a + 12, 0x8e46b025); eq('authority rejoin write', systemOperation(10, a + 12, 4, 0, 0).value >>> 0, 0x8e46b025);
    for (const name of names) {
      const count = literal.length + 1;
      const layouts = full ? [[direct + 16, direct + 256, 'direct'], [a + 9, a + 96, 'shared-interior'],
        [base + 65533, direct + 256, 'nonaffine-input'], [direct + 16, base + 65533, 'nonaffine-output'],
        [alias + 4093, alias + 2048, 'alias-input'], [alias + 2048, alias + 4093, 'alias-output']]
        : [[a + 9, a + 96, 'thread-interior']];
      if (!process.argv.includes('--ordinary')) layouts.push([a + 61, direct + 256, 'adjacent-input'],
        [direct + 16, a + 61, 'adjacent-output'], [tiny[0] + 7, direct + 256, 'rounded-input'],
        [direct + 16, tiny[0] + 31, 'rounded-output']);
      for (const [src, dst, label] of layouts)
        for (const cap of full && label === 'direct' ? [0, 1, count - 1, count, count + 17, 0x80000000, 0xffffffff] : [count])
          query(t, name, src, dst, cap, label);
      if (!full) continue;
      // Each semantics case has an independent literal expansion. Percent in
      // a replacement is deliberately not recursively expanded.
      const cases = [['', ''], ['plain', 'plain'], ['\u00e9%Ev4552%', '\u00e9' + literal], ['%eV4552%', literal], ['%Empty4552%', ''],
        ['%Missing4552%', '%Missing4552%'], ['%%', '%%'], ['%', '%'], ['x%Ev4552', 'x%Ev4552'],
        ['%Ev4552%%Ev4552%', literal + literal], ['%Ev4552%/%Ev4552%', literal + '/' + literal],
        ['pre%Ev4552%post', 'pre' + literal + 'post'], ['%Empty4552%%Ev4552%', literal],
        ['%Loop4552%', '%Ev4552%'], ['a%Missing4552%b%Ev4552%c%', 'a%Missing4552%b' + literal + 'c%']];
      if (name.endsWith('W')) cases.push(['\u0141%Ev4552%', 'A' + literal], ['\u0100%Ev4552%', ''],
        ['%\u0145v4552%', literal], ['\u20ac', '\u00ac']);
      for (const [text, output] of cases)
        query(t, name, a + 9, direct + 256, output.length + 1, 'literal-' + text, text, output);
      for (const src of [direct + 16, a + 9]) {
        query(t, name, src, 0, count, 'NULL-buffer');
        query(t, name, src, a + 127, 0, 'size-zero-before-invalid-output');
        query(t, name, src, a + 127, count - 1, 'short-before-invalid-output');
      }
      for (const src of [0, 0x48000000]) query(t, name, src, direct + 256, count, 'NULL-or-unmapped-input', '', '');
      query(t, name, direct + 16, 0x48000000, count, 'unmapped-output-sentinel');
      query(t, name, pc + 160, stackBase + 352, count, 'code-input-stack-output');
      query(t, name, stackBase + 352, pc + 160, count, 'stack-input-code-output');
      for (const origin of [direct + 128, a + 40, alias + 4093])
        for (const delta of [-3, 0, 1, 3]) query(t, name, origin, origin + delta, count, 'overlap-' + delta);
      if (!process.argv.includes('--ordinary')) {
        for (const cut of [1, 2, 3, 7, 13]) {
          query(t, name, a + 64 - cut, direct + 256, count, 'input-cut-' + cut);
          query(t, name, direct + 16, a + 64 - cut, count, 'output-cut-' + cut);
          query(t, name, base + 65536 - cut, direct + 256, count, 'ordinary-input-cut-' + cut);
          query(t, name, direct + 16, base + 65536 - cut, count, 'ordinary-output-cut-' + cut);
        }
        const terminal = sharedAlloc(32), terminalView = view(terminal, 32, true);
        for (const cut of [1, 3, 7, 13, 17]) {
          query(t, name, terminal + 32 - cut, direct + 256, count, 'terminal-input-' + cut, '%Ev4552%', literal, false);
          query(t, name, direct + 16, terminal + 32 - cut, count, 'terminal-output-' + cut);
        }
        query(t, name, terminal + 31, terminal + 31, 0, 'input-before-zero-size');
        query(t, name, terminal + 31, 0, count, 'input-before-NULL-buffer');
        eq('terminal free', api(e, 'HeapFree', [heap, 0, terminal]), 1); shared.pop(); views.splice(views.indexOf(terminalView), 1);
      }
    }
    eq('heap valid', api(t, 'HeapValidate', [heap, 0, a]), 1);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
    e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, init, query, destination: direct + 256, source: direct + 16,
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    hash: () => sha(mem), authority: () => views.find(v => v.g === a).read().toString('hex'),
    close() {
      for (const t of initialized) for (const name of ['Ev4552', 'Empty4552', 'Loop4552']) {
        put(t, setup, encoded(name, false)); eq('delete authored variable', api(t, 'SetEnvironmentVariableA', [setup, 0]), 1);
        eq('deleted authored variable absent', api(t, 'GetEnvironmentVariableA', [setup, 0, 0]), 0);
      }
      for (const t of initialized) eq('original ANSI block byte exact', environment(t), originalEnvironments.get(t));
      original.forEach((p, i) => Atomics.store(ptes, (alias >>> 12) + i, p));
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('free sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const ctx of contexts) ctx.stopAudio?.();
    } };
}
const wasm = fs.readFileSync(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'build/wine-assembly.wasm');
Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
try {
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4552); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1);
      a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, names[0], a.source, a.destination, 8, 'main-after-thread');
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4553); const before = a.hash(), authority = a.authority(); b.audit(b.e, true);
    eq('independent process memory', a.hash(), before); eq('independent authority allocation', a.authority(), authority);
    eq('independent LastError', a.api(last, 'GetLastError'), 0x76543210); b.close(); b = null;
    a.query(a.e, names[1], a.source, a.destination, 8, 'main-provider-after-second-process');
  } finally { b?.close(); a.close(); }
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole ExpandEnvironmentStringsA/W mapping contract');
console.log('PASS authored expansion/first-NUL/substitution/required-count/current-error/atomicity/publicPE/ABI/TIDs1..16/rejoin/two-processes');
