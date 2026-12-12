'use strict';
// Win98 emulator DeleteFile data compatibility. Public x86 calls and production
// shared authority; literal expected membership, no private shared-memory mirror.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const live = [];
const stats = { queries: 0, checks: 0, failures: 0, failed: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++;
    stats.firstFailure ||= { label, ...stats.current };
    stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 5) console.error(label, { actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'DeleteFileA', 'DeleteFileW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'SetFileApisToANSI', 'SetFileApisToOEM', 'AreFileApisANSI',
  'CreateFileA', 'ReadFile', 'WriteFile', 'GetFileSize', 'SetFilePointer', 'CloseHandle',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret();
const image = pe.build('entry');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(); vfs.fileClock = () => 0; live.push(vfs);
  const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  // Deliberate negative controls, never selected by the normal test. They
  // delegate to the production provider and corrupt one observable contract.
  const control = process.argv.find(a => a.startsWith('--control='))?.split('=')[1];
  const deleteFile = imports.host.fs_delete_file, attributes = imports.host.fs_get_file_attributes;
  imports.host.fs_delete_file = (p,w) => {
    const result = deleteFile(control === 'wrongpath' ? ctx.exports.guest_to_wasm(ctx.controlPath) : p,w);
    if(control === 'file') vfs.files.delete('c:\\unrelated.bin');
    if(control === 'directory') vfs.dirs.delete('c:\\owned');
    if(control === 'sibling') for(const other of live) if(other!==vfs) other.files.delete('c:\\unrelated.bin');
    if(control === 'handle') for(const r of vfs.handles.values()) if(!r.closed) r.pos++;
    if(control === 'counter') vfs._nextHandle++;
    if(control === 'canary') ctx.exports.guest_write8(ctx.testInput-1, 0x45);
    return control === 'result' ? 1-result : result;
  };
  imports.host.fs_get_file_attributes = (p,w) => control === 'error' ? 0x80 : attributes(p,w);
  const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'canonical public PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const mem = new Uint8Array(memory.buffer), allocations = [], shared = [], contexts = [ctx];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >= 0x80000000 && g < 0x81000000 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(256), stackArea = alloc(512), stack = stackArea + 256;
  function api(t, name, ...args) {
    const body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code);
    put(t, pc, code); t.invalidate_code_range(pc, 256);
    const want = Buffer.alloc(512, 0x6d); want.writeUInt32LE(0, 256); put(t, stackArea, want);
    args.forEach((v, i) => want.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    want.writeUInt32LE(pc + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(pc);
    for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128);
    assert.equal(t.get_eip(), 0, 'bounded x86 return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stack + 4); eq('whole stack', observe(stackArea, 512), want);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('code unchanged', observe(pc, 256), code);
    eq('span cursor', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const heap = api(e, 'HeapCreate', 0x04000000, 4096, 0); assert(heap);
  function sharedAlloc(n) {
    const p = api(e, 'HeapAlloc', heap, 8, n); assert(p >= 0x80000000 && p < 0x81000000);
    shared.push(p); return p;
  }
  const direct = alloc(8192), neighbor = alloc(160), sharedOut = sharedAlloc(8192);
  const handlePath=alloc(1024), io=alloc(64), count=alloc(16);
  ctx.controlPath=handlePath;

  // Three independent pairs: each mapping is independent of the other lanes.
  // A spacer allocated between adjacent guest ranges proves nonaffine backing.
  const lanes = [];
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  for (let lane = 0; lane < 3; lane++) {
    const base = 0x30000000 + lane * 0x01000000;
    const ranges = [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000];
    for (const p of ranges) assert.equal(api(e, 'VirtualAlloc', p, 65536, 0x3000, 4), p);
    const spacer = e.guest_to_wasm(ranges[1]) >>> 0;
    assert.equal(spacer, (e.guest_to_wasm(base) >>> 0) + 65536);
    assert.notEqual(e.guest_to_wasm(base + 65536), spacer);
    const a = sharedAlloc(8192), b = sharedAlloc(8192); assert.equal(b, a + 8192);
    const alias = ranges[3], original = Atomics.load(pages, alias >>> 12);
    lanes.push({ base, ranges, spacer, a, alias, original, direct: lane ? alloc(8192) : direct });
  }
  function mapped(lane, kind, cut) {
    if (Array.isArray(kind)) kind = kind[lane];
    if (process.argv.includes('--ordinary')) kind = 'direct';
    const l = lanes[lane];
    return kind === 'shared' ? l.a + 128 : kind === 'sparse' ? l.base + 128 :
      kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'shared-cut' ? l.a + 8192 - 16 - cut :
      kind === 'alias-cut' ? l.alias + 4096 - 16 - cut : l.direct;
  }
  function alias(replacement) {
    for (const l of lanes) {
      const src = replacement ? l.ranges[4] : l.base;
      Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, src >>> 12));
      assert.equal(e.guest_to_wasm(l.alias), e.guest_to_wasm(src));
    }
  }
  const encode = (s, wide) => Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1');
  // Literal current-provider behavior, not a Windows reference oracle.
  // The host decoder consumes at most 260 bytes (A) or 260 UTF-16 code units
  // (W), including a NUL when present. Longer inputs use exactly that prefix.
  // This matches the provider's limit; it does not impose a new path policy.
  const initialDirs=['c:','c:\\','c:\\owned','c:\\owned\\empty','c:\\owned\\full',
    'c:\\owned\\full\\child','c:\\cwd','c:\\unrelated','d:','d:\\','d:\\locked'];
  const simplify=value => {
    if(typeof value==='function')return '[function]';
    if(value instanceof Uint8Array)return [...value];
    if(value instanceof Map)return [...value].map(([k,v])=>[k,simplify(v)]);
    if(value instanceof Set)return [...value].map(simplify);
    if(value instanceof WeakMap)return '[WeakMap]';
    if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,simplify(v)]));
    return value;
  };
  const serialize=f=>JSON.stringify(simplify(f));
  const long='c:\\owned\\'+'a'.repeat(251), deep='c:\\'+'aa\\'.repeat(70)+'leaf';
  const cases=[
    {path:'C:\\Owned\\file.bin',removed:'c:\\owned\\file.bin'},
    {path:'C:\\Missing',result:0,error:2},
    {path:'C:\\Missing\\leaf',result:0,error:2},
    {path:'C:\\Owned\\Empty',result:0,error:5},
    {path:'C:\\Owned\\Full',result:0,error:5},
    {path:'D:\\Locked\\file.bin',result:0,error:5},
    {path:'D:\\Missing',result:0,error:2},
    {path:'C:\\Owned\\readonly.bin',removed:'c:\\owned\\readonly.bin'},
    {path:'C:\\Owned\\open.bin',removed:'c:\\owned\\open.bin'},
    {path:'',result:0,error:2},
    {path:'',nullPath:true,result:0,error:2},
    {path:'.',result:0,error:5},
    {path:'C:\\',result:0,error:5},
    {path:'C:',result:0,error:5},
    {path:'D:\\',result:0,error:5},
    {path:'file.bin',removed:'c:\\cwd\\file.bin'},
    {path:'C:file.bin',removed:'c:\\cwd\\file.bin'},
    {path:'\\file.bin',removed:'c:\\file.bin'},
    {path:'C:/Owned/file.bin/',removed:'c:\\owned\\file.bin'},
    {path:'C:\\Owned\\file.bin\\',removed:'c:\\owned\\file.bin'},
    {path:'C:\\Owned\\file.bin. ',removed:'c:\\owned\\file.bin'},
    {path:'C:\\Owned\\Full\\..\\file.bin',removed:'c:\\owned\\file.bin'},
    {path:'C:\\Owned\\file.bin\0readonly.bin',removed:'c:\\owned\\file.bin'},
    {path:long,existing:long,removed:long},
    {path:long+'b',existing:long,removed:long},
    {path:'C:\\Owned\\'+'a'.repeat(2048),existing:long,removed:long},
    {path:deep,existing:deep,removed:deep},
    {path:'C:\\Owned\\Ā🌱',wideOnly:true,existing:'c:\\owned\\ā🌱',removed:'c:\\owned\\ā🌱'},
    {path:'C:\\Owned\\'+String.fromCharCode(0xd800),wideOnly:true,existing:'c:\\owned\\'+String.fromCharCode(0xd800),removed:'c:\\owned\\'+String.fromCharCode(0xd800)},
    {path:long+'b',result:0,error:2},
  ];
  function query(t,wide,opts={}) {
    const {kind='direct',cut=3,sample=cases[0],foreign=null}=opts;
    const {path,result=1,removed}=sample;
    stats.current={path,wide,kind,cut};
    const input=sample.input || encode(path,wide),extent=Math.max(160,input.length+32);
    const p=(process.argv.includes('--ordinary')?null:foreign) ?? mapped(0,kind,cut),guard=Buffer.alloc(160,0xb3);
    put(t,neighbor,guard);ctx.testInput=p+16;
    for(const l of lanes)mem.fill(0xd3,l.spacer,l.spacer+8192);
    put(t,p,Buffer.alloc(extent,0xa7));put(t,p+16,input);
    const before=observe(p,extent),sink=Buffer.alloc(160,0xc5);sink.fill(0,0,4);mem.set(sink,0xf0);
    assert([...vfs.handles.values()].every(r=>r.closed));vfs.handles.clear();vfs.changeNotifications.clear();
    vfs.dirs=new Set(initialDirs);vfs.cwd='C:\\cwd\\';vfs.readOnlyDrives=new Set(['d']);
    const initialFiles=[
      ['c:\\owned\\file.bin',{data:Uint8Array.of(17,34,255),attrs:128}],
      ['c:\\owned\\readonly.bin',{data:Uint8Array.of(31,32),attrs:1}],
      ['c:\\owned\\open.bin',{data:Uint8Array.of(71,72,73,74),attrs:128}],
      ['d:\\locked\\file.bin',{data:Uint8Array.of(51,68),attrs:128}],
      ['c:\\unrelated.bin',{data:Uint8Array.of(85,102),attrs:1}],
      ['c:\\owned\\full\\child.bin',{data:Uint8Array.of(0,255,42),attrs:128}],
      ['c:\\cwd\\file.bin',{data:Uint8Array.of(13,14),attrs:128}],
      ['c:\\file.bin',{data:Uint8Array.of(15,16),attrs:128}],
      ...(sample.existing?[[sample.existing,{data:Uint8Array.of(91,92,93),attrs:2}]]:[]),
    ];
    vfs.files=new Map(initialFiles);
    // Real public opens with share mode zero preserve the provider's present
    // behavior: DeleteFile does not add a sharing refusal or retire the open.
    put(t,handlePath,encode('C:\\Owned\\open.bin',false));
    const handle=api(t,'CreateFileA',handlePath,0xc0000000,0,0,3,0,0);
    assert.notEqual(handle,0xffffffff,JSON.stringify({error:api(t,'GetLastError'),handlePath,bytes:[...observe(handlePath,30)],files:[...vfs.files.keys()]}));const record=vfs.handles.get(handle),entry=record.entry;
    put(t,handlePath,encode('C:\\unrelated.bin',false));
    const siblingHandle=api(t,'CreateFileA',handlePath,0x80000000,0,0,3,0,0);
    assert.notEqual(siblingHandle,0xffffffff);
    let signals=0;
    assert(vfs.registerChangeNotification(101,'c:\\',true,1,{signal:()=>{signals++;return true;},reset:()=>true,close:()=>true}));
    const vfsBefore=serialize(vfs),state=simplify(vfs);
    state.files=state.files.filter(([key])=>key!==removed);
    if(removed)state.changeNotifications[0][1].armed=false;
    const expectedState=JSON.stringify(state);
    const expectedFiles=JSON.stringify(simplify(initialFiles.filter(([key])=>key!==removed)));
    const siblings=live.filter(v=>v!==vfs).map(v=>[v,serialize(v)]);
    const securityBefore=observe(sharedOut,160),counter=vfs._nextHandle;
    const sentinel=0x67430000+(stats.queries&65535);
    api(t,'SetLastError',sentinel);
    let ret;
    try{ret=api(t,'DeleteFile'+(wide?'W':'A'),sample.nullPath?0:p+16);}
    catch(e){eq('mapped call completes',e.message,'completed');t.set_eip(0);t.clear_yield();}
    eq('result',ret,result);eq('LastError',api(t,'GetLastError'),result?sentinel:sample.error);
    eq('entire VFS state',serialize(vfs),expectedState);
    if(!result)eq('failed call entire VFS unchanged',serialize(vfs),vfsBefore);
    eq('literal file membership attributes and bytes',JSON.stringify(simplify([...vfs.files])),expectedFiles);
    eq('literal directories',JSON.stringify([...vfs.dirs]),JSON.stringify(initialDirs));
    eq('notifications',signals,result);eq('handle counter',vfs._nextHandle,counter);
    eq('open record identity',vfs.handles.get(handle),record);eq('open entry identity',record.entry,entry);
    eq('open data',Buffer.from(entry.data),Buffer.from([71,72,73,74]));eq('open cursor',record.pos,0);
    eq('open lifetime',record.closed,undefined);eq('open owner refs',record.fileOwner.refs,1);
    eq('unrelated shared bytes',observe(sharedOut,160),securityBefore);
    eq('whole input and canaries',observe(p,extent),before);eq('neighbor',observe(neighbor,160),guard);
    for(const l of lanes)eq('physical spacer',Buffer.from(mem.subarray(l.spacer,l.spacer+8192)),Buffer.alloc(8192,0xd3));
    eq('NULL sink guards',Buffer.from(mem.subarray(0xf0,0xf0+160)),sink);
    for(const [v,snapshot]of siblings)eq('sibling VFS unchanged',serialize(v),snapshot);
    // A detached entry is still readable/writable through its original open;
    // writing it must not resurrect the deleted namespace entry.
    eq('open size',api(t,'GetFileSize',handle,0),4);
    eq('open read',api(t,'ReadFile',handle,io,4,count,0),1);
    eq('open read bytes',observe(io,4),Buffer.from([71,72,73,74]));eq('open read count',t.guest_read32(count),4);
    if(removed==='c:\\owned\\open.bin'){
      eq('seek detached',api(t,'SetFilePointer',handle,1,0,0),1);put(t,io,Buffer.from([0x4f]));
      eq('write detached',api(t,'WriteFile',handle,io,1,count,0),1);
      eq('detached contents',Buffer.from(entry.data),Buffer.from([71,79,73,74]));
      eq('no resurrection',vfs.files.has(removed),false);
    }
    eq('close original',api(t,'CloseHandle',handle),1);eq('closed lifetime',record.closed,true);
    eq('closed owner refs',record.fileOwner.refs,0);eq('close sibling',api(t,'CloseHandle',siblingHandle),1);
    eq('close own notification',vfs.closeChangeNotification(101),true);
    stats.queries++;
  }
  function authority(t) {
    assert.throws(() => t.guest_to_wasm(sharedOut), /ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(() => t.test_g2w_slow(sharedOut), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, sharedOut + 144, 4, 0x59d32a71, 0);
    eq('authority to guest', t.guest_read32(sharedOut + 144) >>> 0, 0x59d32a71);
    t.guest_write32(sharedOut + 148, 0x8e46b025);
    eq('guest to authority', systemOperation(10, sharedOut + 148, 4, 0, 0).value >>> 0, 0x8e46b025);
  }
  function audit(t,full) {
    authority(t);eq('process identity',api(t,'GetCurrentProcessId'),pid);
    for(const wide of [false,true]) {
      for(const kind of ['direct','sparse','shared','cut','shared-cut','alias-cut']) {
        const samples=full?cases.filter(c=>wide||!c.wideOnly):cases.slice(0,9);
        for(const sample of samples) {
          const bytes=sample.input || encode(sample.path,wide);
          const cuts=full && ['cut','shared-cut','alias-cut'].includes(kind)
            ? [...new Set([0,...Array.from({length:Math.min(bytes.length,wide?522:261)},(_,i)=>i+1),kind==='alias-cut'?Math.min(bytes.length,4064):bytes.length])]
            : [3];
          for(const cut of cuts) query(t,wide,{kind,cut,sample,security:cut%3===0?0xffffffff:cut%3===1?sharedOut:0});
        }
      }
      if(full) {
        alias(true);for(const sample of cases.slice(0,9)) query(t,wide,{kind:'alias-cut',cut:5,sample});alias(false);
      }
    }
    if(full) for(const oem of [false,true]) {
      api(t,oem?'SetFileApisToOEM':'SetFileApisToANSI');eq('filename codepage',api(t,'AreFileApisANSI'),oem?0:1);
      for(const wide of [false,true]) for(const kind of ['direct','shared','cut','shared-cut','alias-cut']) {
        const input=wide?Buffer.from('C:\\Owned\\é€🌱\0','utf16le'):Buffer.from([67,58,92,79,119,110,101,100,92,oem?130:233,128,0]);
        const key=wide?'c:\\owned\\é€🌱':oem?'c:\\owned\\éç':'c:\\owned\\é€';
        for(let cut=0;cut<=input.length;cut++) {
          query(t,wide,{kind,cut,sample:{input,existing:key,removed:key}});
          // Same encoded bytes, now a missing target; every unrelated entry stays.
          query(t,wide,{kind,cut,sample:{input,result:0,error:2}});
        }
      }
    }
    api(t,'SetFileApisToANSI');
    eq('shared extent',api(t,'HeapSize',heap,0,sharedOut),8192);
    eq('shared valid',api(t,'HeapValidate',heap,0,sharedOut),1);
    console.log(JSON.stringify({pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    t.set_api_log(0);
  }
  return { e, api, audit, query, init, observe, sharedOut,
    thread(tid) {
      if (tid === 1) return e;
      const peer = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
      const host = createHostImports(peer); host.host.memory = memory;
      const t = new WebAssembly.Instance(module, host).exports; peer.exports = t; contexts.push(peer); init(t, tid); return t;
    },
    close() {
      live.splice(live.indexOf(vfs),1);
      for(const l of lanes) Atomics.store(pages,l.alias>>>12,l.original);
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', heap, 0, p), 1);
      eq('destroy heap', api(e, 'HeapDestroy', heap), 1);
      for (const p of lanes.flatMap(l=>l.ranges).reverse()) eq('release mapping', api(e, 'VirtualFree', p, 0, 0x8000), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const context of contexts) context.stopAudio?.();
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4220); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); eq('main TID', a.api(a.e, 'GetCurrentThreadId'), 1);
      a.api(last,'SetLastError',0x65430000+tid);
      a.query(a.e, false, { kind: 'shared' });
      if(tid!==1)eq('thread LastError isolated',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', 0x76543210);
    b = fixture(module, 4221); b.audit(b.e, true);
    eq('process LastError isolated', a.api(last, 'GetLastError'), 0x76543210);
    b.query(b.e, true, { foreign: a.sharedOut });
    a.query(last, true, { kind: 'shared' });
    b.close(); b = null; a.query(a.e, true, { kind: 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats));
  assert.equal(stats.failures, 0, 'whole DeleteFile A/W mapping compatibility');
  console.log('PASS literal paths/delete/results/LastError2-5-success-preserved/VFS/codepages/UTF16/NUL/provider limits/all byte cuts/authority/aliases/ABI/TIDs1..16/rejoin/two VFS/lifecycle');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
