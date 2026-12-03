'use strict';

// Small authored WASM modules only. No retained runs, games or runtime hooks.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { prepareModuleBytes } = require('../lib/snapshot/wasm-state.js');
const { registerHeapArenaReader } = require('../tools/heap-arena-reader.cjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const uleb = n => { const out = []; do { let b = n & 127; n >>>= 7;
  if (n) b |= 128; out.push(b); } while (n); return out; };
const sleb = n => { n = BigInt(n); const out = []; for (;;) {
  const b = Number(n & 127n); n >>= 7n;
  if ((n === 0n && !(b & 64)) || (n === -1n && (b & 64))) { out.push(b); return out; }
  out.push(b | 128);
} };
const str = s => [...uleb(Buffer.byteLength(s)), ...Buffer.from(s)];
const section = (id, body) => [id, ...uleb(body.length), ...body];
const schema = { arenaCapacity: 1024, recordsOffset: 16, recordStride: 16,
  alignment: 8, minBlock: 16, binCount: 31, binMax: 256 };
const names = { heapBase: '$heap_base', heapPtr: '$heap_ptr', heapEnd: '$heap_end',
  heapArenaRecord: '$heap_arena_record', sparsePtr: '$heap_sparse_ptr',
  sparseEnd: '$heap_sparse_end', sparseRecord: '$heap_sparse_record',
  freeList: '$free_list', largeList: '$heap_large_free', imageBase: '$image_base' };
const base = 0x200000, table = 32768, record = table + 16, backing = 24576;

