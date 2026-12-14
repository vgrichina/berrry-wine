'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/pe-tls-process-attach.cjs');
const {bootRenderHarness}=require('./render-helper'),{checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{
  const module=await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
  const h=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=h.exports;
  let checks=0,exitCode=null;h.hostCtx.onExit=code=>{exitCode=code>>>0;};
  const stage=(t,f)=>new Uint8Array(h.memory.buffer).set(f.bytes,t.get_staging());
  const load=(t,f)=>{stage(t,f);return checkLoadPeEntry(t.load_pe(f.bytes.length));};
  const run=(t,f,count)=>{
    exitCode=null;assert.equal(t.guest_read32(f.order),0,'loading must not execute a callback');
    const esp=t.get_esp();
    // These are actual nonvolatile guest registers, not host callback state.
    for(const [name,value] of [['ebx',0x10203040],['ebp',0x20304050],['esi',0x30405060],['edi',0x40506070]])t['set_'+name](value);
    for(let n=0;n<100&&t.get_yield_reason()!==2;n++){if(t.get_yield_reason())t.clear_yield();t.run(10000);}
    assert.equal(t.guest_read32(f.order),count,'actual load_pe guest execution must run TLS callbacks');
    assert.equal(exitCode,37,'authored ABI/order/frame assertions');
    assert.equal(t.get_esp(),esp,'ExitProcess caller frame balanced');
    for(const [name,value] of [['ebx',0x10203040],['ebp',0x20304050],['esi',0x30405060],['edi',0x40506070]])assert.equal(t['get_'+name]()>>>0,value);
    checks++;
  };
  for(const count of [0,1,3]){const f=fixture({count});assert(load(e,f)>0);run(e,f,count);}
  // Process loads belong exclusively to actual TID 1. Separately initialized
  // guest instances 2..16 must preserve that existing admission refusal.
  for(let tid=1;tid<=16;tid++) {
    const f=fixture({count:2});load(e,f);
    if(tid!==1){
      const t=(await bootRenderHarness({fonts:'none',memory:h.memory,prebuiltModule:module})).exports;
      t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
      assert.equal(t.get_current_thread_id(),tid);stage(t,f);
      assert.throws(()=>checkLoadPeEntry(t.load_pe(f.bytes.length)),WebAssembly.RuntimeError,'nonprimary load refused');
      assert.equal(e.guest_read32(f.order),0,'refused nonprimary must not attach');checks++;
    }
    run(e,f,2);
  }
  // Replacing a mapped but unstarted process must discard its old bootstrap.
  load(e,fixture({count:3}));const fresh=fixture({count:0});load(e,fresh);run(e,fresh,0);
  const reject=(label,mutate)=>{const f=fixture();mutate(f);stage(e,f);assert.throws(()=>checkLoadPeEntry(e.load_pe(f.bytes.length)),/load_pe -11.*TLS callback/,label);checks++;};
  const dir=0x58+96+9*8;
  for(const [label,mutate] of [
    ['short directory',f=>f.bytes.writeUInt32LE(23,dir+4)],
    ['absent RVA with size',f=>f.bytes.writeUInt32LE(0,dir)],
    ['RVA overflow',f=>f.bytes.writeUInt32LE(0xfffffff0,dir)],
    ['size overflow',f=>f.bytes.writeUInt32LE(0xffffffff,dir+4)],
    ['directory beyond image',f=>f.bytes.writeUInt32LE(f.bytes.readUInt32LE(0x58+56)-23,dir)],
    ['array below image',f=>f.bytes.writeUInt32LE(0x3fffff,f.offset(f.tls)+12)],
    ['array wraps',f=>f.bytes.writeUInt32LE(0xfffffffe,f.offset(f.tls)+12)],
    ['array dword outside image',f=>f.bytes.writeUInt32LE(0x400000+f.bytes.readUInt32LE(0x58+56)-3,f.offset(f.tls)+12)],
    ['callback below image',f=>f.bytes.writeUInt32LE(0x3fffff,f.offset(f.array))],
    ['callback at image end',f=>f.bytes.writeUInt32LE(0x400000+f.bytes.readUInt32LE(0x58+56),f.offset(f.array))],
  ])reject(label,mutate);
  reject('unterminated array at exact image boundary',f=>{
    const imageEnd=0x400000+f.bytes.readUInt32LE(0x58+56),target=f.bytes.readUInt32LE(f.offset(f.array));
    const section=0x138,needed=imageEnd-0x401000;
    const b=Buffer.alloc(0x200+needed);f.bytes.copy(b);f.bytes=b;
    b.writeUInt32LE(needed,section+16);b.writeUInt32LE(imageEnd-4,f.offset(f.tls)+12);b.writeUInt32LE(target,0x200+needed-4);
  });
  const headSize=require('../lib/region-map.generated').SIZE.GUEST_BASE;
  reject('unhydrated sparse-tail directory explicitly unsupported',f=>{f.bytes.writeUInt32LE(headSize+4096,0x58+56);f.bytes.writeUInt32LE(headSize+64,dir);});
  reject('sparse-tail callback explicitly unsupported',f=>{f.bytes.writeUInt32LE(headSize+4096,0x58+56);f.bytes.writeUInt32LE(0x400000+headSize+64,f.offset(f.array));});
  for(const offset of [0,4,8,16,20])reject('callback plus unsupported TLS field '+offset,f=>f.bytes.writeUInt32LE(1,f.offset(f.tls)+offset));
  // Explicit absent callback pointer and an empty array both skip attaches.
  const absent=fixture({count:0});absent.bytes.writeUInt32LE(0,absent.offset(absent.tls)+12);load(e,absent);run(e,absent,0);
  const over=fixture({count:1025});stage(e,over);assert.throws(()=>checkLoadPeEntry(e.load_pe(over.bytes.length)),/load_pe -11/);checks++;
  const limit=fixture({count:1024});assert(load(e,limit)>0);assert.equal(e.guest_read32(limit.order),0);checks++;
  console.log('PASS EXE TLS process attach/ABI/bounds/replacement, actual TIDs 1..16:',checks);
})().catch(error=>{console.error(error);process.exitCode=1;});
