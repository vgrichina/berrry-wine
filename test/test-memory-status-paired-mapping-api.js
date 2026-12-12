'use strict';
// Win98 emulator guest memory/API compatibility: authored public x86 calls,
// Literal legacy fields and independently observed Ex provider state; no game assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE, END } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const stats = { queries: 0, checks: 0, failures: 0, exceptions: 0, failed: {}, failedScenarios: {}, tids: [] };
const legacy = Buffer.from('2000000032000000000000040000000200000010000000080000fe7f0000fc7f','hex');
function output(name,provider){
 if(name==='GlobalMemoryStatus')return legacy;
 assert(provider,'existing dispatch log observed provider at actual call boundary');
 const {total,avail}=provider,b=Buffer.alloc(64);b.writeUInt32LE(64,0);
 b.writeUInt32LE(Number(BigInt(total-avail)*100n/BigInt(total)),4);
 for(const [offset,value]of [[8,total],[16,avail],[24,total],[32,avail],[40,0x7ffe0000],[48,avail]])b.writeUInt32LE(value,offset);
 return b;
}
function eq(label,actual,expected) {
  stats.checks++;
  if(!isDeepStrictEqual(actual,expected)) {
    stats.failures++;stats.failed[label]=(stats.failed[label]||0)+1;
    const scenario=stats.current?.label||label;
    stats.failedScenarios[scenario]=(stats.failedScenarios[scenario]||0)+1;
    if(stats.failures<=8)console.error(label,{scenario:stats.current,actual,expected});
  }
}
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const names=['GlobalMemoryStatus','GlobalMemoryStatusEx'];
const pe=new MiniPe({imports:{'KERNEL32.dll': [...names,'SetLastError','GetLastError',
  'GetCurrentThreadId','GetCurrentProcessId','HeapCreate','HeapAlloc','HeapSize',
  'HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree','VirtualProtect']}});