function fixture(change = () => {}, shared = false, config = {}) {
  const constants = { $HEAP_ARENAS: table, $HEAP_ARENAS_SIZE: 16400,
    $NULL_SENTINEL: 240, $GUEST_BASE: 4096, $GUEST_PAGE_TABLE: 65536,
    $GUEST_PAGE_TABLE_SIZE: 0x400000, $GUEST_PTE_PRESENT: 0x800,
    $VIRTUAL_ALLOC_MIN: 0x10000000, $DIB_GUEST_BASE: 0x50000000,
    $DIB_GUEST_CAPACITY: 0x100000 };
  Object.assign(constants, config.constants);
  const roots = { heapBase: 4096, heapPtr: 4104, heapEnd: 8192, heapArenaRecord: 0,
    sparsePtr: 12288, sparseEnd: 16384, sparseRecord: 0, freeList: 0,
    largeList: 0, imageBase: 0x100000 };
  const globals = [], globalBytes = [], map = {};
  const extraImports = config.extraImports || [];
  const importedGlobals = extraImports.filter(i => i.kind === 'global').length;
  const importedFunctions = extraImports.filter(i => i.kind === 'func').length;
  const add = (name, value, mutable, type = 'i32') => {
    const index = importedGlobals + globals.length;
    globals.push({ name, index, type, mutable, imported: false,
      init: { kind: 'const', value: type === 'i64' ? String(value) : value } });
    globalBytes.push(type === 'i64' ? 0x7e : 0x7f, +mutable,
      type === 'i64' ? 0x42 : 0x41, ...sleb(type === 'i32' ? value | 0 : value), 0x0b);
    return { index, type, export: `__wrg${index}` };
  };
  for (const [name, value] of Object.entries(constants)) add(name, value, false);
  for (const [key, name] of Object.entries(names)) map[key] = add(name, roots[key], true);
  for (let i = 0; i < 31; i++) {
    const head = i < 2 ? base + i * 16 : 0;
    map[`bin${i}`] = add(`$heap_bin${i}`, BigInt(head) | (BigInt(head) << 32n), true, 'i64');
  }
  const memoryImport = [...str(config.memoryModule || 'env'), ...str(config.memoryName || 'memory'),
    2, shared ? 3 : 1, ...uleb(66), ...uleb(68)];
  const otherImports = extraImports.flatMap(i => [...str(i.module), ...str(i.name),
    ...(i.kind === 'func' ? [0, 0] : i.kind === 'table' ? [1, 0x70, 0, 1] : [3, 0x7f, 0])]);
  const importExports = config.exportImports || [];
  const bytes = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0,
    ...section(1, [1, 0x60, 0, 0]),
    ...section(2, [1 + extraImports.length,
      ...(config.importsBeforeMemory ? [...otherImports, ...memoryImport] : [...memoryImport, ...otherImports])]),
    ...section(3, [1, 0]),
    ...section(6, [...uleb(globals.length), ...globalBytes]),
    ...section(7, [4 + importExports.length, ...str('run'), 0, ...uleb(importedFunctions),
      ...str('get_free_list'), 0, ...uleb(importedFunctions),
      ...str('heap_free_census'), 0, ...uleb(importedFunctions),
      ...str('guest_to_wasm'), 0, ...uleb(importedFunctions),
      ...importExports.flatMap(e => [...str(e.name), e.kind, ...uleb(e.index)])]),
    // Every guest function traps; successful reads cannot have called one.
    ...(config.start ? section(8, [0]) : []),
    ...section(10, [1, 3, 0, 0, 0x0b]),
    ...(config.activeData ? section(11, [1, 0, 0x41, ...sleb(20000), 0x0b,
      4, 0x12, 0x34, 0x56, 0x78]) : [])]);
  const facts = { schema: 'watx-facts', version: 1,
    artifact: { bytes: bytes.length, sha256: sha(bytes) },
    module: { globals, regions: { regions: [{ name: '$DIRECT_WINDOW', base: 0, size: config.directEnd || 32768 }] } } };
  const factsBytes = Buffer.from(JSON.stringify(facts));
  const twinBytes = prepareModuleBytes(bytes);
  const memory = new WebAssembly.Memory({ initial: 66, maximum: 68, shared });
  const options = { baseBytes: bytes, twinBytes, factsBytes, memory,
    imports: { env: { memory } }, globalMap: map, schema: { ...schema },
    pins: { baseSha256: sha(bytes), twinSha256: sha(twinBytes), factsSha256: sha(factsBytes),
      mapSha256: sha(Buffer.from(JSON.stringify(map))), schemaModuleSha256: sha(bytes),
      transformation: 'snapshot-prepareModuleBytes-v1' } };
  change(options, facts);
  const adapter = registerHeapArenaReader(options);
  const words = new Uint32Array(memory.buffer);
  words[table / 4] = 1;
  [base, base + 40, base + 40, 0].forEach((v, i) => { words[record / 4 + i] = v; });
  words[(65536 + (base >>> 10)) / 4] = backing | 0x800;
  words[backing / 4] = 16; words[backing / 4 + 1] = 0;
  words[backing / 4 + 4] = 24; words[backing / 4 + 5] = 0;
  const selection = adapter.selection;
  let acquisitions = 0, releases = 0;
  const topology = { kind: 'local-single-instance', instance: selection.instance,
    independentExecutors: 0, sharedRenderConsumers: 0, externalAuthorities: 0, children: 0, attachments: 0 };
  const request = { selection, topology, selectedRecord: record,
    limits: { maxRecords: 1024, maxLinks: 4096, maxHeaders: 4096, maxSteps: 100000 },
    maxReaderSteps: 100000, maxOutputBytes: 16384,
    acquireBoundary: () => { acquisitions++; return { selection, topology,
      identity: 'authored-held-synchronous-boundary',
      release: () => { releases++; } }; } };
  return { adapter, request, words, options, facts, memory, selection,
    acquisitions: () => acquisitions, releases: () => releases,
    global: field => selection.instance.exports[map[field].export] };
}

let cases = 0;
const safe = result => { assert.equal(result.peerOwnership, 'UNKNOWN');
  assert.equal(result.releasePermitted, false); return result; };
