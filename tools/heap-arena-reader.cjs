'use strict';

// Passive Windows 98 emulator compatibility diagnostics. Registration constructs
// an instance; observation NEVER calls its functions or writes guest state.
// Runtime participant exclusion remains a caller-established premise. Neither
// topology descriptions nor equal observations authenticate that premise.
const { createHash } = require('node:crypto');
const WasmSigs = require('./wasm-replay/wasm-sigs.js');
const { prepareModuleBytes } = require('../lib/snapshot/wasm-state.js');
const { classifyArenaOwnership } = require('./heap-arena-ownership.cjs');

const ROOTS = Object.freeze({ heapBase: '$heap_base', heapPtr: '$heap_ptr',
  heapEnd: '$heap_end', heapArenaRecord: '$heap_arena_record',
  sparsePtr: '$heap_sparse_ptr', sparseEnd: '$heap_sparse_end',
  sparseRecord: '$heap_sparse_record', freeList: '$free_list',
  largeList: '$heap_large_free', imageBase: '$image_base' });
const SCHEMA = Object.freeze({ arenaCapacity: 1024, recordsOffset: 16,
  recordStride: 16, alignment: 8, minBlock: 16, binCount: 31, binMax: 256 });
const TOPOLOGY = Object.freeze(['independentExecutors', 'sharedRenderConsumers',
  'externalAuthorities', 'children', 'attachments']);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const globalValue = Object.getOwnPropertyDescriptor(WebAssembly.Global.prototype, 'value').get;
const memoryBuffer = Object.getOwnPropertyDescriptor(WebAssembly.Memory.prototype, 'buffer').get;
const valueOf = global => globalValue.call(global);
const bufferOf = memory => memoryBuffer.call(memory);
const u32 = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
class HeapReaderRefusal extends Error {}
const refusalReasons = new WeakMap();
const refuse = reason => {
  const error = new HeapReaderRefusal(reason);
  refusalReasons.set(error, reason);
  throw error;
};
const reasonOf = error => error && refusalReasons.get(error);
const sync = fn => typeof fn === 'function' &&
  Object.getPrototypeOf(fn) === Function.prototype;
const thenable = value => value != null && typeof value.then === 'function';
const unknown = reason => ({ status: 'UNKNOWN', localCoverage: 'UNKNOWN', reason,
  peerOwnership: 'UNKNOWN', releasePermitted: false });

