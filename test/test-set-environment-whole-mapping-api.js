'use strict';
// Authored public PE32 calls: Win98 guest API/memory compatibility only.
// Test-owned guest variables only; never read the real host environment.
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
const names = ['SetEnvironmentVariableA', 'SetEnvironmentVariableW'];
const stats = { queries: 0, checks: 0, failures: 0, exceptions: 0, expectedExceptions: 0, failed: {}, scenarios: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    const tag = stats.current?.label || label; stats.scenarios[tag] = (stats.scenarios[tag] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...names, 'ExpandEnvironmentStringsA', 'ExpandEnvironmentStringsW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'GetEnvironmentVariableA', 'GetEnvironmentVariableW', 'GetEnvironmentStringsA', 'FreeEnvironmentStringsA', 'HeapCreate', 'HeapAlloc', 'HeapSize',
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
  const pc = alloc(256), stackBase = alloc(512), direct = alloc(512), setup = alloc(512), output = alloc(512);
  const initialized = new Map();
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
  function state(t) {
    if (!initialized.has(t)) initialized.set(t, environment(t));
    return initialized.get(t);
  }
  function ordinary(t, name, value) {
    put(t, setup, encoded(name, false));
    if (value !== null) put(t, setup + 128, encoded(value, false));
    return api(t, names[0], [setup, value === null ? 0 : setup + 128]);
  }
  function blockWith(original, name, value) {
    return value === null ? original : Buffer.concat([original.subarray(0, -1), Buffer.from(name + '=' + value + '\0\0', 'latin1')]);
  }
  function observe(t, key, value, expectedBlock) {
    eq('literal whole ANSI environment block', environment(t), expectedBlock);
    for (const wide of [false, true]) {
      put(t, setup, encoded(key, wide)); put(t, output, Buffer.alloc(512, 0x97));
      api(t, 'SetLastError', [0x76543210]);
      eq('literal getter result', api(t, 'GetEnvironmentVariable' + (wide ? 'W' : 'A'), [setup, output + 8, 120]), value === null ? 0 : value.length);
      eq('getter current error', api(t, 'GetLastError'), 0x76543210);
      const wanted = Buffer.alloc(512, 0x97);
      if (value !== null) encoded(value, wide).copy(wanted, 8);
      eq('literal getter buffer and guards', Buffer.from(Array.from({ length: 512 }, (_, i) => t.guest_read8(output + i))), wanted);
      const text = '%' + key + '%', expansion = value === null ? text : value;
      put(t, setup, encoded(text, wide)); put(t, output, Buffer.alloc(512, 0x97));
      eq('literal expand result', api(t, 'ExpandEnvironmentStrings' + (wide ? 'W' : 'A'), [setup, output + 8, 120]), expansion.length + 1);
      const expanded = Buffer.alloc(512, 0x97); encoded(expansion, wide).copy(expanded, 8);
      eq('literal expand buffer and guards', Buffer.from(Array.from({ length: 512 }, (_, i) => t.guest_read8(output + i))), expanded);
    }
  }
  function query(t, wide, ng, vg, label, options = {}) {
    const key = options.key ?? 'EV4564', value = options.value === undefined ? 'Value9=Z' : options.value;
    stats.current = { pid, wide, label, key, value, ng, vg };
    const original = state(t), seed = options.seed ?? null;
    eq('reset authored name', ordinary(t, 'EV4564', null), 1);
    if (key !== 'EV4564') eq('reset distinct authored name', ordinary(t, key, null), 1);
    if (seed !== null) eq('seed replacement via public API', ordinary(t, 'EV4564', seed), 1);
    const beforeBlock = blockWith(original, 'EV4564', seed);
    for (const v of views) if (v.g !== pc && v.g !== stackBase) v.fill();
    const nbytes = encoded(key, wide), vbytes = value === null ? null : encoded(value, wide);
    api(t, 'SetLastError', [0x87654321]);
    let guards, allowed = new Set(), inputAddresses = [];
    const result = api(t, names[wide ? 1 : 0], [ng, vg], { exception: true, before(code, frame) {
      const insert = (g, bytes) => {
        if (!g || !bytes) return;
        let written = 0;
        const source = options.noTail ? bytes : Buffer.concat([bytes, encoded('IGNORE', wide)]);
        for (let i = 0; i < source.length; i++) {
          try { t.guest_write8(g + i, source[i]); written++; }
          catch (e) { assert.equal(e.code, 'ESHAREDHEAP_ACCESS'); break; }
        }
        for (let i = 0; i < bytes.length; i++) if ((g + i) >>> 24 === 0x80) { allowed.add(g + i); inputAddresses.push(g + i); }
        return written;
      };
      insert(ng, nbytes);
      if (vg !== ng) insert(vg, vbytes);
      // Code/stack sources live outside the executable call and arguments.
      if (ng >= stackBase && ng < stackBase + 512) (options.noTail ? nbytes : Buffer.concat([nbytes, encoded('IGNORE', wide)])).copy(frame, ng - stackBase);
      if (vg >= stackBase && vg < stackBase + 512 && vbytes) (options.noTail ? vbytes : Buffer.concat([vbytes, encoded('IGNORE', wide)])).copy(frame, vg - stackBase);
      guards = views.map(v => v.read());
      guards[views.findIndex(v => v.g === stackBase)] = Buffer.from(frame);
      guards[views.findIndex(v => v.g === pc)] = Buffer.from(mem.subarray(physical(pc), physical(pc) + 256));
    } });
    const trace = transfers.slice(), error = lastException;
    const expectedError = options.error ? 'ESHAREDHEAP_ACCESS' : null;
    if (expectedError) stats.expectedExceptions++;
    eq('setter exception contract', error, expectedError);
    eq('setter BOOL or unchanged EAX', result, expectedError ? 0x81234567 : ng ? 1 : 0);
    for (let i = 0; i < views.length; i++) eq('input backing and call guards ' + i, views[i].read(), guards[i]);
    eq('setter LastError preserved', api(t, 'GetLastError'), 0x87654321);
    const reads = trace.filter(r => r[0] === 10).flatMap(([, g, n]) => Array.from({ length: n }, (_, i) => g + i));
    eq('no authority input writes', trace.some(r => r[0] === 11), false);
    eq('no read past input first NUL', reads.every(g => allowed.has(g)), true);
    if (!expectedError && ng) eq('all first-NUL input bytes read', inputAddresses.every(g => reads.includes(g)), true);
    if (options.nameBeforeValue && reads.length && ng !== vg) {
      const valueRead = reads.indexOf(vg);
      eq('name read before value', valueRead < 0 || reads.slice(0, valueRead).includes(ng), true);
    }
    let wantedValue = options.error ? options.deletedOnFailure ? null : seed : ng ? value : seed;
    // Current name/value overlap is an input alias, with no mutation of either.
    if (options.same) wantedValue = key;
    if (wide && wantedValue !== null) wantedValue = [...wantedValue].map(ch => String.fromCharCode(ch.charCodeAt(0) & 255)).join('');
    const wantedKey = options.error || !ng ? 'EV4564' : key;
    const wantedBlock = options.error && !options.deletedOnFailure ? beforeBlock : blockWith(original, wantedKey, wantedValue);
    // On baseline RED the query may have failed before doing the requested work;
    // retain that mismatch, then use a safe public reset for the next scenario.
    observe(t, wantedKey, wantedValue, wantedBlock);
    eq('cleanup authored key', ordinary(t, wantedKey, null), 1);
    if (wantedKey !== 'EV4564') ordinary(t, 'EV4564', null);
    eq('original provider restored', environment(t), original);
    stats.queries++;
    return trace;
  }
  function policies() {
    // Disposable API instances keep accepted empty names from contaminating the
    // normal provider restore checks. These are existing policies, not claims
    // about a Windows version that has not been measured.
    for (const wide of [false, true]) {
      const t = instance(); init(t, 16); const original = environment(t);
      stats.current = { pid, label: 'current-invalid-name-and-capacity-policy', wide };
      const set = (key, value) => {
        put(t, setup, encoded(key, wide)); put(t, setup + 128, encoded(value, wide));
        api(t, 'SetLastError', [0x34567890]);
        const result = api(t, names[wide ? 1 : 0], [setup, setup + 128]);
        eq('policy LastError preserved', api(t, 'GetLastError'), 0x34567890); return result;
      };
      eq('current equals-in-name accepted', set('EV4564=Part', 'V9'), 1);
      eq('equals-in-name block literal', environment(t), blockWith(original, 'EV4564=Part', 'V9'));
      put(t, setup, encoded('EV4564', false));
      eq('first separator getter length', api(t, 'GetEnvironmentVariableA', [setup, output, 120]), 7);
      eq('first separator getter literal', Buffer.from(Array.from({ length: 8 }, (_, i) => t.guest_read8(output + i))), Buffer.from('Part=V9\0'));
      eq('delete full equals name', ordinary(t, 'EV4564=Part', null), 1);
      eq('equals-name provider restored', environment(t), original);
      const large = alloc(12000); put(t, large, encoded('X'.repeat(5000), wide));
      eq('capacity seed', ordinary(t, 'EV4564', 'Old7'), 1);
      put(t, setup, encoded('EV4564', wide)); api(t, 'SetLastError', [0x34567890]);
      eq('current fixed capacity FALSE', api(t, names[wide ? 1 : 0], [setup, large]), 0);
      eq('capacity failure error unchanged', api(t, 'GetLastError'), 0x34567890);
      eq('capacity failure keeps prior deletion', environment(t), original);
      eq('current empty-name accepted', set('', 'V9'), 1);
      eq('empty name block literal', environment(t), blockWith(original, '', 'V9'));
      put(t, setup, encoded('', wide));
      eq('empty-name NULL deletion remains no-op', api(t, names[wide ? 1 : 0], [setup, 0]), 1);
      eq('empty name entry retained', environment(t), blockWith(original, '', 'V9'));
    }
  }
  function audit(t, full) {
    state(t); eq('public process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(a), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, a + 8, 4, 0x59d32a71, 0); eq('authority rejoin read', t.guest_read32(a + 8) >>> 0, 0x59d32a71);
    t.guest_write32(a + 12, 0x8e46b025); eq('authority rejoin write', systemOperation(10, a + 12, 4, 0, 0).value >>> 0, 0x8e46b025);
    for (const wide of [false, true]) {
      const layouts = full ? [[direct + 16, direct + 160, 'direct'], [a + 9, a + 92, 'shared-interior'],
        [base + 65533, direct + 160, 'nonaffine-name'], [direct + 16, base + 65533, 'nonaffine-value'],
        [alias + 4093, alias + 2048, 'alias-name'], [alias + 2048, alias + 4093, 'alias-value'],
        [stackBase + 32, pc + 128, 'stack-name-code-value'], [pc + 128, stackBase + 32, 'code-name-stack-value']]
        : [[a + 9, a + 92, 'thread-interior']];
      if (!full && !process.argv.includes('--ordinary')) layouts.splice(0, layouts.length, [tiny[0] + 7, a + 63, 'thread-rounded-name-adjacent-value']);
      if (full && !process.argv.includes('--ordinary')) layouts.push([a + 63, direct + 160, 'adjacent-name'],
        [direct + 16, a + 63, 'adjacent-value'], [tiny[0] + 7, direct + 160, 'rounded-name'],
        [direct + 16, tiny[0] + 7, 'rounded-value'], [a + 51, direct + 160, 'adjacent-name-NUL'], [direct + 16, a + 47, 'adjacent-value-NUL']);
      for (const [ng, vg, label] of layouts) {
        for (const [suffix, options] of [['create', {}], ['replace-case', { key: 'eV4564', seed: 'Old7' }],
          ['empty', { value: '', seed: 'Old7' }], ['NULL-delete', { value: null, seed: 'Old7' }]])
          query(t, wide, ng, options.value === null ? 0 : vg, label + '-' + suffix, options);
      }
      if (!full) continue;
      query(t, wide, direct + 16, direct + 16, 'same-name-value', { value: 'EV4564', same: true });
      query(t, wide, a + 32, a + 32 + 2 * (wide ? 2 : 1), 'overlap-substring', { value: '4564' });
      query(t, wide, direct + 16, direct + 160, 'first-NUL-trailing-equals', { key: 'EV4564', value: 'Val=9' });
      query(t, wide, direct + 16, direct + 160, 'wide-narrowing-current', { value: wide ? '\u0141\u0162' : 'Ab' });
      query(t, wide, 0, a + 127, 'NULL-name-value-unread', { value: null });
      if (!process.argv.includes('--ordinary')) {
        const terminal = sharedAlloc(32); const v = view(terminal, 32, true);
        query(t, wide, terminal + 31, 0, 'terminal-name-delete', { seed: 'Old7', value: null, error: true, noTail: true });
        query(t, wide, direct + 16, terminal + 31, 'terminal-value-replace', { seed: 'Old7', value: 'V9', error: true, deletedOnFailure: true, noTail: true });
        query(t, wide, terminal + 31, a + 4, 'name-before-value-failure', { key: 'E', value: 'E', error: true, noTail: true, nameBeforeValue: true });
        query(t, wide, direct + 16, terminal + (wide ? 30 : 31), 'terminal-empty-first-NUL', { value: '', noTail: true });
        eq('terminal free', api(e, 'HeapFree', [heap, 0, terminal]), 1); shared.pop(); views.splice(views.indexOf(v), 1);
      }
    }
    eq('heap valid', api(t, 'HeapValidate', [heap, 0, a]), 1);
    if (full) policies();
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
    e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, init, query, source: direct + 16, destination: direct + 160,
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    hash: () => sha(mem), authority: () => views.find(v => v.g === a).read().toString('hex'),
    close() {
      for (const [t, original] of initialized) eq('final original ANSI block byte exact', environment(t), original);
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
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4564); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1);
      a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, false, a.source, a.destination, 'main-after-thread');
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4565); const before = a.hash(), authority = a.authority(); b.audit(b.e, true);
    eq('independent process memory', a.hash(), before); eq('independent authority allocation', a.authority(), authority);
    eq('independent LastError', a.api(last, 'GetLastError'), 0x76543210); b.close(); b = null;
    a.query(a.e, true, a.source, a.destination, 'main-provider-after-second-process');
  } finally { b?.close(); a.close(); }
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole SetEnvironmentVariableA/W mapping contract');
console.log('PASS authored setters/first-NUL/create/replace/empty/NULL-delete/current-error/atomicity/publicPE/ABI/TIDs1..16/rejoin/two-processes');
