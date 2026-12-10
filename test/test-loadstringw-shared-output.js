#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

const literal = 'A\u03a9\u4e2d\0\ud83c\udf77\r\nZ';
const longest = '\uffff'.repeat(65535);
// Valid authored i386 PE: retain the maintained fixture's import/export tables,
// extend its section, and publish an RT_STRING directory in the optional header.
function resourcePE(dll = false, resources = true) {
  const b = Buffer.alloc(0x25000); makeFixture().copy(b);
  const o = 0x98, s = o + 0xe0, raw = rva => rva - 0x1000 + 0x200;
  b.writeUInt32LE(0x25000, o + 56);
  b.writeUInt32LE(0x24000, s + 8); b.writeUInt32LE(0x24000, s + 16);
  if (dll) {
    b.writeUInt16LE(0x210e, 0x96); b.writeUInt32LE(0, o + 16);
    b.fill(0, o + 96, o + 112); // no DLL exports/imports or initializer
  }
  if (!resources) return b;
  b.writeUInt32LE(0x3000, o + 112); b.writeUInt32LE(0x22000, o + 116);
  const root = raw(0x3000), u16 = (p,v) => b.writeUInt16LE(v,root+p), u32 = (p,v) => b.writeUInt32LE(v,root+p);
  const dir = (p, entries) => {
    u16(p+14,entries.length);
    entries.forEach(([id,child],i)=>{u32(p+16+i*8,id);u32(p+20+i*8,child);});
  };
  dir(0, [[6,0x80000020]]);
  dir(0x20, [[1,0x80000060],[2,0x80000090],[3,0x800000c0],[4,0x800000f0],[5,0x80000120]]);
  // Language preference: exact en-US, neutral, English, first. Bundle 5
  // contains the maximum u16 entry length to bound adapter allocation.
  let data = 0x1400, de = 0x200;
  for (const [j,langs] of [[[0x401,'wrong'],[0x409,dll?'DLL!':literal]], [[0,'neutral'],[0x809,'wrong']], [[0x401,'wrong'],[0x809,'english']], [[0x411,'first']], [[0x409,longest]]].entries()) {
    const entries=[];
    for (const [lang,text] of langs) {
      entries.push([lang,de]);
      const start=data;
      for(let slot=0;slot<16;slot++) {
        const value=slot===3?text:''; u16(data,value.length);data+=2;
        Buffer.from(value,'utf16le').copy(b,root+data);data+=value.length*2;
      }
      u32(de,0x3000+start);u32(de+4,data-start);de+=16;
    }
    dir(0x60+j*0x30,entries);
  }
  return b;
}