// Active initialization proves the constructed instance and passive reader use
// the same selected Memory; equal zero-filled buffers cannot prove this binding.
for (const mode of ['stable', 'memory-getter', 'namespace-getter', 'selected-getter',
  'imports-getter', 'other-import-mutation', 'ordinary-imports', 'literal-names']) {
  let alternate, lookups = 0, hostCalls = 0;
  const extraImports = ['func', 'table', 'global'].map((kind, i) => ({
    kind, module: i === 2 ? 'other' : 'env', name: kind }));
  // Stable duplicate declarations retain the same supplied function.
  extraImports.push({ kind: 'func', module: 'env', name: 'func' });
  const f = fixture(o => {
    alternate = new WebAssembly.Memory({ initial: 66, maximum: 68 });
    const memory = o.memory, imports = o.imports;
    if (mode === 'memory-getter') Object.defineProperty(imports.env, 'memory', {
      get() { return ++lookups === 1 ? memory : alternate; } });
    if (mode === 'namespace-getter') Object.defineProperty(imports, 'env', {
      get() { return ++lookups === 1 ? { memory } : { memory: alternate }; } });
    if (mode === 'selected-getter') Object.defineProperty(o, 'memory', {
      get() { return ++lookups === 1 ? memory : alternate; } });
    if (mode === 'imports-getter') Object.defineProperty(o, 'imports', {
      get() { return ++lookups === 1 ? imports : { env: { memory: alternate } }; } });
    if (['ordinary-imports', 'other-import-mutation'].includes(mode)) {
      imports.env.func = () => { hostCalls++; throw new Error('must not execute'); };
      imports.env.table = new WebAssembly.Table({ initial: 1, element: 'anyfunc' });
      const global = new WebAssembly.Global({ value: 'i32', mutable: false }, 7);
      Object.defineProperty(imports, 'other', { get() {
        lookups++;
        if (mode === 'other-import-mutation') imports.env.memory = alternate;
        return { global };
      } });
    }
    if (mode === 'literal-names') {
      const namespace = Object.create(null);
      namespace.__proto__ = memory;
      o.imports = Object.create(null);
      o.imports.__proto__ = namespace;
    }
  }, false, { activeData: true,
    extraImports: ['ordinary-imports', 'other-import-mutation'].includes(mode) ? extraImports : [],
    ...(mode === 'literal-names' ? { memoryModule: '__proto__', memoryName: '__proto__' } : {}) });
  assert.equal(f.selection.memory, f.memory, mode);
  assert.equal(f.words[20000 / 4], 0x78563412, `${mode}: engine initialized selected memory`);
  assert.equal(new Uint32Array(alternate.buffer)[20000 / 4], 0, `${mode}: alternate untouched`);
  const before = sha(Buffer.from(f.memory.buffer));
  const result = safe(f.adapter.sample(f.request, 'readWord', 20000));
  assert.equal(result.data, 0x78563412, mode);
  assert.equal(result.reason, 'passive-reader-sample-only', mode);
  assert.equal(safe(f.adapter.classify(f.request)).status, 'LOCAL_COMPLETE', mode);
  assert.equal(sha(Buffer.from(f.memory.buffer)), before, `${mode}: observation remains passive`);
  assert.equal(lookups, ['stable', 'literal-names'].includes(mode) ? 0 : 1, mode);
  assert.equal(hostCalls, 0);
  cases++;
}
// Compare real engine construction and actual exported import identities. The
// import getters are authored inputs; no guest function is invoked.
for (const mode of ['unicode-memory', 'unicode-function', 'duplicate-function',
  'duplicate-kinds', 'namespace-order', 'early-invalid-function', 'early-invalid-namespace']) {
  const events = [], engineEvents = [];
  const config = { activeData: true, extraImports: [] };
  if (mode === 'unicode-memory') Object.assign(config, { memoryModule: 'mémoire', memoryName: '内存' });
  if (mode === 'unicode-function') config.extraImports = [{ kind: 'func', module: 'hôte', name: '呼ぶ' }];
  if (['duplicate-function', 'duplicate-kinds'].includes(mode)) {
    config.extraImports = [{ kind: 'func', module: 'env', name: 'x' },
      { kind: mode === 'duplicate-kinds' ? 'global' : 'func', module: 'env', name: 'x' }];
    config.exportImports = [{ name: 'first', kind: 0, index: 0 },
      { name: 'second', kind: mode === 'duplicate-kinds' ? 3 : 0,
        index: mode === 'duplicate-kinds' ? 0 : 1 }];
  }
  if (['namespace-order', 'early-invalid-function', 'early-invalid-namespace'].includes(mode)) {
    config.importsBeforeMemory = true;
    config.extraImports = [{ kind: 'func', module: 'env', name: 'first' },
      { kind: 'func', module: 'other', name: 'second' }];
  }
  // Actual Wasm functions retain export identity when re-exported as imports;
  // ordinary JS functions acquire engine wrappers and cannot prove identity.
  const { f1, f2 } = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from([
    0, 97, 115, 109, 1, 0, 0, 0, ...section(1, [1, 0x60, 0, 0]),
    ...section(3, [2, 0, 0]),
    ...section(7, [2, ...str('f1'), 0, 0, ...str('f2'), 0, 1]),
    ...section(10, [2, 3, 0, 0, 0x0b, 3, 0, 0, 0x0b])]))).exports;
  const suppliedGlobal = new WebAssembly.Global({ value: 'i32', mutable: false }, 73);
  const makeImports = (memory, log) => {
    let duplicate = 0, namespaces = 0;
    const root = Object.create(null);
    for (const mod of new Set([config.memoryModule || 'env', ...config.extraImports.map(i => i.module)])) {
      Object.defineProperty(root, mod, { get() {
        log.push(`module:${mod}:${++namespaces}`);
        if (mode === 'early-invalid-namespace') return 42;
        const ns = Object.create(null);
        for (const name of new Set([config.memoryName || 'memory', ...config.extraImports.map(i => i.name)])) {
          Object.defineProperty(ns, name, { get() {
            assert.equal(this, ns, 'original namespace receiver');
            log.push(`name:${name}`);
            if (name === (config.memoryName || 'memory')) return memory;
            if (name === 'x') return ++duplicate === 1 ? f1 : mode === 'duplicate-kinds' ? suppliedGlobal : f2;
            if (mode === 'early-invalid-function' && name === 'first') return 42;
            return f1;
          } });
        }
        return ns;
      } });
    }
    return root;
  };
  let options, f, failure;
  try { f = fixture(o => { options = o; o.imports = makeImports(o.memory, events); }, false, config); }
  catch (error) { failure = error; }
  const engineMemory = new WebAssembly.Memory({ initial: 66, maximum: 68 });
  const engineOptions = makeImports(engineMemory, engineEvents);
  let instance, engineFailure;
  try { instance = new WebAssembly.Instance(new WebAssembly.Module(options.twinBytes), engineOptions); }
  catch (error) { engineFailure = error; }
  assert.deepEqual(events, engineEvents, `${mode}: declaration/accessor order agrees with engine`);
  if (mode.startsWith('early-invalid')) {
    assert(engineFailure instanceof (mode === 'early-invalid-function' ? WebAssembly.LinkError : TypeError));
    assert.equal(failure?.message, 'unsupported-selected-module-or-binding');
    if (mode === 'early-invalid-namespace') assert.deepEqual(events, ['module:env:1']);
    assert.equal(new Uint32Array(options.memory.buffer)[5000], 0);
  } else {
    assert.ifError(failure); assert.ifError(engineFailure);
    assert.equal(f.words[5000], 0x78563412);
    assert.equal(new Uint32Array(engineMemory.buffer)[5000], 0x78563412);
    if (mode.startsWith('duplicate')) {
      assert.equal(f.selection.instance.exports.first, f1);
      if (mode === 'duplicate-kinds') {
        assert.equal(f.selection.instance.exports.second.value, suppliedGlobal.value);
        assert.equal(instance.exports.second.value, suppliedGlobal.value);
      } else assert.equal(f.selection.instance.exports.second, f2);
    }
    const result = safe(f.adapter.sample(f.request, 'readWord', 20000));
    assert.equal(result.data, 0x78563412);
  }
  cases++;
}
function check(name, mutate, reason, operation, address, size) {
  const f = fixture(); if (mutate) mutate(f);
  const beforeBytes = f.memory.buffer.byteLength;
  const before = sha(Buffer.from(f.memory.buffer));
  const value = Object.getOwnPropertyDescriptor(WebAssembly.Global.prototype, 'value').get;
  const rootsBefore = Object.values(f.selection.globalMap).map(g => value.call(f.selection.instance.exports[g.export]));
  const result = safe(operation ? f.adapter.sample(f.request, operation, address, size) : f.adapter.classify(f.request));
  assert.equal(result.reason, reason, name);
  assert.equal(sha(Buffer.from(f.memory.buffer, 0, beforeBytes)), before, `${name}: existing memory untouched`);
  assert.deepEqual(Object.values(f.selection.globalMap).map(g => value.call(f.selection.instance.exports[g.export])),
    rootsBefore, `${name}: globals untouched`);
  cases++; return { f, result, memoryPins: { beforeSha256: before,
    afterSha256: sha(Buffer.from(f.memory.buffer, 0, beforeBytes)) } };
}
const good = check('production classifier through real readers', null, 'exact-local-coverage-only');
assert.equal(good.result.status, 'LOCAL_COMPLETE');
assert.equal(good.f.releases(), 1);
assert.deepEqual(good.result.counts.bins.slice(0, 3), [1, 1, 0]);
assert.throws(() => good.f.adapter.readers.readInstance(), /synchronous-boundary-required/);
cases++;

