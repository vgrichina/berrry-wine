'use strict';
// Authored public PE: Get/SetBitmapDimensionEx caller SIZE mappings and logical-size ordering.
// No real input, original game, fabricated allocator records or private state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const option = name => process.argv.find(s => s.startsWith('--' + name + '='))?.split('=')[1];
const setter = 'SetBitmapDimensionEx';
const getter = 'GetBitmapDimensionEx';
const target = option('api') || setter;
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': [setter, getter, 'CreateBitmap', 'CreateCompatibleBitmap', 'CreateDIBSection', 'GetStockObject', 'GetObjectType', 'DeleteObject', 'SelectObject', 'CreateCompatibleDC', 'DeleteDC'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  let faultObserver, faultObservationError;
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0)); try { return original(...args); } catch(error) {
      if (faultObserver) { const observe=faultObserver; faultObserver=null; try { observe(); } catch(observationError) { faultObservationError=observationError; } }
      throw error;
    } };
  }
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared, windowDC;
  const bitmaps = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(128), stateProbe = alloc(32), frames = new Map();
  function api(t, name, args = [], expectedError = false) {
    assert(!terminal, 'terminal scopes are never recontacted');
    if (!frames.has(t)) frames.set(t, [alloc(128), alloc(2048)]);
    const [pc, stack] = frames.get(t), body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 128);
    const frame = Buffer.alloc(2048, 0x6d); frame.writeUInt32LE(0, 1536); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 1536 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 1532 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 1536); t.set_eip(pc);
    let error;
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; stats.terminal = true; error = err; }
    if (error || expectedError) {
      // Capture raw memory only, without invoking any terminal receiver export.
      terminal = true;
      eq(Buffer.from(mem.slice(eCode(pc), eCode(pc) + 128)), code, 'terminal code intact');
      eq(Buffer.from(mem.slice(eCode(stack), eCode(stack) + 2048)), frame, 'terminal frame intact');
      if (!expectedError) throw error;
      assert(error, 'expected existing terminal authority fault');
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'shared authority fault'); return null;
    }
    eq(read(t, pc, 128), code, 'whole code unchanged');
    if (name === setter || name === getter) eq(read(t, stack, 2048), frame, 'whole SIZE call stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    eq(t.get_eip(), 0, 'bounded guest RET'); eq(t.get_yield_reason(), 0, 'synchronous return');
    eq(t.get_esp() >>> 0, stack + 1540, 'exact stdcall cleanup');
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans');
    return t.get_eax() >>> 0;
  }
  // Physical addresses are captured before an API can close its receiver.
  const physical = new Map();
  function eCode(p) { assert(physical.has(p)); return physical.get(p); }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0);
  }
  function thread(tid, fresh = false) {
    if (tid === 1 && !fresh) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    Object.assign(ctx, { exports: t, instance }); init(t, tid); return t;
  }
  function prepare(t) {
    api(t, 'GetCurrentThreadId');
    for (const p of frames.get(t)) physical.set(p, e.guest_to_wasm(p) >>> 0);
  }
  const makeBitmap = (t=e) => {const b=api(t,'CreateBitmap',[2,3,1,1,0]); assert(b); bitmaps.push(b); return b;};
  function setup() {
    windowDC = makeBitmap();
    checkState(e,windowDC,[0,0],'fresh bitmap default logical size');
    heap=api(e,'HeapCreate',[0x04000000,4096,0]); assert(heap);
    shared=sa(64); eq(sa(64),shared+64,'independently live adjacent allocations');
    for(const p of blocks) {
      eq(api(e,'HeapValidate',[heap,0,p]),1,'real shared allocation live');
      eq(api(e,'HeapSize',[heap,0,p]),64,'real shared allocation size');
    }
    prepare(e);
  }
  function perform(t,bitmap,request,p) {
    return target===getter ? api(t,getter,[bitmap,p]) : api(t,setter,[bitmap,...request,p]);
  }
  function sa(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; }
  const outputs = () => [direct + 31, shared + 16, ...Array.from({ length: 7 }, (_, i) => shared + 63 - i)];
  function query(t, p, xy, storage) {
    stats.current = { pid, tid: t.get_current_thread_id(), p, xy }; stats.cases++;
    const dc=windowDC;
    xy=authorPosition(t,xy);
    const isShared = p >= 0x80000000 && p < 0x81000000;
    const base = storage?.base ?? (isShared ? shared : direct), size = storage?.size ?? 128;
    const seed = Buffer.from(Array.from({ length: size }, (_, i) => (97 + i * 31) & 255));
    put(t, base, seed); eq(read(t, base, size), seed, 'positive per-byte RW including all eight SIZE bytes');
    const expected = Buffer.from(seed); xy.forEach((v, i) => expected.writeInt32LE(v, p - base + i * 4));
    const watched = p >= 0x30000000 && p < 0x31000000 ? maps.map(guest => {
      const physical = e.guest_to_wasm(guest) >>> 0;
      return {guest, physical, before: Buffer.from(mem.slice(physical, physical + 65536))};
    }) : [];
    const backingExpected = watched.map(s => Buffer.from(s.before));
    for (let i = 0; i < 8 && watched.length; i++) {
      const physical = e.guest_to_wasm(p + i) >>> 0;
      const j = watched.findIndex(s => physical >= s.physical && physical < s.physical + 65536);
      assert(j >= 0, 'every valid guest byte belongs to a watched mapping');
      backingExpected[j][physical - watched[j].physical] = expected[p - base + i];
    }
    
    api(t, 'SetLastError', [0x76543210]); trace.length = 0;
    // Keep external shared sentinels observable even if this receiver faults.
    const delta = storage?.delta || [19088743, -1985229329];
    const next = delta;
    try { eq(perform(t,dc,delta,p),1,'exact BOOL'); }
    catch (error) {
      if (isShared) stats.sharedFaultEvidence = { before: seed.toString('hex'),
        after: authorityRead(base, size).toString('hex'), authority: trace.map(r => r.slice(0, 3)) };
      throw error;
    }
    const effects = trace.slice();
    checkState(t,dc,target===getter?xy:next,'public dimensions after caller output');
    if (watched.length) {
      stats.backingEffects = watched.map((s, j) => {
        const after = Buffer.from(mem.slice(s.physical, s.physical + 65536));
        const changes = [];
        for (let i = 0; i < after.length; i++) if (after[i] !== s.before[i]) changes.push([i, s.before[i], after[i]]);
        return {guest: s.guest, changes, expectedSHA256: sha(backingExpected[j]), actualSHA256: sha(after)};
      });
    }
    eq(api(t, 'GetLastError'), 0x76543210, 'LastError preserved');
    eq(read(t, base, size), expected, 'both signed LONGs and all guard bytes');
    stats.backingEffects?.forEach(s => eq(s.actualSHA256, s.expectedSHA256, 'entire sparse backing including physical decoy'));
    if (isShared) {
      const actual = effects.map(r => r.slice(0, 3));
      // Positive admission of each scalar precedes its stores.
      if (JSON.stringify(actual) !== JSON.stringify([[11, p, 4], [11, p + 4, 4]]))
        eq(actual, [0, 1].flatMap(j => [10, 11].flatMap(op =>
          Array.from({ length: 4 }, (_, i) => [op, p + j * 4 + i, 1]))), 'admit whole X then store X; admit whole Y then store Y');
    }
  }
  function authorPosition(t,xy=[317,149]) {
    eq(api(t,setter,[windowDC,...xy,0]),1,'author signed logical dimensions');
    checkState(t,windowDC,xy,'independent getter verifies setter authoring');
    return xy;
  }
  function checkState(t, dc, xy, label) {
    const seed = Buffer.alloc(16, 0x6d), expected = Buffer.from(seed);
    xy.forEach((v,i)=>expected.writeInt32LE(v,4+i*4)); put(t,stateProbe,seed);
    eq(api(t,getter,[dc,stateProbe+4]),1,label+' independent getter BOOL');
    eq(read(t,stateProbe,16),expected,label+' independent signed getter with guards');
  }
  function nullQuery(t,p) {
    authorPosition(t);
    const sink=e.guest_to_wasm(0),before=Buffer.from(mem.slice(0,256)),expected=Buffer.from(before);
    if(p)expected.writeInt32LE(149,sink);
    api(t,'SetLastError',[0x76543210]); trace.length=0;
    eq(perform(t,windowDC,[-27,35],p),target===getter&&!p?0:1,'NULL policy or ordinary scalar sink');
    const effects=trace.slice();
    if(!p)eq(effects,[],'NULL never contacts output authority');
    checkState(t,windowDC,target===getter?[317,149]:[-27,35],'NULL/sink logical dimensions');
    eq(Buffer.from(mem.slice(0,256)),expected,'NULL no-write or per-scalar sink guards');
    eq(api(t,'GetLastError'),0x76543210,'NULL/sink LastError unchanged');
  }
  function admission() {
    const extra=makeBitmap();
    const memoryDC=api(e,'CreateCompatibleDC',[0]);assert(memoryDC);
    const old=api(e,'SelectObject',[memoryDC,extra]);assert(old);
    const stock=old; eq(stock,0x30007,'public default memory-DC bitmap');
    eq(api(e,'DeleteObject',[extra]),0,'selected bitmap survives refused delete');
    eq(api(e,setter,[extra,83,-271,0]),1,'selected bitmap logical update');
    checkState(e,extra,[83,-271],'selected bitmap public getter');
    eq(api(e,'SelectObject',[memoryDC,old]),extra,'deselect bitmap');
    eq(api(e,'DeleteObject',[extra]),1,'delete bitmap');bitmaps.splice(bitmaps.indexOf(extra),1);
    eq(api(e,'GetObjectType',[extra]),0,'deleted bitmap retired');
    for(const b of [0,0x7fffffff,0xffffffff,extra,api(e,'GetStockObject',[0])]) {
      const before=Buffer.alloc(128,0xa7);put(e,shared,before);
      api(e,'SetLastError',[0x76543210]);
      eq(perform(e,b,[23,-47],shared+16),0,'invalid/nonbitmap output rejected');
      eq(authorityRead(shared,128),before,'invalid bitmap leaves caller SIZE alone');
      eq(api(e,'GetLastError'),0x76543210,'invalid bitmap LastError unchanged');
    }
    const compatible=api(e,'CreateCompatibleBitmap',[memoryDC,2,3]);assert(compatible);bitmaps.push(compatible);
    checkState(e,compatible,[0,0],'compatible bitmap initial logical size');
    eq(api(e,setter,[compatible,-317,149,0]),1,'compatible bitmap signed logical update');
    checkState(e,compatible,[-317,149],'compatible bitmap public dimensions');
    const replacement=makeBitmap();checkState(e,replacement,[0,0],'replacement has fresh zero dimensions');
    checkState(e,windowDC,[0,0],'independent original bitmap unchanged');
    put(e,direct,Buffer.alloc(128)); e.guest_write32(direct,40);e.guest_write32(direct+4,1);e.guest_write32(direct+8,1);e.guest_write32(direct+12,0x200001);
    const dib=api(e,'CreateDIBSection',[0,direct,0,stateProbe,0,0]);assert(dib);bitmaps.push(dib);
    for(const b of [dib,stock]) {
      const before=Buffer.alloc(128,0xa7),want=Buffer.from(before);put(e,shared,before);
      if(target===getter&&b===stock)want.fill(0,16,24);
      eq(perform(e,b,[23,-47],shared+16),target===getter&&b===stock?1:0,'DIB rejection / stock getter compatibility');
      eq(authorityRead(shared,128),want,'stock or rejected DIB caller output');
    }
    eq(api(e,'DeleteDC',[memoryDC]),1,'delete compatibility DC');
    stats.admission=true;
  }
  function storageControl(kind) {
    authorPosition(e);
    const p = 0x30400000;
    eq(api(e, 'VirtualAlloc', [p, 4096, 0x3000, 4]), p, 'owned sparse mapping'); maps.push(p);
    put(e, p, Buffer.alloc(4096, 0xa7)); const backing = e.guest_to_wasm(p) >>> 0;
    if (kind === 'readonly') {
      eq(api(e, 'VirtualProtect', [p, 4096, 2, direct]), 1, 'actual PAGE_READONLY metadata');
      eq(api(e, 'IsBadReadPtr', [p + 31, 8]), 0, 'readable');
      eq(api(e, 'IsBadWritePtr', [p + 31, 8]), 1, 'no write authority');
    } else {
      eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'unowned mapping'); maps.pop();
      eq(api(e, 'IsBadReadPtr', [p + 31, 8]), 1, 'unowned unreadable');
      eq(api(e, 'IsBadWritePtr', [p + 31, 8]), 1, 'unowned unwritable');
    }
    const expected = Buffer.from(mem.slice(backing, backing + 4096));
    if (kind === 'readonly') { expected.writeInt32LE(317, 31); expected.writeInt32LE(149, 35); }
    eq(perform(e,windowDC,[-27,35],p+31),1, 'existing ordinary scalar policy');
    checkState(e,windowDC,target===getter?[317,149]:[-27,35],'ordinary policy new state'); terminal = true;
    eq(Buffer.from(mem.slice(backing, backing + 4096)), expected, 'existing invalid-storage backing effects');
    stats.storageControl = { kind, positiveWriteAuthority: false, windowsParityClaim: false };
  }
  function sparseControl() {
    for (const p of [0x30000000, 0x30800000, 0x30010000]) {
      eq(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'real sparse allocation'); maps.push(p);
    }
    assert.notEqual(e.guest_to_wasm(0x30010000), e.guest_to_wasm(0x30000000) + 65536, 'discontinuous backing');
    for (const offset of option('cut') ? [+option('cut')] : [1,2,3,4,5,6,7]) query(e, 0x30010000 - offset,
      [-305419896, 16909060], { base: 0x3000fff0, size: 32 });
  }
  function sparseTail(cut) {
    const first = 0x30000000, decoy = 0x30800000, limit = first + 65536, p = limit - cut;
    for (const address of [first, decoy]) {
      eq(api(e, 'VirtualAlloc', [address, 65536, 0x3000, 4]), address, 'actual owned mapping'); maps.push(address);
    }
    const physical = e.guest_to_wasm(first), decoyPhysical = e.guest_to_wasm(decoy);
    eq(decoyPhysical, physical + 65536, 'physically adjacent but guest-unrelated allocation');
    const before = Buffer.alloc(65536, 0xa7); put(e, decoy, before);
    put(e, limit - 16, Buffer.alloc(16, 0x6d)); authorPosition(e);
    eq(api(e, 'IsBadWritePtr', [p, 8]), 1, 'genuinely missing suffix has no caller write authority');
    eq(api(e, 'IsBadWritePtr', [decoy, 8]), 0, 'decoy is owned only at unrelated guest address');
    const sink = e.guest_to_wasm(0), sinkBefore = Buffer.from(mem.slice(0, 256));
    eq(perform(e,windowDC,[-27,35],p),1, 'ordinary scalar invalid-storage policy');
    checkState(e,windowDC,target===getter?[317,149]:[-27,35],'missing sparse suffix new state');
    // Read captured physical memory only, without translating the missing guest bytes.
    const after = Buffer.from(mem.slice(decoyPhysical, decoyPhysical + 65536));
    stats.sparseTail = {cut, beforePrefix: before.subarray(0, 16).toString('hex'), afterPrefix: after.subarray(0, 16).toString('hex'),
      sink, sinkBefore: sinkBefore.toString('hex'), sinkAfter: Buffer.from(mem.slice(0, 256)).toString('hex'), windowsParityClaim: false};
    const prefix = Buffer.alloc(16, 0x6d), point = Buffer.from([...word(317), ...word(149)]);
    point.copy(prefix, 16 - cut, 0, cut);
    eq(Buffer.from(mem.slice(physical + 65520, physical + 65536)), prefix, 'authorized prefix effects and guards');
    if (!option('observe')) eq(sha(after), sha(before), 'missing guest suffix cannot overwrite physical decoy');
  }
  function fault(t, field, cut, kind) {
    const end = shared + 128, origin = kind === 'pool' ? 0x81000000 - end : 64;
    const tail = sa(origin); eq(tail, end, 'actual allocation at next authority address');
    const limit = tail + origin, p = limit - field * 4 - cut;
    const start = p - 8, n = limit - start, before = Buffer.alloc(n, 0xa7);
    put(e, start, before); eq(authorityRead(start, n), before, 'authorized prefix');
    assert.throws(() => systemOperation(10, limit, 1, 0, 0), { code: 'ESHAREDHEAP_ACCESS' }, 'first unavailable byte');
    const old=option('fresh')?[0,0]:authorPosition(t);
    const observer=thread(15,true);prepare(observer);
    api(t,'SetLastError',[0x76543210]);prepare(t);trace.length=0;
    let observed=false;
    faultObserver=()=>{
      checkState(observer,windowDC,old,'public logical dimensions at output rejection before unwind');
      observed=true;
    };
    if(target===getter)api(t,getter,[windowDC,p],true);
    else api(t,setter,[windowDC,-27,35,p],true);
    if(faultObservationError)throw faultObservationError;
    eq(observed,true,'independent public observation at rejection');
    const expected = Buffer.from(before); if (field) expected.writeInt32LE(old[0], 8);
    stats.faultEvidence = {before:before.toString('hex'), after:authorityRead(start,n).toString('hex'),
      authority:trace.map(r => r.slice(0,3)), kind, field, cut};
    if (option('observe')) return;
    eq(authorityRead(start, n), expected, 'per-DWORD atomicity and completed X before Y fault');
    const scalar = [...Array.from({ length: field }, (_, j) => [11, p + j * 4, 4]), [11, p + field * 4, 4]];
    const bytewise = [
      ...Array.from({ length: field }, (_, j) => [10, 11].flatMap(op => Array.from({ length: 4 }, (_, i) => [op, p + j * 4 + i, 1]))).flat(),
      ...Array.from({ length: cut + 1 }, (_, i) => [10, p + field * 4 + i, 1]),
    ];
    const actual = trace.map(r => r.slice(0, 3));
    eq(actual, JSON.stringify(actual) === JSON.stringify(scalar) ? scalar : bytewise,
      'same source authority through first missing byte; no partial scalar write');
    stats.fault = { kind, field, cut };
  }
  function poolControl(kind) {
    authorPosition(e);
    const tail = sa(0x81000000 - shared - 128);
    eq(tail, shared + 128, 'actual allocation through final pool byte');
    const p = 0x81000000 - (kind === 'pool-valid' ? 8 : 4);
    if (kind === 'pool-valid') query(e, p, [317, 149], { base: p - 8, size: 16 });
    else {
      put(e, p, Buffer.alloc(4, 0xa7));
      eq(authorityRead(p, 4), Buffer.alloc(4, 0xa7), 'positive final shared X bytes');
      const sink = e.guest_to_wasm(0), expected = Buffer.from(mem.slice(0, 256));
      expected.writeInt32LE(149, sink);
      eq(perform(e,windowDC,[-27,35],p),1, 'Y starts outside pool: existing ordinary scalar sink');
      checkState(e,windowDC,target===getter?[317,149]:[-27,35],'pool boundary new state');
      eq(authorityRead(p, 4), Buffer.from(word(317)), 'completed final shared X');
      eq(Buffer.from(mem.slice(0, 256)), expected, 'authority selected separately for Y');
    }
    stats.poolControl = kind;
  }
  function cleanup(abandon = false) {
    if (!terminal && !abandon) {
      for(const b of bitmaps.reverse())eq(api(e,'DeleteObject',[b]),1,'delete owned bitmap');
      for (const p of maps.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'release mapping');
      for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free shared allocation');
      if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'heap closure');
      for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free fixture memory');
    }
    contexts.forEach(ctx => { ctx.stopAudio?.(); ctx.vfs?.closeAllDiskHandles(); });
  }
  return { e, memory, renderer, setup, api, thread, prepare, query, outputs, nullQuery, fault, poolControl, cleanup, storageControl, sparseControl, sparseTail, admission, authorPosition, checkState, dc: () => windowDC,
    shared: () => shared, perform, put, authorityRead, terminal: () => terminal };
}
async function main() {
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const bytes=fs.readFileSync(file),module=new WebAssembly.Module(bytes);
  Object.assign(stats,{api:target,moduleSHA256:sha(bytes),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=await actor(module,5044);let b,failed=true;
  try {
    if(option('case')===undefined&&!option('kind'))b=await actor(module,5045);
    eq(a.memory.buffer.byteLength,512*1024*1024,'A 512MiB');
    if(b){eq(b.memory.buffer.byteLength,512*1024*1024,'B 512MiB');assert.notEqual(a.memory.buffer,b.memory.buffer);}
    stats.processMemories=b?2:1;a.setup();b?.setup();
    if(option('case')!==undefined){a.query(a.e,a.outputs()[+option('case')],[-305419896,16909060]);failed=false;return;}
    const kind=option('kind');
    if(kind){
      if(kind==='admission')a.admission();
      else if(kind==='sinks')for(const p of [0,0x81000000,0x7bad1234,0xfffffffd,0xffffffff])a.nullQuery(a.e,p);
      else if(kind==='sparse')a.sparseControl();
      else if(kind==='sparse-tail')a.sparseTail(+option('cut'));
      else if(kind==='pool-valid'||kind==='pool-boundary')a.poolControl(kind);
      else if(kind==='tail'||kind==='pool') {const t=a.thread(16);eq(a.api(t,'GetCurrentThreadId'),16,'fault actual TID');a.fault(t,+option('field'),+option('cut'),kind);}
      else a.storageControl(kind);
      failed=false;return;
    }
    for(const c of [a,b]) {
      for(let tid=1;tid<=16;tid++) {
        const t=c.thread(tid);c.prepare(t);eq(c.api(t,'GetCurrentThreadId'),tid,'actual TID');eq(c.api(t,'GetCurrentProcessId'),c.e.get_process_id(),'actual PID');
        stats.tids.push([c.e.get_process_id(),tid]);c.query(t,c.outputs()[tid%9],[-317,149]);
        if(tid===16){const r=c.thread(16,true);c.prepare(r);c.query(r,c.outputs()[2],[83,-271]);stats.rejoins=(stats.rejoins||0)+1;}
      }
      for(const p of c.outputs())c.query(c.e,p,[317,-149]);
      for(const [index,xy] of [[0,[0,0]],[1,[0,-1]],[2,[-305419896,16909060]],[6,[2147483647,-2147483648]],[8,[-2147483648,2147483647]]])c.query(c.e,c.outputs()[index],xy);
      c.nullQuery(c.e,0);
    }
    const t=b.thread(16,true);b.prepare(t);const ownerMemory=sha(new Uint8Array(a.memory.buffer));
    for(const p of a.outputs().slice(2)) {
      const before=Buffer.alloc(128,0x6d),expected=Buffer.from(before);a.put(a.e,a.shared(),before);
      expected.writeInt32LE(83,p-a.shared());expected.writeInt32LE(-271,p-a.shared()+4);
      b.authorPosition(t,[83,-271]);eq(b.perform(t,b.dc(),[-27,35],p),1,'cross-process shared SIZE');
      b.checkState(t,b.dc(),target===getter?[83,-271]:[-27,35],'cross-process independent logical state');
      eq(a.authorityRead(a.shared(),128),expected,'shared authority all guards');stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)),ownerMemory,'cross-process outputs preserve owner linear memory');stats.crossProcess=7;failed=false;
  } finally {b?.cleanup(failed||a.terminal());a.cleanup(failed);stats.closed=true;}
}
async function suite() {
  if(process.argv.some(s=>s==='--whole'||s.startsWith('--case=')||s.startsWith('--kind=')))return main();
  const {spawnSync}=require('node:child_process');
  const file=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.WINE_TEST_WASM||'build/wine-assembly.wasm';
  const modes=[['--whole'],...[0,1].flatMap(field=>[1,2,3].map(cut=>['--kind=tail','--field='+field,'--cut='+cut])),
    ...[0,1].map(field=>['--kind=pool','--field='+field,'--cut=1']),
    ...[1,5,7].map(cut=>['--kind=sparse-tail','--cut='+cut]),
    ...['admission','sparse','sinks','readonly','unowned','pool-valid','pool-boundary'].map(kind=>['--kind='+kind])];
  for(const api of [getter,setter])for(const args of [...modes,...(api===setter?['0','1'].map(field=>['--kind=tail','--field='+field,'--cut=1','--fresh=1']):[])]) {
    const c=spawnSync(process.execPath,[__filename,file,'--api='+api,...args],{stdio:'inherit',timeout:90000});
    eq(c.error,undefined,'finite fresh process');eq(c.signal,null,'normal process closure');eq(c.status,0,api+' '+args.join(' '));
  }
  stats.freshProcesses=modes.length*2+2;stats.closed=true;
}
if (require.main === module) suite().then(() => console.log(JSON.stringify(stats))).catch(error => {
  console.error(error.code || '', error.stack || error); console.log(JSON.stringify(stats)); process.exitCode = 1;
});