// Guest Win98 display API compatibility only. Authored x86 public LoadStringW,
// actual allocated HEAP_SHARED UTF-16 output, literal resource oracle.
async function main() {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes) });
  const pe = resourcePE();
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

  try {
    kernel=invoke(r32(iat('GetModuleHandleA')),[cstring('kernel32.dll')]);assert(kernel);
    user=invoke(r32(iat('LoadLibraryA')),[cstring('user32.dll')]);assert(user);dlls.push(user);
    heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const native=[];
    for (const hasResources of [true,false]) {
      const b=resourcePE(true,hasResources);
      new Uint8Array(memory.buffer).set(b,e.get_staging());
      e.load_dll(b.length,e.get_next_dll_addr());
      const index=e.get_last_loaded_dll_index();assert(index>=0,'authored DLL loaded');
      const base=new DataView(memory.buffer).getUint32(e.get_dll_table()+index*32,true);
      native.push(base);dlls.push(base);
    }
    const small={linear:alloc(83),shared:shared(83)}, large={linear:alloc(131120),shared:shared(131120)},decoy=shared(79);
    const resourceImages=[0x400000,native[0],native[1]].map(base=>[base,read(base+0x3000,0x22000)]);
    const rows=[];
    for(const count of [24,-2147483648,-1,0,1,2,5,9,10,0x7fffffff])
      for(const [module,id,text] of [[0,3,literal],[0x400000,3,literal],[native[0],3,'DLL!'],[native[1],3,''],[0x7fff1234,3,''],[0,0,''],[0,99,''],[0,0xffffffff,''],[0,19,'neutral'],[0,35,'english'],[0,51,'first']])
        rows.push({module,id,count,text});
    rows.push({module:0,id:67,count:65536,text:longest,long:true},{module:0,id:67,count:0x7fffffff,text:longest,long:true});
    const kinds=process.argv.includes('--linear-only')?['linear','linear']:['linear','shared'];
    const offsets=[16,17,18,19,63];
    for(const kind of kinds)for(const offset of offsets)for(const row of rows) {
      if(row.long&&offset!==16)continue;
      const n=row.long?131120:83,outputs=row.long?large:small;
      const len=row.count>0?Math.min(row.text.length,row.count-1):0;
      const written=row.count>0&&row.text.length?(len+1)*2:0;
      if(offset+written>n)continue;
      const before=[outputs.linear,outputs.shared,decoy].map((p,j)=>{
        const b=Buffer.alloc(j===2?79:n,(queries*13+j*31+0x7b)&255);put(p,b);return b;
      });
      const expected=before.map(b=>Buffer.from(b));
      if(written)Buffer.from(row.text.slice(0,len)+'\0','utf16le').copy(expected[kind==='linear'?0:1],offset);
      console.log(JSON.stringify({query:queries,kind,offset,module:row.module,id:row.id,count:row.count}));
      // Warm before measuring resources: thunk/x86 decoding allocations are
      // outside the client adapter's temporary ownership.
      api('LoadStringW',row.module,row.id,outputs[kind]+offset,row.count);
      [outputs.linear,outputs.shared,decoy].forEach((p,j)=>put(p,before[j]));
      api('SetLastError',0x13572468);
      const a=e.heap_stat(0),f=e.heap_stat(1);
      assert.equal(api('LoadStringW',row.module,row.id,outputs[kind]+offset,row.count),len,'literal return');
      assert.equal(e.heap_stat(0)-a,e.heap_stat(1)-f,'temporary allocation balance');
      assert.equal(api('GetLastError'),0x13572468,'LastError unchanged');
      [outputs.linear,outputs.shared,decoy].forEach((p,j)=>assert.deepEqual(read(p,expected[j].length),expected[j],'full guards and untouched bytes'));
      // A main-module call immediately after every DLL/miss/nonpositive path
      // proves resource context was popped, including the early return paths.
      const recovery=outputs.linear+32;
      assert.equal(api('LoadStringW',0,3,recovery,10),literal.length,'main resource context restored');
      assert.deepEqual(read(recovery,20),Buffer.from(literal+'\0','utf16le'));
      if(e.test_resource_context)assert.equal(e.test_resource_context(),0,'all context fields and pins cleared');
      queries++;
    }
    for(const [base,b] of resourceImages)assert.deepEqual(read(base+0x3000,b.length),b,'resource image immutable');
    // Baseline NULL is the emulator's linear sentinel. Positive calls write
    // there; count zero/negative do not implement modern pointer-return mode.
    const sentinel=new Uint8Array(memory.buffer), saved=Buffer.from(sentinel.subarray(0xf0,0xf0+32));
    try {
      for(const count of [-1,0,1,5,10]) {
        sentinel.fill(0x6d,0xf0,0xf0+32);const expected=Buffer.alloc(32,0x6d);
        expected.fill(0,0,4); // g2w(NULL) clears the four-byte sink before the consumer.
        const len=count>0?Math.min(literal.length,count-1):0;
        if(count>0)Buffer.from(literal.slice(0,len)+'\0','utf16le').copy(expected);
        assert.equal(api('LoadStringW',0,3,0,count),len);
        assert.deepEqual(Buffer.from(sentinel.subarray(0xf0,0xf0+32)),expected,'baseline NULL sink');
      }
    } finally {sentinel.set(saved,0xf0);}
    if(e.test_fail_next_loadstring_alloc) {
      let faults=0;
      for(const module of [0,native[0],native[1],0x7fff1234])for(const offset of [16,17,18,19])for(const count of [1,24,0x7fffffff]) {
        const p=small.shared+offset,before=Buffer.alloc(83,0x5d);put(small.shared,before);
        // Warm the exact caller before arming the allocator-only test seam.
        api('LoadStringW',module,3,p,count);put(small.shared,before);
        e.test_fail_next_loadstring_alloc();api('SetLastError',0x13572468);
        const a=e.heap_stat(0),f=e.heap_stat(1);
        assert.equal(api('LoadStringW',module,3,p,count),0,'one-shot private allocation failure');
        assert.equal(e.heap_stat(0),a);assert.equal(e.heap_stat(1),f);
        assert.equal(api('GetLastError'),0x13572468);
        assert.deepEqual(read(small.shared,83),before,'failed adapter leaves full output untouched');
        assert.equal(e.test_resource_context(),0,'allocation failure pops resource context');
        assert.equal(api('LoadStringW',0,3,p,24),literal.length,'shared recovery');
        assert.deepEqual(read(p,20),Buffer.from(literal+'\0','utf16le'));faults++;
      }
      console.log(JSON.stringify({allocatorFaultQueries:faults,recoveries:faults}));
    }
    console.log(JSON.stringify({passed:true,queries,calls,fourAlignments:true,exactTail:true,maxResourceLength:65535}));
  } finally {
    const failures=[],close=fn=>{try{fn();}catch(error){failures.push(error);}};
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