const raw = check('raw high bits and all bins', f => {
  for (const [i, key] of Object.keys(names).filter(k => k !== 'imageBase').entries())
    f.global(key).value = (0x80000000 + i * 8) | 0;
  for (let i = 0; i < 31; i++) f.global(`bin${i}`).value =
    BigInt.asIntN(64, (BigInt(0xfedcba00 + i) << 32n) | BigInt(0x89abcd00 + i));
}, 'passive-reader-sample-only', 'readInstance').result.data;
for (const [i, key] of Object.keys(names).filter(k => k !== 'imageBase').entries())
  assert.equal(raw[key], 0x80000000 + i * 8);
assert.equal(raw.bins.length, 31);
raw.bins.forEach((b, i) => {
  assert.equal(b.head, 0x89abcd00 + i); assert.equal(b.tail, 0xfedcba00 + i);
  assert.equal(b.packed, BigInt.asIntN(64, (BigInt(b.tail) << 32n) | BigInt(b.head)));
  assert.ok(b.packed < 0n);
});

function translated(name, ga, mutate, expected, reason = 'passive-reader-sample-only') {
  const { result } = check(name, mutate, reason, 'translate', ga, 4);
  if (expected !== undefined) assert.equal(result.data, expected, name);
}
translated('direct window', 0x100000, null, 4096);
translated('direct unsigned wrap', 0xfffff000, f => { f.global('imageBase').value = -8192; }, 8192);
translated('direct modulo subtraction underflow', 4096,
  f => { f.global('imageBase').value = -4096; }, 12288);
