#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 display API compatibility only. Authored x86 public GetDlgItemTextW,
// actual allocated HEAP_SHARED UTF-16 output, literal control text oracle.
async function main() {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const owned = [], sharedOwned = [], dlls = [], entries = new Map(), codeCache = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); owned.push(p); return p; };
  const r32 = p => e.guest_read32(p) >>> 0;
  function put(p, b) {
    let i = 0;
    for (; i + 4 <= b.length; i += 4) e.guest_write32(p + i, b.readUInt32LE(i));
    for (; i < b.length; i++) e.guest_write8(p + i, b[i]);
  }
  function read(p, n) {
    const b = Buffer.alloc(n); let i = 0;
    for (; i + 4 <= n; i += 4) b.writeUInt32LE(r32(p + i), i);
    for (; i < n; i++) b[i] = e.guest_read8(p + i);
    return b;
  }
  const cstring = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const stackBase = alloc(256), stack = stackBase + 128;
  let callbackActive = false;
  let dll = 0, user = 0, kernel = 0, heap = 0, queries = 0, calls = 0;
  function invoke(entry, args) {
    const key = entry + ':' + args.map(v => v >>> 0).join(',');
    let code = codeCache.get(key);
    if (!code) {
      const bytes = [], imm = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); bytes.push(...b); };
      for (const arg of args.slice().reverse()) { bytes.push(0x68); imm(arg); }
      bytes.push(0xb8); imm(entry); bytes.push(0xff, 0xd0, 0xc3);
      code = alloc(bytes.length); put(code, Buffer.from(bytes)); codeCache.set(key, code);
    }
    const expected = Buffer.from(Array.from({ length: 256 }, (_, i) => (0x19 + i * 31) & 255));
    expected.writeUInt32LE(0, 128);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 128 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + args.length * 5 + 7, 128 - args.length * 4 - 4);
    put(stackBase, expected);
    const saved = { ebx: 0x31245678, esi: 0x42356789, edi: 0x5346789a, ebp: 0x645789ab };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        assert(!require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer }).terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall cleanup');
    // Synchronous guest callbacks reuse the popped argument area.
    assert.deepEqual(read(stackBase + (callbackActive ? 132 : 0), callbackActive ? 124 : 256), expected.subarray(callbackActive ? 132 : 0), 'stack arguments and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'all client spans released');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries.has(name)) {
      const entry = invoke(r32(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : ! /^(Heap|SetLastError|GetLastError)/.test(name) ? user : dll, cstring(name)]);
      assert(entry, name); entries.set(name, entry);
    }
    return invoke(entries.get(name), args);
  }
  function shared(n) {
    const p = api('HeapAlloc', heap, 8, n); assert(p); sharedOwned.push(p);
    assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', heap, 0, p), n);
    assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
  }

  const windows=[];
  let restoreSubclass=()=>{};
  try {
    kernel=invoke(r32(iat('GetModuleHandleA')),[cstring('kernel32.dll')]); assert(kernel);
    user=invoke(r32(iat('LoadLibraryA')),[cstring('user32.dll')]);assert(user);dlls.push(user);
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const n=83, outputs={linear:alloc(n),shared:shared(n)}, decoy=shared(79);
    const cls=cstring('STATIC'), title=cstring('Caller dialog'), text=Buffer.from('Caf\xe9 & text\0','latin1'), source=alloc(text.length);put(source,text);
    const dialog=api('CreateWindowExA',0,cls,title,0,0,0,100,100,0,0,0,0);assert(dialog);windows.push(dialog);
    for(const [id,className] of [[101,'STATIC'],[102,'EDIT'],[103,'BUTTON']]) {
      const h=api('CreateWindowExA',0,cstring(className),source,0x50000000,0,0,80,20,dialog,id,0,0);assert(h);windows.push(h);
      assert.equal(api('GetDlgItem',dialog,id),h);
    }
    // A real guest subclass reenters the public W API on another control.
    api('GetDlgItemTextW',dialog,101,0,0);
    const nestedArg=alloc(4), nestedResult=alloc(4), callbackCount=alloc(4), nested={linear:alloc(32),shared:shared(32)};
    const callback=alloc(128), code=[], imm=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);code.push(...b);};
    const emit=(...b)=>code.push(...b);
    emit(0x68);imm(12);emit(0xff,0x35);imm(nestedArg);emit(0x68);imm(102);emit(0x68);imm(dialog);
    emit(0xb8);imm(entries.get('GetDlgItemTextW'));emit(0xff,0xd0,0xa3);imm(nestedResult);
    emit(0xff,0x05);imm(callbackCount);
    emit(0x8b,0x44,0x24,16,0x66,0xc7,0x00,0x52,0x00,0xb8);imm(1);emit(0xc2,16,0);
    put(callback,Buffer.from(code));
    const sub=api('CreateWindowExA',0,cls,source,0x50000000,0,0,80,20,dialog,104,0,0);assert(sub);windows.push(sub);
    const oldProc=api('SetWindowLongA',sub,-4,callback);assert(oldProc);restoreSubclass=()=>api('SetWindowLongA',sub,-4,oldProc);
    const rows=[];
    for(const id of [101,102,103,999])for(const count of [-1,0,1,4,11,12,24])rows.push({id,count});
    for(const count of [0,1,24]) {rows.push({id:101,count,dialog:0x7fff1234});rows.push({id:101,count,null:true});}
    // Real private staging allocation failure: this positive count cannot fit
    // the fixed guest backing pool. No allocator replacement or injected return.
    rows.push({id:101,count:0x18000000,oom:true});
    rows.push({id:104,count:24,callback:true});
    const kinds=process.argv.includes('--linear-only')?['linear','linear']:['linear','shared'];
    for(const kind of kinds)for(const offset of [16,17,18,19,35,59])for(const row of rows) {
      if(offset===59 && row.count>12)continue;
      // offset35 + 48-byte long capacity and offset59 + 24-byte exact
      // text including NUL both end exactly at the allocation tail.
      const originals=[outputs.linear,outputs.shared,decoy].map((p,j)=>{
        const b=Buffer.from(Array.from({length:j===2?79:n},(_,i)=>(i*31+j*19+queries)&255));put(p,b);return b;
      });
      const expected=originals.map(b=>Buffer.from(b));
      const active=!row.null&&row.count>0;
      const value=active&&!row.oom&&!row.dialog&&row.id!==999?(row.callback?'R':'Caf\u00e9 & text'):'';
      const len=active?Math.min(value.length,row.count-1):0;
      if(active)Buffer.from(value.slice(0,len)+'\0','utf16le').copy(expected[kind==='linear'?0:1],offset);
      const output=row.null?0:outputs[kind]+offset;
      callbackActive=!!row.callback;
      e.guest_write32(nestedArg,nested[kind]);put(nested[kind],Buffer.alloc(32,0xad));e.guest_write32(callbackCount,0);
      console.log(JSON.stringify({begin:row,kind,offset,queries}));
      // Warm the same literal x86 call before measuring allocation balance.
      api('GetDlgItemTextW',row.dialog??dialog,row.id,output,row.count);
      [outputs.linear,outputs.shared,decoy].forEach((p,j)=>put(p,originals[j]));
      api('SetLastError',0x13572468);
      const allocs=e.heap_stat(0),frees=e.heap_stat(1);
      assert.equal(api('GetDlgItemTextW',row.dialog??dialog,row.id,output,row.count),len,'literal return');
      assert.equal(e.heap_stat(0)-allocs,e.heap_stat(1)-frees,'private staging freed');
      assert.equal(api('GetLastError'),0x13572468,'LastError preserved');
      [outputs.linear,outputs.shared,decoy].forEach((p,j)=>assert.deepEqual(read(p,expected[j].length),expected[j],'full guards and unwritten bytes'));
      assert.deepEqual(read(source,text.length),text,'input immutable');
      if(row.callback) {
        assert.equal(r32(nestedResult),11);assert.equal(r32(callbackCount),2,'warm and measured real guest callbacks');
        assert.deepEqual(read(nested[kind],32),Buffer.concat([Buffer.from('Caf\u00e9 & text\0','utf16le'),Buffer.alloc(8,0xad)]));
      }
      callbackActive=false;
      queries++;
      if(row.oom) {
        assert.equal(api('GetDlgItemTextW',dialog,101,output,12),11,'recovery after real allocation failure');
        assert.deepEqual(read(output,24),Buffer.from('Caf\u00e9 & text\0','utf16le'));
      }
    }
    console.log(JSON.stringify({passed:true,queries,calls,fourAlignments:true,exactTail:true,realOOM:true}));
  } finally {
    const failures=[],close=fn=>{try{fn();}catch(error){failures.push(error);}};
    callbackActive=false;close(restoreSubclass);
    for(const h of windows.reverse())close(()=>assert.equal(api('DestroyWindow',h),1));
    for(const p of sharedOwned.reverse())close(()=>assert.equal(api('HeapFree',heap,0,p),1));
    if(heap)close(()=>assert.equal(api('HeapDestroy',heap),1));
    for(const h of dlls.reverse())close(()=>assert.equal(invoke(r32(iat('FreeLibrary')),[h]),1));
    for(const p of owned.reverse())close(()=>e.guest_free(p));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));close(()=>assert.equal(e.guest_span_overflow_count(),0));
    if(hostCtx.stopAudio)hostCtx.stopAudio();
    if(failures.length)throw new AggregateError(failures,'resource cleanup');
    console.log(JSON.stringify({resourcesClosed:true,queries,calls}));
  }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