// The pins are selected artifact identities, not a source freshness claim.
// No external-instance adoption API: JS cannot introspect an Instance's Module.
function registerSelected(options) {
  const o = options || {};
  if (o.instance || o.module) refuse('external-instance-registration-unsupported');
  const bytes = (value, limit, pin) => {
    if (!(value instanceof Uint8Array) || value.byteLength > limit ||
        value.byteLength < 8 || !/^[a-f0-9]{64}$/.test(pin || ''))
      refuse('selected-build-binding-unavailable');
    const copy = Buffer.from(value);
    if (sha(copy) !== pin) refuse('selected-artifact-hash-mismatch');
    return copy;
  };
  const base = bytes(o.baseBytes, 16 * 1024 * 1024, o.pins?.baseSha256);
  const twin = bytes(o.twinBytes, 17 * 1024 * 1024, o.pins?.twinSha256);
  const factsBytes = bytes(o.factsBytes, 8 * 1024 * 1024, o.pins?.factsSha256);
  if (o.pins?.transformation !== 'snapshot-prepareModuleBytes-v1' ||
      o.pins?.schemaModuleSha256 !== sha(base) ||
      Object.keys(SCHEMA).some(k => o.schema?.[k] !== SCHEMA[k]))
    refuse('unbound-reviewed-schema');
  let facts;
  try { facts = JSON.parse(factsBytes.toString('utf8')); }
  catch { refuse('invalid-compiler-facts'); }
  if (facts.schema !== 'watx-facts' || facts.version !== 1 ||
      facts.artifact?.sha256 !== sha(base) || facts.artifact?.bytes !== base.length ||
      !Array.isArray(facts.module?.globals) || facts.module.globals.length > 32768 ||
      !Array.isArray(facts.module?.regions?.regions) ||
      facts.module.regions.regions.length > 2048)
    refuse('unbound-compiler-facts');
  // Engine validation precedes the finite parser. No start function may execute
  // during registration, even when imports happen to be available.
  new WebAssembly.Module(base);
  // Bound section/vector metadata before the general signature parser allocates
  // its arrays. Valid engine input makes this small section walk well formed.
  let cursor = 8, sections = 0;
  const uint = () => {
    let value = 0, shift = 0, b;
    do { b = base[cursor++]; value += (b & 127) * 2 ** shift; shift += 7; } while (b & 128);
    return value;
  };
  while (cursor < base.length) {
    if (++sections > 128) refuse('module-metadata-limit');
    const id = base[cursor++], length = uint(), end = cursor + length;
    if (id === 8) refuse('start-function-unsupported');
    if ([1, 2, 3, 6, 7].includes(id) && uint() > (id === 2 ? 4096 : 32768))
      refuse('module-metadata-limit');
    cursor = end;
  }
  const parsed = WasmSigs.parse(base);
  if (!Buffer.from(prepareModuleBytes(base)).equals(twin))
    refuse('snapshot-transformation-mismatch');
  const module = new WebAssembly.Module(twin);
  const globals = new Map(), indices = new Set();
  const actualGlobals = new Map(parsed.globals.map(g => [g.index, g]));
  for (const g of facts.module.globals) {
    if (typeof g.name !== 'string' || g.name.length > 128 || globals.has(g.name) ||
        !u32(g.index) || indices.has(g.index)) refuse('ambiguous-global-facts');
    globals.set(g.name, g); indices.add(g.index);
  }
  const declaration = (name, type, mutable) => {
    const g = globals.get(name), actual = g && actualGlobals.get(g.index);
    if (!g || g.imported !== false || g.type !== type || g.mutable !== mutable ||
        !actual || actual.type !== (type === 'i32' ? 0x7f : 0x7e) ||
        actual.mutable !== mutable) refuse('missing-or-wrong-global-declaration');
    return g;
  };
  const constant = name => {
    const g = declaration(name, 'i32', false);
    if (!['const', 'region'].includes(g.init?.kind) || !u32(g.init.value))
      refuse('unsupported-immutable-metadata');
    const init = Buffer.from(actualGlobals.get(g.index).init, 'hex');
    let value = 0n, shift = 0n, p = 1, b;
    if (init[0] !== 0x41) refuse('unsupported-immutable-initializer');
    do { b = init[p++]; value |= BigInt(b & 127) << shift; shift += 7n; }
    while (b & 128);
    if (b & 64) value -= 1n << shift;
    if (init[p] !== 0x0b || p + 1 !== init.length ||
        Number(BigInt.asUintN(32, value)) !== g.init.value)
      refuse('immutable-facts-mismatch');
    return g.init.value;
  };
  const map = {};
  for (const [field, name] of Object.entries(ROOTS)) {
    const g = declaration(name, 'i32', true);
    map[field] = { index: g.index, type: 'i32', export: `__wrg${g.index}` };
  }
  for (let i = 0; i < 31; i++) {
    const g = declaration(`$heap_bin${i}`, 'i64', true);
    map[`bin${i}`] = { index: g.index, type: 'i64', export: `__wrg${g.index}` };
  }
  // Compare only the supported finite map; never scan arbitrary caller keys.
  if (!o.globalMap ||
      Object.keys(map).some(k => ['index', 'type', 'export'].some(p =>
        o.globalMap[k]?.[p] !== map[k][p])) ||
      sha(Buffer.from(JSON.stringify(map))) !== o.pins?.mapSha256)
    refuse('selected-global-map-mismatch');
  const layout = { arenaTable: constant('$HEAP_ARENAS'),
    arenaTableBytes: constant('$HEAP_ARENAS_SIZE'),
    nullSentinel: constant('$NULL_SENTINEL'), guestBase: constant('$GUEST_BASE'),
    pteTable: constant('$GUEST_PAGE_TABLE'), pteBytes: constant('$GUEST_PAGE_TABLE_SIZE'),
    present: constant('$GUEST_PTE_PRESENT'), virtualMin: constant('$VIRTUAL_ALLOC_MIN'),
    dibBase: constant('$DIB_GUEST_BASE'), dibBytes: constant('$DIB_GUEST_CAPACITY') };
  const windows = facts.module.regions.regions.filter(r => r.name === '$DIRECT_WINDOW');
  if (windows.length !== 1 || windows[0].base !== 0 || !u32(windows[0].size) ||
      !windows[0].size || windows[0].size > 0x80000000 ||
      layout.present !== 0x800 || layout.pteBytes !== 0x400000 || !layout.virtualMin ||
      !layout.dibBytes || layout.dibBase % 4096 || layout.dibBytes % 4096 ||
      layout.arenaTableBytes !== 16400 || layout.dibBase + layout.dibBytes > 0x100000000)
    refuse('unsupported-mapping-schema');
  layout.directEnd = windows[0].size;
  // Engine descriptors preserve actual UTF-8 names; the signature parser's
  // bytewise names are insufficient for resolving JavaScript import properties.
  const declarations = WebAssembly.Module.imports(module);
  const memories = declarations.filter(i => i.kind === 'memory');
  if (memories.length !== 1 || parsed.sections.some(s => s.id === 5))
    refuse('selected-memory-import-mismatch');
  const memory = o.memory;
  if (!(memory instanceof WebAssembly.Memory)) refuse('selected-memory-import-mismatch');
  const imports = o.imports;
  // Capture each declaration when the engine resolves it. Duplicate names can
  // intentionally supply distinct values (even kinds), and namespace/accessor
  // order and early engine failures must retain ordinary import semantics.
  // Each lookup returns a plain one-property namespace, so the engine receives
  // exactly the captured value, including the identity-checked selected Memory.
  if (imports == null || !['object', 'function'].includes(typeof imports))
    refuse('selected-memory-import-mismatch');
  const boundImports = Object.create(null), byModule = new Map();
  for (const entry of declarations) {
    if (!byModule.has(entry.module)) byModule.set(entry.module, []);
    byModule.get(entry.module).push(entry);
  }
  for (const [mod, entries] of byModule) {
    let next = 0;
    Object.defineProperty(boundImports, mod, { get() {
      const { name, kind } = entries[next++];
      const namespace = imports[mod];
      if (namespace == null || !['object', 'function'].includes(typeof namespace)) {
        if (kind === 'memory') refuse('selected-memory-import-mismatch');
        return namespace; // Preserve the engine's namespace type check.
      }
      const value = namespace[name];
      if (kind === 'memory' && value !== memory) refuse('selected-memory-import-mismatch');
      const captured = Object.create(null);
      captured[name] = value;
      return captured;
    } });
  }
  const instance = new WebAssembly.Instance(module, boundImports);
  const buffer = bufferOf(memory), memoryBytes = buffer.byteLength;
  if (memoryBytes > 0xffffffff || memoryBytes < 4) refuse('unsupported-memory-size');
  if (layout.directEnd > memoryBytes) refuse('invalid-direct-window-span');
  const spans = [[layout.arenaTable, layout.arenaTableBytes], [layout.pteTable, layout.pteBytes],
    [layout.nullSentinel, 4]];
  for (let i = 0; i < spans.length; i++) {
    const [start, size] = spans[i];
    if (start % 4 || size % 4 || start + size > memoryBytes)
      refuse('invalid-metadata-span');
    for (let j = 0; j < i; j++) if (start < spans[j][0] + spans[j][1] &&
        spans[j][0] < start + size) refuse('overlapping-metadata-spans');
  }
  const refs = {};
  for (const [key, g] of Object.entries(map)) {
    const value = instance.exports[g.export];
    // Types/indices were verified in the selected bytes. Do not sample roots
    // here just to check typeof: actual values belong inside the boundary.
    if (!(value instanceof WebAssembly.Global)) refuse('unavailable-actual-global');
    refs[key] = value; Object.freeze(g);
  }
  Object.freeze(map);
  const lifetime = Object.freeze({});
  const selection = Object.freeze({ module, instance, memory, buffer, lifetime,
    globalMap: map, baseSha256: sha(base), twinSha256: sha(twin),
    factsSha256: sha(factsBytes), mapSha256: o.pins.mapSha256 });
  const words = new Uint32Array(buffer);
  let retired = false, active = false, running = false, steps = 0, cap = 0, readerReason = null;
  const identity = candidate => {
    if (!candidate || Object.keys(selection).some(k => candidate[k] !== selection[k]))
      refuse('selected-lifetime-binding-mismatch');
    if (retired) refuse('retired-instance');
    if (bufferOf(memory) !== buffer || buffer.byteLength !== memoryBytes)
      refuse('memory-growth-invalidated-binding');
  };
  const step = () => {
    if (!active) refuse('synchronous-boundary-required');
    identity(selection);
    if (++steps > cap) refuse('reader-step-limit');
  };
  const linear = address => {
    if (!u32(address) || address % 4 || address + 4 > memoryBytes ||
        address === layout.nullSentinel) refuse('invalid-linear-span');
    return address;
  };
  const readWord = address => {
    step(); linear(address);
    return Atomics.load(words, address / 4);
  };
  const readInstance = () => {
    const tuple = {};
    for (const key of Object.keys(ROOTS)) {
      step();
      if (key !== 'imageBase') tuple[key] = valueOf(refs[key]) >>> 0;
    }
    tuple.bins = [];
    for (let i = 0; i < 31; i++) {
      step();
      const packed = valueOf(refs[`bin${i}`]), value = BigInt.asUintN(64, packed);
      tuple.bins.push({ packed, head: Number(value & 0xffffffffn), tail: Number(value >> 32n) });
    }
    return tuple;
  };
  const translate = (address, size) => {
    step();
    if (!u32(address) || !address || address % 4 || size !== 4 ||
        address + size > 0x100000000 || (address & 4095) + size > 4096)
      refuse('invalid-guest-span');
    const direct = (address - (valueOf(refs.imageBase) >>> 0) + layout.guestBase) >>> 0;
    // Conservative ambiguity refusal, even if the WAT direct case wins.
    const shared = address < 0x81000000 && address + size > 0x80000000;
    const dib = address < layout.dibBase + layout.dibBytes &&
      address + size > layout.dibBase;
    if (shared || dib) refuse('unsupported-guest-range');
    if (direct < layout.directEnd) {
      if (direct + size > layout.directEnd) refuse('crossing-direct-span');
      return linear(direct);
    }
    const cell = layout.pteTable + ((address >>> 10) & 0x003ffffc);
    if (cell < layout.pteTable || cell + 4 > layout.pteTable + layout.pteBytes)
      refuse('invalid-pte-cell');
    const pte = readWord(cell);
    if (!(pte & layout.present)) refuse('unmapped-guest-span');
    return linear(((pte & 0xfffff000) | (address & 4095)) >>> 0);
  };
  const readers = {};
  for (const [name, fn] of Object.entries({ readWord, translate, readInstance }))
    readers[name] = (...args) => {
      try { return fn(...args); }
      catch (error) { readerReason = reasonOf(error) || 'reader-error'; throw error; }
    };
  Object.freeze(readers);
  // Only fixed operations are exposed: no arbitrary output/inspection callback.
  // acquireBoundary must ALREADY hold exclusion on return, and keep it through
  // release. This is a trusted host contract, not an all-participant hold API.
  const run = (request, operation, args) => {
    if (running) return unknown('reentrant-observation');
    running = true;
    let hold, release, result;
    try {
      identity(request?.selection);
      const topology = request.topology;
      if (topology?.kind !== 'local-single-instance' || topology.instance !== instance ||
          TOPOLOGY.some(k => topology[k] !== 0)) refuse('unsupported-concurrent-topology');
      if (!sync(request.acquireBoundary)) refuse('synchronous-boundary-callback-required');
      if (!Number.isInteger(request.maxReaderSteps) || request.maxReaderSteps < 1 ||
          request.maxReaderSteps > 1000000) refuse('invalid-reader-budget');
      if (!Number.isInteger(request.maxOutputBytes) || request.maxOutputBytes < 256 ||
          request.maxOutputBytes > 16384) refuse('invalid-output-budget');
      hold = request.acquireBoundary(selection);
      if (thenable(hold)) { hold = null; refuse('asynchronous-boundary-unsupported'); }
      // Resolve host accessors once, inside the protected acquisition path.
      // Re-reading release in finally could throw before running is cleared or
      // substitute a different function from the one whose contract we checked.
      const candidateRelease = hold?.release;
      if (sync(candidateRelease)) release = candidateRelease;
      if (!hold || !release || hold.topology !== topology ||
          hold.selection !== selection || typeof hold.identity !== 'string' ||
          !hold.identity.trim() || hold.identity.length > 128)
        refuse('invalid-synchronous-boundary-contract');
      identity(hold.selection);
      if (topology.kind !== 'local-single-instance' || topology.instance !== instance ||
          TOPOLOGY.some(k => topology[k] !== 0)) refuse('unsupported-concurrent-topology');
      active = true; steps = 0; cap = request.maxReaderSteps; readerReason = null;
      if (operation === 'classify') {
        step();
        const rounded = ((layout.directEnd + (valueOf(refs.imageBase) >>> 0) -
          layout.guestBase + 0xffff) >>> 0) & 0xffff0000;
        result = classifyArenaOwnership({ readers, selectedRecord: request.selectedRecord,
          selectedBuild: { ...SCHEMA, identity: selection.twinSha256, memoryBytes,
            arenaTable: layout.arenaTable, arenaTableBytes: layout.arenaTableBytes,
            nullSentinel: layout.nullSentinel,
            virtualAllocMin: Math.min(rounded >>> 0, layout.virtualMin) },
          boundary: { kind: 'quiescent', identity: hold.identity },
          limits: request.limits });
        if (result.reason === 'reader-error' && readerReason) result.reason = readerReason;
      } else {
        result = { ...unknown('passive-reader-sample-only'), data: readers[operation](...args) };
      }
      identity(selection);
      if (Buffer.byteLength(JSON.stringify(result, (_, v) => typeof v === 'bigint' ? v.toString() : v)) >
          request.maxOutputBytes) refuse('summary-output-limit');
    } catch (error) {
      result = unknown(reasonOf(error) || 'reader-registration-or-boundary-error');
    } finally {
      active = false;
      if (release) {
        try { const released = Reflect.apply(release, hold, []); if (thenable(released)) refuse('asynchronous-release-unsupported'); }
        catch { result = unknown('boundary-release-failed'); }
      }
      running = false;
    }
    return result;
  };
  return Object.freeze({ selection, readers,
    classify: request => run(request, 'classify', []),
    sample: (request, operation, address, size) => {
      if (!Object.hasOwn(readers, operation)) return unknown('unsupported-reader-operation');
      return run(request, operation, [address, size]);
    },
    invalidate: () => { retired = true; } });
}

function registerHeapArenaReader(options) {
  try { return registerSelected(options); }
  catch (error) {
    if (reasonOf(error)) throw error;
    refuse('unsupported-selected-module-or-binding');
  }
}

module.exports = { registerHeapArenaReader };