translated('whole direct span crosses end', 0x107000,
  f => { f.global('imageBase').value = 0x100002; }, undefined, 'crossing-direct-span');
translated('last direct word', 0x106ffc, null, 32764);
translated('sparse packed PTE', base + 16, null, backing + 16);
translated('last unsigned guest dword fits one page', 0xfffffffc,
  f => { f.words[(65536 + 0x3ffffc) / 4] = backing | 0x800; }, backing + 4092);
translated('direct miss uses PTE', 0x107000,
  f => { f.words[(65536 + ((0x107000 >>> 10) & 0x3ffffc)) / 4] = backing | 0x800; }, backing);
translated('PTE high backing bit preserved then refused by bounds', base,
  f => { f.words[(65536 + (base >>> 10)) / 4] = 0x80006800; }, undefined, 'invalid-linear-span');
translated('missing present bit', base, f => { f.words[(65536 + (base >>> 10)) / 4] = backing; },
  undefined, 'unmapped-guest-span');
translated('present null backing plus sentinel offset', base + 240,
  f => { f.words[(65536 + (base >>> 10)) / 4] = 0x800; }, undefined, 'invalid-linear-span');
for (const address of [0, null, undefined, -4, 3, 0xffffffff, 0x100000000, Infinity])
  translated(`bad guest span ${address}`, address, null, undefined, 'invalid-guest-span');
for (const size of [0, 1, 8, 4096, null, Promise.resolve(4)])
  check(`unsupported span ${String(size)}`, null, 'invalid-guest-span', 'translate', base, size);
for (const ga of [0x80000000, 0x80fffffc, 0x50000000, 0x500ffffc])
  translated(`unsupported range never falls to present PTE ${ga}`, ga,
    f => { f.words[(65536 + ((ga >>> 10) & 0x3ffffc)) / 4] = backing | 0x800; },
    undefined, 'unsupported-guest-range');
translated('ambiguous direct and DIB range refused', 0x50000000,
  f => { f.global('imageBase').value = 0x50000000; }, undefined, 'unsupported-guest-range');