pe.label('entry');pe.ret();const image=pe.build('entry');
function fixture(module,pid) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const mem=new Uint8Array(memory.buffer),vfs=new VirtualFS(),contexts=[];
  let lastException=null,expectException=false,provider=null,activeName=null,writes=[];
 const dv=new DataView(memory.buffer);
 const providerNow=()=>{
  assert.equal(memory.buffer.byteLength,512*1024*1024);
  const cursor=dv.getUint32(BASE.VIRTUAL_MAP_STATE+4,true)||BASE.VIRTUAL_BACKING_BASE;
  return {total:SIZE.VIRTUAL_BACKING_BASE,avail:Math.max(0,END.VIRTUAL_BACKING_BASE-cursor)};
 };
  function instance() {
    const ctx={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:(op,a,b,c,d)=>{const r=systemOperation(op,a,b,c,d);if(op===11&&names.includes(activeName))for(let i=0;i<b;i++)writes.push([(a+i)>>>0,(c>>>(8*i))&255]);return r;}};
    const imports=createHostImports(ctx);imports.host.memory=memory;
    imports.host.log=(p,n)=>{
      const name=Buffer.from(mem.subarray(p,p+n)).toString();
      if(name===activeName)provider=providerNow();
    };
    const t=new WebAssembly.Instance(module,imports).exports;ctx.exports=t;contexts.push(ctx);return t;
  }
  const e=instance();mem.set(image,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)),'authored public PE32 entry');
  e.set_api_log(1);e.set_process_id(pid);
  const allocations=[],shared=[],ranges=[];
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const put=(t,p,b)=>{for(let i=0;i<b.length;i++)t.guest_write8((p+i)>>>0,b[i]);};
  // Read authority bytes directly, and physical pages independently of guest
  // scalar readers. The record oracle never calls a production struct helper.
  const observe=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>{
    const g=(p+i)>>>0;return g>>>24===0x80?systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
  }));
  const pc=alloc(256),stackBase=alloc(512),neighbor=alloc(64);
  function api(t,name,args=[],o={}) {
    const body=[];for(const arg of [...args].reverse())body.push(0x68,...word(arg));
    body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
    const code=Buffer.alloc(256,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,256);
    const frame=Buffer.alloc(512,0x6d);frame.writeUInt32LE(0,256);put(t,stackBase,frame);
    args.forEach((v,i)=>frame.writeUInt32LE(v>>>0,256-args.length*4+i*4));
    frame.writeUInt32LE(pc+body.length-1,256-args.length*4-4);
    o.before?.();

    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};
    for(const[r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield();t.set_eax(0x81234567);t.set_esp(stackBase+256);t.set_eip(pc);lastException=null;
    provider=null;activeName=name;writes=[];
    try{for(let n=0;n<32&&t.get_eip();n++)t.run(128);}
    catch(error){
      lastException=error.code||error.message;stats.exceptions++;
      if(expectException){
        eq('trapped DWORD EAX',t.get_eax()>>>0,name==='GlobalMemoryStatusEx'?0:0x81234567);
        eq('trapped DWORD API stack',t.get_esp()>>>0,stackBase+256-args.length*4-4);
        eq('trapped DWORD stack guards',observe(stackBase,512),frame);
        eq('trapped DWORD code guards',observe(pc,256),code);
        for(const[r,v]of Object.entries(saved))eq('trapped nonvolatile '+r,t['get_'+r]()>>>0,v);
        eq('trapped span cleanup',t.guest_span_cursor_bytes(),0);
      }else if(process.argv.includes('--collect-red'))eq('public call exception',lastException,null);
      else throw error;
      return 0xdeadbeef;
    }
    assert.equal(t.get_eip(),0,'bounded x86 return');assert.equal(t.get_yield_reason(),0);
    if(o.out){const literal=output(name,provider);for(const [base,b]of [[pc,code],[stackBase,frame]])for(let i=0;i<literal.length;i++)
      if(o.out+i>=base&&o.out+i<base+b.length)b[o.out+i-base]=literal[i];}
    eq('stdcall',t.get_esp()>>>0,stackBase+260);eq('whole call stack',observe(stackBase,512),frame);
    eq('code guards',observe(pc,256),code);
    for(const[r,v]of Object.entries(saved))eq('nonvolatile '+r,t['get_'+r]()>>>0,v);
    eq('span cleanup',t.guest_span_cursor_bytes(),0);eq('span overflow',t.guest_span_overflow_count(),0);
    return t.get_eax()>>>0;
  }
  const heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
  const sharedAlloc=n=>{const p=api(e,'HeapAlloc',[heap,8,n]);assert.equal(p>>>24,0x80);shared.push(p);return p;};
  const a=sharedAlloc(8192),b=sharedAlloc(8192);assert.equal(b,a+8192);
  const direct=alloc(2048),base=0x30000000;
  for(const p of [base,base+0x800000,base+65536,base+0x200000,base+0x400000]){
    assert.equal(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p);ranges.push(p);
  }
  assert.notEqual(e.guest_to_wasm(base+65536),e.guest_to_wasm(base)+65536);
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const alias=base+0x200000,original=Atomics.load(pages,alias>>>12);
  Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
  const spacer=e.guest_to_wasm(base+0x800000)>>>0;
  function query(t,name,out,label='direct') {
    const len=name==='GlobalMemoryStatus'?32:64;
    stats.current={pid,tid:api(t,'GetCurrentThreadId'),name,label,out};
    const region=out-16;put(t,region,Buffer.alloc(128,0x93));
    if(len===64)put(t,out,Buffer.from(word(64)));
    put(t,neighbor,Buffer.alloc(64,0xb5));mem.fill(0xd3,spacer,spacer+128);
    const sink=Buffer.from(mem.subarray(0xf0,0x140));api(t,'SetLastError',[0x87654321]);let want;
    const result=api(t,name,[out],{out,before(){if(len===64)put(t,out,Buffer.from(word(64)));want=observe(region,128);}});
    output(name,provider).copy(want,16);
    if(out>>>24===0x80&&!lastException){
      const expected=[],literal=output(name,provider);
      if(len===64)for(let i=4;i<64;i++)expected.push([out+i,0]);
      for(const offset of len===32?[0,4,8,12,16,20,24,28]:[4,8,16,24,32,40,48])
        for(let i=0;i<4;i++)expected.push([out+offset+i,literal[offset+i]]);
      eq('clear loop then field overwrite order',writes,expected);
    }
    eq('provider state unperturbed',providerNow(),provider);
    eq('return EAX',result,len===32?0x81234567:1);
    eq('whole output and guards',observe(region,128),want);
    eq('neighbor guard',observe(neighbor,64),Buffer.alloc(64,0xb5));
    eq('physical spacer guard',Buffer.from(mem.subarray(spacer,spacer+128)),Buffer.alloc(128,0xd3));
    eq('NULL sink unchanged',Buffer.from(mem.subarray(0xf0,0x140)),sink);
    eq('LastError',api(t,'GetLastError'),0x87654321);stats.queries++;
  }
  function audit(t,full) {
    eq('process identity',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(a),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,a+400,4,0x59d32a71,0);eq('authority to guest',t.guest_read32(a+400)>>>0,0x59d32a71);
    t.guest_write32(a+404,0x8e46b025);eq('guest to authority',systemOperation(10,a+404,4,0,0).value>>>0,0x8e46b025);
    for(const name of names){
      query(t,name,direct+512);
      if(!process.argv.includes('--literal')) {
        query(t,name,a+512,'ordinary-shared');query(t,name,base+512,'ordinary-sparse');
        query(t,name,alias+512,'physical-alias');
        if(full&&!process.argv.includes('--ordinary'))for(let cut=1;cut<(name===names[0]?32:64);cut++){
          query(t,name,a+8192-cut,'shared-interior-'+cut);
          query(t,name,base+65536-cut,'nonaffine-'+cut);
        }
        else if(!process.argv.includes('--ordinary'))query(t,name,a+8191,'shared-interior');
      }
      if(!full)continue;
      query(t,name,stackBase+352,'caller-stack-output');query(t,name,pc+160,'decoded-code-output');
      const len=name===names[0]?32:64;
      mem.fill(0x57,0xe0,0x150);if(len===64)dv.setUint32(0xf0,64,true);api(t,'SetLastError',[0x87654321]);
      eq('NULL return',api(t,name,[0]),len===32?0x81234567:0);
      const sink=Buffer.alloc(112,0x57);if(len===32)legacy.copy(sink,16);else sink.writeUInt32LE(64,16);
      eq('NULL exact sentinel and guards',Buffer.from(mem.subarray(0xe0,0x150)),sink);
      eq('NULL LastError',api(t,'GetLastError'),len===32?0x87654321:87);
      if(len===64)for(const length of [0,1,32,63,65,0xffffffff]){
        put(t,direct+480,Buffer.alloc(128,0x6a));put(t,direct+512,Buffer.from(word(length)));
        const before=observe(direct+480,128);api(t,'SetLastError',[0x87654321]);
        eq('invalid length BOOL',api(t,name,[direct+512]),0);
        eq('invalid length unchanged',observe(direct+480,128),before);eq('invalid length error',api(t,'GetLastError'),87);
      }
    }
    if(full&&!process.argv.includes('--literal')&&!process.argv.includes('--ordinary')){
      const old=observe(base+496,128);Atomics.store(pages,alias>>>12,Atomics.load(pages,(base+0x400000)>>>12));
      for(const name of names)query(t,name,alias+512,'alias-remapped');
      eq('former alias untouched',observe(base+496,128),old);Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
      const tiny=Array.from({length:24},()=>sharedAlloc(1));for(let i=1;i<24;i++)assert.equal(tiny[i],tiny[0]+i*8);
      eq('requested size retained',api(t,'HeapSize',[heap,0,tiny[0]]),1);
      for(const name of names)for(let offset=16;offset<24;offset++)query(t,name,tiny[0]+offset,'rounded-one-byte-'+offset);
      // Cross-allocation invalid lengths must win before touching any later output.
      for(const cut of [1,2,3]){
        const p=a+8192-cut;put(t,p-8,Buffer.alloc(80,0x68));put(t,p,Buffer.from(word(63)));
        const before=observe(p-8,80);api(t,'SetLastError',[0x87654321]);
        const result=api(t,names[1],[p]);
        eq('cross-boundary invalid length result',result,0);
        eq('cross-boundary invalid length bytes',observe(p-8,80),before);
        eq('cross-boundary invalid length error',api(t,'GetLastError'),87);
      }
      // A valid but wrong length at the terminal DWORD must reject before any
      // output access, even though no next DWORD belongs to the allocation.
      {const p=sharedAlloc(8);put(t,p,Buffer.from([...word(0x74747474),...word(63)]));
       eq('terminal invalid length BOOL',api(t,names[1],[p+4]),0);
       eq('terminal invalid length error',api(t,'GetLastError'),87);
       eq('terminal invalid length no writes',observe(p,8),Buffer.from([...word(0x74747474),...word(63)]));
       eq('free invalid length block',api(t,'HeapFree',[heap,0,p]),1);shared.pop();}
      // Small public commits change Ex availability; observe after the existing
      // dispatch boundary rather than querying another API to predict its output.
      {const before=providerNow(),p=base+0x1000000;
       assert.equal(api(t,'VirtualAlloc',[p,4096,0x3000,4]),p);ranges.push(p);
       query(t,names[1],direct+512,'provider-after-small-commit');
       eq('small commit capacity',providerNow().total,before.total);
       eq('small commit availability',providerNow().avail,before.avail-4096);}
      for(const name of names){
        const len=name===names[0]?32:64;
        const p=sharedAlloc(len+16);put(t,p,Buffer.alloc(len+16,0x69));
        if(len===64)put(t,p+16,Buffer.from(word(64)));
        eq('terminal shared return',api(t,name,[p+16]),len===32?0x81234567:1);
        eq('terminal shared output',observe(p,len+16),Buffer.concat([Buffer.alloc(16,0x69),output(name,provider)]));
        eq('free terminal block',api(t,'HeapFree',[heap,0,p]),1);shared.pop();
      }
      for(const name of names)for(let index=0;index<(name===names[0]?8:16);index++)for(const cut of [1,2,3]){
        const size=Math.ceil((index*4+cut)/8)*8,p=sharedAlloc(size),out=p+size-index*4-cut;
        put(t,p,Buffer.alloc(size,0x74));
        // Ex index zero proves atomic dwLength read failure before output.
        if(name===names[1]&&index>0)put(t,out,Buffer.from(word(64)));
        api(t,'SetLastError',[0x87654321]);expectException=true;
        api(t,name,[out]);expectException=false;
        eq('invalid DWORD rejects',lastException,'ESHAREDHEAP_ACCESS');
        eq('LastError on rejection',api(t,'GetLastError'),0x87654321);
        const want=Buffer.alloc(size,0x74);
        if(name===names[0])legacy.copy(want,out-p,0,index*4);
        else if(index>0){want.writeUInt32LE(64,out-p);want.fill(0,out-p+4,out-p+index*4);}
        eq('DWORD atomic partial clear/write order',observe(p,size),want);
        eq('free isolated rejection block',api(t,'HeapFree',[heap,0,p]),1);shared.pop();
      }
      const protectedOut=alloc(4);
      for(const protect of [1,0x104]){
        eq('protect output',api(t,'VirtualProtect',[base,4096,protect,protectedOut]),1);
        for(const name of names)query(t,name,base+512,'existing-protection-semantics');
        eq('restore output',api(t,'VirtualProtect',[base,4096,4,protectedOut]),1);
      }
    }
    eq('heap valid',api(t,'HeapValidate',[heap,0,a]),1);
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(1);}
  return {e,api,query,audit,init,mainDestination:direct+512,hash:()=>sha(mem),authority:()=>observe(a,64).toString('hex'),
    thread(tid){if(tid===1)return e;const t=instance();init(t,tid);return t;},
    close(){Atomics.store(pages,alias>>>12,original);
      for(const p of shared.reverse())eq('free shared',api(e,'HeapFree',[heap,0,p]),1);
      eq('destroy heap',api(e,'HeapDestroy',[heap]),1);
      for(const p of ranges.reverse())eq('free sparse',api(e,'VirtualFree',[p,0,0x8000]),1);
      for(const p of allocations.reverse())e.guest_free(p);
      vfs.closeAllDiskHandles();for(const c of contexts)c.stopAudio?.();
    }};
}
const wasm=fs.readFileSync(process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:'build/wine-assembly.wasm');
Object.assign(stats,{moduleSHA256:sha(wasm),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
try {
  const module=new WebAssembly.Module(wasm),a=fixture(module,4512);let b;
  try{
    let last;
    for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);
      a.api(last,'SetLastError',[0x65430000+tid]);a.query(a.e,names[0],a.mainDestination,'main-after-thread');
      if(tid!==1)eq('thread LastError isolation',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last,16);a.audit(last,false);a.api(last,'SetLastError',[0x76543210]);
    b=fixture(module,4513);const before=a.hash(),authority=a.authority();b.audit(b.e,true);
    eq('independent process memory',a.hash(),before);eq('independent authority allocation',a.authority(),authority);
    eq('independent LastError',a.api(last,'GetLastError'),0x76543210);
    b.close();b=null;
  }finally{b?.close();a.close();}
}finally{console.log(JSON.stringify(stats));}
assert.equal(stats.failures,0,'paired MEMORYSTATUS full mapping contract');
console.log('PASS paired MEMORYSTATUS32/EX64/publicPE/provider/NULL/dwLength/ABI/authority/nonaffine/aliases/rounded-extents/atomic-rejection/TIDs1..16/rejoin/two-processes');
