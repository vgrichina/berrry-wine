'use strict';
// Win98 emulator guest memory/API compatibility: authored public x86 calls,
// independent literal SYSTEM_INFO; no host CPU queries or game assets.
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
const stats = { queries: 0, checks: 0, failures: 0, exceptions: 0, failed: {}, failedScenarios: {}, tids: [] };
const literal = Buffer.from('000000000010000000000100fffffe7f01000000010000004a0200000000010006000000','hex');
assert.equal(literal.length,36);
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
const names=['GetSystemInfo','GetNativeSystemInfo'];
const pe=new MiniPe({imports:{'KERNEL32.dll': [...names,'SetLastError','GetLastError',
  'GetCurrentThreadId','GetCurrentProcessId','HeapCreate','HeapAlloc','HeapSize',
  'HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree','VirtualProtect']}});
pe.label('entry');pe.ret();const image=pe.build('entry');
function fixture(module,pid) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const mem=new Uint8Array(memory.buffer),vfs=new VirtualFS(),contexts=[];
  let lastException=null,expectException=false;
  function instance() {
    const ctx={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
    const imports=createHostImports(ctx);imports.host.memory=memory;
    const t=new WebAssembly.Instance(module,imports).exports;ctx.exports=t;contexts.push(ctx);return t;
  }
  const e=instance();mem.set(image,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)),'authored public PE32 entry');
  e.set_api_log(0);e.set_process_id(pid);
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
    // Stack/code destinations use the same literal as every other destination.
    if(o.out)for(const [base,b]of [[pc,code],[stackBase,frame]])for(let i=0;i<36;i++)
      if(o.out+i>=base&&o.out+i<base+b.length)b[o.out+i-base]=literal[i];
    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};
    for(const[r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield();t.set_eax(0x81234567);t.set_esp(stackBase+256);t.set_eip(pc);lastException=null;
    try{for(let n=0;n<32&&t.get_eip();n++)t.run(128);}
    catch(error){
      lastException=error.code||error.message;stats.exceptions++;
      if(expectException){
        eq('trapped DWORD EAX',t.get_eax()>>>0,0x81234567);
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
    stats.current={pid,tid:api(t,'GetCurrentThreadId'),name,label,out};
    const region=out-16;put(t,region,Buffer.alloc(96,0x93));put(t,neighbor,Buffer.alloc(64,0xb5));mem.fill(0xd3,spacer,spacer+128);
    const sink=Buffer.from(mem.subarray(0xf0,0x130));api(t,'SetLastError',[0x87654321]);let want;
    const result=api(t,name,[out],{out,before(){want=observe(region,96);literal.copy(want,16);}});
    eq('void EAX',result,0x81234567);
    eq('whole 36 bytes and guards',observe(region,96),want);
    eq('neighbor guard',observe(neighbor,64),Buffer.alloc(64,0xb5));
    eq('physical spacer guard',Buffer.from(mem.subarray(spacer,spacer+128)),Buffer.alloc(128,0xd3));
    eq('NULL sink unchanged',Buffer.from(mem.subarray(0xf0,0x130)),sink);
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
        if(full&&!process.argv.includes('--ordinary'))for(let cut=1;cut<36;cut++){
          query(t,name,a+8192-cut,'shared-interior-'+cut);
          query(t,name,base+65536-cut,'nonaffine-'+cut);
        }
        else if(!process.argv.includes('--ordinary'))query(t,name,a+8191,'shared-interior');
      }
      if(!full)continue;
      query(t,name,stackBase+352,'caller-stack-output');query(t,name,pc+160,'decoded-code-output');
      // Preserve exact historical NULL physical sentinel writes, reserved bytes,
      // and the fact that nonzero unmapped pointers use scalar sentinel stores.
      mem.fill(0x57,0xe0,0x130);api(t,'SetLastError',[0x87654321]);
      eq('NULL void EAX',api(t,name,[0]),0x81234567);
      const sink=Buffer.alloc(80,0x57);literal.copy(sink,16);
      eq('NULL literal sentinel and guards',Buffer.from(mem.subarray(0xe0,0x130)),sink);
      eq('NULL LastError',api(t,'GetLastError'),0x87654321);
      mem.fill(0x57,0xe0,0x130);
      eq('unmapped void EAX',api(t,name,[0x38001000]),0x81234567);
      const unmapped=Buffer.alloc(80,0x57);unmapped.writeUInt32LE(6,16);
      eq('nonzero unmapped scalar sentinel',Buffer.from(mem.subarray(0xe0,0x130)),unmapped);
    }
    if(full&&!process.argv.includes('--literal')&&!process.argv.includes('--ordinary')){
      const old=observe(base+496,96);Atomics.store(pages,alias>>>12,Atomics.load(pages,(base+0x400000)>>>12));
      for(const name of names)query(t,name,alias+512,'alias-remapped');
      eq('former alias untouched',observe(base+496,96),old);Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
      // Requested one-byte blocks expose their eight rounded authority bytes.
      const tiny=Array.from({length:16},()=>sharedAlloc(1));for(let i=1;i<16;i++)assert.equal(tiny[i],tiny[0]+i*8);
      eq('requested size retained',api(t,'HeapSize',[heap,0,tiny[0]]),1);
      for(const name of names)for(let offset=16;offset<24;offset++)query(t,name,tiny[0]+offset,'rounded-one-byte-'+offset);
      // Final valid byte ends the record: never preflight the next DWORD.
      for(const name of names){
        const p=sharedAlloc(48);put(t,p,Buffer.alloc(48,0x69));
        eq('terminal shared void EAX',api(t,name,[p+12]),0x81234567);
        eq('terminal shared literal',observe(p,48),Buffer.concat([Buffer.alloc(12,0x69),literal]));
        eq('free terminal block',api(t,'HeapFree',[heap,0,p]),1);shared.pop();
      }
      for(const name of names)for(let index=0;index<9;index++)for(const cut of [1,2,3]){
        const size=Math.ceil((index*4+cut)/8)*8,p=sharedAlloc(size),out=p+size-index*4-cut;
        put(t,p,Buffer.alloc(size,0x74));api(t,'SetLastError',[0x87654321]);expectException=true;
        api(t,name,[out]);expectException=false;
        eq('invalid DWORD rejects',lastException,'ESHAREDHEAP_ACCESS');
        eq('LastError on rejection',api(t,'GetLastError'),0x87654321);
        const want=Buffer.alloc(size,0x74);literal.copy(want,out-p,0,index*4);
        eq('DWORD atomic partial order',observe(p,size),want);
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
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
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
  const module=new WebAssembly.Module(wasm),a=fixture(module,4500);let b;
  try{
    let last;
    for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);
      a.api(last,'SetLastError',[0x65430000+tid]);a.query(a.e,names[0],a.mainDestination,'main-after-thread');
      if(tid!==1)eq('thread LastError isolation',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last,16);a.audit(last,false);a.api(last,'SetLastError',[0x76543210]);
    b=fixture(module,4501);const before=a.hash(),authority=a.authority();b.audit(b.e,true);
    eq('independent process memory',a.hash(),before);eq('independent authority allocation',a.authority(),authority);
    eq('independent LastError',a.api(last,'GetLastError'),0x76543210);
    b.close();b=null;
  }finally{b?.close();a.close();}
}finally{console.log(JSON.stringify(stats));}
assert.equal(stats.failures,0,'paired SYSTEM_INFO full mapping contract');
console.log('PASS paired SYSTEM_INFO literal36/NULL/ABI/authority/nonaffine/aliases/rounded-extents/atomic-rejection/TIDs1..16/rejoin/two-processes');