translated('linear sentinel', 0xff0f0, null, undefined, 'invalid-linear-span');
for (const address of [null, -4, 3, 240, 66 * 65536, 0xfffffffc, 0x100000000])
  check(`bad raw linear span ${address}`, null, 'invalid-linear-span', 'readWord', address);
check('aligned raw word', null, 'passive-reader-sample-only', 'readWord', backing);

for (const key of ['module', 'instance', 'memory', 'buffer', 'lifetime', 'globalMap',
  'baseSha256', 'twinSha256', 'factsSha256', 'mapSha256'])
  check(`wrong selected ${key}`, f => { f.request.selection = { ...f.selection, [key]: {} }; },
    'selected-lifetime-binding-mismatch');
for (const key of ['independentExecutors', 'sharedRenderConsumers', 'externalAuthorities', 'children', 'attachments']) {
  const { f } = check(`unsupported topology ${key}`, f => { f.request.topology[key] = 1; },
    'unsupported-concurrent-topology');
  assert.equal(f.acquisitions(), 0);
}
for (const callback of [true, undefined, async () => { throw new Error('must never enter'); },
  function* () { throw new Error('must never enter'); }])
  check('invalid/async boundary callback', f => { f.request.acquireBoundary = callback; },
    'synchronous-boundary-callback-required');
check('promise boundary refused without readers', f => {
  f.request.acquireBoundary = () => Promise.resolve({ selection: f.selection });
  f.request.maxReaderSteps = 1;
}, 'asynchronous-boundary-unsupported');
check('boolean alone is no boundary contract', f => { f.request.acquireBoundary = () => true; },
  'invalid-synchronous-boundary-contract');
check('wrong boundary selection', f => { f.request.acquireBoundary = () => ({
  selection: { ...f.selection }, topology: f.request.topology, release: () => {} }); },
  'invalid-synchronous-boundary-contract');
check('throwing boundary hides private message', f => { f.request.acquireBoundary = () => {
  throw new Error('private'.repeat(10000)); }; }, 'reader-registration-or-boundary-error');
check('mutated internal error cannot dump through reason', f => {
  let captured;
  try { f.adapter.readers.readWord(0); } catch (error) { captured = error; }
  captured.message = 'private'.repeat(10000);
  f.request.acquireBoundary = () => { throw captured; };
}, 'synchronous-boundary-required');
check('forged internal error class cannot dump through reason', f => {
  let captured;
  try { f.adapter.readers.readWord(0); } catch (error) { captured = error; }
  f.request.acquireBoundary = () => { throw new captured.constructor('private'.repeat(10000)); };
}, 'reader-registration-or-boundary-error');
check('async release contract refused before readers', f => { f.request.acquireBoundary = () => ({
  selection: f.selection, topology: f.request.topology, release: async () => {} }); },
  'invalid-synchronous-boundary-contract');
