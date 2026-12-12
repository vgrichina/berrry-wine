'use strict';
// Win98 emulator CopyFile data compatibility. Public x86 calls and production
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
    if (stats.failures <= 5) console.error(label, { ...stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'CopyFileA', 'CopyFileW', 'SetLastError', 'GetLastError',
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
  const copyFile = imports.host.fs_copy_file;
  imports.host.fs_copy_file = (p,q,f,w) => {
    ctx.spanAtCopy = ctx.exports.guest_span_cursor_bytes();
    const result = copyFile(control === 'wrongsource' ? ctx.exports.guest_to_wasm(ctx.controlPath) : p,
      control === 'wrongdestination' ? ctx.exports.guest_to_wasm(ctx.controlPath) : q,control === 'failIfExists' ? !f : f,w);
    if(control === 'file') vfs.files.delete('c:\\unrelated.bin');
    if(control === 'directory') vfs.dirs.delete('c:\\owned');
    if(control === 'sibling') for(const other of live) if(other!==vfs) other.files.delete('c:\\unrelated.bin');
    if(control === 'handle') for(const r of vfs.handles.values()) if(!r.closed) r.pos++;
    if(control === 'aliasdata') { const copy=vfs.files.get('c:\\owned\\new.bin'),src=vfs.files.get('c:\\owned\\file.bin'); if(copy && src)copy.data=src.data; }
    if(control === 'counter') vfs._nextHandle++;
    if(control === 'canary') ctx.exports.guest_write8(ctx.testInput-1, 0x45);
    return control === 'result' ? 1-result : result;
  };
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
    return control === 'error' && name === 'GetLastError' ? 0x80 : t.get_eax() >>> 0;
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
  const simplify=(value,replace) => {
    if(replace?.has(value))return simplify(replace.get(value));
    if(typeof value==='function')return '[function]';
    if(value instanceof Uint8Array)return [...value];
    if(Array.isArray(value))return value.map(v=>simplify(v,replace));
    if(value instanceof Map)return [...value].map(([k,v])=>[k,simplify(v,replace)]);
    if(value instanceof Set)return [...value].map(v=>simplify(v,replace));
    if(value instanceof WeakMap)return '[WeakMap]';
    if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,simplify(v,replace)]));
    return value;
  };
  const serialize=f=>JSON.stringify(simplify(f));
  const long='c:\\owned\\'+'a'.repeat(251), deep='c:\\'+'aa\\'.repeat(70)+'leaf';
  // Keys, display names, parent additions and outcomes are authored literals.
  // These pin CURRENT provider behavior, including overwrite, directory-name
  // destinations, missing-parent insertion, and unchanged LastError on failure.
  const baseCase={src:'C:\\Owned\\file.bin',dst:'C:\\Owned\\new.bin',srcKey:'c:\\owned\\file.bin',dstKey:'c:\\owned\\new.bin',name:'new.bin',parent:'c:\\owned'};
  const cases=[
    {},
    {src:'C:\\missing',result:0},
    {src:'C:\\missing\\leaf',result:0},
    {dst:'C:\\Owned\\slot.bin',dstKey:'c:\\owned\\slot.bin',name:'slot.bin'},
    {dst:'C:\\Owned\\readonly.bin',dstKey:'c:\\owned\\readonly.bin',name:'readonly.bin'},
    {dst:'C:\\Owned\\file.bin',dstKey:'c:\\owned\\file.bin',name:'file.bin'},
    {dst:'c:\\owned\\FiLe.BIN',dstKey:'c:\\owned\\file.bin',name:'FiLe.BIN'},
    {src:'C:\\Owned\\readonly.bin',srcKey:'c:\\owned\\readonly.bin'},
    {src:'C:\\Owned\\open.bin',srcKey:'c:\\owned\\open.bin'},
    {src:'C:\\Owned\\open.bin',srcKey:'c:\\owned\\open.bin',dst:'C:\\Owned\\slot.bin',dstKey:'c:\\owned\\slot.bin',name:'slot.bin'},
    {src:'D:\\Locked\\file.bin',srcKey:'d:\\locked\\file.bin'},
    {dst:'D:\\Locked\\new.bin',result:0},
    {src:'C:\\Owned\\Empty',result:0},
    {src:'C:\\Owned\\Full',result:0},
    {src:'C:\\',result:0}, {src:'C:',result:0}, {src:'.',result:0},
    {src:'',result:0}, {src:'',nullSrc:true,result:0},
    {dst:'',dstKey:'c:\\cwd',name:'',parent:'c:\\'},
    {dst:'',nullDst:true,dstKey:'c:\\cwd',name:'',parent:'c:\\'},
    {dst:'C:\\Owned\\Empty',dstKey:'c:\\owned\\empty',name:'Empty'},
    {dst:'C:\\Owned\\Full',dstKey:'c:\\owned\\full',name:'Full'},
    {dst:'C:\\',dstKey:'c:',name:'',parent:'c:'},
    {dst:'C:',dstKey:'c:\\cwd',name:'C:',parent:'c:\\'},
    {dst:'.',dstKey:'c:\\cwd',name:'.',parent:'c:\\'},
    {src:'file.bin',srcKey:'c:\\cwd\\file.bin'},
    {src:'C:file.bin',srcKey:'c:\\cwd\\file.bin'},
    {src:'\\file.bin',srcKey:'c:\\file.bin'},
    {dst:'relative.bin',dstKey:'c:\\cwd\\relative.bin',name:'relative.bin',parent:'c:\\cwd'},
    {dst:'C:relative.bin',dstKey:'c:\\cwd\\relative.bin',name:'C:relative.bin',parent:'c:\\cwd'},
    {dst:'\\relative.bin',dstKey:'c:\\relative.bin',name:'relative.bin',parent:'c:\\'},
    {src:'C:/Owned/file.bin/'},
    {dst:'C:/Owned/new.bin/',name:'new.bin'},
    {src:'C:\\Owned\\file.bin. '},
    {dst:'C:\\Owned\\new.bin. ',name:'new.bin. '},
    {src:'C:\\Owned\\Full\\..\\file.bin'},
    {src:'C:\\Owned\\file.bin\0wrong',dst:'C:\\Owned\\new.bin\0wrong'},
    {dst:'C:\\absent\\nested\\new.bin',dstKey:'c:\\absent\\nested\\new.bin',parent:'c:\\absent\\nested'},
    {src:long,existing:long,srcKey:long},
    {src:long,existing:long,srcKey:long,dst:'c:\\owned\\'+'b'.repeat(251),dstKey:'c:\\owned\\'+'b'.repeat(251),name:'b'.repeat(251)},
    {src:long,existing:long,srcKey:long,dst:long,dstKey:long,name:'a'.repeat(251)},
    {src:long.slice(0,-1),existing:long.slice(0,-1),srcKey:long.slice(0,-1)},
    {src:long+'b',existing:long,srcKey:long},
    {src:'C:\\Owned\\'+'a'.repeat(2048),existing:long,srcKey:long},
    {dst:long,dstKey:long,name:'a'.repeat(251)},
    {dst:long,existing:long,dstKey:long,name:'a'.repeat(251)},
    {dst:long.slice(0,-1),dstKey:long.slice(0,-1),name:'a'.repeat(250)},
    {dst:long+'b',dstKey:long,name:'a'.repeat(251)},
    {dst:'C:\\Owned\\'+'a'.repeat(2048),dstKey:long,name:'a'.repeat(251)},
    {src:deep,existing:deep,srcKey:deep},
    {src:'C:\\Owned\\Ā🌱',wideOnly:true,existing:'c:\\owned\\ā🌱',srcKey:'c:\\owned\\ā🌱'},
    {dst:'C:\\Owned\\Ā🌱',wideOnly:true,dstKey:'c:\\owned\\ā🌱',name:'Ā🌱'},
    {src:'C:\\Owned\\'+String.fromCharCode(0xd800),wideOnly:true,existing:'c:\\owned\\'+String.fromCharCode(0xd800),srcKey:'c:\\owned\\'+String.fromCharCode(0xd800)},
    {src:long+'b',result:0},
  ].map(c=>({...baseCase,...c}));
  function query(t,wide,opts={}) {
    const {kind='direct',cut=3,sample=cases[0],foreign=null,overlap=null}=opts;
    const {src,dst,srcKey,dstKey,name,parent,fail=0}=sample;
    const collision=sample.existing===dstKey || ['c:\\owned\\file.bin','c:\\owned\\readonly.bin','c:\\owned\\open.bin','c:\\owned\\slot.bin','d:\\locked\\file.bin','c:\\unrelated.bin','c:\\owned\\full\\child.bin','c:\\cwd\\file.bin','c:\\file.bin'].includes(dstKey);
    const result=fail && collision?0:(sample.result??1);
    stats.current={src,dst,wide,kind,cut,overlap,fail};
    const input=sample.input || encode(src,wide), output=sample.output || encode(dst,wide);
    const p=overlap==='alias'&&!process.argv.includes('--ordinary')?lanes[0].base+128:
      (process.argv.includes('--ordinary')?null:foreign) ?? mapped(0,kind,cut);
    let q=mapped(1,kind,cut),source=p+16,destination=q+16;
    if(overlap==='same') {q=p;destination=source;}
    if(overlap==='alias') {q=process.argv.includes('--ordinary')?p:lanes[0].alias+128;destination=q+16;}
    if(overlap==='suffix-destination') {q=p;destination=source+9*(wide?2:1);}
    if(overlap==='suffix-source') {q=p;source=destination+9*(wide?2:1);}
    const extent=Math.max(160,input.length+output.length+64),guard=Buffer.alloc(160,0xb3);
    put(t,neighbor,guard);ctx.testInput=source;
    for(const l of lanes)mem.fill(0xd3,l.spacer,l.spacer+8192);
    put(t,p,Buffer.alloc(extent,0xa7));if(q!==p)put(t,q,Buffer.alloc(extent,0xa8));
    put(t,source,input);put(t,destination,output);
    const before=observe(p,extent),otherBefore=observe(q,extent),sink=Buffer.alloc(160,0xc5);sink.fill(0,0,4);mem.set(sink,0xf0);
    assert([...vfs.handles.values()].every(r=>r.closed));vfs.handles.clear();vfs.changeNotifications.clear();
    vfs.dirs=new Set(initialDirs);vfs.cwd='C:\\cwd\\';vfs.readOnlyDrives=new Set(['d']);
    const entry=(name,data,attrs)=>({name,data:Uint8Array.from(data),attrs,
      creationTime:{lo:101,hi:202},lastAccessTime:{lo:303,hi:404},lastWriteTime:{lo:505,hi:606}});
    const initialFiles=[
      ['c:\\owned\\file.bin',entry('file.bin',[17,34,255],128)],
      ['c:\\owned\\readonly.bin',entry('readonly.bin',[31,32],1)],
      ['c:\\owned\\open.bin',entry('open.bin',[71,72,73,74],128)],
      ['c:\\owned\\slot.bin',entry('slot.bin',[81,82,83,84],2)],
      ['d:\\locked\\file.bin',entry('file.bin',[51,68],128)],
      ['c:\\unrelated.bin',entry('unrelated.bin',[85,102],1)],
      ['c:\\owned\\full\\child.bin',entry('child.bin',[0,255,42],128)],
      ['c:\\cwd\\file.bin',entry('file.bin',[13,14],128)],
      ['c:\\file.bin',entry('file.bin',[15,16],128)],
      ...(sample.existing?[[sample.existing,entry('authored',[91,92,93],2)]]:[]),
    ];
    vfs.files=new Map(initialFiles);
    // Share-mode zero currently permits copy and destination overwrite.
    const opens=[];
    for(const path of ['C:\\Owned\\open.bin','C:\\Owned\\slot.bin','C:\\unrelated.bin']){
      put(t,handlePath,encode(path,false));const h=api(t,'CreateFileA',handlePath,0xc0000000,0,0,3,0,0);
      assert.notEqual(h,0xffffffff);opens.push([h,vfs.handles.get(h),vfs.handles.get(h).entry]);
    }
    let signals=0;
    assert(vfs.registerChangeNotification(101,'c:\\',true,1,{signal:()=>{signals++;return true;},reset:()=>true,close:()=>true}));
    const vfsBefore=serialize(vfs),originals=simplify(initialFiles),srcEntry=vfs.files.get(srcKey);
    const moved=result?simplify({...srcEntry,name}):null;
    const state=simplify(vfs);
    let expectedFiles=originals;
    const expectedDirs=[...initialDirs];
    if(result){
      const hadDestination=originals.some(([k])=>k===dstKey);
      expectedFiles=originals.map(([k,v])=>[k,k===dstKey?moved:v]);
      if(!hadDestination)expectedFiles.push([dstKey,moved]);
      if(!expectedDirs.includes(parent))expectedDirs.push(parent);
      if(!hadDestination){state.changeNotifications[0][1].armed=false;
      state.changeNotifications[0][1].pending=false;}
    }
    state.files=expectedFiles;state.dirs=expectedDirs;
    const siblings=live.filter(v=>v!==vfs).map(v=>[v,serialize(v)]);
    const securityBefore=observe(sharedOut,160),counter=vfs._nextHandle,sentinel=0x67430000+(stats.queries&65535);
    api(t,'SetLastError',sentinel);
    const heapBefore=t.get_heap_ptr();ctx.spanAtCopy=undefined;
    let ret;
    try{ret=api(t,'CopyFile'+(wide?'W':'A'),sample.nullSrc?0:source,sample.nullDst?0:destination,fail);}
    catch(e){eq('mapped call completes',e.message,'completed');t.set_eip(0);t.clear_yield();}
    eq('result',ret,result);eq('LastError',api(t,'GetLastError'),sentinel);
    eq('no guest heap allocation',t.get_heap_ptr(),heapBefore);
    if(t===e && ret!==undefined) {
      const spanBytes=address=>{
        if(!address)return 0;
        let n=0;
        while(n<260){const b=observe(address+n*(wide?2:1),wide?2:1);n++;if(b.every(v=>v===0))break;}
        const bytes=n*(wide?2:1);
        try{const first=t.guest_to_wasm(address)>>>0;
          for(let i=1;i<bytes;i++)if((t.guest_to_wasm(address+i)>>>0)!==first+i)return bytes;
          return 0;
        }catch(error){if(!/ESHAREDHEAP_LINEAR_ACCESS/.test(error.message))throw error;return bytes;}
      };
      eq('both bounded spans retained at operation',ctx.spanAtCopy,
        spanBytes(sample.nullSrc?0:source)+spanBytes(sample.nullDst?0:destination));
    }
    eq('entire VFS state',serialize(vfs),JSON.stringify(state));
    if(!result)eq('failed call entire VFS unchanged',serialize(vfs),vfsBefore);
    eq('literal file membership names attributes timestamps and bytes',JSON.stringify(simplify([...vfs.files])),JSON.stringify(expectedFiles));
    eq('literal directories',JSON.stringify([...vfs.dirs]),JSON.stringify(expectedDirs));
    eq('notifications',signals,result && !collision?1:0);eq('handle counter',vfs._nextHandle,counter);
    if(result){
      const copy=vfs.files.get(dstKey);
      eq('copy exists',!!copy,true);
      if(copy){
      eq('copy is a new entry',copy!==srcEntry,true);
      eq('copy independent bytes',copy.data!==srcEntry.data,true);
      for(const field of ['creationTime','lastAccessTime','lastWriteTime'])eq('copy independent '+field,copy[field]!==srcEntry[field],true);
      if(srcKey!==dstKey)eq('source entry identity unchanged',vfs.files.get(srcKey),srcEntry);
      const saved=srcEntry.data[0]; copy.data[0]^=0xff;
      eq('mutating copy leaves original source bytes',srcEntry.data[0],saved);
      copy.data[0]^=0xff;
      const savedCopy=copy.data[0];srcEntry.data[0]^=0x5a;
      eq('mutating source leaves copy bytes',copy.data[0],savedCopy);srcEntry.data[0]^=0x5a;
      }
    }
    for(const [h,record,original]of opens){
      eq('open record identity',vfs.handles.get(h),record);eq('open entry identity',record.entry,original);
      eq('open cursor',record.pos,0);eq('open lifetime',record.closed,undefined);eq('open refs',record.fileOwner.refs,1);
    }
    eq('unrelated shared bytes',observe(sharedOut,160),securityBefore);
    eq('source input and canaries',observe(p,extent),before);eq('destination input and canaries',observe(q,extent),otherBefore);
    eq('neighbor',observe(neighbor,160),guard);
    for(const l of lanes)eq('physical spacer',Buffer.from(mem.subarray(l.spacer,l.spacer+8192)),Buffer.alloc(8192,0xd3));
    eq('NULL sink guards',Buffer.from(mem.subarray(0xf0,0xf0+160)),sink);
    for(const [v,snapshot]of siblings)eq('sibling VFS unchanged',serialize(v),snapshot);
    for(const [i,[h,record,original]]of opens.entries()){
      const bytes=[Buffer.from([71,72,73,74]),Buffer.from([81,82,83,84]),Buffer.from([85,102])][i];
      eq('open size',api(t,'GetFileSize',h,0),bytes.length);
      eq('open read',api(t,'ReadFile',h,io,bytes.length,count,0),1);
      eq('open read bytes',observe(io,bytes.length),bytes);eq('open read count',t.guest_read32(count),bytes.length);
      if(result && srcKey==='c:\\owned\\open.bin' && i===0){
        eq('seek moved',api(t,'SetFilePointer',h,1,0,0),1);put(t,io,Buffer.from([0x4f]));
        eq('write moved',api(t,'WriteFile',h,io,1,count,0),1);
        eq('source handle writes original',Buffer.from(original.data),Buffer.from([71,79,73,74]));
        eq('copied contents independent of source handle',Buffer.from(vfs.files.get(dstKey)?.data || []),Buffer.from([71,72,73,74]));
        eq('source still present',vfs.files.has(srcKey),true);
      }
      if(result && dstKey==='c:\\owned\\slot.bin' && i===1){
        eq('seek displaced',api(t,'SetFilePointer',h,1,0,0),1);put(t,io,Buffer.from([0x5f]));
        eq('write displaced',api(t,'WriteFile',h,io,1,count,0),1);
        eq('detached contents',Buffer.from(original.data),Buffer.from([81,95,83,84]));
        eq('destination stays copied',vfs.files.get(dstKey)!==original,true);
        eq('destination unaffected by displaced write',vfs.files.get(dstKey)?.data?.[1],moved.data[1]);
      }
      eq('close original',api(t,'CloseHandle',h),1);eq('closed lifetime',record.closed,true);eq('closed owner refs',record.fileOwner.refs,0);
    }
    eq('close own notification',vfs.closeChangeNotification(101),true);
    stats.queries++;
  }
  // Authored resident byte provider only: no mounts, host file reads or
  // container assets. Copy retains its lazy window until a real guest read.
  function lazy(t) {
    for(const wide of [false,true])for(const kind of ['direct','shared','cut','shared-cut','alias-cut']) {
      let reads=0,loads=0;
      const backing=Uint8Array.from([0xaa,0xbb,17,0,255,42,0xcc]);
      const provider={size:7,tryRead:(off,n)=>{reads++;return backing.slice(off,off+n);},fill:()=>Promise.resolve()};
      const source='c:\\owned\\lazy.bin',destination='c:\\owned\\lazy-copy.bin';
      const p=mapped(0,kind,3)+16,q=mapped(1,kind,3)+16;
      put(t,p,encode(source,wide));put(t,q,encode(destination,wide));
      vfs.files.clear();vfs.dirs=new Set(initialDirs);vfs.cwd='C:\\cwd\\';vfs.readOnlyDrives=new Set(['d']);
      const original=vfs.setProviderFile(source,{provider,offset:2,length:4,attrs:3});
      api(t,'SetLastError',0x67891234);
      let ret;try{ret=api(t,'CopyFile'+(wide?'W':'A'),p,q,0);}catch(error){eq('lazy mapped call completes',error.message,'completed');t.set_eip(0);t.clear_yield();}
      eq('lazy copy result',ret,1);eq('lazy LastError',api(t,'GetLastError'),0x67891234);
      const copy=vfs.files.get(destination);
      eq('copy performs zero provider reads',reads,0);eq('source retained provider',original._provider,provider);
      eq('lazy copied provider',copy?._provider,provider);eq('lazy copied offset',copy?._offset,2);eq('lazy copied length',copy?._size,4);
      eq('lazy distinct entry',copy!==original,true);eq('lazy inherited attrs',copy?.attrs,3);
      for(const field of ['creationTime','lastAccessTime','lastWriteTime']){
        eq('lazy times '+field,JSON.stringify(copy?.[field]),JSON.stringify(original[field]));
        eq('lazy independent time '+field,copy?.[field]!==original[field],true);
      }
      for(const fail of [1,2,0xffffffff]){
        const before=reads;
        try{ret=api(t,'CopyFile'+(wide?'W':'A'),p,q,fail);}catch(error){eq('lazy refusal completes',error.message,'completed');t.set_eip(0);t.clear_yield();}
        eq('lazy refuses collision',ret,0);eq('lazy refusal no read',reads,before);eq('lazy refusal entry unchanged',vfs.files.get(destination),copy);
      }
      if(copy){
        put(t,handlePath,encode(destination,false));const h=api(t,'CreateFileA',handlePath,0xc0000000,0,0,3,0,0);
        assert.notEqual(h,0xffffffff);eq('lazy guest read',api(t,'ReadFile',h,io,4,count,0),1);
        eq('lazy literal bytes',observe(io,4),Buffer.from([17,0,255,42]));eq('lazy count',t.guest_read32(count),4);
        eq('lazy read leaves source provider',original._provider,provider);
        api(t,'SetFilePointer',h,1,0,0);put(t,io,Buffer.from([0x69]));eq('lazy guest write',api(t,'WriteFile',h,io,1,count,0),1);
        eq('lazy source bytes unchanged',Buffer.from(original.data),Buffer.from([17,0,255,42]));
        eq('lazy copied write bytes',Buffer.from(copy.data),Buffer.from([17,105,255,42]));
        eq('lazy backing unchanged',Buffer.from(backing),Buffer.from([170,187,17,0,255,42,204]));
        eq('lazy close',api(t,'CloseHandle',h),1);
      }
      // The separate setLazyFile loader retains the current eager-on-copy
      // behavior; refusal must not call its loader.
      vfs.files.clear();
      const entry=vfs.setLazyFile(source,{attrs:2,size:3,load:()=>{loads++;return Uint8Array.from([27,0,222]);}});
      vfs.files.set(destination,{name:'lazy-copy.bin',data:Uint8Array.from([91]),attrs:128});
      try{ret=api(t,'CopyFile'+(wide?'W':'A'),p,q,2);}catch(error){eq('loader refusal completes',error.message,'completed');t.set_eip(0);t.clear_yield();}
      eq('loader collision refusal',ret,0);eq('loader not read on failure',loads,0);
      try{ret=api(t,'CopyFile'+(wide?'W':'A'),p,q,0);}catch(error){eq('loader copy completes',error.message,'completed');t.set_eip(0);t.clear_yield();}
      eq('loader copy result',ret,1);eq('loader invoked once',loads,1);
      eq('loader copied literal data',Buffer.from(vfs.files.get(destination)?.data||[]),Buffer.from([27,0,222]));
      eq('loader data independent',vfs.files.get(destination)?.data!==entry.data,true);
    }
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
    const kinds=process.argv.includes('--literal')?['direct']:['direct','sparse','shared','cut','shared-cut','alias-cut'];
    for(const wide of [false,true]) {
      const samples=full?cases.filter(c=>wide||!c.wideOnly):cases.slice(0,16);
      for(const sample of samples)for(const kind of kinds){
        const max=Math.min(Math.max(encode(sample.src,wide).length,encode(sample.dst,wide).length),wide?522:261);
        const cuts=full && /cut/.test(kind)?Array.from({length:max+1},(_,i)=>i):[3];
        for(const cut of cuts)query(t,wide,{kind,cut,sample});
        for(const fail of [1,2,0x80000000,0xffffffff])query(t,wide,{kind,sample:{...sample,fail}});
      }
      // Independent source/destination allocation classes; sweep each operand
      // at every byte boundary while its peer stays direct/shared/nonaffine.
      if(full){
        for(const left of kinds)for(const right of kinds){
          for(const cut of [0,1,3,encode(cases[0].src,wide).length])query(t,wide,{kind:[left,right],cut});
        }
        for(const side of [0,1])for(const peer of ['direct','shared','cut'])for(const kind of ['cut','shared-cut','alias-cut']){
          const ks=side?[peer,kind]:[kind,peer];
          for(let cut=0;cut<=encode(side?cases[0].dst:cases[0].src,wide).length;cut++)query(t,wide,{kind:ks,cut});
        }
        alias(true);for(const sample of cases.slice(0,16))query(t,wide,{kind:'alias-cut',cut:5,sample});alias(false);
        for(const kind of kinds){
          const same={...cases[0],dst:cases[0].src,dstKey:cases[0].srcKey,name:'file.bin'};
          query(t,wide,{kind,overlap:'same',sample:same});
          if(kind==='sparse')query(t,wide,{kind,overlap:'alias',sample:same});
          query(t,wide,{kind,overlap:'suffix-destination',sample:{...cases[0],dst:'file.bin',dstKey:'c:\\cwd\\file.bin',parent:'c:\\cwd',name:'file.bin'}});
          query(t,wide,{kind,overlap:'suffix-source',sample:{...cases[0],src:'file.bin',srcKey:'c:\\cwd\\file.bin',dst:'C:\\Owned\\file.bin',dstKey:'c:\\owned\\file.bin',name:'file.bin'}});
        }
      }
    }
    if(full)for(const oem of [false,true]){
      api(t,oem?'SetFileApisToOEM':'SetFileApisToANSI');eq('filename codepage',api(t,'AreFileApisANSI'),oem?0:1);
      for(const wide of [false,true])for(const kind of ['direct','shared','cut','shared-cut','alias-cut']){
        const input=wide?Buffer.from('C:\\Owned\\é€🌱\0','utf16le'):Buffer.from([67,58,92,79,119,110,101,100,92,oem?130:233,128,0]);
        const key=wide?'c:\\owned\\é€🌱':oem?'c:\\owned\\éç':'c:\\owned\\é€';
        const name=wide?'é€🌱':oem?'éÇ':'é€';
        for(let cut=0;cut<=input.length;cut++){
          query(t,wide,{kind,cut,sample:{...cases[0],input,existing:key,srcKey:key}});
          query(t,wide,{kind,cut,sample:{...cases[0],output:input,dstKey:key,name}});
          query(t,wide,{kind,cut,sample:{...cases[0],input,result:0}});
        }
      }
    }
    if(full)lazy(t);
    api(t,'SetFileApisToANSI');eq('shared extent',api(t,'HeapSize',heap,0,sharedOut),8192);
    eq('shared valid',api(t,'HeapValidate',heap,0,sharedOut),1);
    console.log(JSON.stringify({pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    t.set_api_log(0);
  }
  return { e, api, audit, query, init, observe, sharedOut, hashMemory:()=>sha(mem),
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
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4264); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1 && !process.argv.includes('--quick')); eq('main TID', a.api(a.e, 'GetCurrentThreadId'), 1);
      a.api(last,'SetLastError',0x65430000+tid);
      a.query(a.e, false, { kind: 'shared' });
      if(tid!==1)eq('thread LastError isolated',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', 0x76543210);
    b = fixture(module, 4265); const otherMemory=a.hashMemory();b.audit(b.e, !process.argv.includes('--quick'));
    eq('other entire process memory unchanged',a.hashMemory(),otherMemory);
    eq('process LastError isolated', a.api(last, 'GetLastError'), 0x76543210);
    b.query(b.e, true, { foreign: a.sharedOut });
    a.query(last, true, { kind: 'shared' });
    b.close(); b = null; a.query(a.e, true, { kind: 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats));
  assert.equal(stats.failures, 0, 'whole CopyFile A/W mapping compatibility');
  console.log('PASS literal paths/copy/failIfExists/results/LastError-preserved/VFS/codepages/UTF16/NUL/provider limits/all byte cuts/authority/aliases/ABI/TIDs1..16/rejoin/two VFS/lifecycle');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
