'use strict';

// Original-game compatibility: public x86 DirectSound cursor output into real
// HEAP_SHARED allocations. No private handlers, audio device or worklet needed.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {createHostImports} = require('../lib/host-imports');
const apis = require('../src/api_table.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  let clock = 1000, calls = 0;
  const ctx = {getMemory:()=>memory.buffer, renderer:null, resourceJson:{}, audioClockMs:()=>clock};
  const imports = createHostImports(ctx);
  Object.assign(imports.host, {memory, create_thread:()=>0, exit_thread:()=>0, terminate_thread:()=>0,
    create_event:()=>0, set_event:()=>0, reset_event:()=>0, wait_single:()=>0, wait_multiple:()=>0,
    com_create_instance:()=>0x80004002});
  try {
    const {instance:{exports:e}} = await WebAssembly.instantiate(wasm, imports); ctx.exports = e;
    const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize process only'); e.init_dx_com_thunks();
    const rd = p => e.guest_read32(p) >>> 0, wr = (p,v) => e.guest_write32(p,v>>>0);
    const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);return p;};
    const stack=alloc(8192)+4096, result=alloc(8), out=alloc(16);
    function invoke(args,obj,slot,target) {
      const code=[], word=v=>code.push(v&255,v>>>8&255,v>>>16&255,v>>>24&255);
      for(const a of args.slice().reverse()){code.push(0x68);word(a);}
      if(obj){
        assert.equal(rd(rd(rd(obj)+slot*4)),0xcaca0010,'published COM thunk');
        code.push(0xb8);word(obj);code.push(0x8b,0,0xff,0x90);word(slot*4);
      }else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
      code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);
      const pc=alloc(code.length);code.forEach((v,i)=>e.guest_write8(pc+i,v));
      const saved={ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579};
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);
      e.set_esp(stack);e.call_func(pc,0,0,0,0);
      for(let i=0;i<100&&e.get_eip();i++)e.run(10000);
      assert.equal(e.get_eip(),0,'bounded guest return');
      assert.equal(rd(result+4),stack-20,'stdcall cleanup');assert.equal(e.get_esp()>>>0,stack-16,'caller RET');
      for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
      assert.equal(e.guest_span_cursor_bytes(),0,'no retained span');calls++;return rd(result);
    }
    const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
    const thunk=e.get_thunk_base()>>>0;
    function api(name,...args){const saved=rd(thunk+4);
      try{wr(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
      finally{wr(thunk+4,saved);}
    }
    assert.equal(api('DirectSoundCreate',0,out,0),0);const root=rd(out);assert(root);
    const fmt=alloc(20),desc=alloc(20);
    [0x00010001,1000,1000,0x00080001,0].forEach((v,i)=>wr(fmt+i*4,v));
    [20,0,64,0,fmt].forEach((v,i)=>wr(desc+i*4,v));
    assert.equal(com(root,3,desc,out,0),0);const buffer=rd(out);assert(buffer);
    assert.equal(com(buffer,11,0,64,out,out+4,out+8,out+12,0),0);
    const pcm=rd(out);assert.deepEqual([rd(out+4),rd(out+8),rd(out+12)],[64,0,0]);
    for(let i=0;i<64;i++)e.guest_write8(pcm+i,128+i);
    assert.equal(com(buffer,19,pcm,64,0,0),0);
    const heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const shared=[api('HeapAlloc',heap,8,24),api('HeapAlloc',heap,8,24)];
    assert(shared.every(Boolean));assert.notEqual(...shared);
    for(const p of shared){assert.equal(api('HeapSize',heap,0,p),24);assert.equal(api('HeapValidate',heap,0,p),1);}
    const linear=[alloc(24),alloc(24)], areas=[...linear,...shared];
    const bytes=p=>Array.from({length:24},(_,i)=>e.guest_read8(p+i));
    let queries=0;
    function position(expected,label){
      // Separate and mixed authority outputs, plus each optional NULL output.
      for(const [play,write]of [[...linear],[...shared],[linear[0],shared[1]],[shared[0],linear[1]],
        [shared[0],0],[0,shared[1]],[0,0]]){
        for(const p of areas)for(let i=0;i<24;i++)e.guest_write8(p+i,(i*17+0x53)&255);
        const before=areas.map(bytes);
        assert.equal(com(buffer,4,play?play+8:0,write?write+8:0),0,label+' HRESULT');
        const after=areas.map(bytes);
        areas.forEach((p,i)=>{
          const wanted=before[i].slice();
          const value=p===play?expected[0]:p===write?expected[1]:null;
          if(value!==null)for(let j=0;j<4;j++)wanted[8+j]=(value>>>(j*8))&255;
          assert.deepEqual(after[i],wanted,label+' exact DWORD and twenty guard/untouched bytes');
        });queries++;
      }
      console.log(label+' PASS '+JSON.stringify(expected));
    }
    assert.equal(com(buffer,13,16),0);position([16,31],'stopped linear/shared');
    assert.equal(com(buffer,13,48),0);assert.equal(com(buffer,12,0,0,0),0);
    clock+=5;assert.equal(com(buffer,18),0);clock+=100;
    assert.equal(com(buffer,9,out),0);assert.equal(rd(out),0,'paused buffer stopped');
    position([53,4],'paused linear/shared wrapped write lead');
    for(const p of shared)assert.equal(api('HeapFree',heap,0,p),1);
    assert.equal(api('HeapDestroy',heap),1);
    assert.equal(com(buffer,2),0);assert.equal(com(root,2),0);
    assert.equal(Object.keys(ctx._voices._map).length,0,'complete COM voice cleanup');
    assert.equal(ctx._voices._notifyTimer,null,'no notification timer');
    console.log('PASS public DirectSound shared position '+JSON.stringify({calls,queries,pcmBytes:64,
      moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),shared,workletExecuted:false}));
  }finally{if(ctx.stopAudio)ctx.stopAudio();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