// Host contract accessors may fail; observation must stay bounded and reusable.
for (const mode of ['throwing-getter', 'captured-method', 'throwing-method', 'promise-method', 'reentrant-method']) {
  const f = fixture();
  let gets = 0, calls = 0, hold;
  f.request.acquireBoundary = () => {
    hold = { selection: f.selection, topology: f.request.topology, identity: 'release-control' };
    Object.defineProperty(hold, 'release', { get() {
      gets++;
      if (mode === 'throwing-getter' || gets > 1) throw new Error('private-release-accessor');
      return function () {
        calls++;
        assert.equal(this, hold, 'release retains its host receiver');
        if (mode === 'throwing-method') throw new Error('private-release-method');
        if (mode === 'promise-method') return Promise.resolve();
        if (mode === 'reentrant-method') {
          assert.equal(f.adapter.classify(f.request).reason, 'reentrant-observation');
          assert.throws(() => f.adapter.readers.readWord(table), /synchronous-boundary-required/);
        }
      };
    } });
    return hold;
  };
  const before = sha(Buffer.from(f.memory.buffer));
  const result = safe(f.adapter.classify(f.request));
  assert.equal(result.reason, mode === 'throwing-getter' ? 'reader-registration-or-boundary-error' :
    ['throwing-method', 'promise-method'].includes(mode) ? 'boundary-release-failed' : 'exact-local-coverage-only');
  assert.equal(gets, 1);
  assert.equal(calls, mode === 'throwing-getter' ? 0 : 1);
  f.request.acquireBoundary = () => ({ selection: f.selection, topology: f.request.topology,
    identity: 'recovery-control', release() {} });
  assert.equal(safe(f.adapter.classify(f.request)).status, 'LOCAL_COMPLETE', 'later observation remains usable');
  assert.equal(sha(Buffer.from(f.memory.buffer)), before);
  cases++;
}
check('growth at held boundary', f => { f.request.acquireBoundary = () => {
  f.memory.grow(1); return { selection: f.selection, topology: f.request.topology,
    identity: 'authored-growth-at-boundary', release: () => {} };
}; }, 'memory-growth-invalidated-binding');
check('zero growth replaces unshared buffer', f => { f.memory.grow(0); }, 'memory-growth-invalidated-binding');
check('topology changed during acquisition', f => { const acquire = f.request.acquireBoundary;
  f.request.acquireBoundary = () => { const hold = acquire(); f.request.topology.independentExecutors = 1; return hold; };
}, 'unsupported-concurrent-topology');
check('boundary released on reader refusal', f => { f.request.maxReaderSteps = 1; }, 'reader-step-limit');
const reentrant = fixture();
const acquire = reentrant.request.acquireBoundary;
reentrant.request.acquireBoundary = () => {
  assert.equal(reentrant.adapter.classify(reentrant.request).reason, 'reentrant-observation');
  assert.throws(() => reentrant.adapter.readers.readWord(table), /synchronous-boundary-required/);
  return acquire();
};
assert.equal(safe(reentrant.adapter.classify(reentrant.request)).status, 'LOCAL_COMPLETE'); cases++;
check('retired lifetime', f => { f.adapter.invalidate(); }, 'retired-instance');
check('one reader step cannot read tuple', f => { f.request.maxReaderSteps = 1; }, 'reader-step-limit');
for (const n of [undefined, 0, Infinity, 1000001])
  check(`bad reader budget ${n}`, f => { f.request.maxReaderSteps = n; }, 'invalid-reader-budget');
for (const n of [undefined, 0, 255, 16385, Infinity])
  check(`bad output budget ${n}`, f => { f.request.maxOutputBytes = n; }, 'invalid-output-budget');
check('bounded raw tuple output', f => { f.request.maxOutputBytes = 256; },
  'summary-output-limit', 'readInstance');
check('classifier finite steps', f => { f.request.limits.maxSteps = 1; }, 'step-limit');
check('classifier finite headers', f => { f.request.limits.maxHeaders = 1; }, 'header-limit');
check('classifier finite links', f => { f.request.limits.maxLinks = 1; }, 'link-limit');
check('classifier finite records', f => { f.words[table / 4] = 2; f.request.limits.maxRecords = 1; }, 'record-limit');
check('classifier overlapping arenas', f => {
  f.words[table / 4] = 2;
  [base + 8, base + 40, base + 40, 0].forEach((v, i) => { f.words[(record + 16) / 4 + i] = v; });
}, 'overlapping-arenas');
check('actual intrinsic Global values ignore shadow getters', f => {
  Object.defineProperty(f.global('bin30'), 'value', { get() { throw new Error('must not read shadow'); } });
}, 'exact-local-coverage-only');

// Setup refusals happen before any observation callback can run.
function registrationRefusal(name, change, reason, config) {
  assert.throws(() => fixture(change, false, config), error => error.message === reason, name); cases++;
}
for (const key of ['baseSha256', 'twinSha256', 'factsSha256'])
  registrationRefusal(`wrong ${key}`, o => { o.pins[key] = '0'.repeat(64); }, 'selected-artifact-hash-mismatch');
registrationRefusal('wrong map', o => { o.globalMap.heapPtr.index++; }, 'selected-global-map-mismatch');
registrationRefusal('wrong map pin', o => { o.pins.mapSha256 = '0'.repeat(64); }, 'selected-global-map-mismatch');
registrationRefusal('wrong external instance', o => { o.instance = {}; }, 'external-instance-registration-unsupported');
registrationRefusal('wrong schema binding', o => { o.pins.schemaModuleSha256 = '0'.repeat(64); }, 'unbound-reviewed-schema');
registrationRefusal('wrong memory import identity', o => {
  o.memory = new WebAssembly.Memory({ initial: 66, maximum: 68 });
}, 'selected-memory-import-mismatch');
registrationRefusal('missing memory import', o => { o.imports = {}; }, 'selected-memory-import-mismatch');
registrationRefusal('invalid selected memory refuses before import getter', o => {
  o.memory = {};
  Object.defineProperty(o, 'imports', { get() { throw new Error('must not resolve'); } });
}, 'selected-memory-import-mismatch');
registrationRefusal('import getter exception stays bounded before initialization', o => {
  const memory = o.memory;
  Object.defineProperty(o.imports.env, 'memory', { get() {
    assert.equal(new Uint32Array(memory.buffer)[20000 / 4], 0);
    throw new Error('private-import-accessor');
  } });
}, 'unsupported-selected-module-or-binding', { activeData: true });
const refacts = (o, facts) => { o.factsBytes = Buffer.from(JSON.stringify(facts));
  o.pins.factsSha256 = sha(o.factsBytes); };
registrationRefusal('wrong immutable facts vs actual module', (o, f) => {
  f.module.globals[0].init.value += 4; refacts(o, f);
}, 'immutable-facts-mismatch');
registrationRefusal('duplicate declaration name', (o, f) => {
  f.module.globals[1].name = f.module.globals[0].name; refacts(o, f);
}, 'ambiguous-global-facts');
registrationRefusal('wrong actual Global type', (o, f) => {
  f.module.globals.find(g => g.name === '$heap_bin30').type = 'i32'; refacts(o, f);
}, 'missing-or-wrong-global-declaration');
registrationRefusal('too many metadata entries', (o, f) => {
  f.module.globals = Array(32769).fill(f.module.globals[0]); refacts(o, f);
}, 'unbound-compiler-facts');
registrationRefusal('no selected binding', o => { o.pins = null; }, 'selected-build-binding-unavailable');
registrationRefusal('no canonical twin', o => {
  o.twinBytes = o.baseBytes; o.pins.twinSha256 = sha(o.twinBytes);
}, 'snapshot-transformation-mismatch');
registrationRefusal('overlapping selected metadata spans', () => {}, 'overlapping-metadata-spans',
  { constants: { $HEAP_ARENAS: 65536 } });
registrationRefusal('metadata end overflow', () => {}, 'invalid-metadata-span',
  { constants: { $HEAP_ARENAS: 0xfffffffc } });
registrationRefusal('unaligned metadata', () => {}, 'invalid-metadata-span',
  { constants: { $HEAP_ARENAS: 32769 } });
registrationRefusal('unsupported PTE flags', () => {}, 'unsupported-mapping-schema',
  { constants: { $GUEST_PTE_PRESENT: 1 } });
registrationRefusal('unsupported DIB overflow', () => {}, 'unsupported-mapping-schema',
  { constants: { $DIB_GUEST_BASE: 0xfffff000 } });
registrationRefusal('direct window exceeds actual memory', () => {}, 'invalid-direct-window-span',
  { directEnd: 0x80000000 });
registrationRefusal('start function refused without calling trapping guest', () => {},
  'start-function-unsupported', { start: true });
registrationRefusal('oversized selected metadata bytes', o => {
  o.factsBytes = Buffer.alloc(8 * 1024 * 1024 + 1);
}, 'selected-build-binding-unavailable');

const shared = fixture(() => {}, true);
assert.equal(safe(shared.adapter.classify(shared.request)).status, 'LOCAL_COMPLETE'); cases++;
shared.memory.grow(1);
assert.equal(safe(shared.adapter.classify(shared.request)).reason, 'memory-growth-invalidated-binding'); cases++;
console.log(`heap-arena-reader: PASS ${cases} authored actual Memory/Global cases; passive classifier only; runtime exclusion integration MISSING`);
console.log(JSON.stringify({ authoredFixture: { baseSha256: good.f.selection.baseSha256,
  twinSha256: good.f.selection.twinSha256, factsSha256: good.f.selection.factsSha256,
  mapSha256: good.f.selection.mapSha256, memoryBytes: good.f.memory.buffer.byteLength,
  memoryPins: good.memoryPins }, classifierSummary: good.result }));
